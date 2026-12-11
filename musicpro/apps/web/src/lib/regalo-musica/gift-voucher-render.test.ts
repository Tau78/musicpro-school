import { describe, expect, it } from "vitest";

import { wrapAuguriMessage } from "./gift-voucher-render";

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
