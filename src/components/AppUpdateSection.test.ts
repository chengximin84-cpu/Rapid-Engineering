import { describe, expect, it } from "vitest";
import { formatTransferBytes, hasActiveAiWork } from "@/lib/use-app-update";

describe("app update helpers", () => {
  it("formats transfer sizes cleanly", () => {
    expect(formatTransferBytes(0)).toBe("0 B");
    expect(formatTransferBytes(512)).toBe("512 B");
    expect(formatTransferBytes(1536)).toBe("1.5 KB");
    expect(formatTransferBytes(12.5 * 1024 * 1024)).toBe("12.5 MB");
  });

  it("detects active AI turns across bots and groups before allowing restart", () => {
    expect(hasActiveAiWork([{ busy: false }], [{ working: false, busyBotId: undefined }])).toBe(false);
    expect(hasActiveAiWork([{ busy: true }], [])).toBe(true);
    expect(hasActiveAiWork([], [{ working: true, busyBotId: undefined }])).toBe(true);
    expect(hasActiveAiWork([], [{ working: false, busyBotId: "bot-1" }])).toBe(true);
  });
});
