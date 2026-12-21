import assert from "node:assert/strict";
import test from "node:test";

import {
  createLcedaWindowController,
  createWin32WindowHelper,
  matchWindowsToSessions,
  nativeHandleToHwnd,
  parseCliEnvelope,
  pickDockTarget,
  resolveLcedaBin,
} from "./lceda-window.mjs";

test("nativeHandleToHwnd parses 64-bit and 32-bit little-endian Electron native window handles", () => {
  const buf64 = Buffer.alloc(8);
  buf64.writeBigUInt64LE(0x12345678n, 0);
  assert.equal(nativeHandleToHwnd(buf64), String(0x12345678));

  const buf32 = Buffer.alloc(4);
  buf32.writeUInt32LE(4242, 0);
  assert.equal(nativeHandleToHwnd(buf32), "4242");

  assert.equal(nativeHandleToHwnd(Buffer.alloc(8)), null);
});

test("matchWindowsToSessions pairs windows by title, path stem, and sole visible fallback", () => {
  const windows = [
    { hwnd: "101", title: "嘉立创EDA专业版 - type-c-3v3-power", className: "Chrome_WidgetWin_1" },
    { hwnd: "102", title: "嘉立创EDA专业版 - motor-driver", className: "Chrome_WidgetWin_1" },
  ];
  const sessions = [
    { sessionId: "s1", title: "type-c-3v3-power", path: "D:/work/type-c-3v3-power.eprj3", origin: "cli", headless: false },
    { sessionId: "s2", title: "", path: "D:/work/motor-driver.eprj3", origin: "user", headless: false },
    { sessionId: "s3", title: "bg-only", path: "D:/work/bg.eprj3", origin: "cli", headless: true },
  ];

  const { sessionToHwnd, hwndToSession } = matchWindowsToSessions(windows, sessions);
  assert.equal(sessionToHwnd.get("s1"), "101");
  assert.equal(sessionToHwnd.get("s2"), "102");
  assert.equal(sessionToHwnd.get("s3"), undefined);
  assert.equal(hwndToSession.get("101")?.sessionId, "s1");

  // Prefer CLI session with path when no preference is specified.
  const picked = pickDockTarget({ windows, sessions });
  assert.equal(picked?.window.hwnd, "101");
  assert.equal(picked?.session?.sessionId, "s1");

  // Honor explicit user selection.
  const explicit = pickDockTarget({ windows, sessions, preferredSessionId: "s2" });
  assert.equal(explicit?.window.hwnd, "102");
});

