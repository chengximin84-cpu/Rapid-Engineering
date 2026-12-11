export interface Bot {
  id: string;
  name: string;
  phase: string;
  prompt?: string;
}

export interface SessionInfo {
  sessionId: string;
  origin?: 'cli' | 'user' | string;
  path?: string | null;
  title?: string;
  status?: string;
  headless?: boolean;
}

export interface EnvState {
  endpoint: string | null;
  connected: boolean;
  versionMatch: boolean;
  bridgeVersion: string | null;
  mode: 'ONLINE' | 'HALF_OFFLINE' | 'OFFLINE' | null;
  sessions: SessionInfo[];
}

export interface AppConfig {
  baseURL: string;
  model: string;
  apiKey: string;
  projectRoot: string;
  edaUrl: string;
}

export interface ToolEvent {
  name: string;
  args: Record<string, unknown>;
  result: { ok?: boolean; value?: unknown; error?: { code?: string; message?: string } };
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  tool?: ToolEvent;
  at: number;
}

export interface AgentReply {
  reply: string;
  events: ToolEvent[];
}

export interface ApiResponse<T> {
  ok: boolean;
  value?: T;
  error?: { code?: string; message?: string };
}
