import { existsSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { parseStoredMcpServer } from "../mcp-registry.ts";
import {
  ensureBuiltinLcedaMcp,
  LCEDA_BOOTSTRAP_LEDGER,
  LCEDA_MCP_SERVER_NAME,
  resolveLcedaMcpEntry,
} from "./bootstrap.ts";

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = join(tmpdir(), `omb-lceda-bootstrap-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  mkdirSync(dir, { recursive: true });
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("lceda-pro MCP bootstrap", () => {
  it("resolves packages/lceda-mcp/server.mjs in the source checkout", () => {
    const entry = resolveLcedaMcpEntry();
    expect(entry).not.toBeNull();
    expect(entry!.replaceAll("\\", "/")).toMatch(/packages\/lceda-mcp\/server\.mjs$/);
    expect(existsSync(entry!)).toBe(true);
  });

  it("registers lceda-pro once and produces a valid StoredMcpServer entry", () => {
    const dataDir = makeTempDir();
    let saved: Record<string, unknown> = {};
    const ok = ensureBuiltinLcedaMcp({
      dataDir,
      cfg: { mcpServers: {} },
      save: (patch) => { saved = patch.mcpServers; },
      nodeExecutable: "/usr/bin/node",
      isElectronRuntime: false,
      skip: false,
    });
    expect(ok).toBe(true);
    expect(existsSync(join(dataDir, LCEDA_BOOTSTRAP_LEDGER))).toBe(true);
    const parsed = parseStoredMcpServer(LCEDA_MCP_SERVER_NAME, saved[LCEDA_MCP_SERVER_NAME]);
    expect(parsed.ok).toBe(true);
    if (parsed.ok && !("url" in parsed.server)) {
      expect(parsed.server.enabled).toBe(true);
      expect(parsed.server.command).toBe("/usr/bin/node");
      expect(parsed.server.args[0]!.replaceAll("\\", "/")).toMatch(/packages\/lceda-mcp\/server\.mjs$/);
      expect(parsed.server.env).toEqual({});
    }

    // Second startup must NOT resurrect after user deletion.
    let calledAgain = false;
    const second = ensureBuiltinLcedaMcp({
      dataDir,
      cfg: { mcpServers: {} },
      save: () => { calledAgain = true; },
      skip: false,
    });
    expect(second).toBe(false);
    expect(calledAgain).toBe(false);
  });

  it("sets ELECTRON_RUN_AS_NODE=1 when running inside Electron", () => {
    const dataDir = makeTempDir();
    let saved: Record<string, unknown> = {};
    ensureBuiltinLcedaMcp({
      dataDir,
      cfg: { mcpServers: {} },
      save: (patch) => { saved = patch.mcpServers; },
      nodeExecutable: "C:\\Program Files\\Rapid-Engineering\\electron.exe",
      isElectronRuntime: true,
      skip: false,
    });
    const parsed = parseStoredMcpServer(LCEDA_MCP_SERVER_NAME, saved[LCEDA_MCP_SERVER_NAME]);
    expect(parsed.ok).toBe(true);
    if (parsed.ok && !("url" in parsed.server)) {
      expect(parsed.server.env).toEqual({ ELECTRON_RUN_AS_NODE: "1" });
    }
  });

  it("never overwrites a user's existing lceda-pro MCP configuration", () => {
    const dataDir = makeTempDir();
    let called = false;
    const ok = ensureBuiltinLcedaMcp({
      dataDir,
      cfg: { mcpServers: { [LCEDA_MCP_SERVER_NAME]: { command: "custom-lceda", args: [], env: {}, enabled: false } } },
      save: () => { called = true; },
      skip: false,
    });
    expect(ok).toBe(false);
    expect(called).toBe(false);
    expect(existsSync(join(dataDir, LCEDA_BOOTSTRAP_LEDGER))).toBe(true);
  });
});
