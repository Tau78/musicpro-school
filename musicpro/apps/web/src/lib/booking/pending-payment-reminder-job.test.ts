import { describe, expect, it } from "vitest";

import {
  bookingLooksPaidForUnpaidHold,
  isPendingPaymentReminderDue,
  isUnpaidCancelledHoldBooking,
  isUnpaidExpiryCancelEmailDue,
  isUnpaidHoldEligible,
  isUnpaidPendingHoldBooking,
} from "./pending-payment-window";

const CREATED = "2026-12-21T10:00:00.000Z";
const CREATED_MS = Date.parse(CREATED);

describe("isPendingPaymentReminderDue", () => {
  it("con hold 4h invia solo nell'ultima ora e prima della scadenza", () => {
    expect(
      isPendingPaymentReminderDue({
        pendingBlocksSlot: true,
        createdAtIso: CREATED,
        holdHours: 4,
        nowMs: CREATED_MS + 2.5 * 3_600_000,
      }),
    ).toBe(false);
    expect(
      isPendingPaymentReminderDue({
        pendingBlocksSlot: true,
        createdAtIso: CREATED,
        holdHours: 4,
        nowMs: CREATED_MS + 3 * 3_600_000,
      }),
    ).toBe(true);
    expect(
      isPendingPaymentReminderDue({
        pendingBlocksSlot: true,
        createdAtIso: CREATED,
        holdHours: 4,
        nowMs: CREATED_MS + 4 * 3_600_000,
      }),
    ).toBe(false);
  });

  it("con hold 1h la finestra parte dalla creazione", () => {
    expect(
      isPendingPaymentReminderDue({
        pendingBlocksSlot: true,
        createdAtIso: CREATED,
        holdHours: 1,
        nowMs: CREATED_MS + 5 * 60_000,
      }),
    ).toBe(true);
  });

  it("non invia se pendingBlocksSlot è false", () => {
    expect(
      isPendingPaymentReminderDue({
        pendingBlocksSlot: false,
        createdAtIso: CREATED,
        holdHours: 4,
        nowMs: CREATED_MS + 3.5 * 3_600_000,
      }),
    ).toBe(false);
  });
});

describe("flusso solo non pagate", () => {
  it("esclude prenotazioni pagate, confirmed o con crediti in hold", () => {
    expect(
      bookingLooksPaidForUnpaidHold({
        status: "pending",
        payment_status: "paid",
        credits_held: 0,
      }),
    ).toBe(true);
    expect(
      bookingLooksPaidForUnpaidHold({
        status: "confirmed",
        payment_status: "unpaid",
        credits_held: 0,
      }),
    ).toBe(true);
    expect(
      bookingLooksPaidForUnpaidHold({
        status: "pending",
        payment_status: "unpaid",
        credits_held: 2,
      }),
    ).toBe(true);
    expect(
      isUnpaidPendingHoldBooking({
        status: "pending",
        payment_status: "unpaid",
        credits_held: 0,
      }),
    ).toBe(true);
    expect(
      isUnpaidHoldEligible({
        status: "pending",
        payment_status: "link_sent",
        credits_held: 0,
        source: "lesson",
      }),
    ).toBe(false);
  });

  it("email annullo unpaid solo se cancelled e ancora non pagata dopo il hold", () => {
    expect(
      isUnpaidCancelledHoldBooking({
        status: "cancelled",
        payment_status: "unpaid",
        credits_held: 0,
      }),
    ).toBe(true);
    expect(
      isUnpaidCancelledHoldBooking({
        status: "cancelled",
        payment_status: "paid",
        credits_held: 0,
      }),
    ).toBe(false);
    expect(
      isUnpaidExpiryCancelEmailDue({
        holdHours: 4,
        booking: {
          status: "cancelled",
          payment_status: "unpaid",
          credits_held: 0,
          source: "booking",
          created_at: CREATED,
          cancelled_at: "2026-12-21T14:00:00.000Z",
          cancelled_by: null,
        },
      }),
    ).toBe(true);
    expect(
      isUnpaidExpiryCancelEmailDue({
        holdHours: 4,
        booking: {
          status: "cancelled",
          payment_status: "unpaid",
          credits_held: 0,
          source: "booking",
          created_at: CREATED,
          cancelled_at: "2026-12-21T14:05:00.000Z",
          cancelled_by: "member-1",
        },
      }),
    ).toBe(false);
    expect(
      isUnpaidExpiryCancelEmailDue({
        holdHours: 4,
        booking: {
          status: "cancelled",
          payment_status: "unpaid",
          credits_held: 0,
          source: "booking",
          created_at: CREATED,
          cancelled_at: "2026-12-21T11:00:00.000Z",
        },
      }),
    ).toBe(false);
  });
});
