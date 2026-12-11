import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CliError,
  parseEnvelope,
  toPosix,
  unwrap,
  unwrapInvoke,
  type CliRun,
} from './index.ts';

function run<T>(partial: Partial<CliRun<T>>): CliRun<T> {
  return { ok: true, raw: '', stderr: '', exitCode: 0, ...partial };
}

test('parses a plain JSON envelope', () => {
  const parsed = parseEnvelope('{"ok":true,"value":{"sessionId":"abc"},"durationMs":3}');
  assert.equal(parsed?.ok, true);
  assert.equal((parsed?.value as { sessionId: string }).sessionId, 'abc');
});

test('skips leading noise and trailing log lines', () => {
  const raw = 'starting bridge\n{"ok":false,"error":{"code":"X","message":"boom"}}\nwarning: extra\n';
  const parsed = parseEnvelope(raw);
  assert.equal(parsed?.ok, false);
  assert.equal(parsed?.error?.code, 'X');
});

test('returns null when there is no envelope', () => {
  assert.equal(parseEnvelope('not json at all'), null);
  assert.equal(parseEnvelope(''), null);
  assert.equal(parseEnvelope('{}'), null);
});

test('unwrap throws with the CLI error code', () => {
  assert.throws(
    () => unwrap(run({ ok: false, error: { code: 'SESSION_NOT_FOUND', message: 'gone' } })),
    (error: unknown) => error instanceof CliError && error.code === 'SESSION_NOT_FOUND',
  );
});

test('unwrapInvoke also fails on business-level ok:false', () => {
  assert.throws(
    () => unwrapInvoke(run({ value: { ok: false, error: { message: 'drc failed' } } })),
    (error: unknown) => error instanceof CliError && error.code === 'INVOKE_FAILED',
  );
});

test('unwrapInvoke allows null and plain values', () => {
  assert.equal(unwrapInvoke(run({ value: null })), null);
  assert.equal(unwrapInvoke(run({ value: 42 })), 42);
});

test('toPosix normalizes windows paths', () => {
  assert.equal(toPosix('D:\\proj\\Board\\Board.eprj3'), 'D:/proj/Board/Board.eprj3');
});
