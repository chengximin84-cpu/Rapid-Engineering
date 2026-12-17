import { describe, expect, it } from "vitest";
import type { Bot, Group, Message } from "@/state/store";
import { detectLcedaAiActivity } from "./lceda-ai-activity";

function makeActivity(name: string, extra: Partial<NonNullable<Message["tool"]>> = {}): Message {
  return {
    id: `m-${Math.random()}`,
    role: "bot",
    kind: "activity",
    at: Date.now(),
    tool: { name, ...extra },
  };
}

function makeBot(overrides: Partial<Bot>): Bot {
  return {
    id: "b1",
    threadId: "t1",
    name: "原理图设计工程师",
    title: "",
    description: "",
    notifications: false,
    color: "purple",
    unread: false,
    modelSelection: { instanceId: "i1", model: "m1" },
    messages: [],
    ...overrides,
  } as Bot;
}

describe("detectLcedaAiActivity", () => {
  it("returns idle when no bot or group is busy", () => {
    const bot = makeBot({ busy: false, messages: [makeActivity("lceda_invoke")] });
    expect(detectLcedaAiActivity([bot], [])).toMatchObject({ active: false, isWriting: false });
  });

  it("flags writing when an active lceda_invoke or lceda_open call is running", () => {
    const bot = makeBot({
      busy: true,
      messages: [makeActivity("mcp__lceda-pro__lceda_invoke", { summary: "放置 NE555（2/15）" })],
    });
    const res = detectLcedaAiActivity([bot], []);
    expect(res).toMatchObject({
      active: true,
      isWriting: true,
      botId: "b1",
      threadId: "t1",
      botName: "原理图设计工程师",
      actionLabel: "放置 NE555（2/15）",
    });
  });

  it("treats completed tool calls (ok: true) as no longer writing", () => {
    const bot = makeBot({
      busy: true,
      messages: [makeActivity("lceda_invoke", { ok: true, summary: "已保存" })],
    });
    expect(detectLcedaAiActivity([bot], []).isWriting).toBe(false);
  });

  it("detects group-thread lceda write activity and returns groupId for interruption", () => {
    const bot = makeBot({ id: "b2", name: "PCB 布局布线工程师" });
    const group: Group = {
      id: "g1",
      threadId: "gt1",
      name: "硬件群",
      memberIds: ["b2"],
      defaultResponder: { kind: "mentions" },
      bulletin: "",
      unread: false,
      createdAt: 1,
      working: true,
      busyBotId: "b2",
      messages: [makeActivity("lceda_open", { summary: "打开 type-c-3v3-power.eprj3" })],
    };
    expect(detectLcedaAiActivity([bot], [group])).toMatchObject({
      active: true,
      isWriting: true,
      groupId: "g1",
      threadId: "gt1",
      botName: "PCB 布局布线工程师",
    });
  });

  it("treats generic mcp_call as writing only when an active JLCEDA CLI session exists", () => {
    const bot = makeBot({
      busy: true,
      messages: [makeActivity("mcp_call", { summary: "running mcp_call" })],
    });
    expect(detectLcedaAiActivity([bot], [], { hasCliSession: false })).toMatchObject({
      active: true,
      isWriting: false,
    });
    expect(detectLcedaAiActivity([bot], [], { hasCliSession: true })).toMatchObject({
      active: true,
      isWriting: true,
      actionLabel: "running mcp_call",
    });
  });
});
