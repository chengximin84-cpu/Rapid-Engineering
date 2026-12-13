import { t } from "@/lib/i18n";
import { AdminOnly } from "../../AdminOnly";
import { GrokConnectorPart } from "../../GrokConnector";
import { ImportSettings } from "../../ImportSettings";
import { SettingsGroup, SettingsRows } from "../../SettingsPrimitives";
import { WorkspaceBackupSettings } from "../../WorkspaceBackupSettings";

export function ImportExportPage() {
  return <AdminOnly>
    <WorkspaceBackupSettings layout={({ importRow, exportRow }) => <>
      <GrokConnectorPart />
      <SettingsGroup label={t("settings.data.bringIn")} block="bring-in">
        <ImportSettings>{importRow}</ImportSettings>
      </SettingsGroup>
      <SettingsGroup label={t("settings.data.takeOut")} block="take-out">
        <SettingsRows>{exportRow}</SettingsRows>
      </SettingsGroup>
    </>} />
  </AdminOnly>;
}
