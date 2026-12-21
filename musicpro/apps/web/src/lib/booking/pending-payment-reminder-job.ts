import {
  getBookingSettings,
  releaseExpiredPendingBookings,
  type Database,
} from "@musicpro/database";
import type { SupabaseClient } from "@supabase/supabase-js";

import {
  MEMBER_BOOKING_PAYMENT_REMINDER_SUBJECT,
  MEMBER_BOOKING_UNPAID_CANCELLED_SUBJECT,
  processBookingEmail,
} from "@/lib/booking/process-booking-email";
import {
  bookingLooksPaidForUnpaidHold,
  isPendingPaymentReminderDue,
  isUnpaidExpiryCancelEmailDue,
  isUnpaidHoldEligible,
  isUnpaidPendingHoldBooking,
  type UnpaidHoldBookingSnapshot,
} from "@/lib/booking/pending-payment-window";

export {
  isPendingPaymentReminderDue,
  isUnpaidExpiryCancelEmailDue,
  isUnpaidHoldEligible,
} from "@/lib/booking/pending-payment-window";

type ServiceClient = SupabaseClient<Database>;

const CANCEL_EMAIL_LOOKBACK_MS = 48 * 60 * 60_000;
const BATCH_LIMIT = 50;

type JobDetail = {
  bookingId: string;
  outcome: string;
  reason: string;
  message?: string;
};

async function alreadySentSubject(
  service: ServiceClient,
  bookingId: string,
  subject: string,
): Promise<boolean> {
  const { data, error } = await service
    .from("booking_email_log")
    .select("id")
    .eq("booking_id", bookingId)
    .eq("subject", subject)
    .eq("status", "sent")
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(`Log email: ${error.message}`);
  }
  return Boolean(data);
}

async function reloadBooking(
  service: ServiceClient,
  bookingId: string,
): Promise<(UnpaidHoldBookingSnapshot & { id: string }) | null> {
  const { data, error } = await service
    .from("bookings")
    .select(
      "id, status, payment_status, credits_held, source, created_at, cancelled_at",
    )
    .eq("id", bookingId)
    .maybeSingle();

  if (error) {
    throw new Error(`Prenotazione: ${error.message}`);
  }
  return (data as (UnpaidHoldBookingSnapshot & { id: string }) | null) ?? null;
}

