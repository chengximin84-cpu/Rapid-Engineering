import { launchRecord } from "./launch-record-main.mjs";
import {
  app,
  BrowserWindow,
  Tray,
  WebContentsView,
  clipboard,
  desktopCapturer,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  Notification,
  powerMonitor,
  powerSaveBlocker,
  safeStorage,
  screen,
  session,
  shell,
  systemPreferences,
  utilityProcess,
  nativeTheme,
} from "electron";
import { createBrowserPanes, fromAppWindow } from "./browser-pane-main.mjs";
import { createRequire } from "node:module";
import { randomBytes, randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildErrorPage, desktopViewerErrorPage } from "./error-pages.mjs";
import { createRegistryRecovery } from "./registry-recovery.mjs";
import { startCua, stopCua, registerCuaIpc, setCuaStateListener, grantLocalComputer } from "./cua.mjs";
import { createAndroidDeviceController } from "./android-device.mjs";
import { finishSpeech, speechBusy, startSpeech, stopSpeech } from "./speech.mjs";
import { installTalk, isTalkPanel } from "./talk-main.mjs";
import { openBlankTerminal } from "./terminal-launch.mjs";
import { disableWaylandColorManager, linuxDisablesGpu, SOFTWARE_RENDERING_ARG } from "./linux-gpu.mjs";
import { contextMenuTemplate, createMediaDownloads } from "./context-menu.mjs";
import { installAlwaysOnHome } from "./always-on-home.mjs";
import {
  appendDesktopCrashRecord,
  buildDiagnosticsReport,
  diagnosticsFileName,
  formatDesktopCrashRecord,
  installDesktopCrashListeners,
  readSafeLogTail,
} from "./diagnostics.mjs";
import { migrateWorkspaceConfigFile, workspaceCredentialEnv } from "./workspace-credentials.mjs";
import { evictStartupCacheOnce } from "./startup-cache-eviction.mjs";
import { analyticsSilenced, desktopLaunchAnalytics } from "./launch-analytics.mjs";
import { installDesktopActive } from "./desktop-active.mjs";
import { activateExistingWindow } from "./single-instance.mjs";
import {
  bootFailureMessage,
  bootTimeoutFor,
  listeningSignal,
  pollServerIdentity,
  restoreWaitRanOut,
  SERVER_BOOT_TIMEOUT_MS,
  SERVER_LISTENING_GRACE_MS,
} from "./server-boot-probe.mjs";
import { createServerSupervisor } from "./server-supervisor.mjs";
import { serverChildLaunch } from "./server-child-launch.mjs";
import { postDesktopMutationToken } from "./desktop-mutation-token.mjs";
import { packageUrlFromCommandLine, packageUrlFromDeepLink } from "./package-link.mjs";
import { chatLinkFrom, chatLinkFromCommandLine } from "./chat-link.mjs";
import { installDesktopNotifications } from "./desktop-notifications.mjs";
import { windowBackground, windowChromeOptions } from "./window-chrome.mjs";
import { createAllWindowsClosedQuit } from "./window-all-closed.mjs";
import { createStartupScreen } from "./startup-screen.mjs";
import { createSystemTray } from "./system-tray.mjs";
import {
  collisionFreeDownloadPath,
  defaultSaveName,
  openFolder,
  openHtmlCopy,
  openLogsFolder,
  revealDownloadWhenDone,
  revealInFolder,
  withSavableFile,
} from "./save-file.mjs";
import { installFolderPickers } from "./folder-pickers.mjs";
import { desktopViewerPermissionAllowed } from "./desktop-viewer-permissions.mjs";
import { appPermissionHandlers, externalLinkUrl } from "./app-permissions.mjs";
import { appFrameNavigationAllowed } from "./app-frame-guard.mjs";
import { writeClipboardText } from "./clipboard-write.mjs";
import { createSecureCredentialState } from "./secure-credential-state.mjs";
import { isKnownSkin, skinChrome } from "./skin-overlay.cjs";
import { createLcedaWindowController } from "./lceda-window.mjs";
import { createAppUpdaterController } from "./app-updater.mjs";
import { installCredentialStoreIpc, readSecureCredentials } from "./secure-credentials.mjs";
import capabilitiesModule from "./capabilities.cjs";
import { extensionIds } from "./extension-grants.mjs";
import { installExtensionLogin } from "./extension-login-host.mjs";
import { createAppWindowSizes, installLocalAppWindows, isLocalAppWindow } from "./local-app-windows.mjs";
import { createDesktopAppInstaller, installAppInstall } from "./app-install/ipc.mjs";
import { createAppLaunches } from "./app-launches.mjs";
import localOriginModule from "./local-origin.cjs";
import { buildApplicationMenu } from "./menu.mjs";
import { createSettingsFile, localPageShown } from "./settings-file.mjs";
import { acquireDataDirLease } from "./data-dir-lease.mjs";
import { unreadBadgeIcon } from "./color-dot.mjs";
import { createDesktopText, DESKTOP_PORTS, jsonFile, registerDesktopPrefs, relabelDesktop } from "./desktop-prefs.mjs";
import { createOpenAtLogin, HIDDEN_ARG, installOpenAtLogin } from "./open-at-login.mjs";
import { askForMicrophone, openPrivacySettings } from "./privacy-settings.mjs";
import { createWindowStateFile } from "./window-state-file.mjs";
import { createSystemProxyCache } from "./system-proxy.mjs";
import { createBootHeadStart } from "./boot-head-start.mjs";
import { boatSignInEnv, createBoatSignInStore } from "./boat-sign-in-store.mjs";
import { installServerSessions, reportOwnListeners } from "./server-session.mjs";
import { createKeepAwakeBlocker } from "./keep-awake.mjs";
import { createRoutineWakeHold, rememberRoutineWake, routineWakeSettings } from "./routine-wake.mjs";
import { CREDENTIAL_PATCH, credentialSaveError } from "./credential-patch.mjs";

const { desktopCapabilities, nativeDesktopActions } = capabilitiesModule;
const nativeActions = nativeDesktopActions(process.platform);
const require = createRequire(import.meta.url);
const { createDisplayMediaGuard, invokeDisplayMediaCallback, selectCaptureSource } = require("./screen-preview.cjs");
const { STAGE_PREFIX: APPIMAGE_CUA_STAGE_PREFIX } = require("./cua-linux-bundle.cjs");
const { desktopViewerUrl, sameDesktopViewerOrigin } = require("./desktop-viewer.cjs");
const { createDesktopWorkspaceManager } = require("./desktop-workspace.cjs");
const { createTrustedApprovalModeCoordinator } = require("./approval-trusted-mode.cjs");
const { DESKTOP_MUTATION_HEADER, desktopServerHeaders } = require("./desktop-server-auth.cjs");
const { MIN_BOUNDS, normalizeUnreadCount, resolveWindowState } = require("./window-state.cjs");

const { isLocalSender: senderIsLocal, localOnly, localOnlySync, setLocalOrigin } = localOriginModule;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// vite binds IPv4; a bare "localhost" can resolve to ::1.
const DEV_URL = process.env.ELECTRON_START_URL ?? "http://127.0.0.1:5199";
let SERVER_PORT = 8799;
const APP_ICON = path.join(__dirname, "resources/app-icon.png");

let startupScreen = null;
let desktopTray = null;
let linuxTray = null;
let desktopViewerWindow = null;
let desktopViewerOwner = null;
let desktopViewerContextId = null;
let desktopWorkspaceManager = null;
let desktopWorkspaceOwner = null;
let mainWindow = null;
let desktopPrefs = null;
let windowFrameMade = null;
let hiddenStart = false;
let unreadCount = 0;
let unreadOverlayIcon;
let serverProc = null;
let serverReady = !app.isPackaged;
let serverStartConflictOnly = false;
let secureCredentials = {};
let secureCredentialState = null;
let desktopDataDirLease = null;
let runningDataDir = null;
let desktopShutdownStarted = false;
let appUpdater = null;

function ensureAppUpdater() {
  if (appUpdater) return appUpdater;
  appUpdater = createAppUpdaterController({
    currentVersion: app.getVersion(),
    packaged: app.isPackaged,
    platform: process.platform,
    execPath: process.execPath,
    prefsFile: path.join(app.getPath("userData"), "app-update-prefs.json"),
    beforeInstall: async () => {
      desktopShutdownStarted = true;
      talk.close();
      browserPanes.closeAll();
      startupScreen?.dispose();
      routineWake.stop();
      alwaysOnHome.stop();
      if (nativeActions.appleSpeech || nativeActions.windowsSpeech) stopSpeech();
      await Promise.all([
        Promise.race([lcedaWindow.dispose().catch(() => {}), new Promise((r) => setTimeout(r, 2_000).unref())]),
        Promise.race([stopCua().catch(() => {}), new Promise((r) => setTimeout(r, 2_000).unref())]),
        serverSupervisor.shutdown().catch(() => {}),
      ]);
      cuaCleanedUp = true;
    },
    openExternal: (url) => shell.openExternal(url),
    onState: (next) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send("app-update:state-changed", next);
      }
    },
    log: (line) => slog(line),
  });
  return appUpdater;
}
let appPermissions = null;
let openWindowForLink = null;
let logStream = null;

const serverUnavailableWindows = new WeakSet();
const utilityServerExits = new WeakMap();
const UTILITY_SERVER_STOP_TIMEOUT_MS = 9_500;
const LOG_DIR = app.getPath("logs");
const DESKTOP_CRASH_LOG = path.join(LOG_DIR, "desktop-crashes.log");
const DESKTOP_CRASH_LOG_MAX_BYTES = 512 * 1024;
const CREDENTIALS_FILE = path.join(app.getPath("userData"), "credentials.bin");

let pendingPackageInstallUrl = packageUrlFromCommandLine(process.argv);
let pendingChatLink = chatLinkFromCommandLine(process.argv);
const appLaunches = createAppLaunches();
appLaunches.fromArgs(process.argv);

function appWindows() {
  return BrowserWindow.getAllWindows().filter((win) => !isTalkPanel(win) && !isLocalAppWindow(win));
}

