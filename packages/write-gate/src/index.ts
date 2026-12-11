import { execFile } from 'node:child_process';

function git(dir: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      'git',
      ['-C', dir, ...args],
      { maxBuffer: 16 * 1024 * 1024, windowsHide: true, encoding: 'utf8' },
      (error, stdout, stderr) => {
        if (error) {
          reject(new Error(stderr.trim() || error.message));
          return;
        }
        resolve(stdout.trim());
      },
    );
  });
}

export async function isRepo(dir: string): Promise<boolean> {
  try {
    await git(dir, ['rev-parse', '--git-dir']);
    return true;
  } catch {
    return false;
  }
}

export async function ensureRepo(dir: string): Promise<void> {
  if (await isRepo(dir)) return;
  await git(dir, ['init']);
}

export async function currentRef(dir: string): Promise<string> {
  return git(dir, ['rev-parse', 'HEAD']);
}

export async function hasChanges(dir: string): Promise<boolean> {
  const status = await git(dir, ['status', '--porcelain']);
  return status.length > 0;
}

export async function snapshot(dir: string, message: string): Promise<string> {
  await ensureRepo(dir);
  await git(dir, ['add', '-A']);
  if (await hasChanges(dir)) {
    await git(dir, ['commit', '-m', message]);
  }
  return currentRef(dir);
}

export async function diffStat(dir: string, ref: string): Promise<string> {
  return git(dir, ['diff', '--stat', `${ref}..HEAD`]);
}

// 受控工作区专用：丢弃快照之后的全部改动（含未跟踪文件）。
export async function rollbackToSnapshot(dir: string, ref: string): Promise<string> {
  await ensureRepo(dir);
  await git(dir, ['reset', '--hard', ref]);
  await git(dir, ['clean', '-fd']);
  return currentRef(dir);
}

export async function withSnapshot<T>(
  dir: string,
  label: string,
  task: () => Promise<T>,
): Promise<{ result: T; before: string; after: string }> {
  const before = await snapshot(dir, `${label} [before]`);
  try {
    const result = await task();
    const after = await snapshot(dir, `${label} [after]`);
    return { result, before, after };
  } catch (error) {
    await rollbackToSnapshot(dir, before);
    throw error;
  }
}
