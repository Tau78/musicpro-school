import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@musicpro/database";
import { getBookingParticipantByInviteToken } from "@musicpro/database";
import { mapUserFacingError } from "@musicpro/shared";

import {
  createNexiParticipantPaymentLink,
  type ParticipantPaymentLinkResult,
} from "@/lib/nexi/participant-payment-link";

type ServiceClient = SupabaseClient<Database>;

export async function createNexiParticipantPaymentSession(
  service: ServiceClient,
  inviteToken: string,
  memberId: string,
  memberEmail: string,
  returnBaseUrl: string,
): Promise<ParticipantPaymentLinkResult> {
  const participant = await getBookingParticipantByInviteToken(
    service,
    inviteToken,
  );

  if (!participant) {
    return { success: false, message: "Invito non trovato." };
  }

  const emailOk =
    participant.email.trim().toLowerCase() === memberEmail.trim().toLowerCase();
  const memberOk =
    participant.memberId != null && participant.memberId === memberId;

  if (!emailOk && !memberOk) {
    return { success: false, message: "Non autorizzato su questo invito." };
  }

  if (participant.status === "paid" || participant.status === "waived") {
    return { success: false, message: "Quota già saldata." };
  }

  if (participant.priceEur <= 0) {
    return { success: false, message: "Nessun importo da pagare." };
  }

  const importoCentesimi = Math.round(participant.priceEur * 100);

  if (
    participant.status === "pending_payment" &&
    participant.booking.hostMemberId
  ) {
    const { data: row } = await service
      .from("booking_participants")
      .select("payment_link_url, nexi_cod_trans")
      .eq("id", participant.id)
      .maybeSingle();

    if (row?.payment_link_url?.trim()) {
      return {
        success: true,
        url: row.payment_link_url.trim(),
        paymentId: row.nexi_cod_trans ?? undefined,
      };
    }
  }

  const link = await createNexiParticipantPaymentLink({
    participantId: participant.id,
    bookingId: participant.bookingId,
    inviteToken,
    roomName: participant.booking.roomName,
    importoCentesimi,
    firstName: participant.firstName,
    lastName: participant.lastName,
    email: participant.email,
    memberId: memberId || participant.memberId,
    returnBaseUrl,
  });

  if (!link.success || !link.url) {
    return {
      success: false,
      message: mapUserFacingError(
        link.message ?? "",
        "Impossibile avviare il pagamento.",
      ),
    };
  }

  const { error: updateError } = await service
    .from("booking_participants")
    .update({
      payment_link_url: link.url,
      payment_link_id: link.paymentId ?? null,
      nexi_cod_trans: link.paymentId ?? null,
    })
    .eq("id", participant.id);

  if (updateError) {
    return {
      success: false,
      message: "Link creato ma non salvato; riprova.",
    };
  }

  return link;
}