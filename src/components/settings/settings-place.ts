import { t } from "@/lib/i18n";

export type PlaceKind = "computer" | "cloud" | "team" | "server";

export interface SettingsPlace {
  name: string;
  kind: PlaceKind;
  color: string | null;
  /** a renamed workspace of this computer's own draws its initials */
  named: boolean;
}

/** This purely local app has exactly one place: this computer. */
export function useSettingsPlace(): SettingsPlace {
  return { name: t("rail.thisComputer"), kind: "computer", color: null, named: false };
}
