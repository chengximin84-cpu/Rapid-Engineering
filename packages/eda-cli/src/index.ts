import { spawn } from 'node:child_process';
import { mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export type RunMode = 'ONLINE' | 'HALF_OFFLINE' | 'OFFLINE';

export interface SessionInfo {
  sessionId: string;
  renderId?: number;
  status?: string;
  headless?: boolean;
  origin?: 'cli' | 'user' | string;
  path?: string | null;
  title?: string;
}

export interface CliEnvelope<T = unknown> {
  ok: boolean;
  value?: T;
  error?: { code?: string; message?: string };
  logs?: unknown[];
  durationMs?: number;
}

export interface CliRun<T = unknown> extends CliEnvelope<T> {
  raw: string;
  stderr: string;
  exitCode: number | null;
}

export class CliError extends Error {
  readonly code: string;
  readonly run?: CliRun;

  constructor(message: string, code = 'CLI_ERROR', run?: CliRun) {
    super(message);
    this.name = 'CliError';
    this.code = code;
    this.run = run;
  }
}

export interface CliOptions {
  timeoutMs?: number;
}

export interface InvokeOptions {
  args?: unknown;
  timeoutMs?: number;
  keepTemp?: boolean;
}

const DEFAULT_TIMEOUT_MS = 120_000;

export function resolveBin(): string {
  return process.env.LCEDA_BIN ?? process.env.EASYEDA_BIN ?? 'lceda-pro';
}

export function toPosix(path: string): string {
  return path.replaceAll('\\', '/');
}

interface ExecResult {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  timedOut: boolean;
}

function execute(bin: string, args: string[], timeoutMs: number): Promise<ExecResult> {
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const child = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });

    const finish = (result: ExecResult): void => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve(result);
    };

    timer = setTimeout(() => {
      child.kill();
      finish({ stdout, stderr, exitCode: null, timedOut: true });
    }, timeoutMs);

    child.stdout?.setEncoding('utf8');
    child.stderr?.setEncoding('utf8');
    child.stdout?.on('data', (chunk: string) => {
      stdout += chunk;
    });
    child.stderr?.on('data', (chunk: string) => {
      stderr += chunk;
    });
    child.on('error', (error) => {
      finish({ stdout, stderr: `${stderr}${error.message}`, exitCode: null, timedOut: false });
    });
    child.on('close', (code) => {
      finish({ stdout, stderr, exitCode: code, timedOut: false });
    });
  });
}

function tryParse<T>(text: string): CliEnvelope<T> | null {
  try {
    const value = JSON.parse(text) as unknown;
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    if (!('ok' in value)) return null;
    return value as CliEnvelope<T>;
  } catch {
    return null;
  }
}

export function parseEnvelope<T = unknown>(text: string): CliEnvelope<T> | null {
  const trimmed = text.replace(/^\uFEFF/, '').trim();
  if (!trimmed) return null;

  const direct = tryParse<T>(trimmed);
  if (direct) return direct;

  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start >= 0 && end > start) {
    const sliced = tryParse<T>(trimmed.slice(start, end + 1));
    if (sliced) return sliced;
  }

  const lines = trimmed.split(/\r?\n/);
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const line = lines[index].trim();
    if (!line.startsWith('{')) continue;
    const parsed = tryParse<T>(line);
    if (parsed) return parsed;
  }

  return null;
}

export async function runCli<T = unknown>(args: string[], options: CliOptions = {}): Promise<CliRun<T>> {
  const bin = resolveBin();
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const result = await execute(bin, args, timeoutMs);
  const parsed = parseEnvelope<T>(result.stdout);
  const base = {
    raw: result.stdout,
    stderr: result.stderr,
    exitCode: result.exitCode,
  };

  if (result.timedOut) {
    throw new CliError(`lceda-pro ${args[0] ?? ''} timed out after ${timeoutMs}ms`, 'CLI_TIMEOUT', {
      ok: false,
      ...base,
    });
  }

  if (!parsed) {
    throw new CliError(
      `lceda-pro ${args[0] ?? ''} returned no JSON envelope (exit ${result.exitCode})`,
      'CLI_NO_ENVELOPE',
      { ok: false, ...base },
    );
  }

  return { ...parsed, ...base };
}

export function doctor(options: CliOptions = {}) {
  return runCli<{
    endpoint: string;
    connected: boolean;
    bridgeVersion?: string;
    versionMatch?: boolean;
    resultChannel?: boolean | null;
  }>(['doctor'], options);
}

