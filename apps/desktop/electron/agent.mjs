export const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'env_check',
      description: '检查 lceda-pro 端点连通性、版本匹配、运行模式与会话列表',
      parameters: { type: 'object', properties: {}, additionalProperties: false },
    },
  },
  {
    type: 'function',
    function: {
      name: 'activate_eda',
      description: '把嘉立创 EDA 专业版窗口带到前台',
      parameters: { type: 'object', properties: {}, additionalProperties: false },
    },
  },
  {
    type: 'function',
    function: {
      name: 'list_sessions',
      description: '列出当前所有编辑器会话，含 origin、工程路径与窗口标题',
      parameters: { type: 'object', properties: {}, additionalProperties: false },
    },
  },
  {
    type: 'function',
    function: {
      name: 'close_session',
      description: '关闭一个由 CLI 创建的会话；origin 为 user 的会话会被拒绝',
      parameters: {
        type: 'object',
        properties: { sessionId: { type: 'string', description: '会话 ID' } },
        required: ['sessionId'],
        additionalProperties: false,
      },
    },
  },
];

const MAX_TURNS = 6;

function trimSlash(url) {
  return url.replace(/\/+$/, '');
}

function parseArgs(raw) {
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

/**
 * OpenAI 兼容的对话循环，支持工具调用。不依赖 Electron，便于单测。
 */
export async function runAgent({
  config,
  system,
  messages,
  executeTool,
  fetchImpl = fetch,
  maxTurns = MAX_TURNS,
}) {
  if (!config?.baseURL) throw new Error('缺少 baseURL');
  if (!config?.model) throw new Error('缺少模型名');

  const transcript = [{ role: 'system', content: system }, ...messages];
  const events = [];

  for (let turn = 0; turn < maxTurns; turn += 1) {
    const response = await fetchImpl(`${trimSlash(config.baseURL)}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${config.apiKey ?? ''}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages: transcript,
        tools: TOOLS,
        tool_choice: 'auto',
        temperature: 0.2,
      }),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`模型请求失败 HTTP ${response.status}: ${detail.slice(0, 500)}`);
    }

    const data = await response.json();
    const message = data?.choices?.[0]?.message;
    if (!message) throw new Error('模型返回中没有 message');

    transcript.push(message);
    const calls = message.tool_calls ?? [];

    if (calls.length === 0) {
      return { reply: message.content ?? '', events };
    }

    for (const call of calls) {
      const name = call.function?.name ?? '';
      const args = parseArgs(call.function?.arguments);
      let result;
      try {
        result = await executeTool(name, args);
      } catch (error) {
        result = { ok: false, error: { code: error.code ?? 'TOOL_ERROR', message: error.message } };
      }
      events.push({ name, args, result });
      transcript.push({
        role: 'tool',
        tool_call_id: call.id,
        content: JSON.stringify(result),
      });
    }
  }

  throw new Error(`工具调用超过 ${maxTurns} 轮，已停止`);
}