function desktopDataDir() {
  // An empty OMB_DATA_DIR falls back here too; server/config.ts would not, so the child gets this path.
  return process.env.OMB_DATA_DIR || path.join(app.getPath("home"), ".openmausbot");
}

function rendererOrigin() {
  return new URL(app.isPackaged ? `http://127.0.0.1:${SERVER_PORT}` : DEV_URL).origin;
}

function rendererArguments() {
  return [
    `--omb-local-origin=${rendererOrigin()}`,
    `--omb-app-version=${app.getVersion()}`,
    ...(linuxSoftwareRendering ? [SOFTWARE_RENDERING_ARG] : []),
  ];
}

function slog(line) {
  try {
    if (!logStream) {
      fs.mkdirSync(LOG_DIR, { recursive: true });
      logStream = fs.createWriteStream(path.join(LOG_DIR, "server.log"), { flags: "a" });
    }
    logStream.write(`[${new Date().toISOString()}] ${line}\n`);
  } catch {
  }
}

const nativeText = createDesktopText(app);
const nativeT = nativeText.t;

// GNOME groups the window with its desktop entry only when both identities match; set before ready.
const linuxSoftwareRendering = process.platform === "linux" && (linuxDisablesGpu() || app.commandLine.hasSwitch("disable-gpu"));
if (linuxSoftwareRendering) app.disableHardwareAcceleration();
if (process.platform === "linux") {
  app.setDesktopName("com.openmausbot.app.desktop");
  disableWaylandColorManager(app.commandLine);
}

if (!app.requestSingleInstanceLock()) {
  console.log("[desktop] 极速工程 is already running — focusing that window");
  process.exit(0);
}

const browserPanes = createBrowserPanes({
  createView: (options) => new WebContentsView(options),
  createPopup: (options) => new BrowserWindow(options),
  createParking: () =>
    new BrowserWindow({
      show: false,
      width: 1280,
      height: 800,
      skipTaskbar: true,
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
    }),
  keepsRunning: () => process.platform === "darwin" || hiddenStart || alwaysOnHome.on(),
  quitting: () => desktopShutdownStarted,
  fromPartition: (name) => session.fromPartition(name),
  owner: () => (mainWindow && !mainWindow.isDestroyed() ? mainWindow : null),
  chromeVersion: process.versions.chrome,
  log: (line) => slog(line),
});

function lcedaPanelToScreenRect(win, panelBounds) {
  const content = win.getContentBounds();
  const dipRect = {
    x: Math.round(content.x + panelBounds.x),
    y: Math.round(content.y + panelBounds.y),
    width: Math.max(120, Math.round(panelBounds.width)),
    height: Math.max(120, Math.round(panelBounds.height)),
  };
  return typeof screen.dipToScreenRect === "function" ? screen.dipToScreenRect(win, dipRect) : dipRect;
}

function lcedaBinConfigFile() {
  return path.join(app.getPath("userData"), "lceda-bin.json");
}

function readSavedLcedaBin() {
  try {
    const raw = fs.readFileSync(lcedaBinConfigFile(), "utf8");
    const parsed = JSON.parse(raw);
    if (typeof parsed?.bin === "string" && parsed.bin.trim() && fs.existsSync(parsed.bin.trim())) {
      return parsed.bin.trim();
    }
  } catch {}
  return null;
}

function writeSavedLcedaBin(binPath) {
  try {
    const file = lcedaBinConfigFile();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ bin: binPath || null }, null, 2), "utf8");
  } catch (err) {
    slog(`lceda-bin save failed: ${err?.message ?? err}`);
  }
}

const lcedaBundledHelperPath = app.isPackaged
  ? path.join(process.resourcesPath, "lceda-win32-helper.exe")
  : path.join(__dirname, "..", "dist-native", "lceda-helper", "lceda-win32-helper.exe");

const lcedaWindow = createLcedaWindowController({
  ownerWindow: () => (mainWindow && !mainWindow.isDestroyed() ? mainWindow : null),
  toScreenRect: lcedaPanelToScreenRect,
  bundledExePath: lcedaBundledHelperPath,
  onState: (next) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send("lceda-window:state-changed", next);
    }
  },
});

const windowStateFile = createWindowStateFile({
  file: () => path.join(app.getPath("userData"), "window-state.json"),
  log: (message) => slog(message),
});

function mainWindowTitle() {
  return "极速工程";
}

function applyUnreadBadge(win = mainWindow) {
  const count = normalizeUnreadCount(unreadCount);
  if (process.platform === "win32") {
    if (!win || win.isDestroyed()) return;
    if (unreadOverlayIcon === undefined) unreadOverlayIcon = unreadBadgeIcon(nativeImage);
    win.setOverlayIcon(
      count > 0 ? unreadOverlayIcon : null,
      count > 0 ? nativeT(count === 1 ? "native.badge.one" : "native.badge.many", { count }) : nativeT("native.badge.none"),
    );
    return;
  }
  if (process.platform === "darwin" || process.platform === "linux") app.setBadgeCount(count);
}

function sendToPage(win, channel, value) {
  if (!win || win.isDestroyed() || win.webContents.isLoadingMainFrame()) return false;
  let shown = null;
  try { shown = new URL(win.webContents.getURL()).origin; } catch {}
  if (shown !== rendererOrigin()) return false;
  win.webContents.send(channel, value);
  return true;
}

function deliverPackageInstall(win = mainWindow) {
  if (pendingPackageInstallUrl && sendToPage(win, "package:install", pendingPackageInstallUrl)) pendingPackageInstallUrl = null;
}

function deliverChatLink(win = mainWindow) {
  if (pendingChatLink && sendToPage(win, "chat:open", pendingChatLink)) pendingChatLink = null;
}

function revealForLink() {
  if (desktopTray?.show()) return;
  const appWindow = !startupScreen && mainWindow && !mainWindow.isDestroyed() ? [mainWindow] : appWindows();
  if (activateExistingWindow(appWindow)) return;
  openWindowForLink?.();
}

function queuePackageInstall(rawLink) {
  const packageUrl = packageUrlFromDeepLink(rawLink);
  if (!packageUrl) return false;
  pendingPackageInstallUrl = packageUrl;
  revealForLink();
  deliverPackageInstall();
  return true;
}

function queueChatLink(rawLink) {
  const link = chatLinkFrom(rawLink);
  if (!link) return false;
  pendingChatLink = link;
  revealForLink();
  deliverChatLink();
  return true;
}

app.on("open-url", (event, url) => {
  if (!queuePackageInstall(url) && !appLaunches.fromUrl(url) && !queueChatLink(url)) return;
  event.preventDefault();
});

app.on("second-instance", (_event, commandLine) => {
  if (appLaunches.fromArgs(commandLine)) return;
  if (commandLine.includes(HIDDEN_ARG)) return;
  const packageUrl = packageUrlFromCommandLine(commandLine);
  if (packageUrl) pendingPackageInstallUrl = packageUrl;
  const chatLink = chatLinkFromCommandLine(commandLine);
  if (chatLink) pendingChatLink = chatLink;
  revealForLink();
  deliverPackageInstall();
  deliverChatLink();
});

const systemProxy = createSystemProxyCache();
const bootHeadStart = createBootHeadStart({
  credentials: () => launchRecord.span("keychain", () => loadSecureCredentials()),
  proxy: () => systemProxy.refresh(),
});
launchRecord.mark("mainImported");

const trustedApprovalMode = createTrustedApprovalModeCoordinator({ randomId: randomUUID, t: (...args) => nativeT(...args) });
const desktopMutationToken = randomBytes(32).toString("base64url");
const desktopLaunchId = randomUUID();
const companionMutationToken = randomBytes(32).toString("base64url");
launchRecord.setLaunchId(desktopLaunchId);

const keepAwakeBlocker = createKeepAwakeBlocker({ electronBlocker: powerSaveBlocker, log: slog });

const routineWake = createRoutineWakeHold({
  fetchStatus: () => (serverReady && !desktopShutdownStarted
    ? fetch(`http://127.0.0.1:${SERVER_PORT}/api/routines/wake`, { signal: AbortSignal.timeout(5_000), redirect: "error", credentials: "omit" })
      .then((response) => (response.ok ? response.json() : null))
    : Promise.resolve(null)),
  isOnBattery: () => {
    try { return powerMonitor.isOnBatteryPower(); } catch { return false; }
  },
  blocker: keepAwakeBlocker,
  settings: () => routineWakeSettings(app.getPath("userData")),
  log: (line) => slog(line),
});

const readLocalConfig = () => jsonFile(path.join(desktopDataDir(), "config.json")).read();
const launchAnalytics = desktopLaunchAnalytics({ app, session, prefs: nativeText.prefs, readConfig: readLocalConfig });
installDesktopActive({ app, session, prefs: nativeText.prefs, windows: appWindows, readConfig: readLocalConfig });
installDesktopCrashListeners({
  appTarget: app,
  processTarget: process,
  record: (event) => {
    appendDesktopCrashRecord(DESKTOP_CRASH_LOG, DESKTOP_CRASH_LOG_MAX_BYTES, formatDesktopCrashRecord(event));
    launchAnalytics.crashed(event);
  },
  isShuttingDown: () => desktopShutdownStarted,
  mainWebContents: () => mainWindow?.webContents ?? null,
});

let credentialStoreUnavailable = false;

async function loadSecureCredentials() {
  const result = await readSecureCredentials({
    exists: () => fs.existsSync(CREDENTIALS_FILE),
    isAvailable: () => safeStorage.isAsyncEncryptionAvailable(),
    readFile: () => fs.readFileSync(CREDENTIALS_FILE),
    decrypt: (buffer) => safeStorage.decryptStringAsync(buffer),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  });
  credentialStoreUnavailable = result.status === "unavailable";
  if (credentialStoreUnavailable) {
    slog(`credential store unreadable after retries (${result.error}); saved keys are not loaded this launch`);
  }
  return result.credentials;
}