export async function runPendingPaymentReminderJob(
  service: ServiceClient,
): Promise<{
  released: number;
  reminderScanned: number;
  reminderSent: number;
  cancelSent: number;
  skipped: number;
  errors: number;
  details: JobDetail[];
}> {
  const settings = await getBookingSettings(service);
  const nowMs = Date.now();
  const details: JobDetail[] = [];
  let reminderSent = 0;
  let cancelSent = 0;
  let skipped = 0;
  let errors = 0;
  let reminderScanned = 0;

  if (settings.pendingBlocksSlot) {
    const { data: pendingRows, error: pendingError } = await service
      .from("bookings")
      .select(
        "id, status, payment_status, credits_held, source, created_at, cancelled_at",
      )
      .eq("status", "pending")
      .in("payment_status", ["unpaid", "link_sent"])
      .eq("credits_held", 0)
      .neq("source", "lesson")
      .order("created_at", { ascending: true })
      .limit(BATCH_LIMIT);

    if (pendingError) {
      throw new Error(`Pending: ${pendingError.message}`);
    }

    const pending = (pendingRows ?? []) as Array<
      UnpaidHoldBookingSnapshot & { id: string }
    >;
    reminderScanned = pending.length;

    for (const row of pending) {
      const bookingId = row.id;
      if (bookingLooksPaidForUnpaidHold(row) || !isUnpaidHoldEligible(row)) {
        skipped += 1;
        details.push({
          bookingId,
          outcome: "skip",
          reason: "non è pending non pagata",
        });
        continue;
      }

      if (
        !row.created_at ||
        !isPendingPaymentReminderDue({
          pendingBlocksSlot: settings.pendingBlocksSlot,
          createdAtIso: row.created_at,
          holdHours: settings.pendingHoldHours,
          nowMs,
        })
      ) {
        skipped += 1;
        details.push({
          bookingId,
          outcome: "skip",
          reason: "fuori finestra sollecito 1h",
        });
        continue;
      }

      try {
        if (
          await alreadySentSubject(
            service,
            bookingId,
            MEMBER_BOOKING_PAYMENT_REMINDER_SUBJECT,
          )
        ) {
          skipped += 1;
          details.push({
            bookingId,
            outcome: "skip",
            reason: "sollecito già inviato",
          });
          continue;
        }

        const fresh = await reloadBooking(service, bookingId);
        if (
          !fresh ||
          bookingLooksPaidForUnpaidHold(fresh) ||
          !isUnpaidPendingHoldBooking(fresh)
        ) {
          skipped += 1;
          details.push({
            bookingId,
            outcome: "skip",
            reason: "rilettura: pagata o non più pending unpaid",
          });
          continue;
        }

        const result = await processBookingEmail({
          bookingId,
          template: "payment_reminder",
        });

        if (result.success === true && result.sent) {
          reminderSent += 1;
          details.push({
            bookingId,
            outcome: "reminder_sent",
            reason: "finestra 1h",
            message: result.message,
          });
        } else if (result.skipped) {
          skipped += 1;
          details.push({
            bookingId,
            outcome: "skipped",
            reason: "sollecito",
            message: result.message,
          });
        } else {
          errors += 1;
          details.push({
            bookingId,
            outcome: "error",
            reason: "sollecito",
            message: result.message,
          });
        }
      } catch (err) {
        errors += 1;
        details.push({
          bookingId,
          outcome: "error",
          reason: "sollecito",
          message: err instanceof Error ? err.message : String(err),
        });
      }
    }
  }

  const released = await releaseExpiredPendingBookings(service);
  const cancelIds = new Set(released.bookingIds);

  const lookbackIso = new Date(nowMs - CANCEL_EMAIL_LOOKBACK_MS).toISOString();
  const { data: cancelledRows, error: cancelledError } = await service
    .from("bookings")
    .select(
      "id, status, payment_status, credits_held, source, created_at, cancelled_at",
    )
    .eq("status", "cancelled")
    .in("payment_status", ["unpaid", "link_sent"])
    .eq("credits_held", 0)
    .neq("source", "lesson")
    .gte("cancelled_at", lookbackIso)
    .order("cancelled_at", { ascending: true })
    .limit(BATCH_LIMIT);

  if (cancelledError) {
    throw new Error(`Cancelled: ${cancelledError.message}`);
  }

  for (const row of (cancelledRows ?? []) as Array<
    UnpaidHoldBookingSnapshot & { id: string }
  >) {
    cancelIds.add(row.id);
  }

  for (const bookingId of cancelIds) {
    try {
      const fresh = await reloadBooking(service, bookingId);
      if (!fresh) {
        skipped += 1;
        details.push({
          bookingId,
          outcome: "skip",
          reason: "prenotazione assente in rilettura",
        });
        continue;
      }

      if (bookingLooksPaidForUnpaidHold(fresh)) {
        skipped += 1;
        details.push({
          bookingId,
          outcome: "skip",
          reason: "rilettura: pagata, niente email annullo unpaid",
        });
        continue;
      }

      if (
        !isUnpaidExpiryCancelEmailDue({
          booking: fresh,
          holdHours: settings.pendingHoldHours,
        })
      ) {
        skipped += 1;
        details.push({
          bookingId,
          outcome: "skip",
          reason: "non è annullo per scadenza unpaid",
        });
        continue;
      }

      if (
        await alreadySentSubject(
          service,
          bookingId,
          MEMBER_BOOKING_UNPAID_CANCELLED_SUBJECT,
        )
      ) {
        skipped += 1;
        details.push({
          bookingId,
          outcome: "skip",
          reason: "email annullo unpaid già inviata",
        });
        continue;
      }

      const result = await processBookingEmail({
        bookingId,
        template: "unpaid_cancelled",
      });

      if (result.success === true && result.sent) {
        cancelSent += 1;
        details.push({
          bookingId,
          outcome: "cancel_sent",
          reason: "scadenza hold unpaid",
          message: result.message,
        });
      } else if (result.skipped) {
        skipped += 1;
        details.push({
          bookingId,
          outcome: "skipped",
          reason: "annullo unpaid",
          message: result.message,
        });
      } else {
        errors += 1;
        details.push({
          bookingId,
          outcome: "error",
          reason: "annullo unpaid",
          message: result.message,
        });
      }
    } catch (err) {
      errors += 1;
      details.push({
        bookingId,
        outcome: "error",
        reason: "annullo unpaid",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return {
    released: released.count,
    reminderScanned,
    reminderSent,
    cancelSent,
    skipped,
    errors,
    details,
  };
}
