// The narrow bridge the Electron preload exposes. Absent in the browser.

declare global {
  type CompanyBackupEntry = Omit<import("../../electron/company-backups.mjs").CompanyBackupMetadata, "status"> & { status: "creating" | "uploading" | "completing" | "ready" | "cleanup" };
  interface CompanyBackupScheduleState {
    enabled: boolean;
    status: "off" | "waiting" | "running" | "paused" | "error";
    nextBackupAt?: number;
    lastAttemptAt?: number;
    lastBackupAt?: number;
    message?: string;
  }
  interface CompanyBackupState {
    busy: boolean;
    pendingRestore?: boolean;
    kind?: "backup" | "restore";
    progress?: import("../../electron/company-backups.mjs").CompanyBackupProgress;
    message?: string;
    lastBackupAt?: number;
    schedule?: CompanyBackupScheduleState;
  }
/** The package.json version, inlined by Vite's define at build time. */
const __APP_VERSION__: string;

  interface AppUpdateProgress {
    percent: number;
    transferred: number;
    total: number;
    bytesPerSecond: number;
  }
  interface AppUpdateState {
    supported: boolean;
    mode: "installed" | "portable" | "dev";
    currentVersion: string;
    status: "idle" | "checking" | "available" | "portable-available" | "up-to-date" | "downloading" | "downloaded" | "installing" | "error";
    latestVersion: string | null;
    releaseNotes: string | null;
    releaseUrl: string;
    progress: AppUpdateProgress | null;
    lastCheckedAt: number | null;
    error: { code: string; message: string } | null;
    prefs: { autoCheck: boolean; autoDownload: boolean };
  }
  interface LcedaWindowItem {
    hwnd: string;
    title: string;
    className: string;
    sessionId: string | null;
    elevated?: boolean;
  }
  interface LcedaDockedSession {
    sessionId: string;
    title: string;
    path: string;
    origin: "cli" | "user";
    headless: boolean;
    hwnd: string | null;
  }
  interface LcedaWindowState {
    supported: boolean;
    connected: boolean;
    mode: string | null;
    bridgeVersion: string | null;
    docked: boolean;
    dockMethod: "s2" | "s1" | null;
    hwnd: string | null;
    sessionId: string | null;
    title: string;
    path: string;
    origin: "cli" | "user" | null;
    files: { main: string; dir: string; mtime: number; size: number } | null;
    helperStatus?: "ready" | "starting" | "error";
    helperError?: string | null;
    cliBin?: string;
    elevationBlocked?: boolean;
    windows: LcedaWindowItem[];
    sessions: LcedaDockedSession[];
    updatedAt: number;
    error: { code: string; message: string } | null;
  }

  type DesktopSharedFolder = import("../../electron/computer-sharing.mjs").SharedFolder;
  type DesktopComputerSharing = import("../../electron/computer-sharing.mjs").SharingState;
  type DesktopLendingActivity = import("../../electron/computer-sharing.mjs").LendingActivityEntry;
  /** Lending this computer to one server, as the switch shows it (electron/server-lending.mjs view). `why`: what keeps it
   * from being lent there. `screen`: why its apps and screen don't work yet while it is on (screen-status.mjs). */
  type DesktopLendView =
    | { name: string; lendable: true; on: boolean; connected: boolean; paused: boolean; screen?: "starting" | "permissions" | "blocked" | "off" | "not-running" | "unsupported" }
    | { name: string; lendable: false; why: "team" | "cloud" | "not-owner" | "shared" | "old" | "off" | "unreachable" | "settings" };

  type DesktopCapabilities = {
    host: {
      platform: "darwin" | "linux" | "win32" | "other";
      /** The user's home folder, for showing paths as ~/… */
      homeDir?: string;
      label: string;
      session: "x11" | "wayland" | "headless" | "unknown";
      packaged: boolean;
    };
    windowChrome: "mac-inset" | "win-caption" | "native";
    /** The page draws the window's frame: false once the person turned it off. Absent on an older app, whose window
     * draws it. */
    windowFrame?: boolean;
    screenPreview: {
      available: boolean;
      interaction: "direct" | "portal-picker" | "none";
      reasonCode?: string;
    };
    dictation: {
      available: boolean;
      engine: "apple-speech" | "windows-speech" | "fish-audio" | "none";
      onDevice: boolean;
      reasonCode?: string;
    };
    localComputer: {
      available: boolean;
      support: "supported" | "limited" | "unsupported";
      enabled: boolean;
      status: "disabled" | "checking" | "starting" | "ready" | "error" | "stopped" | "unavailable";
      reasonCode?: string;
      message?: string;
      driverPath?: string;
      driverVersion?: string;
      driverSource?: "bundled" | "environment" | "user-local" | "path" | "system-package";
      session?: "x11" | "wayland" | "headless" | "unknown";
      compositor?: "gnome-mutter" | "hyprland";
      /** Set with the Wayland seat-safety block: false on a desktop that isn't Ubuntu, which may have no Xorg session. */
      ubuntuDesktop?: boolean;
    };
  };

  interface BrowserCookieSource {
    id: string;
    name: string;
    engine: "chromium" | "firefox" | "safari";
    profiles: Array<{ id: string; name: string }>;
  }

  type BrowserCookieImportResult =
    | { ok: true; site: string; imported: number; sessionOnly: number; skipped: Partial<Record<string, number>> }
    | { ok: false; reason: string };

  interface DesktopWorkspaceBounds {
    x: number;
    y: number;
    width: number;
    height: number;
  }

  interface BrowserSurfaceState {
    botId: string;
    open: boolean;
    url: string;
    title: string;
    loading: boolean;
    canGoBack: boolean;
    canGoForward?: boolean;
    visible: boolean;
    partition?: string | null;
    profile?: string | null;
    mode?: "compact" | "expanded" | null;
    code?: "renderer-gone" | "profile-deleted" | "evicted";
  }

  interface DesktopWorkspaceState {
    contextId: string;
    open: boolean;
    status: "opening" | "ready" | "error" | "closed";
    interactive: boolean;
    code?: "load-failed" | "renderer-gone";
  }

  /** Whether the desktop is holding this computer awake for routines. */
  interface DesktopRoutineWake {
    /** the toggle */
    keepAwake: boolean;
    /** a power assertion is held right now */
    hold: boolean;
    /** "due" | "running" while held; "off" | "battery" | "idle" | "stopped" otherwise */
    reason: string;
    /** the due routine's time, when the hold is for a due routine */
    at: number | null;
    onBattery: boolean;
  }
  /** Use this computer as an always-on home, as main reads it now. `available`: a packaged app, where Open at login works.
   * `awake`: held awake on power, let sleep on battery, or off. `updates`: how an update arrives with nobody at the computer. */
  interface AlwaysOnHomeState {
    available: boolean;
    on: boolean;
    platform: string;
    openAtLogin: boolean;
    awake: "holding" | "battery" | "off";
    updates: "by-itself" | "restart" | "package" | "none";
  }
  interface DesktopRemoteClientState {
    active: boolean;
    endpoint?: string;
    serverName?: string;
    deviceId?: string;
  }

  interface Window {
    ogb?: {
      platform: NodeJS.Platform;
      softwareRendering?: boolean;
      /** This app's own version, and whether this page is this app's own: false on a server added in the Server menu,
       * whose page carries that server's version. Absent in desktop builds before it. */
      app?: { version: string; ownPage: boolean };
      remoteClient?: DesktopRemoteClientState;
      /** This desktop's capabilities, and notices when they change (electron/capabilities.cjs). */
      getCapabilities(): Promise<DesktopCapabilities>;
      onCapabilitiesChanged(cb: (capabilities: DesktopCapabilities) => void): () => void;
      /** Keeping this computer awake for routines (electron/always-on-home.mjs). */
      routines: {
        wakeState(): Promise<DesktopRoutineWake>;
        keepAwake(enabled: boolean): Promise<DesktopRoutineWake>;
      };
      /** This computer's local control driver (Linux only; the page hides it elsewhere). */
      localControl: {
        status(): Promise<LinuxLocalControlStatus>;
        enable(): Promise<LinuxLocalControlStatus>;
        disable(): Promise<LinuxLocalControlStatus>;
        retry(): Promise<LinuxLocalControlStatus>;
      };
      /** Arms exactly one display-media request from the current renderer frame. */
      beginScreenPreviewIntent(): boolean;
      screenFrame(): Promise<unknown>;
      /** Physical USB devices only; network ADB is deliberately excluded. */
      androidDevice: {
        status(): Promise<AndroidDeviceStatus>;
        frame(serial: string): Promise<unknown>;
        input(serial: string, payload: AndroidDeviceInput): Promise<void>;
      };
      /** Dictation by the app's own speech helpers, heard as transcript lines and an end code. */
      speechStart(options: { endpointMs?: number }): Promise<unknown>;
      speechStop(): Promise<void>;
      speechFinish(): Promise<void>;
      onSpeechTranscript(cb: (line: { text?: string; partial?: boolean; error?: string }) => void): () => void;
      onSpeechEnd(cb: (info: { code?: number; reason?: string; message?: string }) => void): () => void;
      /** Hold-to-talk key (macOS only). */
      talkShortcut?: import("../../electron/talk-shortcut.mjs").TalkShortcutBridge;
      callActive(active: boolean): Promise<void>;
      /** Electron 32 removed File.path; only the preload can return it. */
      getPathForFile(file: File): string;
      permStatus(): Promise<{ mic: string; pageMic: "allowed" | "refused" }>;
      permRequestMic(): Promise<unknown>;
      permOpenSettings(pane: string): Promise<unknown>;
      relaunch(): Promise<unknown>;
      openInstallTerminal(command: string): Promise<unknown>;
      copyText?(text: string): Promise<boolean>;
      /** Unlike window.open, this still works after an asynchronous API request. */
      openExternal?(url: string): Promise<unknown>;
      applySkin?(skin: string): Promise<unknown>;
      approvals?: {
        setMode(
          botId: string,
          mode: import("../../shared/approval-mode").ApprovalMode,
          options?: { acknowledgeLocalAuto?: boolean; threadId?: string; threadOnly?: boolean; allThreads?: boolean; refreshPermissions?: boolean; modelSelection?: import("../../shared/thread-model").ModelSelection; updateBotDefault?: boolean },
        ): Promise<import("../state/store").BotAnnouncement>;
      };
      desktopNotices?: import("../../electron/desktop-prefs.mjs").DesktopNoticesBridge;
      desktopNotifications?: import("../../electron/desktop-notifications.mjs").DesktopNotificationsBridge;
      /** This computer's own page only: the account's full name, for a first run's profile (system-name.mjs). */
      desktopProfile?: { systemName(): Promise<string | null> };
      desktopAnalytics?: import("../../electron/desktop-prefs.mjs").DesktopAnalyticsBridge;
      desktopLanguage?: import("../../electron/desktop-prefs.mjs").DesktopLanguageBridge;
      companyBackups?: {
        state(): Promise<CompanyBackupState>;
        list(): Promise<{ backups: CompanyBackupEntry[]; usedBytes: number; limits: { ownerQuotaBytes: number; retainedSnapshots: number } }>;
        create(input: { clientState: import("../../shared/workspace-backup").WorkspaceBackupClientState }): Promise<CompanyBackupEntry>;
        configureSchedule?(input: { enabled: false } | { enabled: true; confirmation: "BACK UP THIS WORKSPACE DAILY" }): Promise<CompanyBackupState>;
        prepareRestore(input: { id: string; password?: string }): Promise<{ id: string; summary: import("../../shared/workspace-backup").WorkspaceBackupSummary }>;
        restore(input: { id: string; confirmation: "REPLACE" }): Promise<{ restoreId: string }>;
        delete(input: { id: string; confirmation: "DELETE" }): Promise<unknown>;
        cancel(): Promise<void>;
        onState(callback: (state: CompanyBackupState) => void): () => void;
      };
      windowFrame?: {
        state(): Promise<import("../../electron/desktop-prefs.mjs").WindowFrameState>;
        /** From the person's click on another server's page. */
        set(on: boolean): Promise<import("../../electron/desktop-prefs.mjs").WindowFrameState>;
      };
      /** The renderer-drawn Windows caption buttons; absent outside the
       * frameless Windows shell (macOS/Linux/browser keep native chrome). */
      windowControls?: {
        minimize(): Promise<boolean>;
        toggleMaximize(): Promise<boolean>;
        close(): Promise<boolean>;
        state(): Promise<{ maximized: boolean }>;
        onMaximizedChanged(cb: (maximized: boolean) => void): () => void;
      };
      /** Receives a GitHub package URL opened through openmausbot://install. */
      onPackageInstall?(cb: (url: string) => void): () => void;
      /** Receives a chat link (openmausbot://thread/… or openmausbot://bot/…)
       * opened from outside the app. */
      onChatLink?(cb: (link: string) => void): () => void;
      /** A saved app in a window of its own, on the server this window shows; true once it is open. `openChat` brings
       * the main window to a chat link (openmausbot://thread/…) from an app's own window. */
      localApps?: {
        openWindow(id: string): Promise<boolean>;
        openChat(link: string): Promise<boolean>;
      };
      /** The desktop shell's app-menu Preferences… item was activated; open
       * app Settings. Every server's page in the window receives it, and the
       * bridge is absent in the browser. "cloud" is the
       * openmausbot://cloud link (Settings → OMB Cloud, opened by the link). */
      onOpenAppSettings?(cb: (section?: "organization" | "cloud" | "cloud-settings" | "cloud-add" | "cloud-add-howto" | "phone" | import("../state/store").SettingsPageId) => void): () => void;
      /** Updates the native Dock/taskbar unread indicator. */
      setUnreadCount?(count: number): void;
      /** Opens a live desktop as a sandboxed window owned by OpenMausBot. */
      desktopViewer?: {
        open(url: string, title: string, contextId: string): Promise<boolean>;
        /** Closes the live-desktop window, but only when it belongs to this bot. */
        close(contextId: string): Promise<boolean>;
        /** The current viewer state, for a panel to initialize from on mount. */
        currentState(): Promise<{ open: boolean; contextId: string | null }>;
        onState(cb: (state: { open: boolean; contextId: string | null }) => void): () => void;
      };
      /** Two Local VM viewers embedded in one app window. URLs are accepted
       * only by main-process validation and never return over this bridge. */
      desktopWorkspace?: {
        open(input: {
          contextId: string;
          url: string;
          title: string;
          bounds: DesktopWorkspaceBounds;
        }): Promise<DesktopWorkspaceState>;
        layout(items: Array<{
          contextId: string;
          bounds: DesktopWorkspaceBounds;
          visible: boolean;
        }>): Promise<boolean>;
        setInteractive(contextId: string | null): Promise<boolean>;
        close(contextId?: string): Promise<boolean>;
        onState(cb: (state: DesktopWorkspaceState) => void): () => void;
      };
      /** A bot's browser as a native view over its Browser panel (browserEngine.surface "pane"). The main process asks
       * the server which browser the bot's panel shows; the page never names one. */
      browserPane?: {
        show(input: { botId: string; threadId: string | null; profile: string | null; bounds: DesktopWorkspaceBounds | null; visible: boolean }): Promise<{ shown: boolean }>;
        /** The person takes the tab the panel shows from the bot (`held`), or hands it back; the bot may only read a
         * held tab. Every hold ends when the window closes. */
        hold(input: { botId: string; threadId: string | null; held: boolean }): Promise<{ held: boolean }>;
      };
      /** Native S2 owner-window docking bridge for the local JLCEDA Pro desktop client. */
      lcedaWindow?: {
        dock(input: { bounds?: DesktopWorkspaceBounds | null; sessionId?: string | null; hwnd?: string | null }): Promise<LcedaWindowState>;
        undock(options?: { minimize?: boolean }): Promise<LcedaWindowState>;
        bounds(bounds: DesktopWorkspaceBounds | null): Promise<{ ok: boolean; docked: boolean }>;
        state(): Promise<LcedaWindowState>;
        setActive(active: boolean): Promise<{ active: boolean }>;
        onState(cb: (state: LcedaWindowState) => void): () => void;
        activate(): Promise<{ ok: boolean; error: string | null }>;
        revealProject(targetPath?: string): Promise<boolean>;
        pickBin?(): Promise<{ ok: boolean; bin: string | null; state: LcedaWindowState }>;
      };
      /** Desktop app auto-update controller (GitHub Releases + .blockmap differential). */
      appUpdate?: {
        state(): Promise<AppUpdateState>;
        check(): Promise<AppUpdateState>;
        download(): Promise<AppUpdateState>;
        install(): Promise<{ ok: boolean; state: AppUpdateState }>;
        setPrefs(patch: { autoCheck?: boolean; autoDownload?: boolean }): Promise<AppUpdateState>;
        openRelease(): Promise<{ ok: boolean; url: string }>;
        onState(cb: (state: AppUpdateState) => void): () => void;
      };
      /** A site's sign-in from the person's own browsers into a bot's browser, which the person starts. Counts and a
       * reason code come back, never a cookie. `offer` says whether a site can be imported for a bot (Google never). */
      browserCookies?: {
        sources(): Promise<BrowserCookieSource[]>;
        offer(input: { botId: string; threadId: string | null; site: string }): Promise<{ offered: boolean; reason?: string }>;
        import(input: { botId: string; threadId: string | null; site: string; source: string; profile: string }): Promise<BrowserCookieImportResult>;
      };
      /** Native folder picker; resolves null when the user cancels. */
      pickFolder?(current?: string): Promise<string | null>;
      /** Picks one local skill folder and returns bounded file contents, or null on cancel. */
      pickSkillFolder?(): Promise<import("../../shared/skill-import").PickedSkillFolder | null>;
      /** Writes the redacted diagnostics report to a user-chosen file;
       * resolves the path, or null when cancelled. */
      exportDiagnostics?(): Promise<string | null>;
      /** Asks where to save a bot-created file (inside ~/.openmausbot), copies
       * it there and reveals it. Resolves the chosen path, or null if the
       * user cancelled the dialog. */
      saveFile?(filePath: string): Promise<string | null>;
      /** Desktop only: opens HTML this page already showed in the default browser, from a temp copy main writes. */
      openHtmlInBrowser?(source: string, name: string): Promise<unknown>;
      /** Points this computer's file manager at a file a bot linked outside
       * its workspace, without opening or reading it. Local app only. */
      revealInFolder?(filePath: string): Promise<"shown" | "missing" | "invalid">;
      /** Opens a folder (never a file) in Finder or Explorer; "not-folder" means keep the page's own handling. */
      openFolder?(folderPath: string): Promise<"opened" | "not-folder" | "missing" | "invalid" | "failed">;
      /** Opens this app's logs folder in Explorer or Finder and says where it is. */
      openLogsFolder?(): Promise<{ folder: string; opened: boolean; error?: string }>;
      /** This app's own login item, which opens the window. `available`: false in a build that cannot add one. */
      openAtLogin?: { state(): Promise<{ available: boolean; on: boolean }>; set(on: boolean): Promise<{ available: boolean; on: boolean }> };
      /** Use this computer as an always-on home (this computer's own page only). Absent on an older app. */
      alwaysOnHome?: { state(): Promise<AlwaysOnHomeState>; set(on: boolean): Promise<AlwaysOnHomeState> };
      /** Saved keys this launch could not read (this app's own page only). `reset` asks the person, moves the unreadable
       * file aside and restarts; it resolves "cancelled" when they say no, "quitting" (doing nothing) when the app began
       * to quit while they decided, "failed" (after telling them) when the file could not be moved, and "readable"
       * (doing nothing) when the keys could be read. */
      credentialStore?: { unreadable(): Promise<boolean>; reset(): Promise<"reset" | "cancelled" | "quitting" | "failed" | "readable"> };
      /** Save a provider credential through Electron's OS-backed store. */
      setCredential?(
        name: "openaiApiKey" | "anthropicApiKey" | "openrouterApiKey" | "mistralApiKey" | "minimaxApiKey" | "cerebrasApiKey" | "groqApiKey" | "greenferenceApiKey" | "modelgoApiKey" | "metaApiKey" | "deepseekApiKey" | "openaiCompatApiKey" | "composioApiKey" | "xaiApiKey" | "boxToken" | "opencodeGoApiKey" | "ttsKey" | "fishAudioKey" | "geminiTtsKey" | "cartesiaTtsKey" | "jevApiKey" | "openrouterDeciderKey" | "workersAiToken" | "customDeciderKey" | "openaiImageApiKey" | "customImageApiKey" | "openaiLiveKey" | "tregApiKey" | "postizApiKey" | "geminiImageApiKey",
        value: string,
        options?: { everyClaudeBot?: false },
      ): Promise<ConfigStatus>;
      /** In-app auto-update (packaged app only; dormant in dev). Updates
       * download by themselves. On this computer's page and the person's own
       * Cloud page; any other server's page gets no state. onState fires
       * with the current state, then on transitions. */
/** Update all on Settings → Devices, this computer's own page only (electron/update-all.mjs). `survey(fresh)`: each
       * saved server's own answer, `fresh` skipping its hour-long cache. `start` takes saved-server ids; main finds their
       * addresses and targets itself. Absent in older desktop builds and on any other page. */
/** MausBot, the Chrome extension, signing in through this app, this computer's own page only: `connect(id, code)`
       * allows waiting request `id` once `code` is the one MausBot shows (the server checks it; a few wrong ones deny it),
       * with grants main gathers from the saved places. Absent in older desktop builds and on any other page. */
      extensionLogin?: {
        connect(id: string, code: string): Promise<{ ok: true } | { ok: false; reason: "gone" | "failed" | "wrong-code"; left?: number }>;
      };
      /** Add a server over ssh (electron/server-install.mjs), this computer's own page only: the Host names in the
       * person's ssh config, the install's progress, and the tunnels to servers set up this way, by saved-entry id.
       * Absent in older desktop builds and on any other page. */
/** Saved apps as launchers on this computer (electron/app-install/), this computer's own page only: a bundle in
       * ~/Applications/MausBot Apps (macOS), a Start menu shortcut (Windows), a desktop entry (Linux), each opening
       * openmausbot://app/<id>?window=1 (the app in its own window). Installing again replaces the launcher; a new name
       * replaces the old one. Absent in older desktop builds and on any other page. */
      appInstall?: {
        install(input: { id: string; name: string; iconPng?: Uint8Array; desktopShortcut?: boolean }): Promise<
          | { ok: true; app: { id: string; name: string; path: string | null; desktop?: boolean } }
          | { ok: false; reason: "unavailable" | "invalid-id" | "taken" | "failed" }>;
        uninstall(id: string): Promise<{ ok: true; removed: boolean; left?: string[] } | { ok: false; reason: "invalid-id" }>;
        /** An installed app's icon on the Desktop too (a copy of its launcher); it never makes a missing Desktop folder.
         * Absent in older desktop builds. */
        addToDesktop?(id: string): Promise<
          | { ok: true; app: { id: string; name: string; path: string | null; desktop: boolean } }
          | { ok: false; reason: "unavailable" | "invalid-id" | "not-installed" | "no-desktop" | "taken" | "failed" }>;
        /** Removes only that Desktop item; the launcher stays. Absent in older desktop builds. */
        removeFromDesktop?(id: string): Promise<{ ok: true; removed: boolean; left?: string[] } | { ok: false; reason: "invalid-id" }>;
        /** `desktop`: its icon is on the Desktop too (absent in older desktop builds). */
        list(): Promise<{ available: boolean; apps: Array<{ id: string; name: string; path: string | null; desktop?: boolean }> }>;
        /** `ids`: every saved app's id; launchers of any other app are removed. Absent in older desktop builds. */
        cleanup?(ids: string[]): Promise<string[]>;
      };
      /** On a server's page from the Server menu: asks for this app's own update, from the person's click. The page
       * learns only what was done; the app asks in its own dialog before it restarts. Absent in older desktop builds. */
};
  }
}

