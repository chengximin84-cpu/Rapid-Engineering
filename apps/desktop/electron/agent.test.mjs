import test from 'node:test';
import assert from 'node:assert/strict';

import { runAgent } from './agent.mjs';

const config = { baseURL: 'https://example.test/v1', model: 'test-model', apiKey: 'k' };

function reply(content) {
  return {
    ok: true,
    json: async () => ({ choices: [{ message: { role: 'assistant', content } }] }),
  };
}

function toolCall(name, args, id = 'call_1') {
  return {
    ok: true,
    json: async () => ({
      choices: [
        {
          message: {
            role: 'assistant',
            content: null,
            tool_calls: [{ id, type: 'function', function: { name, arguments: JSON.stringify(args) } }],
          },
        },
      ],
    }),
  };
}

test('returns a direct reply without tool calls', async () => {
  const result = await runAgent({
    config,
    system: 'sys',
    messages: [{ role: 'user', content: 'hi' }],
    executeTool: async () => ({}),
    fetchImpl: async () => reply('你好'),
  });
  assert.equal(result.reply, '你好');
  assert.equal(result.events.length, 0);
});

test('executes a tool call and feeds the result back', async () => {
  const replies = [toolCall('env_check', {}), reply('环境正常')];
  const executed = [];

  const result = await runAgent({
    config,
    system: 'sys',
    messages: [{ role: 'user', content: '查环境' }],
    executeTool: async (name, args) => {
      executed.push({ name, args });
      return { ok: true, value: { connected: true } };
    },
    fetchImpl: async () => replies.shift(),
  });

  assert.deepEqual(executed, [{ name: 'env_check', args: {} }]);
  assert.equal(result.events.length, 1);
  assert.equal(result.reply, '环境正常');
});

test('surfaces model HTTP errors', async () => {
  await assert.rejects(
    runAgent({
      config,
      system: 'sys',
      messages: [],
      executeTool: async () => ({}),
      fetchImpl: async () => ({ ok: false, status: 401, text: async () => 'bad key' }),
    }),
    /HTTP 401/,
  );
});

test('reports tool failures back to the model instead of aborting', async () => {
  const replies = [toolCall('close_session', { sessionId: 'x' }), reply('无法关闭')];
  const result = await runAgent({
    config,
    system: 'sys',
    messages: [{ role: 'user', content: '关掉' }],
    executeTool: async () => {
      throw Object.assign(new Error('refusing user session'), { code: 'USER_SESSION' });
    },
    fetchImpl: async () => replies.shift(),
  });

  assert.equal(result.events[0].result.ok, false);
  assert.equal(result.events[0].result.error.code, 'USER_SESSION');
  assert.equal(result.reply, '无法关闭');
});
