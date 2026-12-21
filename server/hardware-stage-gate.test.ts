import { describe, expect, it } from "vitest";

import {
  HARDWARE_LEAD_KEY,
  hardwareStageGateRefusal,
  userRequestedFullAuto,
} from "./hardware-stage-gate.ts";

const botWithKey = (presetKey?: string) => ({
  installedPackage: presetKey
    ? { id: "rapid-engineering-hardware", name: "极速工程 · 硬件工程", release: "1.0.0", requiredApps: [], source: "builtin" as const, installId: "builtin", presetKey }
    : undefined,
});

const userMsg = (text: string) => ({ role: "user" as const, kind: "text" as const, text });
const botMsg = (text: string) => ({ role: "bot" as const, kind: "text" as const, text });

describe("hardwareStageGateRefusal", () => {
  it("never interferes with non-hardware bots or non-hardware targets", () => {
    expect(hardwareStageGateRefusal({
      sender: botWithKey(undefined),
      targetBots: [botWithKey("hw-components")],
      hasCompletedHardwareChildThisGen: true,
      threadMessages: [userMsg("帮我做板子")],
    })).toBeNull();

    expect(hardwareStageGateRefusal({
      sender: botWithKey(HARDWARE_LEAD_KEY),
      targetBots: [botWithKey(undefined)],
      hasCompletedHardwareChildThisGen: true,
      threadMessages: [userMsg("帮我做板子")],
    })).toBeNull();
  });

  it("blocks downstream hardware specialists from chaining directly to another hardware specialist", () => {
    const refusal = hardwareStageGateRefusal({
      sender: botWithKey("hw-components"),
      targetBots: [botWithKey("hw-schematic")],
      hasCompletedHardwareChildThisGen: false,
      threadMessages: [userMsg("全自动帮我跑完")],
    });
    expect(refusal).toContain("请不要直接派发下一位硬件工程师");
  });

  it("pauses Step 1 (需求澄清) before dispatching any downstream engineer on the first user message", () => {
    const refusal = hardwareStageGateRefusal({
      sender: botWithKey(HARDWARE_LEAD_KEY),
      targetBots: [botWithKey("hw-components")],
      hasCompletedHardwareChildThisGen: false,
      threadMessages: [botMsg("你好"), userMsg("帮我做一块 Type-C 转 3.3V 小电源板")],
    });
    expect(refusal).toContain("第 1 步（需求澄清）");
  });

  it("allows dispatching 1 downstream specialist after the user confirms Step 1", () => {
    const refusal = hardwareStageGateRefusal({
      sender: botWithKey(HARDWARE_LEAD_KEY),
      targetBots: [botWithKey("hw-components")],
      hasCompletedHardwareChildThisGen: false,
      threadMessages: [
        botMsg("你好"),
        userMsg("帮我做一块 Type-C 转 3.3V 小电源板"),
        botMsg("5 行需求确认卡..."),
        userMsg("确认，开始吧"),
      ],
    });
    expect(refusal).toBeNull();
  });

  it("blocks dispatching multiple hardware specialists at once in step-by-step mode", () => {
    const refusal = hardwareStageGateRefusal({
      sender: botWithKey(HARDWARE_LEAD_KEY),
      targetBots: [botWithKey("hw-components"), botWithKey("hw-schematic")],
      hasCompletedHardwareChildThisGen: false,
      threadMessages: [userMsg("做板子"), botMsg("确认卡"), userMsg("确认")],
    });
    expect(refusal).toContain("只能派发 1 位下游硬件工程师");
  });

  it("blocks auto-chaining to the next stage when a downstream child already completed in this generation", () => {
    const refusal = hardwareStageGateRefusal({
      sender: botWithKey(HARDWARE_LEAD_KEY),
      targetBots: [botWithKey("hw-schematic")],
      hasCompletedHardwareChildThisGen: true,
      threadMessages: [userMsg("做板子"), botMsg("确认卡"), userMsg("确认")],
    });
    expect(refusal).toContain("请先向用户汇报本步产出");
  });

  it("blocks a second sequential dispatch while one hardware specialist is already active in this generation", () => {
    const refusal = hardwareStageGateRefusal({
      sender: botWithKey(HARDWARE_LEAD_KEY),
      targetBots: [botWithKey("hw-schematic")],
      hasCompletedHardwareChildThisGen: false,
      hasActiveHardwareChildThisGen: true,
      threadMessages: [userMsg("做板子"), botMsg("确认卡"), userMsg("确认")],
    });
    expect(refusal).toContain("已经派发了一位硬件工程师");
  });

  it("permits answering a child's pending question via call.answers", () => {
    expect(hardwareStageGateRefusal({
      sender: botWithKey(HARDWARE_LEAD_KEY),
      targetBots: [botWithKey("hw-schematic")],
      hasCompletedHardwareChildThisGen: false,
      hasActiveHardwareChildThisGen: true,
      isAnsweringQuestion: true,
      threadMessages: [userMsg("做板子"), botMsg("确认卡"), userMsg("确认")],
    })).toBeNull();
  });

  it("allows full-auto chaining when the user explicitly requests it in their latest message", () => {
    expect(userRequestedFullAuto([userMsg("全自动做一块 Type-C 3.3V 电源板，不用每步确认")])).toBe(true);
    expect(userRequestedFullAuto([userMsg("一口气跑完所有步骤")])).toBe(true);
    expect(userRequestedFullAuto([userMsg("帮我做一块 Type-C 3.3V 电源板")])).toBe(false);

    expect(hardwareStageGateRefusal({
      sender: botWithKey(HARDWARE_LEAD_KEY),
      targetBots: [botWithKey("hw-components")],
      hasCompletedHardwareChildThisGen: false,
      threadMessages: [userMsg("全自动做一块 Type-C 3.3V 电源板")],
    })).toBeNull();

    expect(hardwareStageGateRefusal({
      sender: botWithKey(HARDWARE_LEAD_KEY),
      targetBots: [botWithKey("hw-schematic")],
      hasCompletedHardwareChildThisGen: true,
      threadMessages: [userMsg("全自动做一块 Type-C 3.3V 电源板")],
    })).toBeNull();
  });
});