export interface LinuxLocalControlStatus {
  enabled: boolean;
  status: "disabled" | "checking" | "starting" | "ready" | "error" | "stopped" | "unavailable";
  reasonCode?: string;
  message?: string;
  driverPath?: string;
  driverVersion?: string;
  driverSource?: "bundled" | "environment" | "user-local" | "path" | "system-package";
  session?: "x11" | "wayland" | "headless" | "unknown";
  compositor?: "gnome-mutter" | "hyprland";
  warnings?: Array<{ label: string; status: string; message: string; detail?: string }>;
}

/** What asking for this app's update from a server's page did (electron/updater.mjs `updateForServerPage`). */
export type AppUpdateAnswer = "installing" | "later" | "downloading" | "current" | "failed" | "unavailable";

export interface UpdaterState {
  status:
    | "idle"
    | "checking"
    | "downloading"
    /** downloaded bytes are being staged by the native macOS updater */
    | "preparing"
    | "downloaded"
    | "installing"
    /** the command is on the clipboard; the user finishes in a terminal */
    | "handed-off"
    | "error";
  version?: string;
  /** the release's notes as published (HTML or Markdown), when the feed has them */
  releaseNotes?: string;
  percent?: number;
  message?: string;
  /** `message` as a code the window words in its own language; absent when main has only the updater's own words */
  messageCode?: "tls" | "integrity" | "disk" | "permission" | "busy" | "feed" | "network" | "prepareTimeout" | "slowRestart" | "unavailable";
  /** Fixed native.update.* wording beside its English fallback, including elevated-install details. */
  messageKey?: string;
  messageParams?: Record<string, string>;
  /** native work may still be running; recovery requires an app restart */
  retryable?: boolean;
  /**
   * How the download gets applied. "restart" quits and installs in place (an
   * Ubuntu .deb asks for the password once, installs and reopens);
   * "handoff" copies the install command and opens a terminal so the user
   * can finish — rpm/pacman builds, and a .deb where no password prompt
   * can be shown, use this.
   */
  installMode?: "restart" | "handoff";
  /** hand-off only: the install command, already on the clipboard */
  command?: string;
  /** hand-off only: whether a terminal was opened to paste it into */
  terminalOpened?: boolean;
  /** downloaded only: the app installs it by itself the next time the person is away and nothing is running */
  installsByItself?: boolean;
  /** the version the app updated itself to while the person was away, until they have seen it said */
  updated?: string;
  /** false once the person turned automatic updates off: nothing is checked, downloaded or installed until they ask */
  automatic?: boolean;
}

