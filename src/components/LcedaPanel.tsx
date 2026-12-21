import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Bot,
  Check,
  CircuitBoard,
  Copy,
  ExternalLink,
  FolderOpen,
  LayoutPanelLeft,
  PauseCircle,
  Play,
  RotateCw,
  SquareArrowOutUpRight,
  X,
} from "lucide-react";
import { followBounds } from "@/lib/follow-bounds";
import { t } from "@/lib/i18n";
import { detectLcedaAiActivity } from "@/lib/lceda-ai-activity";
import { useActiveLocale } from "@/lib/use-active-locale";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";

const EDITOR_URL = "https://pro.lceda.cn/editor";
const MIN_WIDTH = 420;
const MAX_WIDTH = 1480;
const WIDTH_KEY = "omb.lceda.width";
const DOCK_MODE_KEY = "omb.lceda.dockMode";

type DockMode = "docked" | "side-by-side";

function readWidth(): number {
  try {
    const stored = Number(localStorage.getItem(WIDTH_KEY));
    return clampWidth(Number.isFinite(stored) && stored >= MIN_WIDTH ? stored : 860);
  } catch {
    return clampWidth(860);
  }
}

function readDockMode(): DockMode {
  try {
    return localStorage.getItem(DOCK_MODE_KEY) === "side-by-side" ? "side-by-side" : "docked";
  } catch {
    return "docked";
  }
}

function clampWidth(width: number): number {
  const viewportMax = typeof window !== "undefined" ? Math.max(MIN_WIDTH, window.innerWidth - 360) : MAX_WIDTH;
  const max = Math.min(MAX_WIDTH, viewportMax);
  return Math.min(max, Math.max(MIN_WIDTH, Math.round(width)));
}

