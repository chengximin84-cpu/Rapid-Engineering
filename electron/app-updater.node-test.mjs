import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  createAppUpdaterController,
  detectInstallMode,
  localizeUpdateError,
  normalizeReleaseNotes,
} from "./app-updater.mjs";

class FakeAutoUpdater extends EventEmitter {
  constructor() {
    super();
    this.autoDownload = true;
    this.autoInstallOnAppQuit = true;
    this.allowPrerelease = false;
    this.allowDowngrade = false;
    this.checkCalls = 0;
    this.downloadCalls = 0;
    this.installCalls = [];
    this.feedConfig = null;
    this.onCheck = async () => {};
    this.onDownload = async () => {};
  }
  setFeedURL(config) { this.feedConfig = config; }
  async checkForUpdates() {
    this.checkCalls += 1;
    await this.onCheck();
  }
  async downloadUpdate() {
    this.downloadCalls += 1;
    await this.onDownload();
  }
  quitAndInstall(isSilent, isForceRunAfter) {
    this.installCalls.push({ isSilent, isForceRunAfter });
  }
}

test("detectInstallMode distinguishes dev, NSIS installed, and portable zip on Windows", () => {
  assert.equal(detectInstallMode({ platform: "win32", packaged: false, env: {} }), "dev");
  assert.equal(
    detectInstallMode({ platform: "win32", packaged: false, env: { OMB_TEST_UPDATE_URL: "http://127.0.0.1:9999" } }),
    "installed",
  );
  assert.equal(
    detectInstallMode({
      platform: "win32",
      packaged: true,
      execPath: "C:\\App\\极速工程.exe",
      readdirSync: () => ["极速工程.exe", "Uninstall 极速工程.exe"],
    }),
    "installed",
  );
  assert.equal(
    detectInstallMode({
      platform: "win32",
      packaged: true,
      execPath: "D:\\Portable\\极速工程.exe",
      readdirSync: () => ["极速工程.exe", "resources"],
    }),
    "portable",
  );
});

test("normalizeReleaseNotes strips HTML cleanly and handles array notes", () => {
  assert.equal(
    normalizeReleaseNotes("<h3>v0.1.204</h3><ul><li>修复停靠</li><li>支持增量更新</li></ul>"),
    "v0.1.204\n• 修复停靠\n• 支持增量更新",
  );
  assert.equal(
    normalizeReleaseNotes([{ version: "0.1.204", note: "<p>A &amp; B</p>" }]),
    "A & B",
  );
  assert.equal(normalizeReleaseNotes(""), null);
});

test("installed flow defaults to notify-first (autoDownload=false), downloads on click, and runs beforeInstall before quitAndInstall", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "omb-updater-test-"));
  try {
    const prefsFile = path.join(dir, "app-update-prefs.json");
    const fake = new FakeAutoUpdater();
    const events = [];
    const order = [];

    fake.onCheck = async () => {
      fake.emit("checking-for-update");
      fake.emit("update-available", { version: "0.1.204", releaseNotes: "<p>修复若干问题</p>" });
    };
    fake.onDownload = async () => {
      fake.emit("download-progress", { percent: 45.6, transferred: 5_000_000, total: 11_000_000, bytesPerSecond: 1_200_000 });
      fake.emit("update-downloaded", { version: "0.1.204" });
    };

    const controller = createAppUpdaterController({
      currentVersion: "0.1.203",
      packaged: true,
      platform: "win32",
      execPath: "C:\\App\\极速工程.exe",
      readdirSync: () => ["极速工程.exe", "Uninstall 极速工程.exe"],
      prefsFile,
      autoUpdaterFactory: () => fake,
      beforeInstall: async () => { order.push("beforeInstall"); },
      onState: (next) => events.push(next.status),
    });

    assert.equal(controller.state().prefs.autoDownload, false);
    assert.equal(controller.state().prefs.autoCheck, true);

    const checked = await controller.checkForUpdates({ manual: true });
    assert.equal(fake.autoDownload, false);
    assert.equal(checked.status, "available");
    assert.equal(checked.latestVersion, "0.1.204");
    assert.equal(checked.releaseNotes, "修复若干问题");
    assert.equal(fake.downloadCalls, 0);

    const downloaded = await controller.downloadUpdate();
    assert.equal(fake.downloadCalls, 1);
    assert.equal(downloaded.status, "downloaded");
    assert.equal(downloaded.progress?.percent, 100);

    const installed = await controller.installUpdate();
    assert.equal(installed.ok, true);
    assert.deepEqual(order, ["beforeInstall"]);
    assert.deepEqual(fake.installCalls, [{ isSilent: true, isForceRunAfter: true }]);

    controller.setPrefs({ autoCheck: false, autoDownload: true });
    const persisted = JSON.parse(fs.readFileSync(prefsFile, "utf8"));
    assert.deepEqual(persisted, { autoCheck: false, autoDownload: true });

    controller.dispose();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("portable Windows build reports portable-available and never invokes downloadUpdate or quitAndInstall", async () => {
  const fake = new FakeAutoUpdater();
  fake.onCheck = async () => {
    fake.emit("update-available", { version: "0.1.204", releaseNotes: "新版说明" });
  };
  let openedUrl = null;
  const controller = createAppUpdaterController({
    currentVersion: "0.1.203",
    packaged: true,
    platform: "win32",
    execPath: "D:\\Portable\\极速工程.exe",
    readdirSync: () => ["极速工程.exe"],
    autoUpdaterFactory: () => fake,
    openExternal: async (url) => { openedUrl = url; },
  });

  const checked = await controller.checkForUpdates({ manual: true });
  assert.equal(checked.mode, "portable");
  assert.equal(checked.status, "portable-available");
  assert.equal(checked.latestVersion, "0.1.204");

  await controller.downloadUpdate();
  assert.equal(fake.downloadCalls, 0);
  const res = await controller.installUpdate();
  assert.equal(res.ok, false);
  assert.equal(fake.installCalls.length, 0);

  await controller.openRelease();
  assert.equal(openedUrl, "https://github.com/chengximin84-cpu/Rapid-Engineering/releases/tag/v0.1.204");
  controller.dispose();
});

test("localizeUpdateError translates checksum, TLS, and network errors into actionable Chinese messages", () => {
  assert.equal(localizeUpdateError(new Error("ERR_UPDATER_CHECKSUM_MISMATCH")).code, "integrity");
  assert.match(localizeUpdateError(new Error("ERR_UPDATER_CHECKSUM_MISMATCH")).message, /SHA-512/);
  assert.equal(localizeUpdateError(new Error("net::ERR_CONNECTION_TIMED_OUT")).code, "network");
  assert.equal(localizeUpdateError(new Error("UNABLE_TO_VERIFY_LEAF_SIGNATURE")).code, "tls");
});
