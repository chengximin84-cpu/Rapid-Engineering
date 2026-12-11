import { useEffect, useMemo, useRef, useState } from 'react';

import { bridge, isPreview } from './lib/bridge';
import type { AppConfig, Bot, ChatMessage, EnvState, SessionInfo, ToolEvent } from './lib/types';

const FALLBACK_EDA_URL = 'https://pro.lceda.cn/editor';

const TONE: Record<string, string> = {
  orchestrator: '#2f6fe8',
  sourcing: '#b07514',
  schematic: '#7a4fd8',
  pcb: '#168f60',
  verify: '#0f7f8c',
  revision: '#d1456b',
};

const STARTERS: Record<string, string[]> = {
  orchestrator: [
    '检查 EDA 环境，告诉我当前模式和会话状态',
    '我有一块 Type-C 供电的 555 呼吸灯板想验证，先帮我确认环境',
  ],
  sourcing: ['按基础库优先、现货 100% 的规则，帮我准备 555 呼吸灯板的选型清单'],
  schematic: ['确认环境后，说明你会怎样分批放件并校验引脚坐标'],
  pcb: ['说明这块板的板框、布局和布线顺序，以及会自动跳到哪一步'],
  verify: ['列出你会优先修复的 DRC 违例类型和策略'],
  revision: ['演示一次“灯珠改贴片”的增量改版流程'],
};

const CASES = [
  {
    id: '01',
    name: '555 呼吸灯',
    kind: '模拟',
    prompt: '按案例 01 做一块 Type-C 供电的 555 呼吸灯板：先确认环境与工程信息，再给选型、原理图和 PCB 计划。',
  },
  {
    id: '02',
    name: 'ESP32-C3 传感器',
    kind: 'MCU',
    prompt: '按案例 02 做一块 ESP32-C3 温湿度传感器板：先确认环境与工程信息，再给选型、原理图和 PCB 计划。',
  },
  {
    id: '03',
    name: '锂电池升压',
    kind: '电源',
    prompt: '按案例 03 做一块锂电池升压输出板：先确认环境与工程信息，再给选型、原理图和 PCB 计划。',
  },
];

const BOT_GLYPHS: Record<string, React.ReactNode> = {
  orchestrator: (
    <>
      <circle cx="6" cy="6" r="2.2" />
      <circle cx="18" cy="6" r="2.2" />
      <circle cx="12" cy="18" r="2.2" />
      <path d="M6 8.2v2.3a3 3 0 0 0 3 3h6a3 3 0 0 0 3-3V8.2M12 13.5v2.3" />
    </>
  ),
  sourcing: (
    <>
      <path d="M21 8.4 12 3 3 8.4v7.2L12 21l9-5.4V8.4Z" />
      <path d="M3.4 8.6 12 13.4l8.6-4.8M12 13.4V21" />
    </>
  ),
  schematic: (
    <>
      <rect x="7" y="7" width="10" height="10" rx="2" />
      <path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4" />
    </>
  ),
  pcb: (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="3" />
      <path d="M7.5 7.5h3.2v3.2H7.5zM13.3 13.3h3.2v3.2h-3.2zM10.7 9.1h3.2v4.2" />
    </>
  ),
  verify: (
    <>
      <path d="M12 3 5 6v5c0 4.4 3 7.6 7 9 4-1.4 7-4.6 7-9V6l-7-3Z" />
      <path d="m8.8 11.6 2.2 2.2 4.2-4.4" />
    </>
  ),
  revision: (
    <>
      <path d="M20 11a8 8 0 1 0-2.4 5.7" />
      <path d="M20 5v6h-6" />
    </>
  ),
};