export interface CompanionAccountState {
  available: boolean;
  status: "signed-out" | "connecting" | "ready" | "error";
  email?: string;
  endpoint?: string;
  message?: string;
  /** The HTTPS address was given back after 30 days with no paired phone
   * seen. Opening the phone page calls prepare(), which brings it back. */
  paused?: boolean;
  /** The secure address was ended for old phone apps: a phone that has not used the encrypted connection must be
   * updated and paired again. */
  tunnelRetired?: boolean;
  /** What failed, as one fixed word for the connection diagnosis. Absent on older builds. */
  problem?: "unconfigured" | "unreachable" | "sign_in" | "busy" | "limit" | "update" | "address" | "failed";
}

export type AndroidUsbDevice = {
  serial: string;
  state: string;
  connection: "usb" | "network";
  model: string;
  product?: string;
  transportId?: string;
};

export type AndroidDeviceStatus = {
  available: boolean;
  reasonCode?: "adb-unavailable" | "adb-failed";
  message?: string;
  devices: AndroidUsbDevice[];
};

export type AndroidDeviceInput =
  | { type: "tap"; x: number; y: number; width: number; height: number }
  | {
      type: "swipe";
      fromX: number;
      fromY: number;
      toX: number;
      toY: number;
      durationMs: number;
      width: number;
      height: number;
    }
  | { type: "key"; key: string; width?: number; height?: number }
  | { type: "text"; text: string; width?: number; height?: number };
