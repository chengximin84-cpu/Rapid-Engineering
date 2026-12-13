import { useEffect, useRef, useState } from "react";
import { CircuitBoard, ExternalLink, RotateCw, X } from "lucide-react";
import { followBounds } from "@/lib/follow-bounds";
import { t } from "@/lib/i18n";
import { useStoreDispatch } from "@/state/store-select";

const EDITOR_URL = "https://pro.lceda.cn/editor";
const MIN_WIDTH = 380;
const MAX_WIDTH = 1400;
const WIDTH_KEY = "omb.lceda.width";

function readWidth(): number {
  try {
    const stored = Number(localStorage.getItem(WIDTH_KEY));
    return Number.isFinite(stored) && stored >= MIN_WIDTH ? Math.min(MAX_WIDTH, stored) : 640;
  } catch {
    return 640;
  }
}

const clampWidth = (width: number) => Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(width)));

/** The JLCEDA Pro editor beside the chat: a native view this panel keeps over its body while the desktop app shows it. */
export function LcedaPanel() {
  const dispatch = useStoreDispatch();
  const host = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(readWidth);
  const [shown, setShown] = useState(false);
  const drag = useRef<{ x: number; width: number } | null>(null);
  const bridge = window.ogb?.lcedaPane;
  const close = () => dispatch({ type: "toggleLceda", open: false });
  const openInBrowser = () => {
    if (window.ogb?.openExternal) void window.ogb.openExternal(EDITOR_URL);
    else window.open(EDITOR_URL, "_blank", "noopener");
  };

  useEffect(() => {
    try { localStorage.setItem(WIDTH_KEY, String(width)); } catch {}
  }, [width]);

  useEffect(() => {
    const element = host.current;
    if (!bridge || !element) return;
    let asked = 0;
    const place = () => {
      const rect = element.getBoundingClientRect();
      const bounds = rect.width >= 2 && rect.height >= 2
        ? { x: Math.round(rect.left), y: Math.round(rect.top), width: Math.round(rect.width), height: Math.round(rect.height) }
        : null;
      const request = ++asked;
      void bridge.show({ bounds, visible: bounds !== null }).then(
        (answer) => { if (request === asked) setShown(answer?.shown === true); },
        () => { if (request === asked) setShown(false); },
      );
    };
    const stop = followBounds(element, place);
    place();
    return () => {
      stop();
      setShown(false);
      void bridge.hide().catch(() => undefined);
    };
  }, [bridge]);

  return (
    <aside aria-label={t("lceda.panel.title")} style={{ width }}
      className="animate-panel-in relative flex h-full max-w-full shrink-0 flex-col border-l border-hairline/40 bg-panel max-md:absolute max-md:inset-y-0 max-md:right-0 max-md:z-30">
      <div role="separator" aria-orientation="vertical"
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
        className="absolute inset-y-0 -left-[3px] z-10 w-1.5 cursor-col-resize hover:bg-accent/30"
      />
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-hairline/40 px-3">
        <CircuitBoard size={16} className="shrink-0 text-accent" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-medium text-ink">{t("lceda.panel.title")}</div>
          <div className="truncate text-[11px] text-ink-secondary">{t("lceda.panel.subtitle")}</div>
        </div>
        <button type="button" onClick={() => void bridge?.reload()} title={t("lceda.panel.reload")}
          aria-label={t("lceda.panel.reload")} disabled={!bridge}
          className="flex h-7 w-7 items-center justify-center rounded-md text-ink-secondary hover:bg-raised hover:text-ink disabled:opacity-40">
          <RotateCw size={14} />
        </button>
        <button type="button" onClick={openInBrowser} title={t("lceda.panel.openInBrowser")}
          aria-label={t("lceda.panel.openInBrowser")}
          className="flex h-7 w-7 items-center justify-center rounded-md text-ink-secondary hover:bg-raised hover:text-ink">
          <ExternalLink size={14} />
        </button>
        <button type="button" onClick={close} title={t("lceda.panel.close")} aria-label={t("lceda.panel.close")}
          className="flex h-7 w-7 items-center justify-center rounded-md text-ink-secondary hover:bg-raised hover:text-ink">
          <X size={15} />
        </button>
      </div>
      <div ref={host} data-native-view-host className="relative min-h-0 flex-1 overflow-hidden bg-white">
        {!bridge ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-[13px] text-ink-secondary">
            <CircuitBoard size={24} />
            <span>{t("lceda.panel.unavailable")}</span>
            <button type="button" onClick={openInBrowser}
              className="rounded-lg bg-accent px-3 py-1.5 text-[12px] font-medium text-white hover:brightness-110">
              {t("lceda.panel.openInBrowser")}
            </button>
          </div>
        ) : !shown ? (
          <div className="absolute inset-0 flex items-center justify-center gap-2 text-[12px] text-ink-secondary">
            <RotateCw size={14} className="animate-spin" /> {t("lceda.panel.loading")}
          </div>
        ) : null}
      </div>
    </aside>
  );
}
