import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  regaloAssetRoot,
  templateFileForDelivery,
  voucherLayoutPath,
} from "./asset-paths";
import { GIFT_INSTRUMENTS } from "./config";

describe("regalo asset paths", () => {
  it("risolve il root con voucher-layout.json", () => {
    const root = regaloAssetRoot();
    expect(fs.existsSync(voucherLayoutPath())).toBe(true);
    expect(
      fs.existsSync(
        path.join(root, "assets/regalo-natale/fonts/AlfaSlabOne-Regular.ttf"),
      ),
    ).toBe(true);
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