test("dock, session switch, follow, undock, and dispose preserve and restore client windows cleanly", async () => {
  const calls = [];
  let currentWindows = [
    { hwnd: "2001", title: "嘉立创EDA专业版 - board-a", className: "Chrome_WidgetWin_1" },
  ];
  let currentSessions = [
    { sessionId: "sa", title: "board-a", path: "C:/proj/board-a.eprj3", origin: "cli", headless: false },
  ];

  const fakeHelper = {
    supported: true,
    async listClientWindows() { return currentWindows; },
    async dock(args) { calls.push(["dock", args.hwnd, args.x, args.y, args.width, args.height, args.useChildMode]); return { ok: true, mode: "s2" }; },
    async follow(args) { calls.push(["follow", args.hwnd, args.x, args.y, args.width, args.height, args.visible]); return { ok: true }; },
    async undock(hwnd, opts) { calls.push(["undock", hwnd, opts?.minimize === true]); return { ok: true, restored: true }; },
    async undockAll() { calls.push(["undockAll"]); return { ok: true, restoredCount: 1 }; },
    dispose() { calls.push(["dispose"]); },
  };

  const ownerBuf = Buffer.alloc(8);
  ownerBuf.writeBigUInt64LE(9999n, 0);
  const fakeOwner = {
    isDestroyed: () => false,
    isMinimized: () => false,
    isVisible: () => true,
    getNativeWindowHandle: () => ownerBuf,
  };

  const controller = createLcedaWindowController({
    ownerWindow: () => fakeOwner,
    toScreenRect: (_win, b) => ({ x: b.x + 100, y: b.y + 50, width: b.width, height: b.height }),
    helper: fakeHelper,
    runCli: async (args) => {
      if (args[0] === "doctor") return { ok: true, value: { connected: true, bridgeVersion: "4.1.128" } };
      if (args[0] === "mode") return { ok: true, value: { mode: "HALF_OFFLINE" } };
      if (args[0] === "session") return { ok: true, value: currentSessions };
      return { ok: true, value: {} };
    },
    winPollMs: 60_000,
    cliPollMs: 60_000,
  });

  const s1 = await controller.dock({ bounds: { x: 400, y: 120, width: 640, height: 700 } });
  assert.equal(s1.docked, true);
  assert.equal(s1.hwnd, "2001");
  assert.equal(s1.sessionId, "sa");
  assert.deepEqual(calls[0], ["dock", "2001", 500, 170, 640, 700, false]);

  await controller.follow({ x: 420, y: 130, width: 620, height: 680 });
  assert.deepEqual(calls[1], ["follow", "2001", 520, 180, 620, 680, true]);

  // Switch to another session window: old window must undock before new window docks.
  currentWindows = [
    { hwnd: "2001", title: "嘉立创EDA专业版 - board-a", className: "Chrome_WidgetWin_1" },
    { hwnd: "2002", title: "嘉立创EDA专业版 - board-b", className: "Chrome_WidgetWin_1" },
  ];
  currentSessions = [
    ...currentSessions,
    { sessionId: "sb", title: "board-b", path: "C:/proj/board-b.eprj3", origin: "user", headless: false },
  ];
  const s2 = await controller.dock({ bounds: { x: 420, y: 130, width: 620, height: 680 }, sessionId: "sb" });
  assert.equal(s2.hwnd, "2002");
  assert.equal(s2.sessionId, "sb");
  assert.ok(calls.some((c) => c[0] === "undock" && c[1] === "2001"));
  assert.ok(calls.some((c) => c[0] === "dock" && c[1] === "2002"));

  // Passing null bounds hides the docked window (e.g. when a modal dialog opens).
  await controller.follow(null);
  assert.ok(calls.some((c) => c[0] === "follow" && c[1] === "2002" && c[6] === false));

  const s3 = await controller.undock({ minimize: true });
  assert.equal(s3.docked, false);
  assert.equal(s3.hwnd, null);
  assert.ok(calls.some((c) => c[0] === "undock" && c[1] === "2002" && c[2] === true));

  await controller.dispose();
  assert.ok(calls.some((c) => c[0] === "undockAll"));
  assert.ok(calls.some((c) => c[0] === "dispose"));
});

test("parseCliEnvelope parses JSON lines reliably", () => {
  assert.deepEqual(parseCliEnvelope('\n{"ok":true,"value":[]}\n'), { ok: true, value: [] });
  assert.equal(parseCliEnvelope("not json"), null);
});

test("docks on the first real bounds when the panel mounts before its box has a size", async () => {
  const calls = [];
  const fakeHelper = {
    supported: true,
    async listClientWindows() { return [{ hwnd: "3001", title: "嘉立创EDA专业版 - board-c", className: "Chrome_WidgetWin_1" }]; },
    async dock(args) { calls.push(["dock", args.hwnd, args.width]); return { ok: true, mode: "s2" }; },
    async follow() { calls.push(["follow"]); return { ok: true }; },
    async undock() { return { ok: true, restored: true }; },
    async undockAll() { return { ok: true, restoredCount: 0 }; },
    dispose() {},
  };
  const ownerBuf = Buffer.alloc(8);
  ownerBuf.writeBigUInt64LE(7777n, 0);
  const controller = createLcedaWindowController({
    ownerWindow: () => ({ isDestroyed: () => false, isMinimized: () => false, isVisible: () => true, getNativeWindowHandle: () => ownerBuf }),
    toScreenRect: (_win, b) => b,
    helper: fakeHelper,
    runCli: async () => ({ ok: false, error: { code: "CLI_NOT_FOUND" } }),
    winPollMs: 60_000,
    cliPollMs: 60_000,
  });

  const before = await controller.dock({ bounds: null });
  assert.equal(before.docked, false);
  assert.equal(calls.filter((c) => c[0] === "dock").length, 0);

  const followed = await controller.follow({ x: 10, y: 20, width: 700, height: 600 });
  assert.equal(followed.docked, true);
  assert.deepEqual(calls.find((c) => c[0] === "dock"), ["dock", "3001", 700]);
  await controller.dispose();
});