async function saveSecureCredentials(credentials) {
  if (credentialStoreUnavailable) {
    throw new Error("The operating-system credential store could not be read this launch");
  }
  if (!(await safeStorage.isAsyncEncryptionAvailable())) {
    throw new Error("The operating-system credential store is unavailable");
  }
  fs.mkdirSync(path.dirname(CREDENTIALS_FILE), { recursive: true });
  const encrypted = await safeStorage.encryptStringAsync(JSON.stringify(credentials));
  const temporary = `${CREDENTIALS_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, encrypted, { mode: 0o600 });
  fs.renameSync(temporary, CREDENTIALS_FILE);
}

export async function updateSecureCredentialDocument(derive, afterPersist) {
  if (!secureCredentialState) throw new Error("Secure credentials are not ready");
  try {
    return await secureCredentialState.update(derive, afterPersist);
  } finally {
    secureCredentials = secureCredentialState.read();
  }
}

async function secureWorkspaceConfig() {
  secureCredentials = await migrateWorkspaceConfigFile({
    configPath: path.join(desktopDataDir(), "config.json"),
    credentials: secureCredentials,
    save: saveSecureCredentials,
    log: slog,
  });
}

async function stopUtilityServer(proc, timeoutMs = UTILITY_SERVER_STOP_TIMEOUT_MS) {
  if (!proc) return true;
  const exited = utilityServerExits.get(proc);
  if (!exited) return false;
  try { proc.kill(); } catch {}
  let timer;
  return Promise.race([
    exited.then(() => true),
    new Promise((resolve) => {
      timer = setTimeout(() => resolve(false), timeoutMs);
      timer.unref?.();
    }),
  ]).finally(() => clearTimeout(timer));
}

const serverSupervisor = createServerSupervisor({
  restart: () => startServerOn(SERVER_PORT),
  stop: stopUtilityServer,
  keepTrying: () => alwaysOnHome.on(),
  onReady(proc) {
    serverProc = proc;
    serverReady = true;
    serverStartConflictOnly = false;
    slog(`server ready pid=${proc.pid} port=${SERVER_PORT}`);
    launchRecord.serverReady();
    void systemProxy.refresh();
    reportOwnListeners(proc);
    routineWake.start();
    for (const win of appWindows()) {
      if (!serverUnavailableWindows.has(win)) continue;
      void win.loadURL(`http://127.0.0.1:${SERVER_PORT}`).then(() => {
        serverUnavailableWindows.delete(win);
      }).catch((error) => {
        slog(`recovered server window failed to load: ${error?.message ?? error}`);
      });
    }
  },
  onUnavailable() {
    serverReady = false;
    serverProc = null;
    routineWake.stop();
  },
  onExhausted() {
    slog("server recovery paused after repeated failures; quit and reopen to retry");
    dialog.showErrorBox(
      nativeT("native.dialog.serverStopped.title"),
      nativeT("native.dialog.serverStopped.body", { log: path.join(LOG_DIR, "server.log") }),
    );
  },
  log: slog,
});

function syncDesktopMutationToken(proc) {
  postDesktopMutationToken(proc, desktopMutationToken, companionMutationToken, slog);
}

const boatSignInStore = createBoatSignInStore({
  packaged: app.isPackaged,
  read: () => secureCredentialState?.read() ?? secureCredentials,
  update: (derive) => updateSecureCredentialDocument(derive),
  log: slog,
});

async function startServerOn(port, dataDir = runningDataDir ?? desktopDataDir()) {
  if (desktopShutdownStarted) return { proc: null, abort: true };
  const { entry, compileCacheDir } = serverChildLaunch({
    resourcesPath: process.resourcesPath,
    userData: app.getPath("userData"),
  });
  const childEnv = {
    ...process.env,
    ...systemProxy.latest(),
    ...desktopDataDirLease.utilityServerLeaseEnvironment(),
    OMB_DATA_DIR: dataDir,
    OMB_DESKTOP_PARENT: "1",
    OMB_EXTENSION_IDS: extensionIds(process.env, app.isPackaged),
    OMB_DESKTOP_LAUNCH_ID: desktopLaunchId,
    ...(nativeText.prefs.analytics() === false ? { OMB_USAGE_DATA_OPTED_OUT: "1" } : {}),
    ...(readSavedLcedaBin() ? { LCEDA_BIN: readSavedLcedaBin() } : {}),
    OMB_STATIC_DIR: path.join(process.resourcesPath, "ui"),
    OMB_RESOURCES_PATH: process.resourcesPath,
    OMB_SKILLS_DIR: path.join(process.resourcesPath, "skills"),
    OMB_PORT: String(port),
    OMB_APP_VERSION: app.getVersion(),
    OMB_USER_DATA: app.getPath("userData"),
    OMB_HOST_LOCALE: app.isReady() ? app.getSystemLocale() : "",
    OMB_CREDENTIAL_STORE: credentialStoreUnavailable ? "unavailable" : "ok",
    ...workspaceCredentialEnv(secureCredentials),
    ...boatSignInEnv(secureCredentials, app.isPackaged),
  };
  registryRecovery.childEnv(childEnv, dataDir);
  delete childEnv.OMB_BROWSER_CONNECTION;
  if (app.isPackaged) delete childEnv.OMB_TEST_COOKIE_KEY;
  delete childEnv.OMB_SERVER_COMPILE_CACHE;
  if (compileCacheDir) childEnv.OMB_SERVER_COMPILE_CACHE = compileCacheDir;
  slog(`fork ${entry} port=${port}`);
  launchRecord.mark("serverForked");
  const proc = utilityProcess.fork(entry, [], {
    env: childEnv,
    stdio: ["ignore", "pipe", "pipe"],
  });
  registryRecovery.forked(dataDir);
  let resolveServerExit;
  utilityServerExits.set(proc, new Promise((resolve) => {
    resolveServerExit = resolve;
  }));
  const listening = listeningSignal();
  proc.stdout?.on("data", (d) => {
    listening.hear(String(d));
    if (listening.heard()) launchRecord.mark("serverListening");
    slog(`[out] ${String(d).trimEnd()}`);
  });
  proc.stderr?.on("data", (d) => slog(`[err] ${String(d).trimEnd()}`));
  proc.on("message", (message) => {
    if (!serverSupervisor.isCurrent(proc)) return;
    try {
      if (browserPanes.receive(proc, message) || trustedApprovalMode.receive(proc, message)) return;
      if (extensionLogin.receive(message)) return;
      if (boatSignInStore.receive(proc, message)) return;
    } catch (error) {
      slog(`desktop private sync rejected: ${error?.message ?? error}`);
    }
  });
  proc.once("spawn", () => {
    slog(`spawned pid=${proc.pid}`);
    launchAnalytics.stage("server_spawned");
    launchRecord.mark("serverSpawned");
    if (!serverSupervisor.isCurrent(proc)) return;
    syncDesktopMutationToken(proc);
    grantLocalComputer(proc, (child) => serverSupervisor.isCurrent(child));
    browserPanes.attach(proc);
  });
  let exited = false;
  proc.once("exit", (code) => {
    exited = true;
    registryRecovery.exited(dataDir, code);
    trustedApprovalMode.rejectProcess(proc);
    resolveServerExit();
    slog(`exited code=${code}`);
  });
  serverSupervisor.watch(proc);
  const bootTimeoutMs = bootTimeoutFor(dataDir);
  if (bootTimeoutMs > SERVER_BOOT_TIMEOUT_MS) startupScreen?.status(nativeT("native.splash.restoringBackup"));
  const identity = await pollServerIdentity({
    port,
    pid: () => proc.pid,
    bootTimeoutMs,
    isExited: () => exited || desktopShutdownStarted,
    isListening: listening.heard,
    listened: listening.announced,
    listeningGraceMs: SERVER_LISTENING_GRACE_MS,
  });
  if (identity.outcome === "ready" && serverSupervisor.isCurrent(proc)) {
    syncDesktopMutationToken(proc);
    grantLocalComputer(proc, (child) => serverSupervisor.isCurrent(child));
    return { proc };
  }
  slog(bootFailureMessage(port, identity));
  const stopped = await stopUtilityServer(proc);
  if (!stopped) {
    slog(`child on port ${port} did not exit after termination; refusing to start a sibling server`);
  }
  if (stopped && registryRecovery.stopFor(dataDir)?.needsPerson) return { proc: null, reason: "registry-stop", abort: true };
  launchAnalytics.serverFailed(stopped ? identity.outcome : "stuck-child");
  return {
    proc: null,
    reason: stopped ? identity.outcome : "stuck-child",
    abort: !stopped || restoreWaitRanOut(identity, bootTimeoutMs),
  };
}

async function startServerPackaged() {
  let everyPortForeignOwned = true;
  await bootHeadStart.take("proxy");
  for (let attempt = 0; attempt < 2; attempt++) {
    for (const port of DESKTOP_PORTS) {
      if (desktopShutdownStarted) return false;
      const started = await startServerOn(port);
      if (started.proc) {
        SERVER_PORT = port;
        if (serverSupervisor.ready(started.proc)) {
          launchAnalytics.stage("server_ready");
          return true;
        }
      }
      if (started.abort) return false;
      if (started.reason !== "foreign-owner") everyPortForeignOwned = false;
    }
    await new Promise((r) => setTimeout(r, 2500));
  }
  serverStartConflictOnly = everyPortForeignOwned;
  return false;
}

const loginItem = createOpenAtLogin({
  app,
  file: path.join(app.getPath("userData"), "open-at-login.json"),
  home: os.homedir(),
});
installOpenAtLogin({ ipcMain, guard: localOnly, loginItem, changed: refreshApplicationMenu });

const alwaysOnHome = installAlwaysOnHome({
  ipcMain,
  guard: localOnly,
  loginItem,
  changed: refreshApplicationMenu,
  file: path.join(app.getPath("userData"), "always-on-home.json"),
  blocker: keepAwakeBlocker,
  isOnBattery: () => powerMonitor.isOnBatteryPower(),
  updates: () => "none",
  lending: () => false,
  log: slog,
});

