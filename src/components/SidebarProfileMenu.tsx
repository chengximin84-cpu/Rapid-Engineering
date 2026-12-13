import { useEffect, useRef, useState } from "react";
import {
  Archive,
  Hamburger,
  HelpCircle,
  Info,
  Keyboard,
  Settings as SettingsIcon,
  UserRound,
  Zap,
} from "lucide-react";

import { useAdvancedMode } from "@/lib/interface-mode";
import { useAutomationsNeedYou } from "./SidebarFooterNav";
import { SidebarPopoverMenu, type SidebarMenuItem } from "./SidebarPopoverMenu";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import type { AppSettingsSection } from "@/state/store";
import { productName } from "../lib/brand";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { profileInitials, profileLabel } from "@/lib/profile-name";
import { useFeature } from "@/lib/use-feature";
import { profileForSession, readSessionState, type SessionState } from "@/lib/session";
import { InitialsAvatar } from "./Avatar";
import { AboutDialog } from "./lazy-views";

/** Under Bots and Tools: the everyday places of this computer. */
export function toolMenuItems({ activeView, automationsNeedYou, onAutomations, onSkillBurgers, archived }: {
  activeView: string;
  automationsNeedYou: boolean;
  onAutomations: () => void;
  onSkillBurgers?: () => void;
  archived?: ArchivedBots;
}): SidebarMenuItem[] {
  return [
    { key: "automations", label: t("sidebar.nav.automations"), icon: <Zap size={16} />, active: activeView === "routines", attention: automationsNeedYou, onSelect: onAutomations },
    ...(onSkillBurgers ? [{ key: "skill-burgers", label: t("skillBurger.list.title"), icon: <Hamburger size={16} />, active: activeView === "skill-burgers", onSelect: onSkillBurgers }] : []),
    ...(archived?.count ? [{ key: "archived", label: t("sidebar.archived.title"), icon: <Archive size={16} />, value: String(archived.count), onSelect: archived.open }] : []),
  ];
}

/** A key hint at a menu row's end: plain 12/16 tertiary text, the same for every row. */
function keyHint(label: string | null | undefined): React.ReactNode {
  return label ? <span aria-hidden="true" className="shrink-0 text-[12px] leading-4 text-ink-tertiary">{label}</span> : undefined;
}

/** ⌘, opens Settings from the app's own menu; a browser has no such key. */
function settingsKeyHint(): React.ReactNode {
  const platform = typeof window === "undefined" ? undefined : window.ogb?.platform;
  if (!platform) return undefined;
  return keyHint(platform === "darwin" ? "⌘," : "Ctrl+,");
}

export interface AccountHeader {
  name: string;
  line: string;
  avatar: React.ReactNode;
  onOpen: () => void;
}

export interface HelpActions {
  onShortcuts: () => void;
  onAbout: () => void;
}

/** Help's rows: shortcuts and About. */
export function helpMenuItems({ onShortcuts, onAbout }: HelpActions): SidebarMenuItem[] {
  return [
    { key: "shortcuts", label: t("sidebar.menu.shortcuts"), icon: <Keyboard size={16} />, onSelect: onShortcuts },
    { key: "about", label: t("sidebar.menu.aboutApp", { app: productName() }), icon: <Info size={16} />, separatorBefore: true, onSelect: onAbout },
  ];
}

/** The account menu: the person, Settings, the everyday places, Help, and (with more than one place) Switch place. */
export function profileMenuItems({
  header,
  simple,
  onSettings,
  onShortcuts,
  onAbout,
}: {
  header: AccountHeader;
  simple?: { tools: SidebarMenuItem[] };
  onSettings: () => void;
  onShortcuts: () => void;
  onAbout: () => void;
}): SidebarMenuItem[] {
  const account: SidebarMenuItem = { key: "account", label: header.name, subtitle: header.line, icon: header.avatar, large: true, chevron: true, onSelect: header.onOpen };
  const settings: SidebarMenuItem = { key: "settings", label: t("sidebar.menu.settings"), icon: <SettingsIcon size={16} />, trailing: settingsKeyHint(), onSelect: onSettings };
  const support: SidebarMenuItem = { key: "support", label: t("sidebar.menu.helpShort"), icon: <HelpCircle size={16} />, submenu: helpMenuItems({ onShortcuts, onAbout }), onSelect: () => {} };
  const present = (...items: Array<SidebarMenuItem | null | false>) => items.filter((item): item is SidebarMenuItem => Boolean(item));
  const groups = simple
    ? [present(account), present(settings), simple.tools, present(support)]
    : [present(account), present(settings), present(support)];
  return groups.filter((group) => group.length > 0)
    .flatMap((group, at) => group.map((item, index) => (at > 0 && index === 0 ? { ...item, separatorBefore: true } : item)));
}

export interface ArchivedBots {
  count: number;
  open: () => void;
}

export interface SimpleAccount {
  automationsNeedYou: boolean;
  archived?: ArchivedBots;
}

