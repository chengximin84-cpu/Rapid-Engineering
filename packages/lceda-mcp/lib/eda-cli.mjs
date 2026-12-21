import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';

/**
 * @typedef {Object} SessionInfo
 * @property {string} sessionId
 * @property {number} [renderId]
 * @property {string} [status]
 * @property {boolean} [headless]
 * @property {'cli'|'user'|string} [origin]
 * @property {string|null} [path]
 * @property {string} [title]
 */

/**
 * @typedef {Object} CliRun
 * @property {boolean} ok
 * @property {unknown} [value]
 * @property {{code?: string, message?: string}} [error]
 * @property {unknown[]} [logs]
 * @property {number} [durationMs]
 * @property {string} raw
 * @property {string} stderr
 * @property {number|null} exitCode
 */

const DEFAULT_TIMEOUT_MS = 120_000;

export class CliError extends Error {
  constructor(message, code = 'CLI_ERROR', run) {
    super(message);
    this.name = 'CliError';
    this.code = code;
    this.run = run;
  }
}

let cachedWindowsBin;

function findInWindowsPath(name) {
  const rawPath = process.env.PATH || process.env.Path || '';
  for (const dir of rawPath.split(delimiter)) {
    const trimmed = dir.trim().replace(/^"|"$/g, '');
    if (!trimmed) continue;
    for (const ext of ['.exe', '.cmd', '.bat', '']) {
      const candidate = join(trimmed, `${name}${ext}`);
      try {
        if (existsSync(candidate)) return candidate;
      } catch {}
    }
  }
  return null;
}

function probeWindowsInstallPaths() {
  const dirs = [];
  const localApp = process.env.LOCALAPPDATA;
  const progFiles = process.env.ProgramFiles || 'C:\\Program Files';
  const progFiles86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  if (localApp) {
    dirs.push(join(localApp, 'Programs', 'LCEDA-Pro'));
    dirs.push(join(localApp, 'LCEDA-Pro'));
    dirs.push(join(localApp, 'Programs', 'JLCEDA-Pro'));
    dirs.push(join(localApp, 'Programs', 'EasyEDA-Pro'));
  }
  for (const base of [progFiles, progFiles86, 'C:\\', 'D:\\', 'D:\\Program Files', 'E:\\']) {
    dirs.push(join(base, 'LCEDA-Pro'));
    dirs.push(join(base, 'JLCEDA-Pro'));
    dirs.push(join(base, 'EasyEDA-Pro'));
  }
  const relCandidates = [
    'lceda-pro.exe',
    join('cli', 'lceda-pro.exe'),
    join('resources', 'cli', 'lceda-pro.exe'),
    'easyeda-pro.exe',
  ];
  for (const dir of dirs) {
    for (const rel of relCandidates) {
      const candidate = join(dir, rel);
      try {
        if (existsSync(candidate)) return candidate;
      } catch {}
    }
  }
  return null;
}

export function resolveBin() {
  const explicit = process.env.LCEDA_BIN?.trim() || process.env.EASYEDA_BIN?.trim();
  if (explicit) return explicit;
  if (process.platform !== 'win32') return 'lceda-pro';

  const onPath = findInWindowsPath('lceda-pro');
  if (onPath) return onPath;

  if (cachedWindowsBin !== undefined && (cachedWindowsBin === null || existsSync(cachedWindowsBin))) {
    return cachedWindowsBin || 'lceda-pro';
  }
  cachedWindowsBin = probeWindowsInstallPaths();
  return cachedWindowsBin || 'lceda-pro';
}

export function toPosix(path) {
  return path.replaceAll('\\', '/');
}

