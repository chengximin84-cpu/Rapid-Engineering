import { hintSeen, MET_CHIEF_HINT } from "@/lib/onboarding";
import type { AppState } from "@/state/store";

export function firstReplyPending(state: Pick<AppState, "bots" | "groups" | "hydrated">): boolean | null {
  if (!state.hydrated) return null;
  const answered = (usage: { turns: number } | null | undefined) => (usage?.turns ?? 0) > 0;
  return !state.bots.some((bot) => bot.tasks?.some((task) => answered(task.usage))) && !state.groups.some((group) => answered(group.usage));
}

export function firstChatQuiet(state: Pick<AppState, "bots" | "groups" | "hydrated" | "config">): boolean {
  return hintSeen(state.config?.onboarding, MET_CHIEF_HINT) && firstReplyPending(state) !== false;
}
