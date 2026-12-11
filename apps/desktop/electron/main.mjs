import { app, BrowserWindow, ipcMain, shell, WebContentsView } from 'electron';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  activate,
  closeSession,
  doctor,
  modeQuery,
  sessionList,
  unwrap,
} from '../../../packages/eda-cli/src/index.mjs';
import { runAgent } from './agent.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '../../..');
const BOTS_DIR = join(REPO_ROOT, 'packages/agent-core/bots');

const DEFAULT_CONFIG = {
  baseURL: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
  model: 'qwen-plus',
  apiKey: '',
  projectRoot: '',
  edaUrl: 'https://pro.lceda.cn/editor',
};

const SYSTEM_RULES = `
你在 lceda-agent 桌面端运行，面对的是硬件工程师。

硬规则：
1. 任何操作前先调用 env_check，确认 connected、versionMatch、mode 为 HALF_OFFLINE。
2. 绝不关闭 origin 为 user 的会话；只允许关闭 CLI 创建的会话。
3. lceda-pro 的 invoke 返回 ok:true 只代表代码执行完，业务结果必须看 value 与磁盘产物。
4. 不自动下单、不打开下单页面；只返回链接并等待用户确认。
5. 信息不足时停下来提问，不要猜测工程名、目录或器件参数。
6. 回答使用中文，先给结论，再给依据。工具失败时说明失败原因和下一步。
`;

let cachedConfig = null;

function configFile() {
  return join(app.getPath('userData'), 'config.json');
}

