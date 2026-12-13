import { FolderOpen } from "lucide-react";
import { t } from "@/lib/i18n";
import { useCaptionChrome } from "./DesktopCapabilities";

/** Local builds expose bot files through the computer panel; cloud folder sync is intentionally unavailable. */
export function FilesView() {
  const { dragProps } = useCaptionChrome();
  return (
    <main className="flex min-w-0 flex-1 flex-col overflow-hidden bg-app text-ink">
      <header {...dragProps} className="flex shrink-0 items-center gap-2.5 border-b border-hairline/40 px-6 py-4 max-md:pl-12">
        <FolderOpen size={18} className="text-ink-secondary" />
        <h1 className="text-[17px] font-semibold">{t("files.title")}</h1>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6">
        <p className="mx-auto max-w-2xl text-[14px] text-ink-secondary">{t("files.unavailable")}</p>
      </div>
    </main>
  );
}
