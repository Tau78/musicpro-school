import { afterEach, describe, expect, it } from "vitest";

import {
  GIFT_MUSIC_DEMO_BUYER_EMAIL,
  isGiftMusicSandboxBuyerEmail,
  normalizeGiftEmail,
} from "./sandbox-demo";

describe("sandbox-demo", () => {
  const prev = process.env.GIFT_MUSIC_SANDBOX_BUYER_EMAILS;

  afterEach(() => {
    if (prev === undefined) {
      delete process.env.GIFT_MUSIC_SANDBOX_BUYER_EMAILS;
    } else {
      process.env.GIFT_MUSIC_SANDBOX_BUYER_EMAILS = prev;
    }
  });

  it("riconosce mauro.andreoni@gmail.com case-insensitive", () => {
    expect(isGiftMusicSandboxBuyerEmail("Mauro.Andreoni@gmail.com")).toBe(true);
    expect(isGiftMusicSandboxBuyerEmail(`  ${GIFT_MUSIC_DEMO_BUYER_EMAIL}  `)).toBe(
      true,
    );
  });

  it("rifiuta email non demo", () => {
    expect(isGiftMusicSandboxBuyerEmail("segreteria@musicproeventi.it")).toBe(
      false,
    );
    expect(isGiftMusicSandboxBuyerEmail("")).toBe(false);
  });

  it("accetta allowlist env aggiuntiva", () => {
    process.env.GIFT_MUSIC_SANDBOX_BUYER_EMAILS = "demo@example.com";
    expect(isGiftMusicSandboxBuyerEmail("demo@example.com")).toBe(true);
    expect(isGiftMusicSandboxBuyerEmail(GIFT_MUSIC_DEMO_BUYER_EMAIL)).toBe(true);
  });

  it("normalizeGiftEmail trim + lower", () => {
    expect(normalizeGiftEmail("  Foo@Bar.IT ")).toBe("foo@bar.it");
  });
});