export function modeQuery(options: CliOptions = {}) {
  return runCli<{ mode: RunMode }>(['mode', 'query'], options);
}

export function sessionList(options: CliOptions = {}) {
  return runCli<SessionInfo[]>(['session', 'list'], options);
}

export function openEditor(path?: string, options: CliOptions & { headless?: boolean } = {}) {
  const args = ['open'];
  if (path) args.push('--path', toPosix(path));
  if (options.headless) args.push('--headless', 'true');
  return runCli<{ sessionId: string }>(args, options);
}

export function closeSession(sessionId: string, destroy = true, options: CliOptions = {}) {
  const args = ['session', 'close', '--session', sessionId];
  if (destroy) args.push('--destroy');
  return runCli<unknown>(args, options);
}

export async function invoke<T = unknown>(
  sessionId: string,
  code: string,
  options: InvokeOptions = {},
): Promise<CliRun<T>> {
  const dir = await mkdtemp(join(tmpdir(), 'lceda-agent-'));
  const file = join(dir, 'invoke.js');
  await writeFile(file, code, 'utf8');

  const args = ['invoke', '--session', sessionId, '--code-file', file];
  if (options.args !== undefined) args.push('--args', JSON.stringify(options.args));
  if (options.timeoutMs !== undefined) args.push('--timeout', String(options.timeoutMs));

  try {
    return await runCli<T>(args, { timeoutMs: (options.timeoutMs ?? DEFAULT_TIMEOUT_MS) + 15_000 });
  } finally {
    if (!options.keepTemp) await rm(dir, { recursive: true, force: true });
  }
}

export function unwrap<T>(run: CliRun<T>): T {
  if (!run.ok) {
    throw new CliError(
      run.error?.message ?? 'lceda-pro returned ok:false',
      run.error?.code ?? 'CLI_NOT_OK',
      run,
    );
  }
  return run.value as T;
}

export function unwrapInvoke<T>(run: CliRun<T>): T {
  const value = unwrap(run);
  if (value && typeof value === 'object' && 'ok' in value && (value as { ok?: boolean }).ok === false) {
    const message =
      (value as { error?: { message?: string } }).error?.message ?? 'invoke ran but the operation failed';
    throw new CliError(message, 'INVOKE_FAILED', run);
  }
  return value;
}

export async function validateFile(
  filePath: string,
  options: CliOptions & { lenient?: boolean; maxProblems?: number } = {},
) {
  const args = ['format', 'validate', '--file', toPosix(filePath)];
  if (options.lenient) args.push('--lenient');
  if (options.maxProblems !== undefined) args.push('--max-problems', String(options.maxProblems));

  const run = await runCli<{
    ok?: boolean;
    summary?: unknown;
    problems?: unknown[];
  }>(args, options);

  unwrap(run);

  const value = run.value;
  if (value && value.ok === false) {
    const count = value.problems?.length ?? 0;
    throw new CliError(`format validation failed with ${count} problem(s)`, 'FORMAT_INVALID', run);
  }
  return value;
}

export interface ArtifactInfo {
  path: string;
  exists: boolean;
  isDirectory: boolean;
  size: number;
  mtime: string | null;
}

export async function inspectArtifact(path: string): Promise<ArtifactInfo> {
  try {
    const info = await stat(path);
    return {
      path,
      exists: true,
      isDirectory: info.isDirectory(),
      size: info.size,
      mtime: info.mtime.toISOString(),
    };
  } catch {
    return { path, exists: false, isDirectory: false, size: 0, mtime: null };
  }
}

export async function assertArtifacts(paths: string[], minBytes = 1): Promise<ArtifactInfo[]> {
  const results = await Promise.all(paths.map(inspectArtifact));
  const bad = results.filter((info) => !info.exists || info.size < minBytes);
  if (bad.length > 0) {
    throw new CliError(
      `missing or empty artifacts: ${bad.map((info) => info.path).join(', ')}`,
      'ARTIFACT_MISSING',
    );
  }
  return results;
}

export interface WaitOptions {
  timeoutMs?: number;
  intervalMs?: number;
  label?: string;
}

export async function waitUntil<T>(
  check: () => Promise<T | false | null | undefined>,
  options: WaitOptions = {},
): Promise<T> {
  const timeoutMs = options.timeoutMs ?? 60_000;
  const intervalMs = options.intervalMs ?? 1_000;
  const deadline = Date.now() + timeoutMs;

  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() >= deadline) {
      throw new CliError(`${options.label ?? 'condition'} not met within ${timeoutMs}ms`, 'WAIT_TIMEOUT');
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}