export function formatRelativeAge(timestamp: number | null, nowMs: number): string {
  if (!timestamp || timestamp <= 0) return "—";
  const diffMs = Math.max(0, nowMs - timestamp);
  if (diffMs < 10_000) return `${(diffMs / 1000).toFixed(1)}s`;
  const sec = Math.floor(diffMs / 1000);
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h`;
  return `${Math.floor(hr / 24)}d`;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!Number.isFinite(bytes) || !bytes || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readElementBounds(element: HTMLElement | null): DesktopWorkspaceBounds | null {
  if (!element) return null;
  const rect = element.getBoundingClientRect();
  if (rect.width < 80 || rect.height < 80) return null;
  return {
    x: Math.round(rect.left),
    y: Math.round(rect.top),
    width: Math.round(rect.width),
    height: Math.round(rect.height),
  };
}

/** Right-side JLCEDA Pro local client panel using S2 Win32 owner-window docking with session matching and AI write guard. */
export function LcedaPanel({ overlayOpen = false }: { overlayOpen?: boolean } = {}) {
  useActiveLocale();
  const dispatch = useStoreDispatch();
  const bridge = window.ogb?.lcedaWindow;

  const bots = useStoreSelector((s) => s.bots);
  const groups = useStoreSelector((s) => s.groups);
  const storeModalOpen = useStoreSelector(
    (s) => s.appSettingsOpen || s.pluginsOpen || s.shortcutsOpen || s.welcomeOpen || s.tourOpen,
  );
  const [domModalOpen, setDomModalOpen] = useState(false);
  const modalOccluded = storeModalOpen || domModalOpen || overlayOpen;

  const hostRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; width: number } | null>(null);
  const dockedOnceRef = useRef(false);

  const [width, setWidth] = useState(readWidth);
  const [dockMode, setDockMode] = useState<DockMode>(readDockMode);
  const [selectedTarget, setSelectedTarget] = useState<string>("auto");
  const [state, setState] = useState<LcedaWindowState | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [copied, setCopied] = useState(false);
  const [diagCopied, setDiagCopied] = useState(false);
  const [launching, setLaunching] = useState(false);

  const hasCliSession = Boolean(state?.sessions?.some((s) => s.origin === "cli" && !s.headless));
  const aiActivity = useMemo(
    () => detectLcedaAiActivity(bots, groups, { hasCliSession }),
    [bots, groups, hasCliSession],
  );

  const close = () => dispatch({ type: "toggleLceda", open: false });
  const openInBrowser = () => {
    if (window.ogb?.openExternal) void window.ogb.openExternal(EDITOR_URL);
    else window.open(EDITOR_URL, "_blank", "noopener");
  };

  useEffect(() => {
    try { localStorage.setItem(WIDTH_KEY, String(width)); } catch {}
  }, [width]);

  useEffect(() => {
    try { localStorage.setItem(DOCK_MODE_KEY, dockMode); } catch {}
  }, [dockMode]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1_000);
    return () => window.clearInterval(id);
  }, []);

  // Track if a docked session existed before so we can distinguish "never started" vs "client closed/crashed".
  useEffect(() => {
    if (state?.docked) dockedOnceRef.current = true;
  }, [state?.docked]);

  const parseTarget = useCallback((value: string): { sessionId: string | null; hwnd: string | null } => {
    if (value.startsWith("session:")) return { sessionId: value.slice("session:".length), hwnd: null };
    if (value.startsWith("hwnd:")) return { sessionId: null, hwnd: value.slice("hwnd:".length) };
    return { sessionId: null, hwnd: null };
  }, []);

  // Detect any modal dialog (e.g. AcceptanceCaseDialog, NewBotDialog, AboutDialog) so the native window never floats over it.
  useEffect(() => {
    if (typeof document === "undefined") return;
    const check = () => {
      setDomModalOpen(Boolean(document.querySelector('[role="dialog"], [aria-modal="true"]')));
    };
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["role", "aria-modal", "hidden"] });
    return () => observer.disconnect();
  }, []);

  // Subscribe to main-process window & CLI state pushes; closing/unmounting minimizes the restored window cleanly.
  useEffect(() => {
    if (!bridge) return;
    let alive = true;
    const unsubscribe = bridge.onState((next) => {
      if (alive) setState(next);
    });

    return () => {
      alive = false;
      unsubscribe();
      void bridge.undock({ minimize: true }).catch(() => undefined);
      void bridge.setActive(false).catch(() => undefined);
    };
  }, [bridge]);

  // Dock / undock and follow placeholder bounds continuously via ResizeObserver + window events.
  useEffect(() => {
    const element = hostRef.current;
    if (!bridge || !element) return;

    if (dockMode === "side-by-side") {
      // Explicit "Restore standalone window": keep JLCEDA visible as a normal window while still polling status.
      void bridge.setActive(true);
      void bridge.undock({ minimize: false }).then((next) => setState(next)).catch(() => undefined);
      return;
    }

    if (modalOccluded) {
      // Temporarily hide the docked window while any modal dialog is open above our app.
      void bridge.bounds(null).catch(() => undefined);
      return;
    }

    // The panel may still be sliding in (bounds null); the controller docks as soon as the first real bounds arrive.
    const { sessionId, hwnd } = parseTarget(selectedTarget);
    void bridge.dock({ bounds: readElementBounds(element), sessionId, hwnd }).then((next) => setState(next)).catch(() => undefined);

    let raf = 0;
    const syncBounds = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        const nextBounds = readElementBounds(hostRef.current);
        void bridge.bounds(nextBounds).catch(() => undefined);
      });
    };

    const stopFollow = followBounds(element, syncBounds);
    return () => {
      stopFollow();
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [bridge, dockMode, modalOccluded, selectedTarget, parseTarget]);

  const handleLaunchOrFocus = async () => {
    if (!bridge) return;
    setLaunching(true);
    try {
      const bounds = readElementBounds(hostRef.current);
      if (dockMode === "docked" && bounds) {
        const { sessionId, hwnd } = parseTarget(selectedTarget);
        // Try instant dock first if a window already exists; activate in parallel without blocking dock.
        const dockPromise = bridge.dock({ bounds, sessionId, hwnd });
        const actPromise = bridge.activate();
        const next = await dockPromise;
        setState(next);
        await actPromise;
      } else {
        await bridge.activate();
        const next = await bridge.state();
        setState(next);
      }
    } finally {
      setLaunching(false);
    }
  };

  const handleRefresh = () => {
    if (!bridge) return;
    const bounds = readElementBounds(hostRef.current);
    if (dockMode === "docked" && bounds) {
      const { sessionId, hwnd } = parseTarget(selectedTarget);
      void bridge.dock({ bounds, sessionId, hwnd }).then((next) => setState(next)).catch(() => undefined);
    } else {
      void bridge.state().then((next) => setState(next)).catch(() => undefined);
    }
  };

  const handleToggleDockMode = () => {
    setDockMode((prev) => (prev === "docked" ? "side-by-side" : "docked"));
  };

  const handlePauseAi = () => {
    if (aiActivity.groupId && aiActivity.threadId) {
      dispatch({ type: "interruptGroup", groupId: aiActivity.groupId, threadId: aiActivity.threadId });
    } else if (aiActivity.botId && aiActivity.threadId) {
      dispatch({ type: "interrupt", botId: aiActivity.botId, threadId: aiActivity.threadId });
    }
  };

  const projectPath = state?.path || state?.files?.main || "";
  const projectName = state?.title || (state?.files?.dir ? state.files.dir.split(/[\\/]/).pop() : "") || t("lceda.panel.projectNone");

  const handleCopyPath = async () => {
    if (!projectPath) return;
    try {
      if (window.ogb?.copyText) await window.ogb.copyText(projectPath);
      else await navigator.clipboard.writeText(projectPath);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1_500);
    } catch {}
  };

  const handleReveal = () => {
    if (!bridge || !projectPath) return;
    void bridge.revealProject(projectPath);
  };

  const handlePickBin = async () => {
    if (!bridge?.pickBin) return;
    const res = await bridge.pickBin().catch(() => null);
    if (res?.state) setState(res.state);
    if (res?.ok && dockMode === "docked") {
      const bounds = readElementBounds(hostRef.current);
      if (bounds) {
        const { sessionId, hwnd } = parseTarget(selectedTarget);
        void bridge.dock({ bounds, sessionId, hwnd }).then((next) => setState(next)).catch(() => undefined);
      }
    }
  };

  const handleCopyDiag = async () => {
    const payload = {
      platform: window.ogb?.platform ?? "unknown",
      supported: state?.supported ?? null,
      docked: state?.docked ?? false,
      connected: state?.connected ?? false,
      mode: state?.mode ?? null,
      bridgeVersion: state?.bridgeVersion ?? null,
      helperStatus: state?.helperStatus ?? null,
      helperError: state?.helperError ?? null,
      elevationBlocked: state?.elevationBlocked ?? false,
      cliBin: state?.cliBin ?? null,
      windowCount: state?.windows?.length ?? 0,
      windows: (state?.windows ?? []).map((w) => ({ className: w.className, title: w.title, elevated: w.elevated === true })),
      sessionCount: state?.sessions?.length ?? 0,
      error: state?.error ?? null,
    };
    const text = JSON.stringify(payload, null, 2);
    try {
      if (window.ogb?.copyText) await window.ogb.copyText(text);
      else await navigator.clipboard.writeText(text);
      setDiagCopied(true);
      window.setTimeout(() => setDiagCopied(false), 1_500);
    } catch {}
  };

  const helperStatusLabel =
    state?.helperStatus === "error"
      ? t("lceda.panel.diag.helperError")
      : state?.helperStatus === "starting"
        ? t("lceda.panel.diag.helperStarting")
        : t("lceda.panel.diag.helperReady");

  const modeMismatch = Boolean(state?.connected && state.mode && state.mode !== "HALF_OFFLINE");
  const statusDotClass = !state?.connected && !state?.docked
    ? "bg-red-500"
    : modeMismatch
      ? "bg-amber-400"
      : "bg-emerald-500";

  // Build dropdown options from both CLI sessions and manually opened windows.
  const targetOptions = useMemo(() => {
    const options: Array<{ value: string; label: string }> = [
      { value: "auto", label: t("lceda.panel.sessionAuto") },
    ];
    const coveredHwnds = new Set<string>();
    for (const s of state?.sessions ?? []) {
      if (s.headless) continue;
      if (s.hwnd) coveredHwnds.add(s.hwnd);
      const originTag = s.origin === "cli" ? "AI" : "用户";
      options.push({
        value: `session:${s.sessionId}`,
        label: `[${originTag}] ${s.title || s.sessionId}`,
      });
    }
    for (const w of state?.windows ?? []) {
      if (coveredHwnds.has(w.hwnd)) continue;
      options.push({
        value: `hwnd:${w.hwnd}`,
        label: `[窗口] ${w.title}`,
      });
    }
    return options;
  }, [state?.sessions, state?.windows]);

  return (
    <aside
      aria-label={t("lceda.panel.title")}
      style={{ width }}
      className="animate-panel-in relative flex h-full max-w-full shrink-0 flex-col border-l border-hairline/40 bg-panel max-md:absolute max-md:inset-y-0 max-md:right-0 max-md:z-30"
    >
      {/* Left resize handle: the single authoritative handle for resizing the panel & docked JLCEDA window */}
      <div
        role="separator"
        aria-orientation="vertical"
        title={t("lceda.panel.resizeHint")}
        onPointerDown={(event) => {
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { x: event.clientX, width };
        }}
        onPointerMove={(event) => {
          if (!drag.current) return;
          setWidth(clampWidth(drag.current.width - (event.clientX - drag.current.x)));
        }}
        onPointerUp={(event) => {
          if (!drag.current) return;
          drag.current = null;
          event.currentTarget.releasePointerCapture(event.pointerId);
        }}
        className="absolute inset-y-0 -left-1 z-20 w-2 cursor-col-resize bg-transparent transition-colors hover:bg-accent/40 active:bg-accent/60"
      />

      {/* Top Header */}
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-hairline/40 px-3">
        <CircuitBoard size={16} className="shrink-0 text-accent" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-[13px] font-medium text-ink">{t("lceda.panel.title")}</span>
            <span className={`inline-block h-2 w-2 shrink-0 rounded-full ${statusDotClass}`} />
            {state?.mode && (
              <span className={`font-mono text-[10px] ${modeMismatch ? "text-amber-400" : "text-ink-secondary"}`}>
                {state.mode}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 truncate text-[11px] text-ink-secondary">
            <Bot size={11} className={aiActivity.active ? "shrink-0 text-accent" : "shrink-0 opacity-60"} />
            <span className="truncate">
              {aiActivity.active && aiActivity.actionLabel
                ? t("lceda.panel.aiRunning", { action: aiActivity.actionLabel })
                : t("lceda.panel.aiIdle")}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          title={t("lceda.panel.reload")}
          aria-label={t("lceda.panel.reload")}
          disabled={!bridge}
          className="flex h-7 w-7 items-center justify-center rounded-md text-ink-secondary hover:bg-raised hover:text-ink disabled:opacity-40"
        >
          <RotateCw size={14} className={launching ? "animate-spin" : ""} />
        </button>
        <button
          type="button"
          onClick={openInBrowser}
          title={t("lceda.panel.openInBrowser")}
          aria-label={t("lceda.panel.openInBrowser")}
          className="flex h-7 w-7 items-center justify-center rounded-md text-ink-secondary hover:bg-raised hover:text-ink"
        >
          <ExternalLink size={14} />
        </button>
        <button
          type="button"
          onClick={close}
          title={t("lceda.panel.close")}
          aria-label={t("lceda.panel.close")}
          className="flex h-7 w-7 items-center justify-center rounded-md text-ink-secondary hover:bg-raised hover:text-ink"
        >
          <X size={15} />
        </button>
      </div>

      {!bridge ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-[13px] text-ink-secondary">
          <CircuitBoard size={24} />
          <span>{t("lceda.panel.unavailable")}</span>
          <button
            type="button"
            onClick={openInBrowser}
            className="rounded-lg bg-accent px-3 py-1.5 text-[12px] font-medium text-white hover:brightness-110"
          >
            {t("lceda.panel.openInBrowser")}
          </button>
        </div>
      ) : (
        <>
          {/* Concurrent Edit Warning Banner (when AI is actively writing via lceda_invoke / lceda_open) */}
          {aiActivity.isWriting && (
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-500/15 px-3 py-2 text-[11px] text-amber-200">
              <div className="flex min-w-0 items-center gap-1.5">
                <AlertTriangle size={14} className="shrink-0 text-amber-400" />
                <span className="truncate">{t("lceda.panel.concurrentEditWarning")}</span>
              </div>
              <button
                type="button"
                onClick={handlePauseAi}
                className="inline-flex shrink-0 items-center gap-1 rounded-md bg-amber-500/25 px-2 py-1 font-medium text-amber-100 hover:bg-amber-500/35"
              >
                <PauseCircle size={12} />
                {t("lceda.panel.pauseAiTakeover")}
              </button>
            </div>
          )}

          {/* Mode Warning Banner */}
          {modeMismatch && state?.mode && (
            <div className="flex shrink-0 items-center gap-1.5 border-b border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-300">
              <AlertTriangle size={13} className="shrink-0" />
              <span>{t("lceda.panel.modeWarning", { mode: state.mode })}</span>
            </div>
          )}

          {/* App-owned Toolbar: Project, Session Dropdown, Dock/Side-by-side Controls */}
          <div className="shrink-0 space-y-2 border-b border-hairline/40 px-3 py-2 text-[12px]">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium text-ink">{projectName}</div>
                {projectPath && (
                  <div title={projectPath} className="truncate font-mono text-[10px] text-ink-secondary">
                    {projectPath}
                  </div>
                )}
              </div>
              {targetOptions.length > 1 && (
                <select
                  aria-label={t("lceda.panel.sessionSelect")}
                  value={selectedTarget}
                  onChange={(event) => setSelectedTarget(event.target.value)}
                  className="max-w-[190px] truncate rounded-md border border-hairline/50 bg-raised px-2 py-1 text-[11px] text-ink outline-none focus:border-accent"
                >
                  {targetOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleToggleDockMode}
                disabled={state?.supported === false}
                className="inline-flex items-center gap-1 rounded-md border border-hairline/50 bg-raised/60 px-2 py-1 text-[11px] font-medium text-ink hover:bg-raised disabled:opacity-40"
              >
                {dockMode === "docked" ? <SquareArrowOutUpRight size={11} /> : <LayoutPanelLeft size={11} />}
                {dockMode === "docked" ? t("lceda.panel.undockStandalone") : t("lceda.panel.dockIntoPanel")}
              </button>

              <button
                type="button"
                onClick={() => void handleLaunchOrFocus()}
                className="inline-flex items-center gap-1 rounded-md bg-accent/15 px-2 py-1 text-[11px] font-medium text-accent hover:bg-accent/25"
              >
                <Play size={11} />
                {state?.connected || state?.docked ? t("lceda.panel.activate") : t("lceda.panel.launchClient")}
              </button>

              <button
                type="button"
                onClick={handleReveal}
                disabled={!projectPath}
                className="inline-flex items-center gap-1 rounded-md border border-hairline/50 px-2 py-1 text-[11px] text-ink-secondary hover:bg-raised hover:text-ink disabled:opacity-40"
              >
                <FolderOpen size={11} />
                {t("lceda.panel.revealFolder")}
              </button>

              <button
                type="button"
                onClick={() => void handleCopyPath()}
                disabled={!projectPath}
                className="inline-flex items-center gap-1 rounded-md border border-hairline/50 px-2 py-1 text-[11px] text-ink-secondary hover:bg-raised hover:text-ink disabled:opacity-40"
              >
                {copied ? <Check size={11} className="text-emerald-400" /> : <Copy size={11} />}
                {copied ? t("lceda.panel.copied") : t("lceda.panel.copyPath")}
              </button>

              {state?.updatedAt ? (
                <span className="ml-auto text-[10px] text-ink-secondary">
                  {t("lceda.panel.updatedAgo", { age: formatRelativeAge(state.updatedAt, nowMs) })}
                </span>
              ) : null}
            </div>
          </div>

          {/* Main Docking Placeholder / Side-by-side Status Area */}
          <div ref={hostRef} data-lceda-dock-host className="relative min-h-0 flex-1 overflow-y-auto bg-panel">
            {dockMode === "docked" && state?.supported !== false ? (
              state?.docked ? (
                /* Native JLCEDA Pro window floats seamlessly over this placeholder via S2 owner-window docking. */
                <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-[12px] text-ink-secondary/70">
                  <CircuitBoard size={22} className="opacity-40" />
                  <span>{t("lceda.panel.dockedActive")}</span>
                  <span className="max-w-xs text-[11px] opacity-80">{t("lceda.panel.dockedHint")}</span>
                </div>
              ) : (
                /* Waiting for client launch or client exited/crashed */
                <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-red-500/15 text-red-400">
                    <CircuitBoard size={22} />
                  </span>
                  <div className="text-[13px] font-medium text-ink">
                    {state?.error?.message || t("lceda.panel.waitingWindow")}
                  </div>
                  <p className="max-w-xs text-[12px] text-ink-secondary">
                    {t("lceda.panel.waitingWindowHint")}
                  </p>
                  {state?.elevationBlocked && (
                    <div className="w-full max-w-sm rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-left text-[11px] text-amber-200">
                      <div className="flex items-center gap-1.5 font-medium text-amber-300">
                        <AlertTriangle size={13} className="shrink-0" />
                        <span>{t("lceda.panel.diag.elevationTitle")}</span>
                      </div>
                      <p className="mt-1 leading-relaxed text-amber-200/90">
                        {t("lceda.panel.diag.elevationHint")}
                      </p>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleLaunchOrFocus()}
                      disabled={launching}
                      className="rounded-lg bg-accent px-3.5 py-1.5 text-[12px] font-medium text-white hover:brightness-110 disabled:opacity-50"
                    >
                      {dockedOnceRef.current ? t("lceda.panel.restartAndDock") : t("lceda.panel.launchClient")}
                    </button>
                    <button
                      type="button"
                      onClick={handleRefresh}
                      className="rounded-lg border border-hairline/50 px-3 py-1.5 text-[12px] text-ink-secondary hover:bg-raised hover:text-ink"
                    >
                      {t("lceda.panel.reload")}
                    </button>
                    {bridge?.pickBin && (
                      <button
                        type="button"
                        onClick={() => void handlePickBin()}
                        className="rounded-lg border border-hairline/50 px-3 py-1.5 text-[12px] text-ink-secondary hover:bg-raised hover:text-ink"
                      >
                        {t("lceda.panel.pickBin")}
                      </button>
                    )}
                  </div>
                  {state && (
                    <div className="mt-2 w-full max-w-sm rounded-lg border border-hairline/40 bg-raised/30 p-3 text-left text-[11px]">
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <span className="font-medium text-ink">{t("lceda.panel.diag.title")}</span>
                        <button
                          type="button"
                          onClick={() => void handleCopyDiag()}
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-ink-secondary hover:bg-raised hover:text-ink"
                        >
                          {diagCopied ? <Check size={10} className="text-emerald-400" /> : <Copy size={10} />}
                          {diagCopied ? t("lceda.panel.diagCopied") : t("lceda.panel.copyDiag")}
                        </button>
                      </div>
                      <dl className="space-y-1 text-ink-secondary">
                        <div className="flex items-center justify-between gap-2">
                          <dt>{t("lceda.panel.diag.helper")}</dt>
                          <dd className={state.helperStatus === "error" ? "font-medium text-red-400" : "text-ink"}>
                            {helperStatusLabel}
                          </dd>
                        </div>
                        {state.helperError && (
                          <div className="break-all rounded bg-red-500/10 px-2 py-1 font-mono text-[10px] text-red-300">
                            {state.helperError}
                          </div>
                        )}
                        <div className="flex items-center justify-between gap-2">
                          <dt>{t("lceda.panel.diag.windows")}</dt>
                          <dd className="font-mono text-ink">{state.windows.length}</dd>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <dt>{t("lceda.panel.status.connection")}</dt>
                          <dd className="text-ink">
                            {state.connected ? t("lceda.panel.connected") : t("lceda.panel.disconnected")}
                          </dd>
                        </div>
                        <div className="flex flex-col gap-0.5 pt-0.5">
                          <dt>{t("lceda.panel.diag.cli")}</dt>
                          <dd title={state.cliBin || "lceda-pro"} className="truncate font-mono text-[10px] text-ink">
                            {state.cliBin || "lceda-pro"}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  )}
                </div>
              )
            ) : (
              /* Side-by-side mode or non-Windows fallback: structured status + session list */
              <div className="space-y-4 bg-panel p-4 text-[12px]">
                <div className="rounded-lg border border-hairline/40 bg-raised/30 p-3 text-ink-secondary">
                  {state?.supported === false ? t("lceda.panel.unsupportedPlatform") : t("lceda.panel.sideBySideHint")}
                </div>

                <dl className="divide-y divide-hairline/30 rounded-lg border border-hairline/40 bg-raised/30">
                  <div className="flex items-center justify-between gap-3 px-3 py-2">
                    <dt className="text-ink-secondary">{t("lceda.panel.status.connection")}</dt>
                    <dd className="font-medium text-ink">
                      {state?.connected ? t("lceda.panel.connected") : t("lceda.panel.disconnected")}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 px-3 py-2">
                    <dt className="text-ink-secondary">{t("lceda.panel.status.mode")}</dt>
                    <dd className="font-mono text-ink">{state?.mode ?? "—"}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 px-3 py-2">
                    <dt className="text-ink-secondary">{t("lceda.panel.status.version")}</dt>
                    <dd className="font-mono text-ink-secondary">{state?.bridgeVersion ?? "—"}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 px-3 py-2">
                    <dt className="text-ink-secondary">{t("lceda.panel.status.project")}</dt>
                    <dd className="truncate font-medium text-ink">{projectName}</dd>
                  </div>
                  <div className="flex flex-col gap-1 px-3 py-2">
                    <dt className="text-ink-secondary">{t("lceda.panel.status.path")}</dt>
                    <dd className="break-all font-mono text-[11px] text-ink-secondary">{projectPath || "—"}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 px-3 py-2">
                    <dt className="text-ink-secondary">{t("lceda.panel.status.fileSize")}</dt>
                    <dd className="text-ink-secondary">{formatBytes(state?.files?.size)}</dd>
                  </div>
                </dl>

                <div className="space-y-2">
                  <div className="text-[12px] font-medium text-ink">{t("lceda.panel.sessions.title")}</div>
                  {!state?.sessions.length ? (
                    <div className="rounded-lg border border-hairline/40 bg-raised/30 p-3 text-center text-ink-secondary">
                      {t("lceda.panel.sessions.empty")}
                    </div>
                  ) : (
                    state.sessions.map((session) => (
                      <div key={session.sessionId} className="rounded-lg border border-hairline/40 bg-raised/30 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-medium text-ink">{session.title || session.sessionId}</span>
                          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                            session.origin === "cli" ? "bg-accent/15 text-accent" : "bg-emerald-500/15 text-emerald-400"
                          }`}>
                            {session.origin === "cli" ? t("lceda.panel.status.originCli") : t("lceda.panel.status.originUser")}
                          </span>
                        </div>
                        <div className="mt-1 truncate font-mono text-[11px] text-ink-secondary">
                          {session.path || t("lceda.panel.sessions.noPath")}
                        </div>
                        <div className="mt-1.5 flex items-center justify-between text-[10px] text-ink-secondary">
                          <span>{session.headless ? t("lceda.panel.sessions.headless") : session.sessionId}</span>
                          {!session.headless && state.supported && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedTarget(`session:${session.sessionId}`);
                                setDockMode("docked");
                              }}
                              className="font-medium text-accent hover:underline"
                            >
                              {t("lceda.panel.dockIntoPanel")}
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </aside>
  );
}
