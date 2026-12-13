import { lazy, Suspense } from "react";
import { X } from "lucide-react";
import type { Bot } from "@/state/store";
import { useStoreActions } from "@/state/store-select";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/cn";
import { ComputerFilesPane } from "./ComputerFilesPane";
import { LocalComputerSection } from "./LocalComputerSection";
import { BrowserPanel } from "./BrowserPanel";
import { RoutinesSection } from "./bot-settings/RoutinesSection";
import { useAdvancedMode } from "@/lib/interface-mode";
import { useCaptionChrome } from "./DesktopCapabilities";

const DataPanel = lazy(() => import("./data/DataPanel").then((module) => ({ default: module.DataPanel })));

type LocalView = "computer" | "browser" | "files" | "data" | "routines";

export function ComputerPanel({ bot }: { bot: Bot; onOpenVmWorkspace?: (botId: string) => void }) {
  const { dispatch } = useStoreActions();
  const { dragProps } = useCaptionChrome();
  const advanced = useAdvancedMode();
  const view: LocalView = bot.computer === "browser" ? "browser" : "computer";
  const close = () => dispatch({ type: "toggleComputer", open: false });
  return (
    <aside className="relative flex h-full w-[420px] shrink-0 flex-col border-l border-hairline/40 bg-panel max-md:absolute max-md:inset-0 max-md:z-40 max-md:w-full" data-computer-panel>
      <header {...dragProps} className="flex items-center justify-between px-4 py-3">
        <h2 className="truncate text-[15px] font-medium text-ink">{t("computer.screenOf", { name: bot.name })}</h2>
        <button type="button" onClick={close} aria-label={t("computer.close")} className="rounded-md p-1 text-ink-secondary hover:bg-control"><X size={18} /></button>
      </header>
      <div className={cn("min-h-0 flex-1", view === "computer" ? "overflow-y-auto px-5 pb-5" : "flex flex-col px-4 pb-4")}>
        {view === "browser" ? <BrowserPanel bot={bot} /> : <LocalComputerSection />}
      </div>
      {advanced && <div className="hidden">
        <ComputerFilesPane bot={bot} />
        <Suspense fallback={null}><DataPanel bot={bot} /></Suspense>
        <RoutinesSection bot={bot} routines={[]} runs={[]} defaultRunOn="maus" />
      </div>}
    </aside>
  );
}
