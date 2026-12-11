import { describe, expect, it } from "vitest";

import {
  stackLineBaselines,
  wrapAuguriMessage,
} from "./gift-voucher-render";

describe("stackLineBaselines", () => {
  it("allarga il gap se BUONO e LEZIONI sono troppo vicini", () => {
    const stacked = stackLineBaselines([
      { key: "buono", y: 1410, fontSize: 70 },
      { key: "lezioni", y: 1490, fontSize: 138 },
      { key: "strumento", y: 1645, fontSize: 72 },
    ]);
    expect(stacked[1]!.y - stacked[0]!.y).toBeGreaterThan(200);
    expect(stacked[2]!.y).toBeGreaterThan(stacked[1]!.y);
  });
});

describe("wrapAuguriMessage", () => {
  it("restituisce vuoto se messaggio vuoto", () => {
    expect(wrapAuguriMessage("   ", 38)).toEqual([]);
  });

  it("tiene una riga corta intera", () => {
    expect(wrapAuguriMessage("Buon Natale", 38)).toEqual(["Buon Natale"]);
  });

  it("spezza su max 2 righe e tronca con ellissi", () => {
    const long =
      "Buon Natale a tutta la famiglia e tanti auguri di cuore per un anno pieno di musica e sorrisi";
    const lines = wrapAuguriMessage(long, 38, 1100, 2);
    expect(lines.length).toBeLessThanOrEqual(2);
    expect(lines.length).toBeGreaterThan(0);
    if (long.length > lines.join(" ").length) {
      expect(lines.at(-1)?.endsWith("…")).toBe(true);
    }
  });
});
