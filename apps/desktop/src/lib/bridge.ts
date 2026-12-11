import type {
  AgentReply,
  ApiResponse,
  AppConfig,
  Bot,
  EnvState,
  SessionInfo,
  ToolEvent,
} from './types';

export interface DesktopBridge {
  envCheck: () => Promise<ApiResponse<EnvState>>;
  activateEda: () => Promise<ApiResponse<{ activated: boolean }>>;
  listSessions: () => Promise<ApiResponse<SessionInfo[]>>;
  closeSession: (sessionId: string) => Promise<ApiResponse<{ closed: string }>>;
  listBots: () => Promise<ApiResponse<Bot[]>>;
  getConfig: () => Promise<ApiResponse<AppConfig>>;
  setConfig: (patch: Partial<AppConfig>) => Promise<ApiResponse<AppConfig>>;
  send: (payload: { botId: string; messages: Array<{ role: 'user' | 'assistant'; content: string }> }) => Promise<ApiResponse<AgentReply>>;
  openExternal: (url: string) => Promise<ApiResponse<{ opened: string }>>;
  navigateEda: (url: string) => Promise<ApiResponse<{ url: string }>>;
  reloadEda: () => Promise<ApiResponse<{ reloaded: boolean }>>;
  setEdaBounds: (
    rect: { x: number; y: number; width: number; height: number } | null,
  ) => Promise<ApiResponse<{ visible: boolean }>>;
}

const MOCK_BOTS: Bot[] = [
  { id: 'orchestrator', name: '总控', phase: 'SPEC' },
  { id: 'sourcing', name: '选型与 BOM', phase: 'SOURCED' },
  { id: 'schematic', name: '原理图', phase: 'SCHEMATIC' },
  { id: 'pcb', name: 'PCB 布局布线', phase: 'PCB_LAYOUT' },
  { id: 'verify', name: '校验与修复', phase: 'VERIFY' },
  { id: 'revision', name: '增量改版', phase: 'REVISION' },
];

const MOCK_SESSIONS: SessionInfo[] = [
  {
    sessionId: 'preview-user-session',
    origin: 'user',
    path: null,
    title: '嘉立创EDA(专业版) - V4.1.128',
    status: 'alive',
  },
];

const MOCK_CONFIG: AppConfig = {
  baseURL: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
  model: 'qwen-plus',
  apiKey: '',
  projectRoot: '',
  edaUrl: 'https://pro.lceda.cn/editor',
};

const mockBridge: DesktopBridge = {
  envCheck: async () => ({
    ok: true,
    value: {
      endpoint: 'JLCEDAPro-preview',
      connected: true,
      versionMatch: true,
      bridgeVersion: '4.1.128.preview',
      mode: 'HALF_OFFLINE',
      sessions: MOCK_SESSIONS,
    },
  }),
  activateEda: async () => ({ ok: true, value: { activated: true } }),
  listSessions: async () => ({ ok: true, value: MOCK_SESSIONS }),
  closeSession: async () => ({
    ok: false,
    error: { code: 'USER_SESSION', message: '拒绝关闭用户自己打开的会话' },
  }),
  listBots: async () => ({ ok: true, value: MOCK_BOTS }),
  getConfig: async () => ({ ok: true, value: MOCK_CONFIG }),
  setConfig: async (patch) => ({ ok: true, value: { ...MOCK_CONFIG, ...patch } }),
  send: async () => ({
    ok: true,
    value: {
      reply:
        '当前是浏览器预览模式，没有 Electron 主进程和模型通道。用 `npm run dev` 加 `npm run electron` 启动桌面端后，才能调用 lceda-pro。',
      events: [] as ToolEvent[],
    },
  }),
  openExternal: async (url) => {
    window.open(url, '_blank', 'noopener');
    return { ok: true, value: { opened: url } };
  },
  navigateEda: async (url) => ({ ok: true, value: { url } }),
  reloadEda: async () => ({ ok: true, value: { reloaded: true } }),
  setEdaBounds: async () => ({ ok: true, value: { visible: false } }),
};

const electronBridge = (globalThis as { lceda?: DesktopBridge }).lceda;

export const bridge: DesktopBridge = electronBridge ?? mockBridge;
export const isPreview = !electronBridge;
