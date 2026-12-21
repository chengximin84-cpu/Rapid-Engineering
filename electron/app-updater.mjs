import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { updateErrorCode } from "./update-errors.mjs";

const require = createRequire(import.meta.url);

export const GITHUB_OWNER = "chengximin84-cpu";
export const GITHUB_REPO = "Rapid-Engineering";
export const DEFAULT_RELEASE_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
export const FIRST_CHECK_DELAY_MS = 15_000;
export const CHECK_INTERVAL_MS = 6 * 60 * 60_000;

const ZH_UPDATE_ERRORS = Object.freeze({
  tls: "无法校验更新服务器证书，请检查系统时间、VPN 或代理设置（切勿关闭证书校验）。",
  integrity: "更新包完整性校验失败（SHA-512 不匹配），请前往发布页重新下载官方安装包。",
  disk: "磁盘剩余空间不足，无法准备更新，请清理空间后重试。",
  permission: "没有写入应用目录或缓存目录的权限，请检查文件夹权限或手动下载安装。",
  busy: "更新文件正被占用，请关闭其他正在运行的极速工程窗口后重试。",
  feed: "暂未找到可用的更新清单（latest.yml），请稍后再试或直接前往发布页下载。",
  network: "检查或下载更新时网络连接失败，请检查网络/代理设置后重试，或点下方按钮手动下载。",
  prepareTimeout: "准备更新超时，请稍后重试。",
  slowRestart: "重启安装耗时较长，请手动退出并重新打开极速工程。",
  unavailable: "当前环境不支持应用内自动更新。",
});

export function localizeUpdateError(error) {
  const code = updateErrorCode(error) ?? "unknown";
  if (code !== "unknown" && ZH_UPDATE_ERRORS[code]) {
    return { code, message: ZH_UPDATE_ERRORS[code] };
  }
  const raw = String(error?.message ?? error ?? "检查更新失败").split("\nXML:\n")[0].trim();
  return { code, message: raw || "检查更新失败，请稍后重试或前往发布页手动下载。" };
}

/** Strips HTML tags from GitHub release notes returned by electron-updater so UI renders plain text safely. */
export function normalizeReleaseNotes(raw) {
  if (!raw) return null;
  const text = Array.isArray(raw)
    ? raw
      .map((entry) => {
        if (!entry || typeof entry !== "object") return "";
        const body = typeof entry.note === "string" ? entry.note : "";
        return body.trim();
      })
      .filter(Boolean)
      .join("\n\n")
    : typeof raw === "string"
      ? raw
      : "";
  if (!text.trim()) return null;
  const plain = text
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;/g, "'")
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return plain ? plain.slice(0, 4_000) : null;
}

/** Detects whether this Windows build is an NSIS install (has Uninstall*.exe beside the exe) or a portable zip. */
export function detectInstallMode({
  platform = process.platform,
  packaged = false,
  execPath = process.execPath,
  env = process.env,
  readdirSync = fs.readdirSync,
} = {}) {
  if (!packaged) {
    return env.OMB_TEST_UPDATE_URL?.trim() ? "installed" : "dev";
  }
  if (platform !== "win32") return "installed";
  try {
    const dir = path.dirname(execPath);
    const entries = readdirSync(dir);
    const hasUninstaller = entries.some((name) => /^uninstall.*\.exe$/i.test(String(name)));
    return hasUninstaller ? "installed" : "portable";
  } catch {
    return "portable";
  }
}

function defaultPrefs() {
  return { autoCheck: true, autoDownload: false };
}

function readPrefsFile(filePath) {
  if (!filePath) return defaultPrefs();
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw);
    return {
      autoCheck: parsed?.autoCheck !== false,
      autoDownload: parsed?.autoDownload === true,
    };
  } catch {
    return defaultPrefs();
  }
}

function writePrefsFile(filePath, prefs) {
  if (!filePath) return;
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(prefs, null, 2), "utf8");
  } catch {}
}

function loadBundledAutoUpdater() {
  const mod = require("./vendor/electron-updater.cjs");
  return mod?.autoUpdater ?? mod?.default?.autoUpdater ?? null;
}

function releaseTagUrl(version) {
  if (!version) return DEFAULT_RELEASE_URL;
  const tag = version.startsWith("v") ? version : `v${version}`;
  return `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/tag/${encodeURIComponent(tag)}`;
}

