import type { ReactNode } from "react";
import { t } from "@/lib/i18n";
import { SettingRow } from "../SettingsPrimitives";

export function useSwitchToComputer(): { name: string; open: (() => void) | null } {
  return { name: t("rail.thisComputer"), open: null };
}

/** "Change this from This computer. Switch to This computer" */
export function InertReason({ reason }: { reason?: string }) {
  const computer = useSwitchToComputer();
  return <>
    {reason ?? t("settings.inert.fromHere", { place: computer.name })}
    {computer.open && <>{" "}<button type="button" className="cursor-pointer text-accent-text hover:underline focus-visible:underline" onClick={computer.open}>{t("settings.inert.switchHere", { place: computer.name })}</button></>}
  </>;
}

/** A row that applies here but can't be changed from this page: it stays in place, its control at 40%, with the reason
 * and the way there under it. */
export function InertRow({ title, subtitle, control, reason }: { title: string; subtitle?: ReactNode; control?: ReactNode; reason?: string }) {
  const computer = useSwitchToComputer();
  const text = reason ?? t("settings.inert.fromHere", { place: computer.name });
  return <SettingRow title={title} subtitle={subtitle} inert={<InertReason reason={reason} />} inertText={text}>{control ?? null}</SettingRow>;
}
