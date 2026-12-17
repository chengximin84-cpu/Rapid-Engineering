import { describe, expect, it } from "vitest";
import { initialState, reducer } from "@/state/store";
import { formatBytes, formatRelativeAge } from "./LcedaPanel";

describe("LcedaPanel helpers", () => {
  it("formats relative ages cleanly", () => {
    const now = 100_000_000;
    expect(formatRelativeAge(null, now)).toBe("—");
    expect(formatRelativeAge(now - 3_200, now)).toBe("3.2s");
    expect(formatRelativeAge(now - 25_000, now)).toBe("25s");
    expect(formatRelativeAge(now - 120_000, now)).toBe("2m");
    expect(formatRelativeAge(now - 7_200_000, now)).toBe("2h");
  });

  it("formats file sizes cleanly", () => {
    expect(formatBytes(null)).toBe("—");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2.0 KB");
    expect(formatBytes(2 * 1024 * 1024)).toBe("2.00 MB");
  });

  it("keeps lcedaOpen mounted while appSettings opens so the docked window hides and restores seamlessly", () => {
    const opened = reducer(initialState, { type: "toggleLceda", open: true });
    expect(opened.lcedaOpen).toBe(true);

    const withSettings = reducer(opened, { type: "toggleAppSettings", open: true });
    expect(withSettings.appSettingsOpen).toBe(true);
    expect(withSettings.lcedaOpen).toBe(true);

    const closedSettings = reducer(withSettings, { type: "toggleAppSettings", open: false });
    expect(closedSettings.appSettingsOpen).toBe(false);
    expect(closedSettings.lcedaOpen).toBe(true);

    const toggledOff = reducer(closedSettings, { type: "toggleLceda" });
    expect(toggledOff.lcedaOpen).toBe(false);
  });
});
