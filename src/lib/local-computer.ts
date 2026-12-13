import { t } from "@/lib/i18n";
import type { Bot, InstanceInfo } from "@/state/store";

export function instanceSupportsLocalComputer(
  instances: InstanceInfo[],
  bot: Pick<Bot, "modelSelection" | "approvalMode">,
): boolean {
  const capabilities = instances.find(
    (instance) => instance.instanceId === bot.modelSelection.instanceId,
  )?.capabilities;
  const local = capabilities?.localComputerMcp;
  if (local !== undefined) return local === true || (local === "full-access" && bot.approvalMode === "full");
  return capabilities?.computerMcp === true;
}

export function pageOnRemoteServer(capabilities: DesktopCapabilities): boolean {
  return capabilities.localComputer?.reasonCode === "remote-server";
}

export function localComputerSelectable({
  capabilities,
  providerSupportsLocal,
}: {
  capabilities: DesktopCapabilities;
  providerSupportsLocal: boolean;
}): boolean {
  if (!providerSupportsLocal) return false;
  if (capabilities.localComputer.available) return true;
  if (pageOnRemoteServer(capabilities)) return false;
  if (capabilities.localComputer.reasonCode === "macos-version-unsupported") return false;
  return capabilities.host.platform === "darwin" || capabilities.host.platform === "win32";
}

/** Why a bot can't use this computer, in words for the person: what to do, never the parts underneath. */
export function localComputerDisabledReason({
  capabilities,
  providerSupportsLocal,
}: {
  capabilities: DesktopCapabilities;
  providerSupportsLocal: boolean;
}): string | null {
  if (!providerSupportsLocal) return t("computer.problem.localAiCannot");
  if (capabilities.localComputer.available) return null;
  if (pageOnRemoteServer(capabilities)) return t("computer.problem.lendRemoteServer");
  if (capabilities.host.platform === "linux") {
    if (capabilities.localComputer.reasonCode === "linux-wayland-seat-safety-blocked") {
      return t(capabilities.localComputer.ubuntuDesktop === false
        ? "computer.problem.localWaylandBlockedOther"
        : "computer.problem.localWaylandBlocked");
    }
    if (capabilities.localComputer.reasonCode === "wayland-compositor-unsupported") return t("computer.problem.localWaylandDesktop");
    if (capabilities.localComputer.reasonCode === "linux-hyprland-plugin-required") return t("computer.problem.localHyprlandPlugin");
    if (!capabilities.localComputer.enabled) return t("computer.problem.localTurnOn");
    return capabilities.localComputer.message ?? t("computer.problem.localNotReady");
  }
  if (capabilities.host.label === "Browser") return t("computer.problem.localNeedsApp");
  if (capabilities.host.platform === "win32") return t("computer.problem.localWindows");
  if (capabilities.localComputer.reasonCode === "macos-version-unsupported") return t("computer.problem.localMacTooOld");
  return t("computer.problem.localMac");
}

export type BoatPanelAction = "local" | "unconfigured" | "auto-unavailable";

export function isReadyBoatState(_state: string | null | undefined): boolean {
  return false;
}

/** Local products only offer the computer that is installed here. */
export function resolveBoatPanelAction({
  configured,
  autoLocal,
}: {
  computer: Bot["computer"];
  configured: boolean;
  boatState: string | null;
  canUseCloud: boolean;
  autoLocal: boolean;
  teamComputer?: boolean;
  busy?: boolean;
}): BoatPanelAction {
  if (!configured) return "unconfigured";
  return autoLocal ? "local" : "auto-unavailable";
}

/** Cloud previews no longer exist. */
export function shouldPollCloudPreview(_selection: unknown): boolean {
  return false;
}

/** A persisted local computer choice matches when its destination is unchanged. */
export function persistedComputerSelectionMatches({
  computer,
  persistedBot,
}: {
  computer: Bot["computer"];
  cloudBackend?: unknown;
  persistedBot: Pick<Bot, "computer">;
}): boolean {
  return persistedBot.computer === computer;
}

export function autoSelectsLocalComputer({
  platform,
  computer: _computer,
  capabilitiesReady,
  localSelectable,
}: {
  platform: DesktopCapabilities["host"]["platform"];
  computer: Bot["computer"];
  capabilitiesReady: boolean;
  localSelectable: boolean;
}): boolean {
  return platform !== "linux" && capabilitiesReady && localSelectable;
}