test("dock waits for an in-flight window poll instead of bailing out with an empty list", async () => {
  const calls = [];
  const fakeHelper = {
    supported: true,
    async listClientWindows() {
      await new Promise((r) => setTimeout(r, 25));
      return [{ hwnd: "4001", title: "嘉立创EDA专业版 - board-d", className: "Chrome_WidgetWin_1" }];
    },
    async dock(args) { calls.push(["dock", args.hwnd]); return { ok: true, mode: "s2" }; },
    async follow() { return { ok: true }; },
    async undock() { return { ok: true, restored: true }; },
    async undockAll() { return { ok: true, restoredCount: 0 }; },
    dispose() {},
  };
  const ownerBuf = Buffer.alloc(8);
  ownerBuf.writeBigUInt64LE(8888n, 0);
  const controller = createLcedaWindowController({
    ownerWindow: () => ({ isDestroyed: () => false, isMinimized: () => false, isVisible: () => true, getNativeWindowHandle: () => ownerBuf }),
    toScreenRect: (_win, b) => b,
    helper: fakeHelper,
    runCli: async () => ({ ok: false, error: { code: "CLI_NOT_FOUND" } }),
    winPollMs: 60_000,
    cliPollMs: 60_000,
  });

  // Simulate setActive(true) kicking off pollWindows() right before dock() arrives.
  controller.setActive(true);
  const res = await controller.dock({ bounds: { x: 10, y: 20, width: 860, height: 700 } });
  assert.equal(res.docked, true);
  assert.equal(res.hwnd, "4001");
  assert.deepEqual(calls, [["dock", "4001"]]);
  await controller.dispose();
});

test("resolveLcedaBin prioritizes customBin, LCEDA_BIN, and preserves non-win32 default", () => {
  assert.equal(
    resolveLcedaBin({ LCEDA_BIN: "D:\\EDA\\lceda-pro.exe" }, { customBin: "E:\\Custom\\lceda-pro.exe", platform: "win32" }),
    "E:\\Custom\\lceda-pro.exe",
  );
  assert.equal(
    resolveLcedaBin({ LCEDA_BIN: "D:\\EDA\\lceda-pro.exe" }, { platform: "win32" }),
    "D:\\EDA\\lceda-pro.exe",
  );
  assert.equal(resolveLcedaBin({}, { platform: "darwin" }), "lceda-pro");
});

test("surfaces UIPI ELEVATION_MISMATCH and supports setCustomBin updates", async () => {
  let seenBin = null;
  const fakeHelper = {
    supported: true,
    status: () => ({ status: "ready", error: null }),
    async listClientWindows() {
      return [{ hwnd: "5001", title: "嘉立创EDA专业版 - demo", className: "Chrome_WidgetWin_1", elevated: true }];
    },
    async dock() {
      return { ok: false, code: "ELEVATION_MISMATCH", error: "检测到嘉立创 EDA 正以管理员权限运行" };
    },
    async follow() { return { ok: true }; },
    async undock() { return { ok: true, restored: false }; },
    async undockAll() { return { ok: true, restoredCount: 0 }; },
    dispose() {},
  };
  const ownerBuf = Buffer.alloc(8);
  ownerBuf.writeBigUInt64LE(5555n, 0);
  const controller = createLcedaWindowController({
    ownerWindow: () => ({ isDestroyed: () => false, isMinimized: () => false, isVisible: () => true, getNativeWindowHandle: () => ownerBuf }),
    toScreenRect: (_win, b) => b,
    helper: fakeHelper,
    runCli: async (_args, opts) => {
      seenBin = opts.bin;
      return { ok: false, error: { code: "CLI_NOT_FOUND", message: "missing" } };
    },
    winPollMs: 60_000,
    cliPollMs: 60_000,
  });

  const docked = await controller.dock({ bounds: { x: 10, y: 20, width: 700, height: 600 } });
  assert.equal(docked.docked, false);
  assert.equal(docked.elevationBlocked, true);
  assert.equal(docked.error?.code, "ELEVATION_MISMATCH");
  assert.equal(docked.helperStatus, "ready");

  controller.setCustomBin("D:\\LCEDA-Pro\\lceda-pro.exe");
  const refreshed = await controller.state();
  assert.equal(refreshed.cliBin, "D:\\LCEDA-Pro\\lceda-pro.exe");
  assert.equal(seenBin, "D:\\LCEDA-Pro\\lceda-pro.exe");

  const unsupportedHelper = createWin32WindowHelper({ platform: "linux" });
  assert.equal(unsupportedHelper.supported, false);
  assert.equal(unsupportedHelper.status().status, "error");

  await controller.dispose();
});
