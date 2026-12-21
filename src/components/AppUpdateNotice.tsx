import { ArrowUpCircle } from "lucide-react";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { useAppUpdate } from "@/lib/use-app-update";
import { useStoreDispatch } from "@/state/store-select";

/** Quiet non-blocking sidebar footer indicator whenever a newer release is available, downloading, or ready to install. */
export function AppUpdateNotice({ className }: { className?: string }) {
  const update = useAppUpdate();
  const dispatch = useStoreDispatch();
  if (!update) return null;

  const { status, latestVersion, progress } = update;
  if (status !== "available" && status !== "portable-available" && status !== "downloading" && status !== "downloaded") {
    return null;
  }

  const version = latestVersion ? `v${latestVersion.replace(/^v/i, "")}` : "";
  const label = status === "downloaded"
    ? t("appUpdate.notice.ready", { version })
    : status === "downloading"
      ? t("appUpdate.notice.downloading", { percent: String(Math.round(progress?.percent ?? 0)) })
      : t("appUpdate.notice.available", { version });

  return (
    <div role="status" data-app-update-notice={status} className={cn("flex min-w-0", className)}>
      <button
        type="button"
        onClick={() => dispatch({ type: "toggleAppSettings", open: true, section: "app" })}
        title={label}
        className={cn(
          "flex min-w-0 items-center gap-1.5 rounded-md text-start text-[12px] leading-4 text-accent-text hover:underline focus-visible:outline-2 focus-visible:outline-focus",
          status === "downloaded" && "font-medium",
        )}
      >
        <ArrowUpCircle size={13} aria-hidden="true" className="shrink-0" />
        <span className="truncate">{label}</span>
      </button>
    </div>
  );
}
