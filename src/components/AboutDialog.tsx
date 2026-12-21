import { useEffect, useRef } from "react";

import {
  APP_NAME,
  appVersion,
  platformLabel,
} from "@/lib/app-links";
import { productName } from "@/lib/brand";
import { t } from "@/lib/i18n";
import { useAppUpdate } from "@/lib/use-app-update";
import { useOtherServerName } from "@/lib/other-server";

/** The app's own version first; `server` (useOtherServerName: set only when the app's window shows another server) adds a
 * line naming it with the version its page runs. A browser, or an app too old to say, keeps the page's version on one line. */
export function aboutVersionLines({ app, bundle, platform, server }: {
  app?: { version: string } | null;
  bundle: string;
  platform: string | null;
  server: string | null;
}): string[] {
  const line = (version: string) => `${t("about.version", { version })}${platform ? ` · ${platform}` : ""}`;
  if (!app?.version) return [line(bundle)];
  return server ? [line(app.version), t("about.connectedTo", { name: server, version: bundle })] : [line(app.version)];
}

export function AboutDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const server = useOtherServerName(open);
  const update = useAppUpdate();
  const updateBridge = typeof window !== "undefined" ? window.ogb?.appUpdate : undefined;

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const [version, connected] = aboutVersionLines({ app: window.ogb?.app, bundle: appVersion(), platform: platformLabel(window.ogb?.platform), server });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-6"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="about-dialog-title"
        className="w-full max-w-[360px] rounded-2xl border border-hairline/50 bg-panel p-6 text-center shadow-2xl"
      >
        <img src="/app-icon.svg" alt="" width={56} height={56} className="mx-auto size-14" />
        <h2 id="about-dialog-title" className="mt-3 text-[17px] font-semibold text-ink">
          {productName()}
        </h2>
        <p className="mt-1 text-[13px] text-ink-secondary">{version}</p>
        {connected && <p className="mt-0.5 text-[13px] text-ink-secondary">{connected}</p>}
        <p className="mt-3 text-[13px] leading-relaxed text-ink-secondary">
          {t("about.tagline", { app: APP_NAME })}
        </p>
        {updateBridge && update?.supported && (
          <div className="mt-4 space-y-2 rounded-xl border border-hairline/40 bg-raised/40 p-3 text-[12px]">
            <div className="text-ink-secondary">
              {update.status === "checking" && t("appUpdate.status.checking")}
              {update.status === "up-to-date" && t("appUpdate.status.upToDate")}
              {update.status === "available" && t("appUpdate.status.available", { version: `v${(update.latestVersion ?? "").replace(/^v/i, "")}` })}
              {update.status === "portable-available" && t("appUpdate.status.portableAvailable", { version: `v${(update.latestVersion ?? "").replace(/^v/i, "")}` })}
              {update.status === "downloading" && t("appUpdate.status.downloading", { percent: String(Math.round(update.progress?.percent ?? 0)) })}
              {update.status === "downloaded" && t("appUpdate.status.downloaded", { version: `v${(update.latestVersion ?? "").replace(/^v/i, "")}` })}
              {update.status === "error" && (update.error?.message || t("appUpdate.status.error"))}
              {update.status === "idle" && t("appUpdate.status.idle")}
            </div>
            <div className="flex items-center justify-center gap-2">
              {update.status === "available" && (
                <button
                  type="button"
                  onClick={() => void updateBridge.download()}
                  className="rounded-lg bg-accent px-3 py-1 text-[12px] font-medium text-white hover:brightness-110"
                >
                  {t("appUpdate.action.download")}
                </button>
              )}
              {update.status === "portable-available" && (
                <button
                  type="button"
                  onClick={() => void updateBridge.openRelease()}
                  className="rounded-lg bg-accent px-3 py-1 text-[12px] font-medium text-white hover:brightness-110"
                >
                  {t("appUpdate.action.openDownload")}
                </button>
              )}
              {update.status === "downloaded" && (
                <button
                  type="button"
                  onClick={() => void updateBridge.install()}
                  className="rounded-lg bg-accent px-3 py-1 text-[12px] font-medium text-white hover:brightness-110"
                >
                  {t("appUpdate.action.restartInstall")}
                </button>
              )}
              {(update.status === "idle" || update.status === "up-to-date" || update.status === "error") && (
                <button
                  type="button"
                  onClick={() => void updateBridge.check()}
                  className="rounded-lg border border-hairline/50 px-3 py-1 text-[12px] text-ink hover:bg-raised"
                >
                  {t("appUpdate.action.check")}
                </button>
              )}
            </div>
          </div>
        )}
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          className="mt-5 w-full rounded-xl bg-raised px-4 py-2 text-[13px] font-medium text-ink hover:brightness-110"
        >
          {t("common.close")}
        </button>
      </div>
    </div>
  );
}
