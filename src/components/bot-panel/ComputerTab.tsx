import { useState } from "react";
import { cn } from "@/lib/cn";
import { askComputerPanelView } from "@/lib/computer-panel-focus";
import type { ComputerPanelView } from "@/lib/computer-panel-view";
import { t } from "@/lib/i18n";
import { useAdvancedMode } from "@/lib/interface-mode";
import type { Bot } from "@/state/store";
import { BotAvatar } from "../Avatar";
import { LocalComputerAutoWarning } from "../LocalComputerAutoWarning";
import { screenFramePreview } from "../ScreenFrame";
import type { BotPatch, useBotSettingsDerived } from "../bot-settings/useBotSettingsDerived";
import { Card, ListHeading, panelCardSurfaceCls, RadioRow, rowCls, RowText } from "./rows";
import { holdSidePanelForHandoff } from "./side-panel";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";

type Derived = ReturnType<typeof useBotSettingsDerived>;
type PlaceChoice = "auto" | "local" | "vm" | "browser" | "off";

export function useOpenComputer(bot: Pick<Bot, "id">) {
  const dispatch = useStoreDispatch();
  const computerOpen = useStoreSelector((s) => s.computerOpen);
  return (view: ComputerPanelView = "computer") => {
    askComputerPanelView(bot.id, view);
    if (!computerOpen) holdSidePanelForHandoff();
    dispatch({ type: "toggleSettings", open: false });
    dispatch({ type: "toggleComputer", open: true });
  };
}

export function WherePage({ bot, derived }: { bot: Bot; derived: Derived }) {
  const dispatch = useStoreDispatch();
  const [warning, setWarning] = useState<{ botId: string; patch: BotPatch } | null>(null);
  const current: PlaceChoice = bot.computer ?? "auto";
  const options: Array<{ value: PlaceChoice; label: string }> = [
    { value: "auto", label: t("computer.simple.dest.letItChoose") },
    { value: "local", label: t("computer.badge.local") },
    { value: "vm", label: t("vm.dest.vm") },
    { value: "browser", label: t("computer.tab.browser") },
  ];
  if (current === "off") options.push({ value: "off", label: t("place.off") });
  const choose = (value: PlaceChoice) => {
    if (value === current || value === "off") return;
    if (value === "local" && derived.approvalMode === "auto") {
      setWarning({ botId: bot.id, patch: { computer: "local", acknowledgeLocalAuto: true } });
      return;
    }
    derived.patch(value === "browser" ? { computer: "browser", browser: true } : { computer: value === "auto" ? null : value });
  };
  return <>
    <Card><div role="radiogroup" className="flex flex-col divide-y divide-ink/[0.05]">
      {options.map((option) => <RadioRow key={option.value} title={option.label} checked={current === option.value} disabled={option.value === "off"} onClick={() => choose(option.value)} />)}
    </div></Card>
    <LocalComputerAutoWarning open={warning !== null} onCancel={() => setWarning(null)} onConfirm={() => {
      const target = warning; setWarning(null); if (target) dispatch({ type: "updateBot", botId: target.botId, patch: target.patch });
    }} />
  </>;
}

function useLatestScreen(bot: Bot): string | null {
  const screen = [...bot.messages].reverse().find((message) => message.kind === "screen" && (message.hasImage || message.png));
  return screen ? screenFramePreview({ threadId: bot.threadId, messageId: screen.id }, screen.mime).src : null;
}

export function ComputerCard({ bot }: { bot: Bot }) {
  const openComputer = useOpenComputer(bot);
  const screenSrc = useLatestScreen(bot);
  const advanced = useAdvancedMode();
  const title = t("botPanel.tab.computer");
  return <section data-panel-card="computer" aria-label={title}>
    <ListHeading>{title}</ListHeading>
    <div data-panel-card-surface="" className={panelCardSurfaceCls(advanced)}>
      <button type="button" data-panel-action="open-computer" onClick={() => openComputer()} className={cn(rowCls, "w-full text-start hover:bg-ink/[0.03]")}>
        <RowText title={t("remoteDesktop.title", { name: bot.name })} hint={t(bot.busy ? "mapComputer.state.working" : "mapComputer.state.asleep")} />
        <span className="relative flex h-10 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md bg-inset">
          {screenSrc ? <img src={screenSrc} alt="" className="absolute inset-0 size-full object-cover" /> : <BotAvatar bot={bot} size={24} animated={false} />}
        </span>
      </button>
    </div>
  </section>;
}