const bootErrorPage = () => buildErrorPage({ allPortsOccupied: serverStartConflictOnly, logDir: LOG_DIR, keepTrying: alwaysOnHome.on() }, nativeText);
const registryRecovery = createRegistryRecovery({
  text: nativeText,
  logDir: LOG_DIR,
  log: slog,
  fallbackPage: bootErrorPage,
  serverDown: () => !serverReady && !serverProc,
  restart: startServerPackaged,
  quit: () => app.quit(),
});

let cuaReady = Promise.resolve({ mode: "unavailable", reason: "not-started" });
const androidDevice = createAndroidDeviceController({ resourcesPath: process.resourcesPath });
const displayMediaGuard = createDisplayMediaGuard();
let displayMediaRequestCount = 0;

function respondToDisplayMediaRequest(callback, response) {
  const error = invokeDisplayMediaCallback(callback, response);
  if (error && response.video) {
    console.error("[screen-preview] failed to deliver selected source:", error);
  }
}

async function gatherDiagnostics() {
  const serverStatus = await fetch(`http://127.0.0.1:${SERVER_PORT}/api/config`, {
    signal: AbortSignal.timeout(3_000),
  })
    .then((res) => (res.ok ? res.json() : null))
    .catch(() => null);
  const performance = await fetch(`http://127.0.0.1:${SERVER_PORT}/api/diagnostics/performance`, { signal: AbortSignal.timeout(3_000) })
    .then((res) => (res.ok ? res.json() : null))
    .then((body) => (typeof body?.text === "string" ? body.text : ""))
    .catch(() => "");
  const log = readSafeLogTail(path.join(LOG_DIR, "server.log"));
  const desktopLog = readSafeLogTail(DESKTOP_CRASH_LOG);
  return buildDiagnosticsReport({
    appInfo: {
      version: app.getVersion(),
      platform: process.platform,
      arch: process.arch,
      electron: process.versions.electron,
      node: process.versions.node,
      packaged: app.isPackaged,
      uptimeSeconds: Math.round(process.uptime()),
    },
    configSummary: serverStatus ?? {},
    performance,
    desktopLogTail: desktopLog?.tail ?? "",
    logTail: log?.tail ?? "",
  });
}

function notifyDesktopViewer(open) {
  if (!desktopViewerOwner?.isDestroyed()) {
    desktopViewerOwner.send("desktop-viewer:state", {
      open,
      contextId: desktopViewerContextId,
    });
  }
}

function openDesktopViewer(owner, rawUrl, rawTitle, contextId) {
  if (!owner || owner.isDestroyed()) throw new Error("The 极速工程 window is unavailable");
  const url = desktopViewerUrl(rawUrl);
  const titleCandidate = Object.prototype.toString.call(rawTitle) === "[object String]" ? rawTitle.trim() : "";
  const title = titleCandidate ? titleCandidate.slice(0, 80) : nativeT("native.viewer.fallbackTitle");
  const nextContextId = Object.prototype.toString.call(contextId) === "[object String]" ? contextId.slice(0, 120) : null;

  if (desktopViewerWindow && !desktopViewerWindow.isDestroyed()) {
    const previous = desktopViewerWindow;
    const previousOwner = desktopViewerOwner;
    const previousContextId = desktopViewerContextId;
    desktopViewerWindow = null;
    previous.close();
    if (previousContextId !== nextContextId && previousOwner && !previousOwner.isDestroyed()) {
      previousOwner.send("desktop-viewer:state", { open: false, contextId: previousContextId });
    }
  }
  desktopViewerOwner = owner.webContents;
  desktopViewerContextId = nextContextId;

  const viewer = new BrowserWindow({
    width: 1220,
    height: 820,
    minWidth: 760,
    minHeight: 520,
    parent: owner,
    modal: false,
    show: false,
    title,
    icon: APP_ICON,
    backgroundColor: windowBackground(nativeTheme.shouldUseDarkColors),
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      partition: "openmausbot-desktop-viewer",
    },
  });
  desktopViewerWindow = viewer;
  const viewerOrigin = url.origin;

  viewer.webContents.session.setPermissionCheckHandler((_webContents, permission, requestingOrigin) =>
    desktopViewerPermissionAllowed(permission, requestingOrigin, viewerOrigin),
  );
  viewer.webContents.session.setPermissionRequestHandler((webContents, permission, callback, details) =>
    callback(desktopViewerPermissionAllowed(permission, details?.requestingUrl || webContents.getURL(), viewerOrigin)),
  );

  viewer.once("ready-to-show", () => {
    if (viewer.isDestroyed()) return;
    viewer.show();
    viewer.focus();
    viewer.webContents.focus();
  });
  viewer.on("closed", () => {
    if (desktopViewerWindow !== viewer) return;
    desktopViewerWindow = null;
    notifyDesktopViewer(false);
    desktopViewerOwner = null;
    desktopViewerContextId = null;
  });
  viewer.on("page-title-updated", (event) => {
    event.preventDefault();
    viewer.setTitle(title);
  });
  viewer.webContents.setWindowOpenHandler(({ url: target }) => {
    try {
      const external = desktopViewerUrl(target);
      void shell.openExternal(external.toString());
    } catch {}
    return { action: "deny" };
  });
  viewer.webContents.on("will-navigate", (event, target) => {
    if (sameDesktopViewerOrigin(target, viewerOrigin)) return;
    event.preventDefault();
    try { void shell.openExternal(desktopViewerUrl(target).toString()); } catch {}
  });
  viewer.webContents.on("did-fail-load", (_event, code, description, failedUrl, isMainFrame) => {
    if (!isMainFrame || code === -3 || viewer.isDestroyed() || failedUrl.startsWith("data:")) return;
    void viewer.loadURL(desktopViewerErrorPage(description || nativeT("native.viewer.noResponse"), url.toString(), nativeText));
  });

  notifyDesktopViewer(true);
  void viewer.loadURL(url.toString()).catch((error) => {
    if (viewer.isDestroyed()) return;
    void viewer.loadURL(desktopViewerErrorPage(error?.message ?? nativeT("native.viewer.noResponse"), url.toString(), nativeText));
  });
  return true;
}

function ensureDesktopWorkspace(owner) {
  if (!owner || owner.isDestroyed()) throw new Error("The 极速工程 window is unavailable");
  if (desktopWorkspaceManager) {
    if (desktopWorkspaceOwner !== owner) {
      throw new Error("The two-desktop view belongs to another app window");
    }
    return desktopWorkspaceManager;
  }

  desktopWorkspaceOwner = owner;
  const manager = createDesktopWorkspaceManager({
    owner,
    createView: (options) => new WebContentsView(options),
    partitionPrefix: `openmausbot-desktop-workspace-${randomUUID()}`,
    notify: (state) => {
      if (!owner.isDestroyed() && !owner.webContents.isDestroyed()) {
        owner.webContents.send("desktop-workspace:state", state);
      }
    },
  });
  desktopWorkspaceManager = manager;

  owner.webContents.on("did-start-navigation", (_event, _url, isInPlace, isMainFrame) => {
    if (isMainFrame && !isInPlace) manager.closeAll();
  });
  owner.webContents.on("render-process-gone", () => manager.closeAll());
  owner.once("closed", () => {
    manager.closeAll();
    if (desktopWorkspaceManager === manager) {
      desktopWorkspaceManager = null;
      desktopWorkspaceOwner = null;
    }
  });
  return manager;
}

function desktopWorkspaceForEvent(event, create = false) {
  const owner = mainWindow;
  if (!owner || owner.isDestroyed() || event.sender !== owner.webContents) {
    throw new Error("The two-desktop view is available only to the main app window");
  }
  if (desktopWorkspaceManager && desktopWorkspaceOwner !== owner) {
    throw new Error("The two-desktop view belongs to another app window");
  }
  return create ? ensureDesktopWorkspace(owner) : desktopWorkspaceManager;
}

const localServerRequest = (route, init = {}) =>
  (serverProc && serverReady
    ? fetch(`http://127.0.0.1:${SERVER_PORT}${route}`, {
      ...init,
      redirect: "error",
      credentials: "omit",
      headers: { ...init.headers, [DESKTOP_MUTATION_HEADER]: desktopMutationToken },
    })
    : Promise.reject(new Error("not running")));

launchRecord.deliverWith((part) =>
  localServerRequest("/api/diagnostics/launch", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(part),
    signal: AbortSignal.timeout(5_000),
  }).then((res) => res.json()),
);

const settingsFile = createSettingsFile({
  here: () => localPageShown({
    remoteAccess: false,
    pageUrl: mainWindow && !mainWindow.isDestroyed() ? mainWindow.webContents.getURL() : "",
    localOrigin: rendererOrigin(),
    homePath: "/desktop-home",
  }),
  dataDir: () => runningDataDir ?? desktopDataDir(),
  request: (...args) => localServerRequest(...args),
  shell,
  dialog,
  fs,
  t: nativeT,
  log: slog,
});

function refreshApplicationMenu() {
  Menu.setApplicationMenu(
    buildApplicationMenu({
      showServerMenu: false,
      settingsFile: {
        enabled: settingsFile.available(),
        onOpen: () => void settingsFile.open(),
        onReload: () => void settingsFile.reload(),
      },
      onOpenSettings: () => {
        if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("app:open-settings");
      },
      openAtLogin: loginItem.available()
        ? { checked: loginItem.chosen(), onToggle: (on) => { loginItem.choose(on); refreshApplicationMenu(); } }
        : null,
      t: nativeT,
    }),
  );
}

function applyNativeLanguage() {
  relabelDesktop({
    menu: refreshApplicationMenu,
    trays: [desktopTray, linuxTray],
    window: mainWindow,
    title: mainWindowTitle,
    badge: applyUnreadBadge,
  });
}

function showContextMenu(win, params) {
  Menu.buildFromTemplate(
    contextMenuTemplate(params, { webContents: win.webContents, clipboard, downloads: mediaDownloads, t: nativeT }),
  ).popup({ window: win, frame: params.frame });
}

