// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppState, Bot } from "@/state/store";

const fixture = vi.hoisted(() => ({ dispatch: vi.fn(), state: null as unknown,
  calls: [] as Array<[string, unknown]> }));
vi.mock("@/state/store", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/state/store")>();
  return { ...original, api: async (path: string, init?: RequestInit) => { fixture.calls.push([path, init?.body ? JSON.parse(String(init.body)) : null]); return { sections: ["Marketing", "Engineering"], bots: [] }; },
    useStore: () => ({ state: fixture.state ?? original.initialState, dispatch: fixture.dispatch }) };
});
vi.mock("@/lib/use-owner-or-admin", () => ({ useOwnerOrAdmin: () => true }));

const { initialState } = await import("@/state/store");
const { TeamDialog } = await import("./TeamDialog");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const bot = (id: string, name: string, extra: Partial<Bot> = {}): Bot => ({
  id, threadId: `${id}-main`, name, title: "", description: "", notifications: true, color: "green", unread: false,
  modelSelection: { instanceId: "claude", model: "test" }, messages: [], ...extra,
} as Bot);
const BOTS = [bot("seedling", "Seedling"), bot("mine", "MausBot", { defaultBot: { person: "olive@acme.test" } as never }), bot("forge", "Forge", { section: "Engineering" })];
const acme = (): AppState => ({ ...initialState, config: { team: { id: "acme", name: "Acme" } }, bots: BOTS, sections: ["Marketing", "Engineering"] }) as unknown as AppState;

let root: Root;
let host: HTMLElement;
const draw = (element: ReturnType<typeof createElement>) => act(() => root.render(element));
const text = () => document.body.textContent ?? "";

beforeEach(() => {
  fixture.state = acme();
  fixture.dispatch.mockReset();
  fixture.calls.length = 0;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  document.body.innerHTML = "";
});

describe("a department's dialogs", () => {
  it("offer every bot but the person's own MausBot, as square checkboxes, with no warning and no General", () => {
    draw(createElement(TeamDialog, { section: "Marketing", onClose: () => {} }));
    const boxes = [...document.querySelectorAll<HTMLElement>('[role="checkbox"]')];
    expect(boxes.map((box) => box.getAttribute("aria-label"))).toEqual(["Seedling", "Forge"]);
    expect(boxes[0]!.querySelector("span.rounded-md"), "a multi-select draws square boxes").not.toBeNull();
    expect(text()).not.toContain("changes who they can work with");
    expect(text()).not.toContain("General");
    expect(text()).toContain("Unchecked bots have no department.");

    draw(createElement(TeamDialog, { onClose: () => {} }));
    expect([...document.querySelectorAll('[role="checkbox"]')].map((box) => box.getAttribute("aria-label"))).toEqual(["Seedling", "Forge"]);
    expect(text()).not.toContain("changes who they can work with");
  });

  it("New bot closes the department's dialog and makes the bot in that department, with no dialog left behind", () => {
    const onClose = vi.fn();
    draw(createElement(TeamDialog, { section: "Marketing", onClose }));
    const newBot = [...document.querySelectorAll("button")].find((button) => button.textContent === "New bot")!;
    act(() => newBot.click());
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(fixture.dispatch).toHaveBeenCalledWith({ type: "newBot", section: "Marketing" });
    expect(fixture.calls, "nothing to save first").toEqual([]);
  });

  it("saves the ticks already made before New bot closes the dialog, so none are lost", async () => {
    const onClose = vi.fn();
    draw(createElement(TeamDialog, { section: "Marketing", onClose }));
    act(() => document.querySelector<HTMLElement>('[role="checkbox"][aria-label="Seedling"]')!.click());
    const newBot = [...document.querySelectorAll("button")].find((button) => button.textContent === "New bot")!;
    await act(async () => { newBot.click(); });
    expect(fixture.calls).toEqual([["/api/sidebar-sections?section=Marketing", { addBotIds: ["seedling"], removeBotIds: [] }]]);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(fixture.dispatch).toHaveBeenLastCalledWith({ type: "newBot", section: "Marketing" });
  });
});
