#!/usr/bin/env node
import { createInterface } from 'node:readline';

import {
  activate,
  closeSession,
  doctor,
  invoke,
  modeQuery,
  openEditor,
  sessionList,
  unwrap,
  unwrapInvoke,
  validateFile,
} from './lib/eda-cli.mjs';

const SERVER_INFO = { name: 'lceda-pro', version: '0.1.0' };
const PROTOCOL_VERSION = '2024-11-05';

const SESSION_ID = {
  type: 'string',
  description: '会话 ID，来自 lceda_list_sessions。',
};

const TOOLS = [
  {
    name: 'lceda_env_check',
    description:
      '检查本机 lceda-pro 桥接状态：是否连上、版本是否匹配、当前模式（必须是 HALF_OFFLINE）以及现有会话列表。任何写操作前先调用。',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'lceda_list_sessions',
    description: '列出 lceda-pro 当前打开的编辑器会话，含 sessionId、origin（user/cli）、路径与标题。',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'lceda_activate',
    description: '唤起桌面版嘉立创EDA专业版客户端。不会关闭任何会话。',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'lceda_open',
    description: '用 lceda-pro 打开一个工程文件或目录。headless=true 时不弹出窗口，供脚本会话使用。',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: '工程文件或目录路径，允许 Windows 反斜杠。' },
        headless: { type: 'boolean', description: '是否无界面打开。默认 false。' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'lceda_close_session',
    description:
      '关闭一个由 CLI 创建的会话。origin 为 user 的会话会被拒绝，绝不主动关闭用户自己打开的窗口。',
    inputSchema: {
      type: 'object',
      properties: { sessionId: SESSION_ID },
      required: ['sessionId'],
      additionalProperties: false,
    },
  },
  {
    name: 'lceda_invoke',
    description:
      '在指定会话里执行一段嘉立创EDA JS 脚本（经临时文件传入，不走命令行）。返回前会检查业务结果：value.ok=false 会作为工具错误抛出。脚本必须先在计划里说明。',
    inputSchema: {
      type: 'object',
      properties: {
        sessionId: SESSION_ID,
        code: { type: 'string', description: '要执行的 JavaScript 源码。' },
        args: { description: '传给脚本的 JSON 参数（对象或数组）。' },
        timeoutMs: { type: 'number', description: '超时毫秒数，默认 120000。' },
      },
      required: ['sessionId', 'code'],
      additionalProperties: false,
    },
  },
  {
    name: 'lceda_format_validate',
    description:
      '用 lceda-pro 的 format validate 校验工程文件语法。返回问题列表；有 blocking 问题时抛错。',
    inputSchema: {
      type: 'object',
      properties: {
        filePath: { type: 'string', description: '要校验的工程文件路径。' },
        lenient: { type: 'boolean', description: '宽松模式。默认 false。' },
        maxProblems: { type: 'number', description: '最多返回的问题数。' },
      },
      required: ['filePath'],
      additionalProperties: false,
    },
  },
];

async function envCheck() {
  const [health, mode, sessions] = await Promise.all([doctor(), modeQuery(), sessionList()]);
  return {
    endpoint: health.value?.endpoint ?? null,
    connected: Boolean(health.value?.connected),
    versionMatch: Boolean(health.value?.versionMatch),
    bridgeVersion: health.value?.bridgeVersion ?? null,
    mode: mode.value?.mode ?? null,
    halfOffline: mode.value?.mode === 'HALF_OFFLINE',
    sessions: unwrap(sessions) ?? [],
  };
}

async function closeOwnedSession(sessionId) {
  if (!sessionId) throw Object.assign(new Error('sessionId 不能为空'), { code: 'BAD_ARGUMENT' });
  const sessions = unwrap(await sessionList()) ?? [];
  const target = sessions.find((item) => item.sessionId === sessionId);
  if (!target) throw Object.assign(new Error(`会话不存在：${sessionId}`), { code: 'SESSION_NOT_FOUND' });
  if (target.origin === 'user') {
    throw Object.assign(new Error('拒绝关闭用户自己打开的会话'), { code: 'USER_SESSION' });
  }
  unwrap(await closeSession(sessionId, true));
  return { closed: sessionId };
}

async function callTool(name, args = {}) {
  switch (name) {
    case 'lceda_env_check':
      return envCheck();
    case 'lceda_list_sessions':
      return unwrap(await sessionList()) ?? [];
    case 'lceda_activate':
      unwrap(await activate());
      return { activated: true };
    case 'lceda_open':
      return unwrap(await openEditor(args.path, { headless: args.headless === true })) ?? { opened: args.path ?? null };
    case 'lceda_close_session':
      return closeOwnedSession(String(args.sessionId ?? ''));
    case 'lceda_invoke':
      if (typeof args.code !== 'string' || !args.code.trim()) {
        throw Object.assign(new Error('code 不能为空'), { code: 'BAD_ARGUMENT' });
      }
      return unwrapInvoke(
        await invoke(String(args.sessionId ?? ''), args.code, {
          args: args.args,
          timeoutMs: typeof args.timeoutMs === 'number' ? args.timeoutMs : undefined,
        }),
      );
    case 'lceda_format_validate':
      return validateFile(String(args.filePath ?? ''), {
        lenient: args.lenient === true,
        maxProblems: typeof args.maxProblems === 'number' ? args.maxProblems : undefined,
      });
    default:
      throw Object.assign(new Error(`未知工具：${name}`), { code: 'UNKNOWN_TOOL' });
  }
}

function reply(id, result) {
  process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, result })}\n`);
}

function replyError(id, error) {
  process.stdout.write(
    `${JSON.stringify({
      jsonrpc: '2.0',
      id,
      error: { code: -32000, message: error?.message ?? String(error), data: { code: error?.code ?? 'ERROR' } },
    })}\n`,
  );
}

async function handle(message) {
  const { id, method, params } = message;
  if (method === undefined) return;
  if (id === undefined) return;

  if (method === 'initialize') {
    reply(id, {
      protocolVersion: params?.protocolVersion ?? PROTOCOL_VERSION,
      capabilities: { tools: { listChanged: false } },
      serverInfo: SERVER_INFO,
    });
    return;
  }
  if (method === 'ping') {
    reply(id, {});
    return;
  }
  if (method === 'tools/list') {
    reply(id, { tools: TOOLS });
    return;
  }
  if (method === 'tools/call') {
    const name = params?.name;
    const tool = TOOLS.find((item) => item.name === name);
    if (!tool) {
      replyError(id, Object.assign(new Error(`未知工具：${name}`), { code: 'UNKNOWN_TOOL' }));
      return;
    }
    try {
      const value = await callTool(name, params?.arguments ?? {});
      reply(id, {
        content: [{ type: 'text', text: JSON.stringify(value, null, 2) }],
        isError: false,
      });
    } catch (error) {
      reply(id, {
        content: [{ type: 'text', text: `${error?.code ?? 'ERROR'}: ${error?.message ?? String(error)}` }],
        isError: true,
      });
    }
    return;
  }
  replyError(id, Object.assign(new Error(`不支持的方法：${method}`), { code: 'METHOD_NOT_FOUND' }));
}

const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
lines.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let message;
  try {
    message = JSON.parse(trimmed);
  } catch {
    return;
  }
  void handle(message);
});

process.on('SIGTERM', () => process.exit(0));
process.on('SIGINT', () => process.exit(0));