async function loadConfig() {
  if (cachedConfig) return cachedConfig;
  try {
    const raw = await readFile(configFile(), 'utf8');
    cachedConfig = { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
  } catch {
    cachedConfig = { ...DEFAULT_CONFIG };
  }
  return cachedConfig;
}

async function patchConfig(patch) {
  const current = await loadConfig();
  const next = { ...current, ...patch };
  cachedConfig = next;
  await writeFile(configFile(), JSON.stringify(next, null, 2), 'utf8');
  return next;
}

async function loadBots() {
  const index = JSON.parse(await readFile(join(BOTS_DIR, 'index.json'), 'utf8'));
  return Promise.all(
    index.bots.map(async (bot) => ({
      id: bot.id,
      name: bot.name,
      phase: bot.phase,
      prompt: await readFile(join(BOTS_DIR, bot.file), 'utf8'),
    })),
  );
}

async function envCheck() {
  const [health, mode, sessions] = await Promise.all([doctor(), modeQuery(), sessionList()]);
  return {
    endpoint: health.value?.endpoint ?? null,
    connected: Boolean(health.value?.connected),
    versionMatch: Boolean(health.value?.versionMatch),
    bridgeVersion: health.value?.bridgeVersion ?? null,
    mode: mode.value?.mode ?? null,
    sessions: unwrap(await sessionList()) ?? [],
  };
}

async function closeOwnedSession(sessionId) {
  const sessions = unwrap(await sessionList()) ?? [];
  const target = sessions.find((item) => item.sessionId === sessionId);
  if (!target) {
    throw Object.assign(new Error(`会话不存在：${sessionId}`), { code: 'SESSION_NOT_FOUND' });
  }
  if (target.origin === 'user') {
    throw Object.assign(new Error('拒绝关闭用户自己打开的会话'), { code: 'USER_SESSION' });
  }
  unwrap(await closeSession(sessionId, true));
  return { closed: sessionId };
}

async function executeTool(name, args) {
  switch (name) {
    case 'env_check':
      return { ok: true, value: await envCheck() };
    case 'activate_eda':
      unwrap(await activate());
      return { ok: true, value: { activated: true } };
    case 'list_sessions':
      return { ok: true, value: unwrap(await sessionList()) ?? [] };
    case 'close_session':
      return { ok: true, value: await closeOwnedSession(String(args.sessionId ?? '')) };
    default:
      throw Object.assign(new Error(`未知工具：${name}`), { code: 'UNKNOWN_TOOL' });
  }
}

let mainWindow = null;
let edaView = null;
const EDA_HOSTS = /(^|\.)(lceda\.cn|jlc\.com)$/i;

function ensureEdaView() {
  if (edaView) return edaView;
  edaView = new WebContentsView({
    webPreferences: {
      partition: 'persist:lceda',
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  edaView.setBackgroundColor('#ffffff');
  edaView.setVisible(false);
  edaView.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.contentView.addChildView(edaView);
  return edaView;
}

function assertEdaUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw Object.assign(new Error(`无效的编辑器地址：${url}`), { code: 'BAD_URL' });
  }
  if (parsed.protocol !== 'https:' || !EDA_HOSTS.test(parsed.hostname)) {
    throw Object.assign(new Error(`只允许内嵌 https 的 lceda.cn / jlc.com 页面：${url}`), {
      code: 'BAD_URL',
    });
  }
  return parsed.toString();
}

function handle(channel, fn) {
  ipcMain.handle(channel, async (_event, ...args) => {
    try {
      return { ok: true, value: await fn(...args) };
    } catch (error) {
      return {
        ok: false,
        error: {
          code: error?.code ?? 'ERROR',
          message: error?.message ?? String(error),
        },
      };
    }
  });
}

function registerIpc() {
  handle('env:check', envCheck);
  handle('eda:activate', async () => {
    unwrap(await activate());
    return { activated: true };
  });
  handle('eda:sessions', async () => unwrap(await sessionList()) ?? []);
  handle('eda:close', closeOwnedSession);
  handle('bots:list', loadBots);
  handle('config:get', loadConfig);
  handle('config:set', patchConfig);
  handle('shell:open', async (url) => {
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) {
      throw Object.assign(new Error(`只允许打开 http(s) 链接：${url}`), { code: 'BAD_URL' });
    }
    await shell.openExternal(url);
    return { opened: url };
  });
  handle('eda:navigate', async (url) => {
    const target = assertEdaUrl(String(url ?? ''));
    const view = ensureEdaView();
    await view.webContents.loadURL(target);
    return { url: target };
  });
  handle('eda:reload', async () => {
    ensureEdaView().webContents.reload();
    return { reloaded: true };
  });
  handle('eda:bounds', async (rect) => {
    if (!mainWindow) return { visible: false };
    if (!rect) {
      edaView?.setVisible(false);
      return { visible: false };
    }
    const view = ensureEdaView();
    const [winWidth, winHeight] = mainWindow.getContentSize();
    const x = Math.max(0, Math.round(Number(rect.x) || 0));
    const y = Math.max(0, Math.round(Number(rect.y) || 0));
    const width = Math.max(0, Math.min(Math.round(Number(rect.width) || 0), winWidth - x));
    const height = Math.max(0, Math.min(Math.round(Number(rect.height) || 0), winHeight - y));
    if (width < 2 || height < 2) {
      view.setVisible(false);
      return { visible: false };
    }
    view.setBounds({ x, y, width, height });
    view.setVisible(true);
    return { visible: true, bounds: { x, y, width, height } };
  });
  handle('agent:send', async ({ botId, messages } = {}) => {
    const bots = await loadBots();
    const bot = bots.find((item) => item.id === botId);
    if (!bot) throw Object.assign(new Error(`未知 Bot：${botId}`), { code: 'UNKNOWN_BOT' });

    const config = await loadConfig();
    if (!config.apiKey) {
      throw Object.assign(new Error('尚未配置模型 API Key，请先在设置里填写'), { code: 'NO_API_KEY' });
    }
    if (!Array.isArray(messages) || messages.length === 0) {
      throw Object.assign(new Error('消息为空'), { code: 'EMPTY_MESSAGES' });
    }

    return runAgent({
      config,
      system: `${bot.prompt}\n${SYSTEM_RULES}`,
      messages,
      executeTool,
    });
  });
}

function createWindow() {
  const smoke = process.env.LCEDA_AGENT_SMOKE === '1';
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1080,
    minHeight: 700,
    show: !smoke,
    backgroundColor: '#ffffff',
    title: 'lceda-agent',
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#f7f5ec',
      symbolColor: '#4a473c',
      height: 34,
    },
    webPreferences: {
      preload: join(__dirname, 'preload.mjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow = win;

  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  win.on('closed', () => {
    mainWindow = null;
    if (edaView) {
      edaView.webContents.close();
      edaView = null;
    }
  });

  if (smoke) {
    const timer = setTimeout(() => {
      console.error('SMOKE_FAIL_TIMEOUT');
      app.exit(1);
    }, 45000);
    win.webContents.once('did-finish-load', async () => {
      try {
        const result = await win.webContents.executeJavaScript('window.lceda.envCheck()');
        console.log('SMOKE_OK', JSON.stringify(result).slice(0, 600));
        clearTimeout(timer);
        app.exit(result?.ok ? 0 : 1);
      } catch (error) {
        console.error('SMOKE_FAIL', error.message);
        clearTimeout(timer);
        app.exit(1);
      }
    });
    win.webContents.once('did-fail-load', (_event, code, description) => {
      console.error('SMOKE_FAIL_LOAD', code, description);
      clearTimeout(timer);
      app.exit(1);
    });
  }

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    win.loadURL(devUrl);
  } else {
    win.loadFile(join(__dirname, '../dist/index.html'));
  }
}

app.whenReady().then(() => {
  registerIpc();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
