import fs from "node:fs";

import { describe, expect, it } from "vitest";

import {
  regaloNataleDir,
  templateFileForDelivery,
  voucherFontPath,
  voucherLayoutPath,
} from "./asset-paths";
import { GIFT_INSTRUMENTS } from "./config";

describe("regalo asset paths", () => {
  it("risolve regalo-natale con layout + font (copia web o repo)", () => {
    expect(fs.existsSync(voucherLayoutPath())).toBe(true);
    expect(fs.existsSync(voucherFontPath())).toBe(true);
    expect(regaloNataleDir().includes("regalo-natale")).toBe(true);
  });

  it("trova i template email e sede", () => {
    expect(fs.existsSync(templateFileForDelivery("buyer_print"))).toBe(true);
    expect(fs.existsSync(templateFileForDelivery("musicpro_print"))).toBe(true);
  });
});

describe("GIFT_INSTRUMENTS", () => {
  it("non include propedeutica e rinomina pianoforte", () => {
    expect(GIFT_INSTRUMENTS.some((r) => r.slug === "propedeutica")).toBe(false);
    const piano = GIFT_INSTRUMENTS.find((r) => r.slug === "piano");
    expect(piano?.label).toBe("Pianoforte e Tastiere");
  });
});