export function useSimpleAccount(archived?: ArchivedBots): SimpleAccount {
  return { automationsNeedYou: useAutomationsNeedYou(), archived };
}

export function useSessionState(): SessionState | null {
  const [session, setSession] = useState<SessionState | null>(null);
  useEffect(() => {
    let active = true;
    void readSessionState().then((state) => {
      if (active) setSession(state);
    });
    return () => { active = false; };
  }, []);
  return session;
}

/** `refocus` puts focus back on the button that opened the menu before the shortcuts sheet opens over it. */
export function useHelpActions(refocus: () => void): { actions: HelpActions; dialog: React.ReactNode } {
  const dispatch = useStoreDispatch();
  const [aboutOpen, setAboutOpen] = useState(false);
  return {
    actions: {
      onShortcuts: () => {
        refocus();
        dispatch({ type: "toggleShortcuts", open: true });
      },
      onAbout: () => setAboutOpen(true),
    },
    dialog: aboutOpen ? <AboutDialog open onClose={() => setAboutOpen(false)} /> : null,
  };
}

/** `circle` is the phone's round avatar button at the top of the bot list. */
export function SidebarProfileMenu({ iconOnly = false, rail = false, circle = false, simple: account }: {
  iconOnly?: boolean; rail?: boolean; circle?: boolean; simple?: SimpleAccount;
} = {}) {
  const { configProfile, activeView } = useStoreSelector((state) => ({ configProfile: state.config?.profile, activeView: state.activeView }));
  const dispatch = useStoreDispatch();
  const simple = account !== undefined;
  const [, setMenuOpen] = useState(false);
  const advancedMode = useAdvancedMode(), skillBurger = useFeature("skillBurger");
  const automationsNeedYou = useAutomationsNeedYou();
  const session = useSessionState();
  const triggerRef = useRef<HTMLSpanElement>(null);
  const help = useHelpActions(() => triggerRef.current?.closest("button")?.focus());

  const profile = profileForSession(configProfile, session);
  const name = profileLabel(profile);
  const openSettings = (section: AppSettingsSection) => dispatch({ type: "toggleAppSettings", open: true, section });

  const items = profileMenuItems({
    header: {
      name,
      line: profile?.email?.trim() ?? "",
      avatar: <InitialsAvatar initials={profileInitials(profile)} avatarUrl={profile?.avatarUrl} size={32} fontSize={13} className="bg-ink/[0.08]" />,
      onOpen: () => openSettings("overview"),
    },
    ...(account || (circle && !advancedMode) ? { simple: {
      tools: toolMenuItems({
        activeView,
        automationsNeedYou: account?.automationsNeedYou ?? automationsNeedYou,
        onAutomations: () => dispatch({ type: "showRoutines", view: "list" }),
        onSkillBurgers: skillBurger ? () => dispatch({ type: "showSkillBurgers" }) : undefined,
        archived: account?.archived,
      }),
    } } : {}),
    onSettings: () => openSettings("overview"),
    ...help.actions,
  });
  const initials = profileInitials(profile);
  const nameless = simple && initials === "?" ? <UserRound size={16} aria-hidden /> : undefined;

  return (
    <>
      <SidebarPopoverMenu
        width={272}
        items={items}
        ariaLabel={name}
        onOpenChange={setMenuOpen}
        triggerClassName={iconOnly || simple ? cn("shrink-0", circle || simple ? "rounded-full" : "rounded-xl") : "w-full"}
        triggerTitle={iconOnly || simple ? name : undefined}
        triggerLabel={name}
        renderTrigger={({ open }) => simple ? (
          <span
            ref={triggerRef}
            data-sidebar-account=""
            className={cn("relative flex size-9 items-center justify-center rounded-full ring-2 transition-shadow", open ? "ring-ink/15" : "ring-transparent hover:ring-ink/10")}
          >
            <InitialsAvatar initials={initials} avatarUrl={profile?.avatarUrl} size={36} fallback={nameless} fontSize={14} className="ring-1 ring-inset ring-ink/[0.04]" />
          </span>
        ) : iconOnly ? (
          <span
            ref={triggerRef}
            className={cn(
              "relative flex items-center justify-center rounded-xl transition-colors",
              rail ? "size-10" : "size-[46px]",
              circle && "size-10 rounded-full border border-hairline bg-card",
              open ? "bg-raised" : "hover:bg-raised/50",
            )}
          >
            <InitialsAvatar initials={initials} avatarUrl={profile?.avatarUrl} size={rail ? 30 : circle ? 26 : 28} />
          </span>
        ) : (
          <span
            ref={triggerRef}
            className={cn(
              "flex min-h-[46px] w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors",
              open ? "bg-raised" : "hover:bg-raised/50",
            )}
          >
            <InitialsAvatar initials={profileInitials(profile)} avatarUrl={profile?.avatarUrl} size={28} />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-[14px] font-medium leading-5 text-ink">{name}</span>
            </span>
          </span>
        )}
      />
      {help.dialog}
    </>
  );
}
