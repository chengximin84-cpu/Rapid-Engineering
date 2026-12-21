import { useEffect, useState } from "react";
import type { Bot, Group } from "@/state/store";

export function formatTransferBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function hasActiveAiWork(bots: readonly Pick<Bot, "busy">[], groups: readonly Pick<Group, "working" | "busyBotId">[]): boolean {
  return bots.some((bot) => Boolean(bot.busy)) || groups.some((group) => Boolean(group.working || group.busyBotId));
}

export function useAppUpdate(): AppUpdateState | null {
  const bridge = typeof window !== "undefined" ? window.ogb?.appUpdate : undefined;
  const [state, setState] = useState<AppUpdateState | null>(null);

  useEffect(() => {
    if (!bridge) return;
    let alive = true;
    void bridge.state().then((next) => {
      if (alive) setState(next);
    }).catch(() => {});
    const unsubscribe = bridge.onState((next) => {
      if (alive) setState(next);
    });
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [bridge]);

  return state;
}
