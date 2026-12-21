import { AlertTriangle, Download, ExternalLink, RefreshCw, RotateCw } from "lucide-react";
import { t } from "@/lib/i18n";
import { formatTransferBytes, hasActiveAiWork, useAppUpdate } from "@/lib/use-app-update";
import { useStoreSelector } from "@/state/store-select";
import { SettingRow, Switch } from "./SettingsPrimitives";

export function AppUpdateRows({ fallbackVersionLine }: { fallbackVersionLine: string }) {
  const bridge = typeof window !== "undefined" ? window.ogb?.appUpdate : undefined;
  const update = useAppUpdate();
  const bots = useStoreSelector((s) => s.bots);
  const groups = useStoreSelector((s) => s.groups);
  const aiBusy = hasActiveAiWork(bots, groups);

  if (!bridge) {
    return <SettingRow title={fallbackVersionLine} subtitle={t("settings.updates.fromPackage")}>{null}</SettingRow>;
  }

  const versionTitle = update?.currentVersion
    ? t("about.version", { version: update.currentVersion })
    : fallbackVersionLine;

  const status = update?.status ?? "idle";
  const latest = update?.latestVersion ? `v${update.latestVersion.replace(/^v/i, "")}` : "";
  const isPortable = update?.mode === "portable";

  let subtitle = t("appUpdate.status.idle");
  if (status === "checking") subtitle = t("appUpdate.status.checking");
  else if (status === "up-to-date") subtitle = t("appUpdate.status.upToDate");
  else if (status === "available") subtitle = t("appUpdate.status.available", { version: latest });
  else if (status === "portable-available") subtitle = t("appUpdate.status.portableAvailable", { version: latest });
  else if (status === "downloading") {
    const p = update?.progress;
    subtitle = p && p.total > 0
      ? t("appUpdate.status.downloadingDetail", {
        percent: String(Math.round(p.percent)),
        transferred: formatTransferBytes(p.transferred),
        total: formatTransferBytes(p.total),
      })
      : t("appUpdate.status.downloading", { percent: String(Math.round(p?.percent ?? 0)) });
  } else if (status === "downloaded") subtitle = t("appUpdate.status.downloaded", { version: latest });
  else if (status === "installing") subtitle = t("appUpdate.status.installing");
  else if (status === "error") subtitle = update?.error?.message || t("appUpdate.status.error");
  else if (update?.mode === "dev") subtitle = t("appUpdate.status.dev");
  else if (isPortable) subtitle = t("appUpdate.status.portableIdle");

  const progressPercent = Math.min(100, Math.max(0, Math.round(update?.progress?.percent ?? 0)));

  return (
    <>
      <SettingRow
        title={versionTitle}
        subtitle={subtitle}
        message={(
          <div className="space-y-2">
            {status === "downloading" && (
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-raised">
                <div
                  className="h-full rounded-full bg-accent transition-[width] duration-200"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            )}
            {status === "downloaded" && aiBusy && (
              <div className="flex items-start gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-2 text-[12px] text-amber-300">
                <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                <span>{t("appUpdate.busyWarning")}</span>
              </div>
            )}
            {update?.error && status === "error" && (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => void bridge.openRelease()}
                  className="inline-flex items-center gap-1 text-[12px] text-accent-text hover:underline"
                >
                  <ExternalLink size={12} />
                  {t("appUpdate.action.openRelease")}
                </button>
              </div>
            )}
            {update?.releaseNotes && (status === "available" || status === "portable-available" || status === "downloaded" || status === "downloading") && (
              <div className="max-h-36 overflow-y-auto whitespace-pre-wrap rounded-lg border border-hairline/40 bg-raised/40 p-2.5 text-[12px] leading-relaxed text-ink-secondary">
                {update.releaseNotes}
              </div>
            )}
          </div>
        )}
      >
        <div className="flex flex-wrap items-center justify-end gap-2">
          {status === "available" && (
            <>
              <button
                type="button"
                onClick={() => void bridge.download()}
                className="ui-button inline-flex items-center gap-1.5 bg-accent text-white hover:brightness-110"
              >
                <Download size={13} />
                {t("appUpdate.action.download")}
              </button>
              <button
                type="button"
                onClick={() => void bridge.openRelease()}
                className="ui-button inline-flex items-center gap-1"
              >
                <ExternalLink size={13} />
                {t("appUpdate.action.viewNotes")}
              </button>
            </>
          )}
          {status === "portable-available" && (
            <button
              type="button"
              onClick={() => void bridge.openRelease()}
              className="ui-button inline-flex items-center gap-1.5 bg-accent text-white hover:brightness-110"
            >
              <ExternalLink size={13} />
              {t("appUpdate.action.openDownload")}
            </button>
          )}
          {status === "downloaded" && (
            <button
              type="button"
              onClick={() => void bridge.install()}
              className="ui-button inline-flex items-center gap-1.5 bg-accent text-white hover:brightness-110"
            >
              <RefreshCw size={13} />
              {t("appUpdate.action.restartInstall")}
            </button>
          )}
          {(status === "idle" || status === "up-to-date" || status === "error" || status === "checking") && (
            <button
              type="button"
              disabled={status === "checking" || update?.mode === "dev"}
              onClick={() => void bridge.check()}
              className="ui-button inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <RotateCw size={13} className={status === "checking" ? "animate-spin" : ""} />
              {status === "checking" ? t("appUpdate.status.checkingShort") : t("appUpdate.action.check")}
            </button>
          )}
        </div>
      </SettingRow>

      {update?.supported && (
        <SettingRow
          title={t("appUpdate.pref.autoCheck.title")}
          subtitle={t("appUpdate.pref.autoCheck.subtitle")}
        >
          <Switch
            checked={update.prefs.autoCheck}
            aria-label={t("appUpdate.pref.autoCheck.title")}
            onClick={() => void bridge.setPrefs({ autoCheck: !update.prefs.autoCheck })}
          />
        </SettingRow>
      )}

      {update?.supported && update.mode === "installed" && (
        <SettingRow
          title={t("appUpdate.pref.autoDownload.title")}
          subtitle={t("appUpdate.pref.autoDownload.subtitle")}
        >
          <Switch
            checked={update.prefs.autoDownload}
            aria-label={t("appUpdate.pref.autoDownload.title")}
            onClick={() => void bridge.setPrefs({ autoDownload: !update.prefs.autoDownload })}
          />
        </SettingRow>
      )}
    </>
  );
}
