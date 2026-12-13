import { describe, expect, it } from "vitest";
import { buildAcceptanceCaseQuestionPrompt } from "./acceptance-cases";

describe("buildAcceptanceCaseQuestionPrompt", () => {
  it("builds a contextual Chinese follow-up prompt carrying the confirmed project, .eprj3 path and artifacts", () => {
    const prompt = buildAcceptanceCaseQuestionPrompt(
      {
        id: "case-1",
        name: "ESP32-C3 温湿度板",
        kind: "MCU",
        summary: "Type-C + SHT40，ERC/DRC 零错误。",
        eprjPath: "D:\\hw\\sht40.eprj3",
        artifacts: [
          { label: "需求规格书 PRD", path: "docs/prd.md" },
          { label: "BOM 清单" },
        ],
        confirmedBy: "需求澄清工程师",
        confirmedAt: 1_700_000_000_000,
      },
      "为什么选 SHT40 而不是 DHT11？",
    );
    expect(prompt).toContain("ESP32-C3 温湿度板");
    expect(prompt).toContain("D:\\hw\\sht40.eprj3");
    expect(prompt).toContain("需求规格书 PRD（docs/prd.md）");
    expect(prompt).toContain("BOM 清单");
    expect(prompt).toContain("为什么选 SHT40 而不是 DHT11？");
  });
});
