import type { NewBotDefaults } from "../../shared/new-bot-defaults";
import { api, type Action, type Bot, type ModelSelection } from "@/state/store";
import { openBot } from "@/state/thread-navigation";
import type { BotSource } from "./analytics-allowlist";
import { BotCreationDraft } from "./bot-creation-draft";
import { isBotLimitRefusal, showCreatedPaused } from "./bot-limit";
import { createConfiguredBot } from "./create-configured-bot";
import { t } from "./i18n";
import { botCreated } from "./product-events";

export interface BotDefaultsAnswer { defaults: NewBotDefaults; modelSelection: ModelSelection; suggestedName: string }

export function startingTemplate(answer: BotDefaultsAnswer, named: boolean): NewBotDefaults {
  const template = structuredClone(answer.defaults);
  const selection = template.profile.modelSelection;
  if (!selection || (selection.instanceId === "" && selection.model === "")) template.profile.modelSelection = answer.modelSelection;
  if (named) template.profile.name = template.profile.name?.trim() || answer.suggestedName;
  return template;
}

export function freeName(name: string, bots: ReadonlyArray<Pick<Bot, "name">>): string {
  const taken = new Set(bots.map((bot) => bot.name.trim().toLowerCase()));
  if (!taken.has(name.trim().toLowerCase())) return name;
  for (let next = 2; ; next++) if (!taken.has(`${name} ${next}`.toLowerCase())) return `${name} ${next}`;
}

export function announceNewBot(dispatch: (action: Action) => void, bot: Bot, warnings: readonly string[],
  { preserveSelection = false, showThreads, source, role, paused }: { preserveSelection?: boolean; showThreads: boolean; source: BotSource; role?: string; paused?: boolean }) {
  botCreated(source, role);
  dispatch({ type: "botAdded", bot, preserveSelection });
  if (!preserveSelection) openBot(dispatch, bot, showThreads);
  if (warnings.length) dispatch({ type: "error", message: warnings.join("\n") });
  if (paused) showCreatedPaused(bot.id);
}

const defaultsTemplate = async (request: typeof api) => startingTemplate(await request<BotDefaultsAnswer>("/api/bot-defaults"), true);

export async function makeNewBot(action: Extract<Action, { type: "newBot" }>, bots: readonly Bot[], dispatch: (action: Action) => void,
  showThreads: boolean, request: typeof api = api): Promise<void> {
  let made: Awaited<ReturnType<typeof createConfiguredBot>> & { startsOnAsk: boolean };
  try {
    const template = await defaultsTemplate(request);
    template.profile.name = freeName(template.profile.name!, bots);
    if (action.section !== undefined) template.profile.section = action.section;
    const draft = new BotCreationDraft(template, () => {}, request);
    const startsOnAsk = draft.bot.approvalMode === "auto" && draft.bot.computer === "local";
    if (startsOnAsk) draft.patch({ approvalMode: "ask" });
    try {
      made = { ...await createConfiguredBot(draft, request), startsOnAsk };
    } finally {
      draft.dispose();
    }
  } catch (cause) {
    if (!isBotLimitRefusal(cause)) {
      const message = t("newBot.failed", { error: cause instanceof Error ? cause.message : String(cause) });
      if (action.onError) action.onError(message);
      else dispatch({ type: "error", message });
    }
    return;
  }
  announceNewBot(dispatch, made.bot, made.warnings, { preserveSelection: action.preserveSelection, showThreads, source: "blank", paused: made.paused });
  if (made.startsOnAsk) dispatch({ type: "notice", notice: { kind: "note", botName: null, text: t("newBot.startsOnAsk", { name: made.bot.name }) } });
  action.onCreated?.(made.bot);
}