const mediaDownloads = createMediaDownloads({
  dialog,
  shell,
  t: (...args) => nativeT(...args),
  log: slog,
  openDir: () => path.join(app.getPath("temp"), "openmausbot-open-media"),
  downloadsDir: () => app.getPath("downloads"),
});

function createWindow({ deferNavigation = false } = {}) {
  const waitsForSkinSync = process.platform === "win32";
  const primary = screen.getPrimaryDisplay();
  const displays = [primary, ...screen.getAllDisplays().filter((display) => display.id !== primary.id)];
  const restored = resolveWindowState(windowStateFile.read(), displays.map((display) => display.workArea));
  const win = new BrowserWindow({
    ...restored.bounds,
    minWidth: MIN_BOUNDS.width,
    minHeight: MIN_BOUNDS.height,
    show: !waitsForSkinSync && !startupScreen,
    icon: APP_ICON,
    backgroundColor: windowBackground(nativeTheme.shouldUseDarkColors),
    autoHideMenuBar: process.platform !== "darwin",
    ...windowChromeOptions(process.platform, windowFrameMade = desktopPrefs?.windowFrame() !== false),
    webPreferences: {
      contextIsolation: true,
      preload: path.join(__dirname, "preload.cjs"),
      additionalArguments: rendererArguments(),
    },
  });
  mainWindow = win;
  hiddenStart = false;
  win.on("show", () => { desktopTray?.windowShown(win); });
  win.on("close", (event) => {
    if (process.platform === "win32" && !desktopShutdownStarted && desktopTray) {
      event.preventDefault();
      desktopTray.hide(win);
    }
  });
  win.setTitle(mainWindowTitle());
  if (startupScreen) startupScreen.attach(win, { maximized: restored.maximized });
  else if (waitsForSkinSync) {
    const skinSyncFallback = setTimeout(() => {
      if (!win.isDestroyed() && !win.isVisible()) win.show();
    }, 5_000);
    skinSyncFallback.unref?.();
    const clearSkinSyncFallback = () => clearTimeout(skinSyncFallback);
    win.once("show", clearSkinSyncFallback);
    win.once("closed", clearSkinSyncFallback);
  }
  windowStateFile.install(win);
  applyUnreadBadge(win);
  if (restored.maximized && !startupScreen) win.maximize();
  const syncLcedaOnMainMove = () => {
    if (mainWindow === win && !win.isDestroyed()) void lcedaWindow.syncMainWindow();
  };
  for (const evt of ["move", "moved", "resize", "maximize", "unmaximize", "minimize", "restore", "enter-full-screen", "leave-full-screen", "show", "hide"]) {
    win.on(evt, syncLcedaOnMainMove);
  }
  const warmupLceda = setTimeout(() => {
    if (!desktopShutdownStarted) lcedaWindow.warmup();
  }, 400);
  warmupLceda.unref?.();
  win.once("closed", () => {
    clearTimeout(warmupLceda);
    if (mainWindow === win) {
      mainWindow = null;
      browserPanes.windowClosed(win);
      lcedaWindow.setActive(false);
    }
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    try {
      void shell.openExternal(externalLinkUrl(url)).catch(() => {
        console.warn("The external web link could not be opened");
      });
    } catch {}
    return { action: "deny" };
  });

  const guardNavigation = (event, url) => {
    let origin = null;
    try { origin = new URL(url).origin; } catch {}
    if (origin && origin === rendererOrigin()) return;
    event.preventDefault();
    slog(`blocked navigation to ${origin ?? "an invalid address"}`);
  };
  win.webContents.on("will-navigate", guardNavigation);
  win.webContents.on("will-redirect", guardNavigation);
  win.webContents.on("will-frame-navigate", (details) => {
    if (details.isMainFrame) return;
    if (!appFrameNavigationAllowed(details)) return void details.preventDefault();
    let target = null;
    let page = null;
    try {
      target = new URL(details.url).origin;
      page = new URL(win.webContents.getURL()).origin;
    } catch {}
    if (!target || !page || target === page) return;
    if (target === rendererOrigin()) {
      details.preventDefault();
      slog(`blocked subframe navigation to ${details.url}`);
    }
  });
  win.webContents.on("did-fail-load", (_event, errorCode, _errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return;
    if (validatedURL.startsWith(`${rendererOrigin()}/`)) launchAnalytics.stage("page_load_failed");
  });
  win.webContents.on("did-navigate", () => {
    if (settingsFile.flipped()) refreshApplicationMenu();
  });
  win.webContents.on("did-stop-loading", () => {
    deliverPackageInstall(win);
    deliverChatLink(win);
    desktopNotifications.arrived();
  });
  win.webContents.on("context-menu", (_event, params) => {
    showContextMenu(win, params);
  });

  if (process.env.OMB_SMOKE_TEST === "1") {
    win.webContents.once("did-finish-load", async () => {
      try {
        const result = await win.webContents.executeJavaScript(`
          (async () => {
            if (!window.ogb?.getCapabilities) throw new Error("desktop preload bridge is unavailable");
            let crashPromise = null;
            if (${JSON.stringify(process.env.OMB_SMOKE_CUA === "1")}) {
              crashPromise = new Promise((resolve, reject) => {
                const timeout = setTimeout(() => {
                  unsubscribe?.();
                  reject(new Error("timed out waiting for CUA crash invalidation"));
                }, 10000);
                const unsubscribe = window.ogb.onCapabilitiesChanged((next) => {
                  if (next.localComputer.reasonCode !== "daemon-exited") return;
                  clearTimeout(timeout);
                  unsubscribe();
                  resolve(next.localComputer.reasonCode);
                });
              });
            }
            const [initialCapabilities, healthResponse, ownerMutationResponse] = await Promise.all([
              window.ogb.getCapabilities(),
              fetch("/api/health"),
              fetch("/api/auth/stream-ticket", { method: "POST" }),
            ]);
            if (!healthResponse.ok) {
              throw new Error(\`health request failed: \${healthResponse.status} \${healthResponse.statusText}\`);
            }
            const health = await healthResponse.json();
            if (!ownerMutationResponse.ok) {
              throw new Error(\`desktop mutation capability failed: \${ownerMutationResponse.status} \${ownerMutationResponse.statusText}\`);
            }
            let capabilities = initialCapabilities;
            let cuaCrashReason = null;
            let cuaRetryStatus = null;
            if (crashPromise) {
              if (!initialCapabilities.localComputer.available) {
                throw new Error("CUA was not ready before the simulated crash");
              }
              cuaCrashReason = await crashPromise;
              cuaRetryStatus = await window.ogb.localControl.retry();
              capabilities = await window.ogb.getCapabilities();
            }
            return {
              initialCapabilities,
              capabilities,
              cuaCrashReason,
              cuaRetryStatus,
              health,
              location: window.location.href,
              title: document.title,
            };
          })()
        `);
        const expectedLocation = `http://127.0.0.1:${SERVER_PORT}/`;
        if (result.location !== expectedLocation) {
          throw new Error(`unexpected packaged renderer URL: ${result.location} (expected ${expectedLocation})`);
        }
        if (process.env.OMB_SMOKE_BUNDLED_CUA === "1") {
          const connection = await cuaReady;
          const expectedDriver = path.join(process.resourcesPath, "cua-linux-x64", "cua-driver");
          let exactBundledPath = false;
          try {
            exactBundledPath = Boolean(connection?.driver?.path) && fs.realpathSync(connection.driver.path) === fs.realpathSync(expectedDriver);
          } catch {}
          result.cuaRuntime = {
            driverSource: connection?.driver?.source,
            exactBundledPath,
            appImagePrivateStage:
              Boolean(process.env.APPIMAGE) &&
              connection?.driver?.path !== expectedDriver &&
              path.basename(path.dirname(connection?.driver?.path ?? "")).startsWith(APPIMAGE_CUA_STAGE_PREFIX),
            driverPath: connection?.driver?.path,
            driverVersion: connection?.driver?.version,
            daemonPid: connection?.daemon?.pid,
            socketPath: connection?.daemon?.socketPath,
            pidFile: connection?.daemon?.socketPath
              ? path.join(path.dirname(connection.daemon.socketPath), "driver.pid")
              : undefined,
            mcpEnv: connection?.mcp?.env,
          };
        }
        result.hardwareAccelerationEnabled = app.isHardwareAccelerationEnabled();
        result.displayMediaRequests = displayMediaRequestCount;
        console.log(`[smoke] renderer-ready ${JSON.stringify(result)}`);
      } catch (error) {
        console.error(`[smoke] renderer-failed ${error?.stack ?? error}`);
      } finally {
        if (process.env.OMB_SMOKE_KEEP_OPEN !== "1") win.close();
      }
    });
  }

  if (!serverReady && app.isPackaged) serverUnavailableWindows.add(win);
  if (deferNavigation) return win;
  if (app.isPackaged) {
    if (!serverReady && registryRecovery.show(win, runningDataDir ?? desktopDataDir())) return win;
    win.loadURL(serverReady ? `http://127.0.0.1:${SERVER_PORT}` : bootErrorPage());
  } else {
    win.loadURL(DEV_URL);
  }
  return win;
}

function requireMainWindowSender(event) {
  const sender = BrowserWindow.fromWebContents(event.sender);
  if (!sender || sender !== mainWindow || sender.isDestroyed() ||
      !event.senderFrame || event.senderFrame !== event.sender.mainFrame) {
    throw new Error("The desktop client window is unavailable");
  }
}

function relaunchDesktopApp() {
  if (desktopShutdownStarted) return;
  desktopShutdownStarted = true;
  const timer = setTimeout(() => {
    app.relaunch({ args: process.argv.slice(1) });
    app.quit();
  }, 250);
  timer.unref?.();
}

const localMainOnly = (channel, handler) => localOnly(channel, (event, ...args) => {
  requireMainWindowSender(event);
  return handler(event, ...args);
});

ipcMain.on("screen:preview-intent", localOnlySync("screen:preview-intent", (event) => {
  event.returnValue = displayMediaGuard.begin(event.senderFrame);
}));

