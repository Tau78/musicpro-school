import { eurosToCents } from "@/lib/nexi/cod-trans";
import { mintNexiPayment } from "@/lib/nexi/mint-payment";
import { buildParticipantBookingReturnUrl } from "@/lib/nexi/return-urls";

export interface ParticipantPaymentLinkResult {
  success: boolean;
  url?: string;
  paymentId?: string;
  message?: string;
}

export async function createNexiParticipantPaymentLink(opts: {
  participantId: string;
  bookingId: string;
  inviteToken: string;
  roomName: string;
  importoCentesimi: number;
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  memberId?: string | null;
  returnBaseUrl?: string;
}): Promise<ParticipantPaymentLinkResult> {
  const participantId = String(opts.participantId || "").trim();
  const bookingId = String(opts.bookingId || "").trim();
  const token = String(opts.inviteToken || "").trim();

  if (!participantId || !bookingId || !token) {
    return { success: false, message: "Dati pagamento incompleti." };
  }

  const importoCents = parseInt(String(opts.importoCentesimi), 10);
  if (!Number.isFinite(importoCents) || importoCents < 50) {
    return { success: false, message: "Importo quota sala non valido." };
  }

  const importoDisplay = (importoCents / 100).toFixed(2);
  const roomName = String(opts.roomName || "Sala").trim();
  const returnBase = (
    opts.returnBaseUrl || "https://school.musicproeventi.it/dashboard"
  ).trim();
  const returnUrl = buildParticipantBookingReturnUrl(returnBase, {
    token,
    importo: importoDisplay,
  });

  const firstName = opts.firstName?.trim() ?? "";
  const lastName = opts.lastName?.trim() ?? "";

  return mintNexiPayment({
    flow: "room_booking_participant",
    amountCents: importoCents,
    returnUrl,
    description: `Quota sala ${roomName} (Musica di Insieme)`,
    firstName,
    lastName,
    email: opts.email,
    bookingId,
    bookingParticipantId: participantId,
    memberId: opts.memberId ?? null,
    metadata: {
      mp_flow: "room_booking_participant",
      booking_participant_id: participantId,
      mp_invite_token: token,
    },
  });
}