const GLYPH = {
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.55-1.11 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34h.08a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87v.08a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.55 1Z" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 11a8 8 0 1 0-2.4 5.7" />
      <path d="M20 5v6h-6" />
    </>
  ),
  external: (
    <>
      <path d="M14 4h6v6M20 4l-9 9" />
      <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
    </>
  ),
  send: <path d="M12 19V5M6 11l6-6 6 6" />,
  monitor: (
    <>
      <rect x="3" y="4" width="18" height="13" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </>
  ),
  chat: <path d="M21 12a8 8 0 0 1-8 8H4l2.2-3.2A8 8 0 1 1 21 12Z" />,
  plug: (
    <>
      <path d="M9 3v6M15 3v6M7 9h10v3a5 5 0 0 1-10 0V9Z" />
      <path d="M12 17v4" />
    </>
  ),
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  check: <path d="m5 12.5 4.5 4.5L19 7" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
};

function SvgIcon({ children, size = 16 }: { children: React.ReactNode; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {children}
    </svg>
  );
}

function BotGlyph({ id, size = 15 }: { id: string; size?: number }) {
  return <SvgIcon size={size}>{BOT_GLYPHS[id] ?? BOT_GLYPHS.orchestrator}</SvgIcon>;
}

function tone(id: string): React.CSSProperties {
  return { '--tone': TONE[id] ?? '#98a2b3' } as React.CSSProperties;
}

function uid(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
}

