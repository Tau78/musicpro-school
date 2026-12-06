import assert from "node:assert/strict";
import { test } from "node:test";

import {
  formatBookingCancelRefundForAdmin,
  parseBookingCancelRefundFromAudit,
} from "./booking-cancel-refund.ts";

test("parseBookingCancelRefundFromAudit — crediti wallet da euro pagati", () => {
  const summary = parseBookingCancelRefundFromAudit({
    penalty_skipped: false,
    credit_adjustment: {
      refund_credits: 2,
      penalty_credits: 0,
      penalty_percent: 0,
      refund_source: "paid_eur",
      wallet_refund: true,
    },
    stripe_refund: { needed: false, wallet_credits: true },
  });
  assert.ok(summary);
  assert.equal(
    formatBookingCancelRefundForAdmin(summary),
    "Crediti — 2 crediti riaccreditati",
  );
});

test("parseBookingCancelRefundFromAudit — rimborso carta", () => {
  const summary = parseBookingCancelRefundFromAudit({
    stripe_refund: {
      needed: true,
      amount_cents: 1500,
      penalty_cents: 500,
    },
  });
  assert.ok(summary);
  assert.match(
    formatBookingCancelRefundForAdmin(summary),
    /^Metodo originale — 15,00\s*€/,
  );
});

test("formatBookingCancelRefundForAdmin — senza penale staff", () => {
  assert.equal(
    formatBookingCancelRefundForAdmin({
      creditsRefunded: 3,
      creditsPenalty: 0,
      penaltySkipped: true,
      stripeRefund: { needed: false, wallet_credits: true },
    }),
    "Crediti — 3 crediti riaccreditati; senza penale (staff)",
  );
});