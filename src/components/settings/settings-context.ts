import { useMemo } from "react";
import { appVersion } from "@/lib/app-links";
import { savedStepsHere, skillsLibraryEnabled } from "@/lib/feature-flags";
import { t } from "@/lib/i18n";
export { useSettingsPlace, type PlaceKind, type SettingsPlace } from "./settings-place";
import { useAdvancedMode } from "@/lib/interface-mode";
import { useStoreSelector } from "@/state/store-select";
import type { SettingsContext } from "./settings-index";

export function useSettingsContext(): SettingsContext {
  const config = useStoreSelector((state) => state.config);
  const advanced = useAdvancedMode();
  const desktop = typeof window !== "undefined" && Boolean(window.ogb);
  const skills = skillsLibraryEnabled(config), savedSteps = savedStepsHere(config);
  return useMemo(() => ({ desktop, here: desktop, home: desktop, cloud: false, team: false, client: false, admin: true, places: false, plan: false, organization: false, environments: false, installations: false, skills, advanced, storage: false, savedSteps, ownSignIn: false }),
    [desktop, skills, advanced, savedSteps]);
}

export function useOtherPlaces(_page?: string): never[] {
  return [];
}

export const versionLine = (version = appVersion()): string => t("settings.overview.version", { version });
