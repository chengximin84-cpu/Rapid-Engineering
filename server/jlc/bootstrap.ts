import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { writeFileAtomic } from "../atomic.ts";
import type { AppConfig } from "../config.ts";

export const LCEDA_MCP_SERVER_NAME = "lceda-pro";
export const LCEDA_BOOTSTRAP_LEDGER = "lceda-mcp-bootstrap.json";

const MODULE_DIR = dirname(fileURLToPath(import.meta.url));

/** Resolves the bundled packages/lceda-mcp/server.mjs across dev source, dist-server bundle, and packaged Electron. */
export function resolveLcedaMcpEntry(baseDir: string = MODULE_DIR): string | null {
  const candidates = [
    resolve(baseDir, "packages", "lceda-mcp", "server.mjs"),
    resolve(baseDir, "..", "packages", "lceda-mcp", "server.mjs"),
    resolve(baseDir, "..", "..", "packages", "lceda-mcp", "server.mjs"),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

export interface BuiltinLcedaMcpOptions {
  dataDir: string;
  cfg: Pick<AppConfig, "mcpServers">;
  save(patch: { mcpServers: Record<string, unknown> }): void;
  mcpEntry?: string | null;
  nodeExecutable?: string;
  isElectronRuntime?: boolean;
  skip?: boolean;
}

/** Registers the bundled lceda-pro MCP server once per dataDir so hardware bots can drive local lceda-pro CLI out of
 * the box. Uses a ledger file so user edits, disables, or deletions are respected on subsequent startups. */
export function ensureBuiltinLcedaMcp(options: BuiltinLcedaMcpOptions): boolean {
  if (options.skip ?? process.env.OMB_SKIP_BUILTIN_LCEDA_MCP === "1") return false;
  const ledgerFile = join(options.dataDir, LCEDA_BOOTSTRAP_LEDGER);
  if (existsSync(ledgerFile)) return false;

  const existing = options.cfg.mcpServers ?? {};
  if (Object.prototype.hasOwnProperty.call(existing, LCEDA_MCP_SERVER_NAME)) {
    writeFileAtomic(ledgerFile, JSON.stringify({ v: 1, registered: false, reason: "already-configured" }, null, 2), { mode: 0o600 });
    return false;
  }

  const entry = options.mcpEntry !== undefined ? options.mcpEntry : resolveLcedaMcpEntry();
  if (!entry) return false;

  const runAsNode = options.isElectronRuntime ?? Boolean(process.versions.electron);
  const spec = {
    command: options.nodeExecutable ?? process.execPath,
    args: [entry],
    env: runAsNode ? { ELECTRON_RUN_AS_NODE: "1" } : {},
    enabled: true,
  };
  options.save({ mcpServers: { ...existing, [LCEDA_MCP_SERVER_NAME]: spec } });
  writeFileAtomic(
    ledgerFile,
    JSON.stringify({ v: 1, registered: true, name: LCEDA_MCP_SERVER_NAME, entry }, null, 2),
    { mode: 0o600 },
  );
  return true;
}
