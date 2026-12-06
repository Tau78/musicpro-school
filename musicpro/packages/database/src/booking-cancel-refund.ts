/** Piano rimborso carta / wallet (subset da `cancel_booking_safe`). */
export type BookingCancelStripeRefundPlan = {
  needed?: boolean;
  wallet_credits?: boolean;
  amount_cents?: number;
  penalty_cents?: number;
  penalty_percent?: number;
};

/** Esito rimborso da audit cancel o da `cancel_booking_safe`. */
export interface BookingCancelRefundSummary {
  creditsRefunded?: number | null;
  creditsPenalty?: number | null;
  penaltyPercent?: number | null;
  penaltySkipped?: boolean;
  stripeRefund?: BookingCancelStripeRefundPlan | null;
  refundSource?: string | null;
}

function formatCreditsCount(count: number): string {
  const rounded = Math.round(Number(count) * 100) / 100;
  if (!Number.isFinite(rounded)) return "0 crediti";
  const text = Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(2).replace(".", ",");
  return Math.abs(rounded) === 1 ? "1 credito" : `${text} crediti`;
}

function settlementMethodLabel(
  method: "credits" | "original_method" | "cash",
): string {
  switch (method) {
    case "credits":
      return "Crediti";
    case "cash":
      return "Contanti";
    case "original_method":
      return "Metodo originale";
    default:
      return method;
  }
}

function readAuditNumber(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** Estrae l'esito rimborso dalla riga `booking_audit_log` di annullamento. */
export function parseBookingCancelRefundFromAudit(
  changes: Record<string, unknown> | null | undefined,
): BookingCancelRefundSummary | null {
  if (!changes) return null;

  const creditRaw = changes.credit_adjustment;
  const credit =
    creditRaw && typeof creditRaw === "object"
      ? (creditRaw as Record<string, unknown>)
      : null;
  const stripeRaw = changes.stripe_refund;
  const stripe =
    stripeRaw && typeof stripeRaw === "object"
      ? (stripeRaw as BookingCancelStripeRefundPlan)
      : null;
  const penaltySkipped = changes.penalty_skipped === true;

  if (!credit && !stripe && !penaltySkipped) return null;

  return {
    creditsRefunded: credit ? readAuditNumber(credit.refund_credits) : null,
    creditsPenalty: credit ? readAuditNumber(credit.penalty_credits) : null,
    penaltyPercent: credit ? readAuditNumber(credit.penalty_percent) : null,
    penaltySkipped,
    stripeRefund: stripe,
    refundSource:
      credit && typeof credit.refund_source === "string"
        ? credit.refund_source
        : null,
  };
}

export function bookingCancelRefundSummaryFromResult(result: {
  creditsRefunded?: number | null;
  creditsPenalty?: number | null;
  penaltyPercent?: number | null;
  penaltySkipped?: boolean;
  stripeRefund?: BookingCancelStripeRefundPlan | null;
}): BookingCancelRefundSummary {
  return {
    creditsRefunded: result.creditsRefunded ?? null,
    creditsPenalty: result.creditsPenalty ?? null,
    penaltyPercent: result.penaltyPercent ?? null,
    penaltySkipped: result.penaltySkipped,
    stripeRefund: result.stripeRefund ?? null,
  };
}

type BookingCancelRefundMethod =
  | "credits"
  | "original_method"
  | "cash"
  | "none";

function resolveBookingCancelRefundMethod(
  summary: BookingCancelRefundSummary,
): BookingCancelRefundMethod {
  if (summary.stripeRefund?.needed) return "original_method";
  const refunded = Number(summary.creditsRefunded ?? 0);
  if (
    refunded > 0 ||
    summary.stripeRefund?.wallet_credits === true ||
    summary.refundSource === "paid_eur" ||
    summary.refundSource === "credits_used"
  ) {
    return "credits";
  }
  return "none";
}

/** Una riga per email admin / notifica staff su annullamento prenotazione. */
export function formatBookingCancelRefundForAdmin(
  summary: BookingCancelRefundSummary | null | undefined,
): string {
  if (!summary) return "—";

  const method = resolveBookingCancelRefundMethod(summary);
  let line =
    method === "none"
      ? "Nessun importo da riaccreditare"
      : settlementMethodLabel(method);

  const refunded = Number(summary.creditsRefunded ?? 0);
  if (method === "credits" && refunded > 0) {
    line = `${line} — ${formatCreditsCount(refunded)} riaccreditati`;
  }

  if (summary.stripeRefund?.needed) {
    const cents = summary.stripeRefund.amount_cents ?? 0;
    if (cents > 0) {
      const euro = new Intl.NumberFormat("it-IT", {
        style: "currency",
        currency: "EUR",
      }).format(cents / 100);
      line = `${line} — ${euro}`;
    }
  }

  const extras: string[] = [];
  if (summary.penaltySkipped) {
    extras.push("senza penale (staff)");
  } else if (Number(summary.creditsPenalty ?? 0) > 0) {
    let pen = `penale ${formatCreditsCount(Number(summary.creditsPenalty))}`;
    if (summary.penaltyPercent != null) {
      pen += ` (${summary.penaltyPercent}%)`;
    }
    extras.push(pen);
  }

  return extras.length > 0 ? `${line}; ${extras.join("; ")}` : line;
}