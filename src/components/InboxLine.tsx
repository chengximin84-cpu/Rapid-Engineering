import { openThread, type Message } from "@/state/store";
import { useStoreRef } from "@/state/store-ref";
import { t } from "@/lib/i18n";
import { useShowThreads } from "@/lib/thread-preferences";

export function useInboxOrigin(message: Pick<Message, "inbox">): { label: string; hint: string; open(): void } | undefined {
  const store = useStoreRef();
  const showThreads = useShowThreads();
  const origin = message.inbox?.origin;
  if (!origin) return undefined;
  return {
    label: t("inbox.in", { title: origin.title }),
    hint: t("inbox.openOrigin", { title: origin.title }),
    open: () => openThread(store.dispatch, { botId: origin.botId, threadId: origin.threadId }, store.state(), showThreads),
  };
}

export function RelayLabel({ message }: { message: Message }) {
  const relay = message.relay;
  if (!relay || relay.kind === "told") return null;
  return (
    <div className="mb-1 flex items-center gap-1.5 pl-0.5" data-relay={relay.kind}>
      <span className="text-[11px] font-medium text-ink-secondary">{t(relay.kind === "assistant" ? "relay.assistant" : "relay.reply", { name: relay.name })}</span>
    </div>
  );
}