ipcMain.on("desktop:unread-count", (event, value) => {
  const sender = BrowserWindow.fromWebContents(event.sender);
  if (!sender || sender !== mainWindow || sender.isDestroyed()) return;
  unreadCount = normalizeUnreadCount(value);
  applyUnreadBadge(sender);
});

ipcMain.handle("screen:frame", localOnly("screen:frame", async () => {
  if (process.platform !== "darwin" && process.platform !== "win32") return null;
  const sources = await desktopCapturer.getSources({
    types: ["screen"],
    thumbnailSize: { width: 1280, height: 800 },
  });
  return sources[0]?.thumbnail.toDataURL() ?? null;
}));

ipcMain.handle("engine:open-terminal", localOnly("engine:open-terminal", async (_event, command) => {
  if (typeof command !== "string" || !command.trim()) return false;
  clipboard.writeText(command);
  return openBlankTerminal();
}));

ipcMain.handle("clipboard:write-text", localOnly("clipboard:write-text", (_event, text) => writeClipboardText(clipboard, text)));

installFolderPickers({
  ipcMain,
  dialog,
  windowFor: (sender) => BrowserWindow.fromWebContents(sender),
  mainWindow: () => mainWindow,
  remote: () => false,
  t: nativeT,
});

ipcMain.handle("desktop:export-diagnostics", localOnly("desktop:export-diagnostics", async (event) => {
  const owner = BrowserWindow.fromWebContents(event.sender) ?? undefined;
  const report = await gatherDiagnostics();
  const result = await dialog.showSaveDialog(owner, {
    title: nativeT("native.picker.diagnostics"),
    defaultPath: diagnosticsFileName(),
    filters: [{ name: nativeT("native.picker.textFilter"), extensions: ["txt"] }],
  });
  if (result.canceled || !result.filePath) return null;
  if (process.platform === "win32") {
    fs.writeFileSync(result.filePath, report, { mode: 0o600 });
  } else {
    const flags = fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_TRUNC | fs.constants.O_NOFOLLOW;
    const handle = fs.openSync(result.filePath, flags, 0o600);
    try {
      fs.fchmodSync(handle, 0o600);
      fs.writeFileSync(handle, report, "utf8");
    } finally {
      fs.closeSync(handle);
    }
  }
  return result.filePath;
}));

ipcMain.handle("desktop:save-file", localOnly("desktop:save-file", async (event, rawPath) => {
  return withSavableFile(rawPath, { home: os.homedir() }, async ({ defaultName, copyTo }) => {
    const parent = BrowserWindow.fromWebContents(event.sender);
    const defaultPath = await defaultSaveName(app.getPath("downloads"), defaultName);
    const choice = await dialog.showSaveDialog(parent ?? undefined, {
      title: nativeT("native.picker.saveWhere"),
      message: nativeT("native.picker.saveWhere"),
      defaultPath,
      buttonLabel: nativeT("native.picker.save"),
      properties: ["createDirectory", "showOverwriteConfirmation"],
    });
    if (choice.canceled || !choice.filePath) return null;
    await copyTo(choice.filePath);
    shell.showItemInFolder(choice.filePath);
    return choice.filePath;
  });
}));

ipcMain.handle("desktop:reveal-file", localOnly("desktop:reveal-file", async (_event, rawPath) =>
  revealInFolder(rawPath, { reveal: (target) => shell.showItemInFolder(target) }),
));
ipcMain.handle("desktop:open-folder", localOnly("desktop:open-folder", async (_event, rawPath) =>
  openFolder(rawPath, { open: (target) => shell.openPath(target) }),
));
ipcMain.handle("desktop:open-html", localOnly("desktop:open-html", (_event, source, name) =>
  openHtmlCopy(source, name, { dir: path.join(app.getPath("userData"), "open-html"), t: nativeT, open: (file) => shell.openPath(file) }),
));
ipcMain.handle("desktop:open-logs", localOnly("desktop:open-logs", () =>
  openLogsFolder(LOG_DIR, { open: (folder) => shell.openPath(folder) }),
));

ipcMain.handle("desktop:skin", (event, skin) => {
  if (!isKnownSkin(skin)) return false;
  try {
    talk.skin(skin);
    const { color } = skinChrome(skin);
    const win = BrowserWindow.fromWebContents(event.sender) ?? mainWindow;
    if (win && !win.isDestroyed()) {
      try { win.setBackgroundColor(color); } catch {}
    }
  } catch {}
  return true;
});

for (const [channel, act] of [
  ["window:minimize", (win) => win.minimize()],
  ["window:toggle-maximize", (win) => (win.isMaximized() ? win.unmaximize() : win.maximize())],
  ["window:close", (win) => win.close()],
]) {
  ipcMain.handle(channel, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender) ?? mainWindow;
    if (!win || win.isDestroyed()) return false;
    act(win);
    return true;
  });
}
ipcMain.handle("window:state", (event) => {
  const win = BrowserWindow.fromWebContents(event.sender) ?? mainWindow;
  return { maximized: Boolean(win && !win.isDestroyed() && win.isMaximized()) };
});

ipcMain.handle("desktop:open-external", localOnly("desktop:open-external", async (_event, rawUrl) => {
  await shell.openExternal(externalLinkUrl(rawUrl));
  return true;
}));

ipcMain.handle("desktop-viewer:open", localOnly("desktop-viewer:open", (event, rawUrl, title, contextId) => {
  const owner = BrowserWindow.fromWebContents(event.sender);
  return openDesktopViewer(owner, rawUrl, title, contextId);
}));
ipcMain.handle("desktop-viewer:close", localOnly("desktop-viewer:close", (_event, contextId) => {
  const scoped = Object.prototype.toString.call(contextId) === "[object String]" ? contextId : null;
  if (scoped !== desktopViewerContextId) return false;
  if (desktopViewerWindow && !desktopViewerWindow.isDestroyed()) desktopViewerWindow.close();
  return true;
}));
ipcMain.handle("desktop-viewer:state-now", localOnly("desktop-viewer:state-now", () => ({
  open: Boolean(desktopViewerWindow && !desktopViewerWindow.isDestroyed()),
  contextId: desktopViewerContextId,
})));

ipcMain.handle("desktop-workspace:open", localOnly("desktop-workspace:open", (event, input) =>
  desktopWorkspaceForEvent(event, true).open(input),
));
ipcMain.handle("desktop-workspace:layout", localOnly("desktop-workspace:layout", (event, items) => {
  const manager = desktopWorkspaceForEvent(event);
  if (!manager) return false;
  return manager.layout(items);
}));
ipcMain.handle("desktop-workspace:set-interactive", localOnly("desktop-workspace:set-interactive", (event, contextId) => {
  const manager = desktopWorkspaceForEvent(event);
  if (!manager) return contextId == null;
  return manager.setInteractive(contextId);
}));
ipcMain.handle("desktop-workspace:close", localOnly("desktop-workspace:close", (event, contextId) => {
  const manager = desktopWorkspaceForEvent(event);
  if (!manager) return true;
  return manager.close(contextId);
}));

ipcMain.handle("browser-pane:show", localOnly("browser-pane:show", (event, input) => {
  if (!mainWindow || event.sender !== mainWindow.webContents) throw new Error("The browser pane belongs to the main app window");
  return browserPanes.show(input);
}));
ipcMain.handle("browser-pane:hold", localOnly("browser-pane:hold", (event, input) => {
  fromAppWindow(event, mainWindow);
  return browserPanes.hold(input);
}));
ipcMain.handle("browser-cookies:sources", localOnly("browser-cookies:sources", (event) => {
  fromAppWindow(event, mainWindow);
  return browserPanes.cookieSources();
}));
ipcMain.handle("browser-cookies:offer", localOnly("browser-cookies:offer", (event, input) => {
  fromAppWindow(event, mainWindow);
  return browserPanes.cookieOffer(input);
}));
ipcMain.handle("browser-cookies:import", localOnly("browser-cookies:import", (event, input) => {
  fromAppWindow(event, mainWindow);
  return browserPanes.importCookies(input);
}));

ipcMain.handle("lceda-window:dock", localOnly("lceda-window:dock", (event, input) => {
  fromAppWindow(event, mainWindow);
  return lcedaWindow.dock(input ?? {});
}));
ipcMain.handle("lceda-window:undock", localOnly("lceda-window:undock", (event, input) => {
  fromAppWindow(event, mainWindow);
  return lcedaWindow.undock({ minimize: input?.minimize === true });
}));
ipcMain.handle("lceda-window:bounds", localOnly("lceda-window:bounds", (event, input) => {
  fromAppWindow(event, mainWindow);
  return lcedaWindow.follow(input?.bounds ?? null);
}));
ipcMain.handle("lceda-window:state", localOnly("lceda-window:state", (event) => {
  fromAppWindow(event, mainWindow);
  return lcedaWindow.state();
}));
ipcMain.handle("lceda-window:set-active", localOnly("lceda-window:set-active", (event, active) => {
  fromAppWindow(event, mainWindow);
  lcedaWindow.setActive(active === true);
  return { active: active === true };
}));
ipcMain.handle("lceda-window:activate", localOnly("lceda-window:activate", (event) => {
  fromAppWindow(event, mainWindow);
  return lcedaWindow.activate();
}));
ipcMain.handle("lceda-window:reveal", localOnly("lceda-window:reveal", (event, rawPath) => {
  fromAppWindow(event, mainWindow);
  const current = lcedaWindow.currentState();
  const target = typeof rawPath === "string" && rawPath.trim()
    ? rawPath.trim()
    : current.path || current.files?.main || current.files?.dir || "";
  if (!target) return false;
  return revealInFolder(target, { reveal: (resolved) => shell.showItemInFolder(resolved) });
}));
ipcMain.handle("lceda-window:pick-bin", localOnly("lceda-window:pick-bin", async (event) => {
  fromAppWindow(event, mainWindow);
  const res = await dialog.showOpenDialog(mainWindow ?? undefined, {
    title: "选择嘉立创 EDA 专业版可执行文件 (lceda-pro.exe)",
    properties: ["openFile"],
    filters: process.platform === "win32"
      ? [{ name: "嘉立创 EDA 可执行文件", extensions: ["exe"] }]
      : undefined,
  });
  if (res.canceled || !res.filePaths?.[0]) {
    return { ok: false, bin: null, state: lcedaWindow.currentState() };
  }
  const picked = res.filePaths[0];
  writeSavedLcedaBin(picked);
  process.env.LCEDA_BIN = picked;
  lcedaWindow.setCustomBin(picked);
  const state = await lcedaWindow.state();
  return { ok: true, bin: picked, state };
}));

