import type { BotRecord, Message } from "./store.ts";

export const HARDWARE_LEAD_KEY = "hw-requirements";

export const HARDWARE_SPECIALIST_KEYS = new Set<string>([
  "hw-components",
  "hw-schematic",
  "hw-pcb",
  "hw-bom",
  "hw-verification",
]);

const FULL_AUTO_PATTERNS: readonly RegExp[] = [
  /全自动/,
  /一口气(?:做完|跑完|完成|搞定|画完)?/,
  /不用每步确认/,
  /不需要每步确认/,
  /无需(?:每步|逐步)确认/,
  /跳过(?:每步|逐步)?确认/,
  /自动跑完/,
  /一键跑完/,
  /连续跑完/,
  /全部自动完成/,
  /不要停下来确认/,
  /\bfull[\s-]?auto\b/i,
  /\bauto[\s-]?run[\s-]?all\b/i,
];

function presetKeyOf(bot: Pick<BotRecord, "installedPackage"> | null | undefined): string | null {
  const key = bot?.installedPackage?.presetKey;
  return typeof key === "string" && key.trim() ? key.trim() : null;
}

function userTextMessages(messages: readonly Pick<Message, "role" | "kind" | "text">[]): string[] {
  const out: string[] = [];
  for (const m of messages) {
    if (m.role === "user" && m.kind === "text" && typeof m.text === "string" && m.text.trim()) {
      out.push(m.text.trim());
    }
  }
  return out;
}

/** True when the user's latest text message explicitly opts into full-auto execution without per-stage confirmation. */
export function userRequestedFullAuto(messages: readonly Pick<Message, "role" | "kind" | "text">[]): boolean {
  const texts = userTextMessages(messages);
  const latest = texts[texts.length - 1];
  if (!latest) return false;
  return FULL_AUTO_PATTERNS.some((pattern) => pattern.test(latest));
}

export interface HardwareStageGateInput {
  sender: Pick<BotRecord, "installedPackage">;
  targetBots: readonly (Pick<BotRecord, "installedPackage"> | null | undefined)[];
  hasCompletedHardwareChildThisGen: boolean;
  hasActiveHardwareChildThisGen?: boolean;
  threadMessages: readonly Pick<Message, "role" | "kind" | "text">[];
  isAnsweringQuestion?: boolean;
}

/** Enforces the 6-step user-confirmation Stage-Gate for the built-in hardware engineering roster.
 * Returns null for all non-hardware bots or allowed dispatches, and a Chinese refusal string when blocked. */
export function hardwareStageGateRefusal(input: HardwareStageGateInput): string | null {
  const senderKey = presetKeyOf(input.sender);
  const isLead = senderKey === HARDWARE_LEAD_KEY;
  const isSpecialist = senderKey !== null && HARDWARE_SPECIALIST_KEYS.has(senderKey);
  if (!isLead && !isSpecialist) return null;

  if (input.isAnsweringQuestion) return null;

  const hardwareTargets = input.targetBots.filter((bot) => {
    const key = presetKeyOf(bot);
    return key !== null && HARDWARE_SPECIALIST_KEYS.has(key);
  });
  if (hardwareTargets.length === 0) return null;

  if (isSpecialist) {
    return "请不要直接派发下一位硬件工程师。你只需完成本阶段产出并直接回复「需求澄清工程师」，由总协调先向用户汇报并在用户确认后再推进下一步。";
  }

  if (userRequestedFullAuto(input.threadMessages)) return null;

  if (hardwareTargets.length > 1) {
    return "硬件工程默认采用逐步确认模式，每轮只能派发 1 位下游硬件工程师完成当前阶段，请不要同时派发多位工程师。";
  }

  if (input.hasCompletedHardwareChildThisGen) {
    return "当前阶段的下游工程师已完成交付。请先向用户汇报本步产出、列出 2–3 个建议检查要点，并请用户回复「确认」进入下一步或提出修改意见；在用户确认前，禁止自动派发下一位工程师。";
  }

  if (input.hasActiveHardwareChildThisGen) {
    return "本轮已经派发了一位硬件工程师，请等待当前阶段完成并向用户汇报确认后，再进入下一阶段。";
  }

  const userTexts = userTextMessages(input.threadMessages);
  if (userTexts.length <= 1) {
    return "当前处于第 1 步（需求澄清），请先向用户输出《5 行需求确认卡》与默认安全方案，并等待用户回复「确认」或修改意见；在用户确认前，不要直接派发下游工程师开工。";
  }

  return null;
}