/** Main-process desktop updater controller using bundled electron-updater (GitHub Releases + .blockmap differential). */
export function createAppUpdaterController({
  currentVersion = "0.0.0",
  packaged = false,
  platform = process.platform,
  execPath = process.execPath,
  env = process.env,
  prefsFile = null,
  autoUpdaterFactory = loadBundledAutoUpdater,
  beforeInstall = async () => {},
  openExternal = async () => {},
  onState = () => {},
  log = () => {},
  now = Date.now,
  firstCheckDelayMs = FIRST_CHECK_DELAY_MS,
  checkIntervalMs = CHECK_INTERVAL_MS,
  readdirSync = fs.readdirSync,
} = {}) {
  const mode = detectInstallMode({ platform, packaged, execPath, env, readdirSync });
  const testFeedUrl = env.OMB_TEST_UPDATE_URL?.trim() || "";
  const supported = mode !== "dev";

  let prefs = readPrefsFile(prefsFile);
  let status = "idle";
  let latestVersion = null;
  let releaseNotes = null;
  let releaseUrl = DEFAULT_RELEASE_URL;
  let progress = null;
  let lastCheckedAt = null;
  let error = null;

  let updater = null;
  let initialized = false;
  let checkInFlight = null;
  let downloadInFlight = null;
  let installing = false;
  let disposed = false;
  let startTimer = null;
  let intervalTimer = null;

  function buildState() {
    return {
      supported,
      mode,
      currentVersion,
      status,
      latestVersion,
      releaseNotes,
      releaseUrl,
      progress,
      lastCheckedAt,
      error,
      prefs: { ...prefs },
    };
  }

  function emit() {
    if (disposed) return;
    try {
      onState(buildState());
    } catch {}
  }

  function ensureUpdater() {
    if (initialized) return updater;
    initialized = true;
    if (!supported) return null;
    try {
      updater = autoUpdaterFactory();
    } catch (err) {
      log(`[updater] failed to load electron-updater: ${err?.message ?? err}`);
      updater = null;
      return null;
    }
    if (!updater) return null;

    // Notify-first by default; portable zip builds never auto-download NSIS payloads.
    updater.autoDownload = mode === "installed" && prefs.autoDownload;
    updater.autoInstallOnAppQuit = false;
    updater.allowPrerelease = false;
    updater.allowDowngrade = false;
    if (updater.logger !== undefined) {
      updater.logger = {
        info: (msg) => log(`[updater] ${msg}`),
        warn: (msg) => log(`[updater:warn] ${msg}`),
        error: (msg) => log(`[updater:err] ${msg}`),
        debug: () => {},
      };
    }

    if (testFeedUrl && typeof updater.setFeedURL === "function") {
      updater.setFeedURL({ provider: "generic", url: testFeedUrl });
    }

    updater.on("checking-for-update", () => {
      status = "checking";
      error = null;
      emit();
    });

    updater.on("update-available", (info) => {
      const ver = typeof info?.version === "string" ? info.version : null;
      latestVersion = ver;
      releaseNotes = normalizeReleaseNotes(info?.releaseNotes);
      releaseUrl = releaseTagUrl(ver);
      lastCheckedAt = now();
      error = null;
      progress = null;
      if (mode === "portable") {
        status = "portable-available";
      } else {
        status = updater.autoDownload ? "downloading" : "available";
      }
      emit();
    });

    updater.on("update-not-available", (info) => {
      latestVersion = typeof info?.version === "string" ? info.version : currentVersion;
      releaseNotes = null;
      releaseUrl = DEFAULT_RELEASE_URL;
      lastCheckedAt = now();
      progress = null;
      error = null;
      status = "up-to-date";
      emit();
    });

    updater.on("download-progress", (info) => {
      if (mode === "portable") return;
      status = "downloading";
      error = null;
      progress = {
        percent: Number.isFinite(info?.percent) ? Math.min(100, Math.max(0, Math.round(info.percent * 10) / 10)) : 0,
        transferred: Number.isFinite(info?.transferred) ? info.transferred : 0,
        total: Number.isFinite(info?.total) ? info.total : 0,
        bytesPerSecond: Number.isFinite(info?.bytesPerSecond) ? info.bytesPerSecond : 0,
      };
      emit();
    });

    updater.on("update-downloaded", (info) => {
      if (mode === "portable") return;
      const ver = typeof info?.version === "string" ? info.version : latestVersion;
      latestVersion = ver;
      if (info?.releaseNotes) releaseNotes = normalizeReleaseNotes(info.releaseNotes);
      releaseUrl = releaseTagUrl(ver);
      progress = progress ? { ...progress, percent: 100 } : { percent: 100, transferred: 0, total: 0, bytesPerSecond: 0 };
      error = null;
      status = "downloaded";
      emit();
    });

    updater.on("error", (err) => {
      // Ignore duplicate error events when already installing.
      if (installing) return;
      log(`[updater] error: ${err?.message ?? err}`);
      error = localizeUpdateError(err);
      status = "error";
      progress = null;
      emit();
    });

    return updater;
  }

  async function checkForUpdates({ manual = false } = {}) {
    if (!supported) {
      if (manual) {
        lastCheckedAt = now();
        error = { code: "unavailable", message: "开发模式下未启用自动更新，打包安装后即可在线检查更新。" };
        status = "idle";
        emit();
      }
      return buildState();
    }
    if (status === "downloading" || status === "downloaded" || installing) {
      return buildState();
    }
    if (checkInFlight) return checkInFlight;

    const u = ensureUpdater();
    if (!u) {
      error = { code: "unavailable", message: ZH_UPDATE_ERRORS.unavailable };
      status = "error";
      emit();
      return buildState();
    }

    u.autoDownload = mode === "installed" && prefs.autoDownload;
    status = "checking";
    error = null;
    emit();

    checkInFlight = (async () => {
      try {
        await u.checkForUpdates();
        if (status === "checking") {
          lastCheckedAt = now();
          status = "up-to-date";
          emit();
        }
      } catch (err) {
        if (status !== "error") {
          error = localizeUpdateError(err);
          status = "error";
          emit();
        }
      } finally {
        checkInFlight = null;
      }
      return buildState();
    })();

    return checkInFlight;
  }

  async function downloadUpdate() {
    if (!supported || mode !== "installed") {
      return buildState();
    }
    if (status === "downloaded" || installing) return buildState();
    if (downloadInFlight) return downloadInFlight;

    const u = ensureUpdater();
    if (!u) {
      error = { code: "unavailable", message: ZH_UPDATE_ERRORS.unavailable };
      status = "error";
      emit();
      return buildState();
    }

    status = "downloading";
    error = null;
    progress = { percent: 0, transferred: 0, total: 0, bytesPerSecond: 0 };
    emit();

    downloadInFlight = (async () => {
      try {
        await u.downloadUpdate();
      } catch (err) {
        if (status !== "error") {
          error = localizeUpdateError(err);
          status = "error";
          progress = null;
          emit();
        }
      } finally {
        downloadInFlight = null;
      }
      return buildState();
    })();

    return downloadInFlight;
  }

  async function installUpdate() {
    if (!supported || mode !== "installed" || status !== "downloaded" || installing) {
      return { ok: false, state: buildState() };
    }
    const u = ensureUpdater();
    if (!u) return { ok: false, state: buildState() };

    installing = true;
    status = "installing";
    error = null;
    emit();

    try {
      await Promise.race([
        Promise.resolve(beforeInstall()).catch((err) => {
          log(`[updater] beforeInstall warning: ${err?.message ?? err}`);
        }),
        new Promise((resolve) => setTimeout(resolve, 4_000).unref()),
      ]);
      u.quitAndInstall(true, true);
      return { ok: true, state: buildState() };
    } catch (err) {
      installing = false;
      error = localizeUpdateError(err);
      status = "error";
      emit();
      return { ok: false, state: buildState() };
    }
  }

  function setPrefs(patch = {}) {
    prefs = {
      autoCheck: typeof patch.autoCheck === "boolean" ? patch.autoCheck : prefs.autoCheck,
      autoDownload: typeof patch.autoDownload === "boolean" ? patch.autoDownload : prefs.autoDownload,
    };
    writePrefsFile(prefsFile, prefs);
    if (updater) {
      updater.autoDownload = mode === "installed" && prefs.autoDownload;
    }
    reschedule();
    emit();
    return buildState();
  }

  async function openRelease() {
    const target = releaseUrl || DEFAULT_RELEASE_URL;
    await openExternal(target);
    return { ok: true, url: target };
  }

  function clearTimers() {
    if (startTimer) { clearTimeout(startTimer); startTimer = null; }
    if (intervalTimer) { clearInterval(intervalTimer); intervalTimer = null; }
  }

  function reschedule() {
    clearTimers();
    if (disposed || !supported || !prefs.autoCheck) return;
    intervalTimer = setInterval(() => {
      void checkForUpdates({ manual: false });
    }, checkIntervalMs);
    intervalTimer.unref?.();
  }

  function start() {
    if (disposed || !supported || !prefs.autoCheck) return;
    clearTimers();
    startTimer = setTimeout(() => {
      startTimer = null;
      void checkForUpdates({ manual: false });
      reschedule();
    }, firstCheckDelayMs);
    startTimer.unref?.();
  }

  function dispose() {
    disposed = true;
    clearTimers();
  }

  return {
    state: buildState,
    checkForUpdates,
    downloadUpdate,
    installUpdate,
    setPrefs,
    openRelease,
    start,
    dispose,
  };
}