ipcMain.handle("app-update:state", localOnly("app-update:state", (event) => {
  fromAppWindow(event, mainWindow);
  return ensureAppUpdater().state();
}));
ipcMain.handle("app-update:check", localOnly("app-update:check", (event) => {
  fromAppWindow(event, mainWindow);
  return ensureAppUpdater().checkForUpdates({ manual: true });
}));
ipcMain.handle("app-update:download", localOnly("app-update:download", (event) => {
  fromAppWindow(event, mainWindow);
  return ensureAppUpdater().downloadUpdate();
}));
ipcMain.handle("app-update:install", localOnly("app-update:install", (event) => {
  fromAppWindow(event, mainWindow);
  return ensureAppUpdater().installUpdate();
}));
ipcMain.handle("app-update:set-prefs", localOnly("app-update:set-prefs", (event, patch) => {
  fromAppWindow(event, mainWindow);
  return ensureAppUpdater().setPrefs(patch && typeof patch === "object" ? patch : {});
}));
ipcMain.handle("app-update:open-release", localOnly("app-update:open-release", (event) => {
  fromAppWindow(event, mainWindow);
  return ensureAppUpdater().openRelease();
}));

ipcMain.handle("perm:status", (event) => ({
  mic: nativeActions.appleMediaPermissions
    ? systemPreferences.getMediaAccessStatus?.("microphone") ?? "unknown"
    : "unsupported",
  pageMic: appPermissions?.pageMicrophone(event) ?? "refused",
}));
ipcMain.handle("perm:request-mic", localOnly("perm:request-mic", () =>
  askForMicrophone({ available: nativeActions.appleMediaPermissions, systemPreferences }),
));
const privacySettings = (pane) => openPrivacySettings(pane, {
  available: nativeActions.applePrivacySettings,
  openExternal: (url) => shell.openExternal(url),
});
ipcMain.handle("perm:open-settings", localOnly("perm:open-settings", (_event, pane) => privacySettings(pane)));

ipcMain.handle("desktop:relaunch", localOnly("desktop:relaunch", (event) => {
  requireMainWindowSender(event);
  relaunchDesktopApp();
  return true;
}));

const talk = installTalk({
  ipcMain,
  localOnly,
  localOrHome: localOnly,
  BrowserWindow,
  appleSpeech: nativeActions.appleSpeech,
  windowsSpeech: nativeActions.windowsSpeech,
  speech: { start: startSpeech, stop: stopSpeech, finish: finishSpeech, busy: speechBusy },
  language: () => nativeText.prefs.language() ?? "",
  packaged: app.isPackaged,
  devUrl: DEV_URL,
  nativeImage,
  iconPath: APP_ICON,
  openLink: queueChatLink,
  reveal: revealForLink,
  log: slog,
  t: nativeT,
});

ipcMain.handle("routines:wake-state", localOnly("routines:wake-state", () => routineWake.poll()));
ipcMain.handle("routines:keep-awake", localOnly("routines:keep-awake", async (_event, enabled) => {
  rememberRoutineWake(app.getPath("userData"), Boolean(enabled));
  return routineWake.poll();
}));

const extensionLogin = installExtensionLogin({
  ipcMain,
  guard: localMainOnly,
  local: localServerRequest,
  log: slog,
  recordStore: jsonFile(path.join(app.getPath("userData"), "extension-grants.json")),
  fetch,
  cookieFetch: (...args) => session.defaultSession.fetch(...args),
  account: () => null,
  environments: () => [],
  myCloud: () => null,
  cloudAsleep: () => false,
  lending: () => ({ environment: null, sharing: null }),
});

const desktopNotifications = installDesktopNotifications({
  ipcMain,
  Notification,
  nativeImage,
  fetch: (...args) => session.defaultSession.fetch(...args),
  window: () => mainWindow,
  mayNotify: (contents, url) => appPermissions?.check(contents, "notifications", url, { isMainFrame: true }) === true,
  reveal: revealForLink,
  openPlace: () => {},
  openExternal: (url) => shell.openExternal(url),
  stateFile: () => path.join(app.getPath("userData"), "desktop-notifications.json"),
});

const appInstaller = createDesktopAppInstaller({
  app,
  shell,
  nativeImage,
  env: process.env,
  platform: process.platform,
  log: slog,
});
installAppInstall({ ipcMain, guard: localMainOnly, installer: appInstaller });
installLocalAppWindows({
  ipcMain,
  guard: localOnly,
  BrowserWindow,
  senderOrigin: (event) => {
    try { return new URL(event.senderFrame.url).origin; } catch { return null; }
  },
  webPreferences: () => ({
    contextIsolation: true,
    preload: path.join(__dirname, "preload.cjs"),
    additionalArguments: rendererArguments(),
  }),
  openChat: queueChatLink,
  openExternal: (url) => shell.openExternal(externalLinkUrl(url)),
  sizes: createAppWindowSizes({ file: () => path.join(app.getPath("userData"), "app-windows.json"), log: slog }),
  workAreas: () => screen.getAllDisplays().map((display) => display.workArea),
  icon: APP_ICON,
  background: () => windowBackground(nativeTheme.shouldUseDarkColors),
  log: slog,
  launches: appLaunches,
  ready: () => app.isReady() && serverReady,
  launchOrigin: () => rendererOrigin(),
  windowDetails: (id) => appInstaller.windowDetails(id),
});

const windowFrameNow = () => (process.platform === "win32" ? windowFrameMade : null) ?? desktopPrefs?.windowFrame() !== false;

ipcMain.handle("desktop:capabilities", async (event) =>
  desktopCapabilities({
    remote: !senderIsLocal(event),
    platform: process.platform,
    env: process.env,
    packaged: app.isPackaged,
    localConnection: await cuaReady,
    frame: windowFrameNow(),
  }),
);

