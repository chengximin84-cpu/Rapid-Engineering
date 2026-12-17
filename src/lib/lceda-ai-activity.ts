import type { Bot, Group, Message } from "@/state/store";

export interface LcedaAiActivity {
  active: boolean;
  isWriting: boolean;
  botId: string | null;
  groupId: string | null;
  threadId: string | null;
  botName: string | null;
  actionLabel: string | null;
}

const LCEDA_TOOL_RE = /lceda|easyeda/i;
const LCEDA_WRITE_RE = /lceda_invoke|lceda_open|lceda_close_session|lceda-pro\s+(?:invoke|open|session\s+close)/i;
const GENERIC_MCP_RE = /\bmcp_call\b|\bmcp\b/i;

function isRunningActivity(msg: Message): boolean {
  if (msg.kind !== "activity" || !msg.tool) return false;
  return msg.tool.ok === undefined || msg.tool.partial === true;
}

function describesLceda(msg: Message): { matched: boolean; writing: boolean; label: string } {
  const tool = msg.tool;
  if (!tool) return { matched: false, writing: false, label: "" };
  const hay = `${tool.name ?? ""} ${tool.summary ?? ""} ${tool.spoken ?? ""} ${tool.label ?? ""} ${tool.input ?? ""}`;
  const matched = LCEDA_TOOL_RE.test(hay);
  if (!matched) return { matched: false, writing: false, label: "" };
  const writing = LCEDA_WRITE_RE.test(hay);
  const label = (tool.summary || tool.spoken || tool.label || tool.name || "").trim();
  return { matched: true, writing, label };
}

function scanMessages(messages: readonly Message[]): { running: Message | null; writing: boolean; label: string } {
  // Scan newest messages first (tail window of 20 messages is enough for active turns).
  const start = Math.max(0, messages.length - 20);
  for (let i = messages.length - 1; i >= start; i -= 1) {
    const msg = messages[i];
    if (!msg || !isRunningActivity(msg)) continue;
    const hit = describesLceda(msg);
    if (hit.matched) return { running: msg, writing: hit.writing, label: hit.label };
  }
  return { running: null, writing: false, label: "" };
}

/** Detects live JLCEDA tool activity across busy bots and groups so the docking panel can warn before concurrent edits. */
export function detectLcedaAiActivity(
  bots: readonly Bot[],
  groups: readonly Group[],
  options?: { hasCliSession?: boolean },
): LcedaAiActivity {
  const hasCliSession = options?.hasCliSession === true;

  // 1. Prefer an explicit running lceda_* tool call in any busy bot or group.
  for (const bot of bots) {
    if (!bot.busy) continue;
    const found = scanMessages(bot.messages);
    if (found.running) {
      return {
        active: true,
        isWriting: found.writing,
        botId: bot.id,
        groupId: null,
        threadId: bot.threadId,
        botName: bot.name,
        actionLabel: found.label || found.running.tool?.name || null,
      };
    }
  }

  for (const group of groups) {
    if (!group.working && !group.busyBotId) continue;
    const found = scanMessages(group.messages);
    if (found.running) {
      const busyBot = group.busyBotId ? bots.find((b) => b.id === group.busyBotId) : null;
      return {
        active: true,
        isWriting: found.writing,
        botId: group.busyBotId ?? null,
        groupId: group.id,
        threadId: group.threadId,
        botName: busyBot?.name ?? group.name,
        actionLabel: found.label || found.running.tool?.name || null,
      };
    }
  }

  // 2. Fallback: report any busy bot's latest running activity label.
  // When an active CLI session exists in JLCEDA, generic `mcp_call` activity (e.g. Qoder) is treated as a write guard.
  for (const bot of bots) {
    if (!bot.busy) continue;
    const start = Math.max(0, bot.messages.length - 10);
    for (let i = bot.messages.length - 1; i >= start; i -= 1) {
      const msg = bot.messages[i];
      if (msg && isRunningActivity(msg) && msg.tool) {
        const label = (msg.tool.summary || msg.tool.spoken || msg.tool.name || "").trim() || null;
        const hay = `${msg.tool.name ?? ""} ${msg.tool.summary ?? ""} ${msg.tool.spoken ?? ""}`;
        return {
          active: true,
          isWriting: hasCliSession && GENERIC_MCP_RE.test(hay),
          botId: bot.id,
          groupId: null,
          threadId: bot.threadId,
          botName: bot.name,
          actionLabel: label,
        };
      }
    }
  }

  return {
    active: false,
    isWriting: false,
    botId: null,
    groupId: null,
    threadId: null,
    botName: null,
    actionLabel: null,
  };
}
