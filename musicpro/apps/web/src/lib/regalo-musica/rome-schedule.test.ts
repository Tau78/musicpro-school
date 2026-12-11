import { describe, expect, it } from "vitest";
import { romeLocalDateStringOffset } from "./rome-schedule";

describe("romeLocalDateStringOffset", () => {
  it("returns tomorrow as YYYY-MM-DD in Europe/Rome", () => {
    // 2026-12-11 15:00 UTC = 16:00 Rome (inverno) → oggi 11, domani 12
    const now = new Date("2026-12-11T15:00:00.000Z");
    expect(romeLocalDateStringOffset(0, now)).toBe("2026-12-11");
    expect(romeLocalDateStringOffset(1, now)).toBe("2026-12-12");
  });

  it("rolls month correctly", () => {
    const now = new Date("2026-12-31T12:00:00.000Z");
    expect(romeLocalDateStringOffset(1, now)).toBe("2027-01-01");
  });
});
