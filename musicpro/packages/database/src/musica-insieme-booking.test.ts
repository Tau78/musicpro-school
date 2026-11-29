import { describe, expect, it } from "vitest";

import { splitBookingPriceAmongParticipants } from "./musica-insieme-booking";

describe("splitBookingPriceAmongParticipants", () => {
  it("splits evenly when cents divide exactly", () => {
    expect(splitBookingPriceAmongParticipants(20, 4)).toEqual([5, 5, 5, 5]);
  });

  it("puts remainder cents on the last participant", () => {
    expect(splitBookingPriceAmongParticipants(20, 3)).toEqual([6.66, 6.66, 6.68]);
    expect(splitBookingPriceAmongParticipants(10.01, 3)).toEqual([3.33, 3.33, 3.35]);
  });

  it("returns empty for zero participants", () => {
    expect(splitBookingPriceAmongParticipants(50, 0)).toEqual([]);
  });

  it("returns zeros when total is not positive", () => {
    expect(splitBookingPriceAmongParticipants(0, 2)).toEqual([0, 0]);
  });
});