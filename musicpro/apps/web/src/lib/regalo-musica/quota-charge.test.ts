import { describe, expect, it } from "vitest";

import { giftQuotaChargeCents } from "./quota-charge";

describe("giftQuotaChargeCents", () => {
  it("addebita il catalogo se non pagata", () => {
    expect(giftQuotaChargeCents(1500, false)).toBe(1500);
  });

  it("mette 0 se già versata", () => {
    expect(giftQuotaChargeCents(1500, true)).toBe(0);
  });

  it("protegge importi non finiti", () => {
    expect(giftQuotaChargeCents(Number.NaN, false)).toBe(0);
    expect(giftQuotaChargeCents(-10, false)).toBe(0);
  });
});