function clock(at: number): string {
  return new Date(at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
}

function hostOf(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.host}${parsed.pathname.replace(/\/$/, '')}`;
  } catch {
    return url;
  }
}

function loadHistories(): Record<string, ChatMessage[]> {
  try {
    return JSON.parse(localStorage.getItem('lceda.histories') ?? '{}') as Record<string, ChatMessage[]>;
  } catch {
    return {};
  }
}

function ToolCard({ tool }: { tool: ToolEvent }) {
  const ok = tool.result?.ok !== false;
  const hasArgs = Object.keys(tool.args ?? {}).length > 0;
  const errorText = tool.result?.error?.message;
  return (
    <details className={`tool ${ok ? 'ok' : 'fail'}`} open={ok ? undefined : true}>
      <summary>
        <SvgIcon size={13}>
          <path d="M4 5v6h6M20 19v-6h-6" />
          <path d="M5.6 15A7 7 0 0 0 18.4 9M18.4 9H20M5.6 15H4" />
        </SvgIcon>
        <b>{tool.name}</b>
        <span className="tool-state">{errorText ?? (ok ? '执行完成' : '执行失败')}</span>
        <span className={`badge ${ok ? 'ok' : 'err'}`}>{ok ? 'OK' : 'FAIL'}</span>
      </summary>
      <div className="tool-body">
        {hasArgs && (
          <>
            <div className="tool-label">参数</div>
            <pre>{JSON.stringify(tool.args, null, 2)}</pre>
          </>
        )}
        <div className="tool-label">结果</div>
        <pre>{JSON.stringify(tool.result, null, 2).slice(0, 2200)}</pre>
      </div>
    </details>
  );
}

export default function App() {
  const [bots, setBots] = useState<Bot[]>([]);
  const [activeId, setActiveId] = useState('');
  const [env, setEnv] = useState<EnvState | null>(null);
  const [envError, setEnvError] = useState('');
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [histories, setHistories] = useState<Record<string, ChatMessage[]>>(loadHistories);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tab, setTab] = useState<'editor' | 'sessions'>('editor');
  const [edaWidth, setEdaWidth] = useState(() => {
    const saved = Number(localStorage.getItem('lceda.edaWidth'));
    const base = Number.isFinite(saved) && saved >= 380 ? saved : 560;
    return Math.min(base, Math.max(380, Math.round(window.innerWidth * 0.46)));
  });
  const scrollRef = useRef<HTMLDivElement>(null);
  const edaSlotRef = useRef<HTMLDivElement>(null);

  const messages = histories[activeId] ?? [];
  const activeBot = useMemo(() => bots.find((bot) => bot.id === activeId), [bots, activeId]);
  const sessions = env?.sessions ?? [];
  const edaUrl = config?.edaUrl || FALLBACK_EDA_URL;

  useEffect(() => {
    void bootstrap();
  }, []);

  useEffect(() => {
    localStorage.setItem('lceda.histories', JSON.stringify(histories));
  }, [histories]);

  useEffect(() => {
    localStorage.setItem('lceda.edaWidth', String(Math.round(edaWidth)));
  }, [edaWidth]);

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages.length, busy]);

  useEffect(() => {
    if (isPreview) return;
    void bridge.navigateEda(edaUrl);
  }, [edaUrl]);

  useEffect(() => {
    if (isPreview) return;
    const slot = edaSlotRef.current;
    const hidden = tab !== 'editor' || settingsOpen;
    if (hidden || !slot) {
      void bridge.setEdaBounds(null);
      return;
    }
    const sync = () => {
      const rect = slot.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return;
      void bridge.setEdaBounds({
        x: rect.left,
        y: rect.top,
        width: rect.width,
        height: rect.height,
      });
    };
    const observer = new ResizeObserver(sync);
    observer.observe(slot);
    window.addEventListener('resize', sync);
    sync();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', sync);
    };
  }, [tab, settingsOpen]);

  async function bootstrap() {
    const [botsRes, configRes] = await Promise.all([bridge.listBots(), bridge.getConfig()]);
    if (botsRes.ok && botsRes.value) {
      setBots(botsRes.value);
      setActiveId((prev) => prev || botsRes.value?.[0]?.id || '');
    }
    if (configRes.ok && configRes.value) setConfig(configRes.value);
    await refreshEnv();
  }

  async function refreshEnv() {
    const res = await bridge.envCheck();
    if (res.ok && res.value) {
      setEnv(res.value);
      setEnvError('');
    } else {
      setEnv(null);
      setEnvError(res.error?.message ?? '环境检查失败');
    }
  }

  function push(botId: string, message: ChatMessage) {
    setHistories((prev) => ({ ...prev, [botId]: [...(prev[botId] ?? []), message] }));
  }

  async function send(text?: string) {
    const content = (text ?? input).trim();
    if (!content || busy || !activeId) return;
    if (!config?.apiKey) {
      setSettingsOpen(true);
      return;
    }

    const botId = activeId;
    const userMessage: ChatMessage = { id: uid(), role: 'user', content, at: Date.now() };
    const history = [...(histories[botId] ?? []), userMessage];
    setHistories((prev) => ({ ...prev, [botId]: history }));
    setInput('');
    setBusy(true);

    try {
      const apiMessages = history.map((item) => ({
        role: item.role as 'user' | 'assistant',
        content: item.content,
      }));
      const res = await bridge.send({ botId, messages: apiMessages });
      if (!res.ok || !res.value) {
        push(botId, {
          id: uid(),
          role: 'system',
          content: `调用失败：${res.error?.message ?? '未知错误'}`,
          at: Date.now(),
        });
        return;
      }
      for (const event of res.value.events) {
        push(botId, { id: uid(), role: 'system', content: event.name, tool: event, at: Date.now() });
      }
      push(botId, { id: uid(), role: 'assistant', content: res.value.reply, at: Date.now() });
      void refreshEnv();
    } catch (error) {
      push(botId, {
        id: uid(),
        role: 'system',
        content: `异常：${(error as Error).message}`,
        at: Date.now(),
      });
    } finally {
      setBusy(false);
    }
  }

  async function activateEda() {
    const res = await bridge.activateEda();
    if (!res.ok) setEnvError(res.error?.message ?? '唤起失败');
    await refreshEnv();
  }

  async function closeSession(sessionId: string) {
    if (!window.confirm('关闭这个 CLI 创建的会话？')) return;
    const res = await bridge.closeSession(sessionId);
    if (!res.ok) window.alert(res.error?.message ?? '关闭失败');
    await refreshEnv();
  }

  function openExternal(url: string) {
    void bridge.openExternal(url);
  }

  function reloadEditor() {
    void bridge.reloadEda();
  }

  function startResize(event: React.PointerEvent) {
    if (event.button !== 0) return;
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = edaWidth;
    const onMove = (moveEvent: PointerEvent) => {
      const max = Math.max(380, window.innerWidth - 760);
      const next = Math.min(Math.max(startWidth - (moveEvent.clientX - startX), 380), max);
      setEdaWidth(next);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  function onComposerKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void send();
    }
  }

  return (
    <div
      className="app"
      style={{ gridTemplateColumns: `236px minmax(0, 1fr) 6px ${edaWidth}px` }}
    >
      <div className="titlebar">
        <span className="tb-logo">极</span>
        <span className="tb-name">lceda-agent</span>
        <span className="tb-sep" />
        <span className="tb-sub">极速工程</span>
      </div>

      <aside className="sidebar">
        <div className="brand">
          <div className="brand-logo">极</div>
          <div>
            <div className="brand-name">极速工程</div>
            <div className="brand-sub">lceda-agent</div>
          </div>
        </div>

        <div className="side-section">
          <div className="side-label">
            <span>Bots</span>
            <span>{bots.length}</span>
          </div>
          <div className="bot-list">
            {bots.map((bot) => (
              <button
                key={bot.id}
                className={`bot-row ${bot.id === activeId ? 'active' : ''}`}
                onClick={() => setActiveId(bot.id)}
                title={`${bot.name} · ${bot.phase}`}
              >
                <span className="bot-ico" style={tone(bot.id)}>
                  <BotGlyph id={bot.id} />
                </span>
                <span className="bot-meta">
                  <span className="bot-name">{bot.name}</span>
                  <span className="bot-phase">{bot.phase}</span>
                </span>
                {bot.id === activeId && <span className="active-bar" />}
              </button>
            ))}
          </div>
        </div>

        <div className="side-section">
          <div className="side-label">
            <span>验收案例</span>
            <span>{CASES.length}</span>
          </div>
          <div className="case-list">
            {CASES.map((item) => (
              <button
                key={item.id}
                className="case-row"
                onClick={() => {
                  setActiveId('orchestrator');
                  setInput(item.prompt);
                }}
                title={item.prompt}
              >
                <span className="case-id">{item.id}</span>
                <span className="case-name">{item.name}</span>
                <span className="case-kind">{item.kind}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="side-section">
          <div className="side-label"><span>工作区</span></div>
          <button className="ws-card" onClick={() => setTab('sessions')}>
            <span className={`dot ${env?.connected ? 'ok' : 'err'}`} />
            <span className="ws-text">
              <b>{env?.connected ? 'EDA 已连接' : env ? 'EDA 未连接' : '检查中…'}</b>
              <small>{env?.mode === 'HALF_OFFLINE' ? '半离线模式' : env?.mode ?? 'lceda-pro doctor'}</small>
            </span>
            <SvgIcon size={13}>{GLYPH.arrow}</SvgIcon>
          </button>
          <button className="ws-card" onClick={() => setTab('sessions')}>
            <SvgIcon size={14}>{GLYPH.chat}</SvgIcon>
            <span className="ws-text">
              <b>会话 {sessions.length}</b>
              <small>{sessions.some((s) => s.origin === 'user') ? '含用户手动打开的会话' : '没有用户会话'}</small>
            </span>
            <SvgIcon size={13}>{GLYPH.arrow}</SvgIcon>
          </button>
        </div>

        <div className="side-foot">
          {isPreview && <span className="preview-tag">浏览器预览 · 工具不可用</span>}
          <button className="foot-btn" onClick={() => setSettingsOpen(true)}>
            <SvgIcon size={14}>{GLYPH.settings}</SvgIcon>
            设置与模型
          </button>
        </div>
      </aside>

      <main className="chat">
        <header className="chat-head">
          <span className="bot-ico head" style={tone(activeId)}>
            <BotGlyph id={activeId} size={16} />
          </span>
          <span className="chat-title">{activeBot?.name ?? '选择 Bot'}</span>
          <span className="phase-pill">{activeBot?.phase ?? 'SPEC'}</span>
          <div className="chat-head-actions">
            <button className="env-chip" onClick={() => setTab('sessions')} title="查看连接与会话">
              <span className={`dot ${env?.connected ? 'ok' : 'err'}`} />
              {env?.mode === 'HALF_OFFLINE' ? '半离线' : env?.mode ?? '未连接'}
              <span className="sep" />
              {sessions.length} 会话
            </button>
            <button className="icon-btn" title="重新检查环境" onClick={() => void refreshEnv()}>
              <SvgIcon size={15}>{GLYPH.refresh}</SvgIcon>
            </button>
            <button className="icon-btn" title="设置" onClick={() => setSettingsOpen(true)}>
              <SvgIcon size={15}>{GLYPH.settings}</SvgIcon>
            </button>
          </div>
        </header>

        <div className="timeline" ref={scrollRef}>
          <div className="timeline-inner">
            {messages.length === 0 ? (
              <div className="empty">
                <div className="empty-ico"><BotGlyph id={activeId} size={20} /></div>
                <h1>{activeBot?.name ?? '极速工程'}</h1>
                <p className="lede">
                  一句话需求，产出可编辑、可校验、可下单的嘉立创EDA工程。
                  先确认环境与工程信息，再动工程；所有写操作先出计划与 diff。
                </p>
                <div className="env-chips">
                  <span className={`chip ${env?.connected ? 'ok' : 'err'}`}>
                    <span className={`dot ${env?.connected ? 'ok' : 'err'}`} />
                    {env?.connected ? 'lceda-pro 已连接' : 'lceda-pro 未连接'}
                  </span>
                  <span className="chip">{env?.mode ?? '模式未知'}</span>
                  <span className="chip">{sessions.length} 个会话</span>
                </div>
                <div className="starters">
                  {(STARTERS[activeId] ?? []).map((text) => (
                    <button key={text} className="starter" onClick={() => void send(text)}>
                      <SvgIcon size={14}>{GLYPH.arrow}</SvgIcon>
                      <span>{text}</span>
                    </button>
                  ))}
                </div>
                {!config?.apiKey && (
                  <p className="hint">还没配置模型 Key，点左下「设置与模型」填入后即可对话。</p>
                )}
              </div>
            ) : (
              messages.map((message) =>
                message.tool ? (
                  <ToolCard key={message.id} tool={message.tool} />
                ) : (
                  <div key={message.id} className={`msg ${message.role}`}>
                    {message.role === 'assistant' && (
                      <span className="bot-ico msg-ava" style={tone(activeId)}>
                        <BotGlyph id={activeId} size={13} />
                      </span>
                    )}
                    <div className="msg-main">
                      <div className="msg-meta">
                        {message.role === 'user' ? '你' : message.role === 'assistant' ? activeBot?.name ?? 'Bot' : '系统'}
                        <span>·</span>
                        {clock(message.at)}
                      </div>
                      <div className="msg-body">{message.content}</div>
                    </div>
                  </div>
                ),
              )
            )}
            {busy && (
              <div className="msg assistant">
                <span className="bot-ico msg-ava" style={tone(activeId)}>
                  <BotGlyph id={activeId} size={13} />
                </span>
                <div className="msg-main">
                  <div className="msg-meta">{activeBot?.name ?? 'Bot'}</div>
                  <div className="msg-body typing">正在调用工具与模型…</div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="composer-wrap">
          <div className="composer">
            <textarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={onComposerKeyDown}
              placeholder={config?.apiKey ? '描述需求，或让 Bot 先检查环境…' : '先配置模型 Key 再对话'}
              rows={2}
              disabled={busy}
            />
            <div className="composer-bar">
              <span className="composer-hint">
                <span className={`dot ${env?.connected ? 'ok' : 'err'}`} />
                {config?.apiKey ? `${config.model} · 工具：环境 / 会话 / EDA` : '未配置模型'}
              </span>
              <button
                className="send-btn"
                onClick={() => void send()}
                disabled={busy || !input.trim()}
                title="发送（Enter）"
              >
                <SvgIcon size={15}>{GLYPH.send}</SvgIcon>
              </button>
            </div>
          </div>
          <div className="composer-foot">Enter 发送 · Shift+Enter 换行 · 写操作需人确认后执行</div>
        </div>
      </main>

      <div className="splitter" onPointerDown={startResize} title="拖动调整宽度" />

      <aside className="eda-panel">
        <div className="eda-head">
          <div className="eda-tabs">
            <button className={`eda-tab ${tab === 'editor' ? 'on' : ''}`} onClick={() => setTab('editor')}>
              <SvgIcon size={13}>{GLYPH.monitor}</SvgIcon>
              编辑器
            </button>
            <button className={`eda-tab ${tab === 'sessions' ? 'on' : ''}`} onClick={() => setTab('sessions')}>
              <SvgIcon size={13}>{GLYPH.plug}</SvgIcon>
              会话
              {sessions.length > 0 && <em>{sessions.length}</em>}
            </button>
          </div>
          <div className="eda-actions">
            {tab === 'editor' && (
              <>
                <button className="icon-btn" title="刷新内嵌页面" onClick={reloadEditor}>
                  <SvgIcon size={14}>{GLYPH.refresh}</SvgIcon>
                </button>
                <button className="icon-btn" title="在系统浏览器打开" onClick={() => openExternal(edaUrl)}>
                  <SvgIcon size={14}>{GLYPH.external}</SvgIcon>
                </button>
              </>
            )}
          </div>
        </div>

        {tab === 'editor' ? (
          <div className="eda-view">
            <div className="browser-bar">
              <span className="jlc-dot">JLC</span>
              <span className="addr" title={edaUrl}>{hostOf(edaUrl)}</span>
              <span className={`dot ${env?.connected ? 'ok' : 'err'}`} />
            </div>
            {isPreview ? (
              <div className="preview-pane">
                <div className="preview-card">
                  <div className="jlc-mark">JLC</div>
                  <h3>嘉立创EDA 内嵌面板</h3>
                  <p>
                    桌面端会在这里用内嵌浏览器加载
                    <code>pro.lceda.cn/editor</code>，登录态独立持久化，可与左侧对话同屏操作。
                  </p>
                  <p className="dim">当前是浏览器预览，未加载远程页面。</p>
                  <div className="preview-actions">
                    <button className="primary" onClick={() => openExternal(edaUrl)}>在浏览器打开</button>
                    <button onClick={() => void activateEda()}>唤起桌面客户端</button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="eda-slot" ref={edaSlotRef}>
                <div className="eda-loading">正在加载嘉立创EDA…</div>
              </div>
            )}
          </div>
        ) : (
          <div className="pane">
            <section className="pane-block">
              <div className="pane-title">
                <span>连接</span>
                <span className={`dot ${env?.connected ? 'ok' : 'err'}`} />
              </div>
              <div className="kv"><span>端点</span><b>{env?.endpoint ?? '—'}</b></div>
              <div className="kv"><span>模式</span><b>{env?.mode ?? '—'}</b></div>
              <div className="kv"><span>桥版本</span><b>{env?.bridgeVersion ?? '—'}</b></div>
              <div className="kv"><span>版本匹配</span><b>{env ? (env.versionMatch ? '是' : '否') : '—'}</b></div>
              <div className="btn-row">
                <button onClick={() => void activateEda()}>唤起桌面客户端</button>
                <button onClick={() => void refreshEnv()}>重新检查</button>
              </div>
              {envError && <p className="error">{envError}</p>}
            </section>

            <section className="pane-block">
              <div className="pane-title">
                <span>会话</span>
                <span className="count">{sessions.length}</span>
              </div>
              {sessions.length === 0 ? (
                <p className="muted">没有打开的会话。Bot 创建的会话会出现在这里。</p>
              ) : (
                <ul className="sessions">
                  {sessions.map((session: SessionInfo) => (
                    <li key={session.sessionId}>
                      <div className="session-top">
                        <span className={`tag ${session.origin === 'user' ? 'user' : 'cli'}`}>
                          {session.origin === 'user' ? '用户' : 'CLI'}
                        </span>
                        <span className="session-path">{session.path ?? '(裸编辑器)'}</span>
                      </div>
                      <div className="session-meta">{session.title ?? session.sessionId}</div>
                      {session.origin !== 'user' && (
                        <button className="link danger" onClick={() => void closeSession(session.sessionId)}>
                          关闭会话
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="pane-block">
              <div className="pane-title"><span>模型</span></div>
              <div className="kv"><span>Base URL</span><b title={config?.baseURL}>{config?.baseURL || '—'}</b></div>
              <div className="kv"><span>模型</span><b>{config?.model || '—'}</b></div>
              <div className="kv"><span>Key</span><b>{config?.apiKey ? '已配置' : '未配置'}</b></div>
              <div className="kv"><span>工程目录</span><b title={config?.projectRoot}>{config?.projectRoot || '未设置'}</b></div>
            </section>

            <button className="pane-link" onClick={() => setSettingsOpen(true)}>
              <SvgIcon size={13}>{GLYPH.settings}</SvgIcon>
              打开设置
            </button>
          </div>
        )}
      </aside>

      {settingsOpen && config && (
        <SettingsDialog
          config={config}
          onClose={() => setSettingsOpen(false)}
          onSaved={(next) => {
            setConfig(next);
            setSettingsOpen(false);
          }}
        />
      )}
    </div>
  );
}

function SettingsDialog({
  config,
  onClose,
  onSaved,
}: {
  config: AppConfig;
  onClose: () => void;
  onSaved: (config: AppConfig) => void;
}) {
  const [form, setForm] = useState<AppConfig>(config);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    setError('');
    const res = await bridge.setConfig(form);
    setSaving(false);
    if (res.ok && res.value) onSaved(res.value);
    else setError(res.error?.message ?? '保存失败');
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="dialog" onClick={(event) => event.stopPropagation()}>
        <div className="dialog-head">
          <h2>模型与路径</h2>
          <button className="icon-btn" onClick={onClose} title="关闭">
            <SvgIcon size={14}>{GLYPH.close}</SvgIcon>
          </button>
        </div>
        <label>
          <span>Base URL</span>
          <input
            value={form.baseURL}
            onChange={(event) => setForm({ ...form, baseURL: event.target.value })}
            placeholder="https://dashscope.aliyuncs.com/compatible-mode/v1"
          />
        </label>
        <label>
          <span>模型</span>
          <input
            value={form.model}
            onChange={(event) => setForm({ ...form, model: event.target.value })}
            placeholder="qwen-plus"
          />
        </label>
        <label>
          <span>API Key</span>
          <input
            type="password"
            value={form.apiKey}
            onChange={(event) => setForm({ ...form, apiKey: event.target.value })}
            placeholder="只保存在本机 userData/config.json"
          />
        </label>
        <label>
          <span>工程根目录</span>
          <input
            value={form.projectRoot}
            onChange={(event) => setForm({ ...form, projectRoot: event.target.value })}
            placeholder="C:/Users/you/Documents/LCEDA-Pro/projects"
          />
        </label>
        <label>
          <span>内嵌编辑器地址</span>
          <input
            value={form.edaUrl}
            onChange={(event) => setForm({ ...form, edaUrl: event.target.value })}
            placeholder="https://pro.lceda.cn/editor"
          />
        </label>
        <p className="hint">Key 只写入本机配置，不会进入仓库或日志；内嵌页只允许 https 的 lceda.cn 域名。</p>
        {error && <p className="error">{error}</p>}
        <div className="dialog-actions">
          <button onClick={onClose}>取消</button>
          <button className="primary" onClick={() => void save()} disabled={saving}>
            {saving ? '保存中…' : '保存'}
          </button>
        </div>
      </div>
    </div>
  );
}