async function saveWorkspaceCredential(name, value, options) {
  const patchFor = CREDENTIAL_PATCH[name];
  if (!patchFor || typeof value !== "string") {
    throw new Error("Unsupported credential");
  }
  if (app.isPackaged && !(await safeStorage.isAsyncEncryptionAvailable())) {
    throw new Error("The operating-system credential store is unavailable");
  }
  const secret = value.trim();
  const applyToHarness = async () => {
    if (app.isPackaged && !serverReady) throw new Error("The embedded bot server is unavailable");
    const secretStorage = app.isPackaged ? "?secretStorage=external" : "";
    const response = await fetch(`http://127.0.0.1:${SERVER_PORT}/api/config${secretStorage}`, {
      method: "PUT",
      headers: desktopServerHeaders(
        { "content-type": "application/json" },
        { packaged: app.isPackaged, token: desktopMutationToken },
      ),
      body: JSON.stringify(patchFor(secret, options)),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) throw credentialSaveError(response.status, body, nativeT);
    return body;
  };
  if (!app.isPackaged) return applyToHarness();

  return updateSecureCredentialDocument(
    (credentials) => {
      if (secret) credentials[name] = secret;
      else delete credentials[name];
      return credentials;
    },
    applyToHarness,
  );
}

installCredentialStoreIpc({
  ipcMain,
  localOnly,
  dialog,
  windowFor: (sender) => BrowserWindow.fromWebContents(sender),
  t: nativeT,
  appName: () => app.name,
  unreadable: () => credentialStoreUnavailable,
  quitting: () => desktopShutdownStarted,
  moveAside: () => fs.renameSync(CREDENTIALS_FILE, `${CREDENTIALS_FILE}.unreadable-${Date.now()}`),
  log: slog,
  relaunch: relaunchDesktopApp,
});
ipcMain.handle("credential:set", localOnly("credential:set", (_event, name, value, options) => saveWorkspaceCredential(name, value, options)));

ipcMain.handle("approvals:set-trusted-mode", localOnly("approvals:set-trusted-mode", (_event, botId, mode, options) => {
  if (!app.isPackaged || !serverProc) {
    throw new Error("Full and Custom approval modes require the embedded desktop server");
  }
  return trustedApprovalMode.request(serverProc, botId, mode, options);
}));

async function broadcastDesktopCapabilities() {
  const localConnection = await cuaReady;
  const build = (remote) =>
    desktopCapabilities({
      remote,
      platform: process.platform,
      env: process.env,
      packaged: app.isPackaged,
      localConnection,
      frame: windowFrameNow(),
    });
  const local = build(false);
  let redacted = null;
  for (const window of appWindows()) {
    if (window.isDestroyed()) continue;
    let isLocal = false;
    try { isLocal = new URL(window.webContents.getURL()).origin === rendererOrigin(); } catch {}
    if (!isLocal) redacted ??= build(true);
    window.webContents.send("desktop:capabilities-changed", isLocal ? local : redacted);
  }
}

setCuaStateListener((connection) => {
  cuaReady = Promise.resolve(connection);
  void broadcastDesktopCapabilities().catch((error) => {
    console.error("[desktop] capability broadcast failed:", error);
  });
});

app.whenReady().then(async () => {
  launchRecord.mark("ready");
  await evictStartupCacheOnce({
    userData: app.getPath("userData"),
    currentVersion: app.getVersion(),
    clearCache: () => session.defaultSession.clearCache(),
    log: slog,
  });
  if (process.platform === "win32" || process.platform === "linux") {
    try {
      const tray = createSystemTray({
        Tray,
        Menu,
        nativeImage,
        iconPath: APP_ICON,
        t: nativeT,
        getWindow: () => startupScreen?.window ?? mainWindow ?? (openWindowForLink?.(), mainWindow),
        onQuit: () => app.quit(),
      });
      if (process.platform === "win32") desktopTray = tray;
      else linuxTray = tray;
    } catch (error) {
      slog(`system tray unavailable: ${error?.message ?? error}`);
    }
  }
  hiddenStart = loginItem.startedHidden();
  launchAnalytics.stage("started", { hidden: hiddenStart });
  launchRecord.setHidden(hiddenStart);
  startupScreen = hiddenStart ? null : createStartupScreen({
    BrowserWindow,
    iconPath: APP_ICON,
    isQuitting: () => desktopShutdownStarted,
    t: nativeT,
    lang: nativeText.intlTag(),
    onQuit: () => app.quit(),
    onHide: desktopTray ? (win) => desktopTray.hide(win) : undefined,
    isHidden: () => desktopTray?.isHidden() ?? false,
    onShow: (win) => desktopTray?.windowShown(win),
    onFinished: () => { startupScreen = null; },
    onReveal: (via) => launchAnalytics.stage("window_shown", { reason: via }),
  });
  bootHeadStart.start();
  await startupScreen?.ready;
  if (desktopShutdownStarted) return;

  session.defaultSession.on("will-download", (_event, item) => {
    if (mediaDownloads.claim(item)) return;
    item.setSavePath(collisionFreeDownloadPath(app.getPath("downloads"), item.getFilename()));
    revealDownloadWhenDone(item, (filePath) => shell.showItemInFolder(filePath));
  });

  const bootDataDir = desktopDataDir();
  const savedLcedaBin = readSavedLcedaBin();
  if (savedLcedaBin) {
    process.env.LCEDA_BIN = savedLcedaBin;
    lcedaWindow.setCustomBin(savedLcedaBin);
  }
  if (app.isPackaged) {
    try {
      launchRecord.begin("lease");
      desktopDataDirLease = acquireDataDirLease(bootDataDir, {
        t: nativeT,
        legacyDataDir: path.join(app.getPath("home"), ".opengrokbot"),
      });
      runningDataDir = bootDataDir;
      launchRecord.end("lease");
      launchRecord.mark("leaseTaken");
    } catch (error) {
      dialog.showErrorBox(
        nativeT("native.boot.unsafe.title"),
        error?.message ?? nativeT("native.boot.unsafe.fallback"),
      );
      app.quit();
      return;
    }
  }

  installServerSessions({
    app,
    defaultSession: session.defaultSession,
    serverPort: () => SERVER_PORT,
    ownerToken: () => (app.isPackaged && serverReady ? desktopMutationToken : null),
  });
  if (app.isPackaged) app.setAsDefaultProtocolClient("openmausbot");
  if (process.platform === "darwin") app.dock.setIcon(APP_ICON);

  secureCredentials = await bootHeadStart.take("credentials");
  launchRecord.mark("keysRead");
  if (secureCredentials && Object.hasOwn(secureCredentials, "assemblyAiApiKey") && !credentialStoreUnavailable) {
    try {
      const { assemblyAiApiKey: _removed, ...rest } = secureCredentials;
      await saveSecureCredentials(rest);
      secureCredentials = rest;
    } catch (error) {
      slog(`orphaned AssemblyAI key not removed: ${error?.message ?? error}`);
    }
  }
  if (app.isPackaged) {
    await secureWorkspaceConfig();
  }
  secureCredentialState = createSecureCredentialState(secureCredentials, saveSecureCredentials, {
    writable: !credentialStoreUnavailable,
  });
  secureCredentials = secureCredentialState.read();

  if (process.platform === "darwin" || process.platform === "linux") {
    session.defaultSession.setDisplayMediaRequestHandler(
      (request, callback) => {
        displayMediaRequestCount += 1;
        if (!displayMediaGuard.consume(request, rendererOrigin())) {
          respondToDisplayMediaRequest(callback, {});
          return;
        }
        const capabilities = desktopCapabilities({
          platform: process.platform,
          env: process.env,
          packaged: app.isPackaged,
        });
        const captureHost = process.platform === "darwin" ? "darwin" : capabilities.host.session;
        if (!capabilities.screenPreview.available) {
          respondToDisplayMediaRequest(callback, {});
          return;
        }
        desktopCapturer
          .getSources({ types: ["screen"], thumbnailSize: { width: 0, height: 0 } })
          .then((sources) => {
            const source = selectCaptureSource({
              sources,
              host: captureHost,
              primaryDisplayId:
                process.platform === "linux" && captureHost === "x11"
                  ? screen.getPrimaryDisplay().id
                  : null,
            });
            if (!source) {
              console.warn(`[screen-preview] rejected ${captureHost} source set (${sources.length} candidates)`);
            }
            respondToDisplayMediaRequest(callback, source ? { video: source } : {});
          })
          .catch((error) => {
            console.warn("[screen-preview] source discovery failed:", error);
            respondToDisplayMediaRequest(callback, {});
          });
      },
      { useSystemPicker: false },
    );
  }

  registerCuaIpc();
  androidDevice.registerIpc(ipcMain);
  desktopPrefs = nativeText.prefs;
  registerDesktopPrefs({
    ipcMain,
    prefs: desktopPrefs,
    localConfig: jsonFile(path.join(desktopDataDir(), "config.json")).read,
    cloudOffered: async () => false,
    frame: {
      made: () => windowFrameMade,
      restarts: process.platform === "win32",
      changed: () => void broadcastDesktopCapabilities(),
    },
    silenced: () => analyticsSilenced({ packaged: app.isPackaged, env: process.env }),
    analyticsChosen: () => launchAnalytics.settled(),
    languageChanged: (language, sender) => {
      for (const win of appWindows()) {
        if (!win.isDestroyed() && win.webContents !== sender) win.webContents.send("desktop-language:changed", language);
      }
    },
    onLanguage: (language) => {
      if (nativeText.set(language)) {
        applyNativeLanguage();
        talk.relabel();
      }
    },
    onShown: (language, sender) => {
      if (sender === mainWindow?.webContents && nativeText.follow(language)) {
        applyNativeLanguage();
        talk.relabel();
      }
    },
    page: (event) => (senderIsLocal(event) ? "local" : null),
  });

  talk.start({
    globalShortcut,
    screen,
    prefs: desktopPrefs,
    remote: () => false,
    away: () => false,
    starting: () => !serverReady,
    localRequest: localServerRequest,
    dataDir: () => runningDataDir ?? desktopDataDir(),
  });

  cuaReady =
    process.platform === "darwin" || process.platform === "linux" || process.platform === "win32"
      ? startCua().catch((e) => {
        console.error("[cua] start failed:", e);
        return { mode: "unavailable", reason: String(e) };
      })
      : Promise.resolve({ mode: "unavailable", reason: "unsupported-platform" });

  if (app.isPackaged) {
    const booted = await startServerPackaged();
    if (!booted && !desktopShutdownStarted) launchAnalytics.stage("server_failed");
    if (!serverReady && !desktopShutdownStarted) serverSupervisor.startLater(startServerPackaged);
  }
  if (desktopShutdownStarted) return;

  setLocalOrigin(rendererOrigin());
  appPermissions = appPermissionHandlers({
    rendererOrigin,
    mainContents: () => (mainWindow && !mainWindow.isDestroyed() ? mainWindow.webContents : null),
    cloudHomeOrigin: () => null,
  });
  session.defaultSession.setPermissionRequestHandler(appPermissions.request);
  session.defaultSession.setPermissionCheckHandler(appPermissions.check);

  alwaysOnHome.start(powerMonitor);
  if (!hiddenStart) createWindow();
  refreshApplicationMenu();
  ensureAppUpdater().start();

  openWindowForLink = () => {
    if (!mainWindow || mainWindow.isDestroyed()) createWindow();
    else activateExistingWindow([mainWindow]);
  };
  app.on("activate", () => {
    if (desktopTray?.show()) return;
    if (appWindows().length === 0) openWindowForLink();
  });
}).finally(() => allWindowsClosedQuit.settleStartup());

const allWindowsClosedQuit = createAllWindowsClosedQuit({
  app,
  allWindows: () => appWindows(),
  stayOpen: () => hiddenStart || alwaysOnHome.on(),
});

const CUA_STOP_TIMEOUT_MS = 2500;
let cuaCleanedUp = false;
let signalQuitRequested = false;

const requestSignalQuit = () => {
  if (signalQuitRequested) return;
  signalQuitRequested = true;
  app.quit();
};
process.once("SIGINT", requestSignalQuit);
process.once("SIGTERM", requestSignalQuit);

app.on("before-quit", (e) => {
  appUpdater?.dispose();
  talk.close();
  browserPanes.closeAll();
  desktopShutdownStarted = true;
  startupScreen?.dispose();
  if (cuaCleanedUp) return;
  e.preventDefault();
  const stoppingServer = serverSupervisor.shutdown();
  const restoringLceda = Promise.race([
    lcedaWindow.dispose().catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, 2_000).unref()),
  ]);
  routineWake.stop();
  alwaysOnHome.stop();
  if (nativeActions.appleSpeech || nativeActions.windowsSpeech) stopSpeech();
  const ownedHelperCleanup = Promise.race([
    stopCua().catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, CUA_STOP_TIMEOUT_MS).unref()),
  ]);
  const cleanup = Promise.all([
    restoringLceda,
    ownedHelperCleanup,
    stoppingServer.then((stopped) => {
      if (!stopped) slog("server child did not stop before desktop exit; retaining the data-directory lease");
    }),
  ]);
  cleanup.then(() => {
    cuaCleanedUp = true;
    app.quit();
  });
});

function releaseDesktopDataDirLease() {
  if (!desktopDataDirLease) return;
  try {
    desktopDataDirLease.release();
    desktopDataDirLease = null;
  } catch (error) {
    slog(`data-directory lease release failed: ${error?.message ?? error}`);
  }
}

app.on("will-quit", releaseDesktopDataDirLease);
app.on("will-quit", () => {
  desktopTray?.destroy();
  linuxTray?.destroy();
});
process.once("exit", releaseDesktopDataDirLease);
