import { Search } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";

import { t } from "@/lib/i18n";

import { SidebarProfileMenu, useSimpleAccount, type ArchivedBots } from "./SidebarProfileMenu";
import { SIMPLE_TOP_BUTTON } from "./SidebarSimpleTop";

export function SidebarRailSeparator() {
  return <div aria-hidden="true" data-sidebar-rail-separator="" className="mx-auto my-1.5 h-px w-8 shrink-0 bg-hairline/70" />;
}

/** The top of Simple's collapsed rail: Search and New, stacked. */
export function SidebarRailTop({ onSearch, plus, style }: { onSearch: () => void; plus: ReactNode; running?: boolean; style?: CSSProperties }) {
  return (
    <div data-sidebar-rail-top className="flex flex-col items-center gap-1 pt-1" style={style}>
      <button type="button" onClick={onSearch} aria-label={t("sidebar.searchAria")} title={t("sidebar.searchAria")} className={SIMPLE_TOP_BUTTON}>
        <Search size={16} aria-hidden="true" />
      </button>
      <div className="relative flex">{plus}</div>
    </div>
  );
}

export function SimpleRailFooter({ archived }: {
  archived?: ArchivedBots;
}) {
  const account = useSimpleAccount(archived);
  return (
    <div data-sidebar-rail-footer="" className="relative flex flex-col items-center gap-2 px-2 pb-4 pt-2">
      <SidebarProfileMenu iconOnly rail simple={account} />
    </div>
  );
}
