import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { StoreProvider, type Bot } from "@/state/store";
import { BotProfileAvatarCard } from "./BotProfileAvatarCard";

function makeBot(overrides: Partial<Bot> = {}): Bot {
  return {
    id: "bot-1",
    threadId: "thread-1",
    name: "Maus",
    title: "Maus",
    description: "",
    notifications: false,
    color: "green",
    unread: false,
    modelSelection: { instanceId: "local", model: "test-model" },
    messages: [],
    ...overrides,
  };
}

function renderCard(bot: Bot) {
  return renderToStaticMarkup(
    createElement(
      StoreProvider,
      null,
      createElement(BotProfileAvatarCard, {
        bot,
        onPatch: vi.fn(),
      }),
    ),
  );
}

describe("BotProfileAvatarCard", () => {
  it("shows a cartoon face for a bot with no picture of its own", () => {
    const markup = renderCard(makeBot());

    expect(markup).toMatch(/src="\/avatars\/bot-\d{2}\.png"/);
    expect(markup).toContain('data-avatar="picture"');
    expect(markup).not.toContain('aria-label="Zoom avatar"');
  });

  it("gives the same bot the same face every time", () => {
    expect(renderCard(makeBot())).toBe(renderCard(makeBot()));
  });

  it("offers upload and AI generation", () => {
    const markup = renderCard(makeBot());

    expect(markup).toContain("Upload image");
    expect(markup).toContain("Generate");
  });

  it("offers zoom and drag framing for a custom image", () => {
    const markup = renderCard(makeBot({
      avatarUrl: "/api/attachments/cat.webp",
      avatarCrop: "circle",
      avatarZoom: 1.5,
    }));
    expect(markup).toContain('aria-label="Zoom avatar"');
    expect(markup).toContain("Drag the picture to reposition it");
    expect(markup).toContain("150%");
    expect(markup).toContain("Reset framing");
  });

  it("hides the photo-only shapes for a cartoon bot with no photo", () => {
    const markup = renderCard(makeBot());

    expect(markup).not.toContain(">Shape<");
    expect(markup).not.toContain(">Circle<");
    expect(markup).not.toContain(">Rounded<");
    expect(markup).not.toContain(">Square<");
  });

  it("offers every shape once the bot has a custom photo", () => {
    const markup = renderCard(makeBot({ avatarUrl: "/api/attachments/cat.webp" }));

    expect(markup).toContain(">Shape<");
    for (const label of ["Cartoon", "Circle", "Rounded", "Square"]) {
      expect(markup).toContain(`>${label}<`);
    }
  });

  it("keeps the shapes for an old bot left on a flat shape without a photo, so it can switch back", () => {
    const markup = renderCard(makeBot({ avatarCrop: "circle" }));

    expect(markup).toContain(">Shape<");
    expect(markup).toContain(">Cartoon<");
  });
});