function execute(bin, args, timeoutMs) {
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let settled = false;
    let timer;

    const child = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });

    const finish = (result) => {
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
    child.stdout?.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr?.on('data', (chunk) => {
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

function tryParse(text) {
  try {
    const value = JSON.parse(text);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    if (!('ok' in value)) return null;
    return value;
  } catch {
    return null;
  }
}

export function parseEnvelope(text) {
  const trimmed = text.replace(/^\uFEFF/, '').trim();
  if (!trimmed) return null;

  const direct = tryParse(trimmed);
  if (direct) return direct;

  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start >= 0 && end > start) {
    const sliced = tryParse(trimmed.slice(start, end + 1));
    if (sliced) return sliced;
  }

  const lines = trimmed.split(/\r?\n/);
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const line = lines[index].trim();
    if (!line.startsWith('{')) continue;
    const parsed = tryParse(line);
    if (parsed) return parsed;
  }

  return null;
}

/**
 * @param {string[]} args
 * @param {{timeoutMs?: number}} [options]
 * @returns {Promise<CliRun>}
 */
export async function runCli(args, options = {}) {
  const bin = resolveBin();
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const result = await execute(bin, args, timeoutMs);
  const parsed = parseEnvelope(result.stdout);
  const base = { raw: result.stdout, stderr: result.stderr, exitCode: result.exitCode };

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

export function doctor(options = {}) {
  return runCli(['doctor'], options);
}

export function modeQuery(options = {}) {
  return runCli(['mode', 'query'], options);
}

export function sessionList(options = {}) {
  return runCli(['session', 'list'], options);
}

export function activate(options = {}) {
  return runCli(['activate'], options);
}

export function openEditor(path, options = {}) {
  const args = ['open'];
  if (path) args.push('--path', toPosix(path));
  if (options.headless) args.push('--headless', 'true');
  return runCli(args, options);
}

export function closeSession(sessionId, destroy = true, options = {}) {
  const args = ['session', 'close', '--session', sessionId];
  if (destroy) args.push('--destroy');
  return runCli(args, options);
}

export async function invoke(sessionId, code, options = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'lceda-agent-'));
  const file = join(dir, 'invoke.js');
  await writeFile(file, code, 'utf8');

  const args = ['invoke', '--session', sessionId, '--code-file', file];
  if (options.args !== undefined) args.push('--args', JSON.stringify(options.args));
  if (options.timeoutMs !== undefined) args.push('--timeout', String(options.timeoutMs));

  try {
    return await runCli(args, { timeoutMs: (options.timeoutMs ?? DEFAULT_TIMEOUT_MS) + 15_000 });
  } finally {
    if (!options.keepTemp) await rm(dir, { recursive: true, force: true });
  }
}

export function unwrap(run) {
  if (!run.ok) {
    throw new CliError(run.error?.message ?? 'lceda-pro returned ok:false', run.error?.code ?? 'CLI_NOT_OK', run);
  }
  return run.value;
}

export function unwrapInvoke(run) {
  const value = unwrap(run);
  if (value && typeof value === 'object' && 'ok' in value && value.ok === false) {
    throw new CliError(value.error?.message ?? 'invoke ran but the operation failed', 'INVOKE_FAILED', run);
  }
  return value;
}

export function validateFile(filePath, options = {}) {
  const args = ['format', 'validate', '--file', toPosix(filePath)];
  if (options.lenient) args.push('--lenient');
  if (options.maxProblems !== undefined) args.push('--max-problems', String(options.maxProblems));

  return runCli(args, options).then((run) => {
    unwrap(run);
    const value = run.value;
    if (value && value.ok === false) {
      const count = value.problems?.length ?? 0;
      throw new CliError(`format validation failed with ${count} problem(s)`, 'FORMAT_INVALID', run);
    }
    return value;
  });
}

export function docApi(query = {}, options = {}) {
  const args = ['doc', 'api'];
  if (query.search) {
    args.push('--search', String(query.search));
  } else {
    if (query.className) args.push('--class-name', String(query.className));
    if (query.methodName) args.push('--method-name', String(query.methodName));
  }
  return runCli(args, options);
}

export function docFormat(query = {}, options = {}) {
  const args = ['doc', 'format'];
  if (query.search) {
    args.push('--search', String(query.search));
  } else if (query.className) {
    args.push('--class-name', String(query.className));
  }
  return runCli(args, options);
}

/**
 * @param {string} path
 * @returns {Promise<{path: string, exists: boolean, isDirectory: boolean, size: number, mtime: string|null}>}
 */
export async function inspectArtifact(path) {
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

export async function assertArtifacts(paths, minBytes = 1) {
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

export async function waitUntil(check, options = {}) {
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
