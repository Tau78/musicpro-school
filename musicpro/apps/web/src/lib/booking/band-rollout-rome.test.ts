import { describe, expect, it } from "vitest";

import {
  isBandAlignmentJanuaryRome,
  isBandBookingMandatoryRome,
} from "./band-rollout-rome";

describe("band-rollout-rome", () => {
  it("january 2027 is alignment only", () => {
    const jan = new Date("2027-01-15T12:00:00Z");
    expect(isBandAlignmentJanuaryRome(jan)).toBe(true);
    expect(isBandBookingMandatoryRome(jan)).toBe(false);
  });

  it("february 2027 is mandatory", () => {
    const feb = new Date("2027-02-01T08:00:00Z");
    expect(isBandAlignmentJanuaryRome(feb)).toBe(false);
    expect(isBandBookingMandatoryRome(feb)).toBe(true);
  });
});