import {
  giftMaxPacks,
  giftPackHours,
  instrumentBySlug,
  type GiftInstrumentSlug,
} from "./config";
import {
  normalizeGiftDeliveryMode,
  type GiftDeliveryMode,
} from "./delivery-mode";
import { parseBeneficiaryNotifyAt } from "./rome-schedule";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/i;
const PHONE_RE = /^[\d+\s()./-]{8,20}$/;

export type GiftWizardPayload = {
  buyerFirstName: string;
  buyerLastName: string;
  buyerEmail: string;
  buyerPhone: string;
  recipientFirstName: string;
  recipientLastName: string;
  recipientEmail: string;
  recipientPhone: string;
  packCount: number;
  instrumentSlug: GiftInstrumentSlug;
  personalMessage: string;
  deliveryMode: GiftDeliveryMode;
  beneficiaryNotifyScheduledAt: string;
};

function cleanText(value: unknown, maxLen: number): string {
  return String(value ?? "")
    .trim()
    .slice(0, maxLen);
}

export function validateGiftWizardPayload(
  body: unknown,
): { ok: true; data: GiftWizardPayload } | { ok: false; message: string } {
  if (!body || typeof body !== "object") {
    return { ok: false, message: "Dati mancanti." };
  }
  const raw = body as Record<string, unknown>;

  const buyerFirstName = cleanText(raw.buyerFirstName, 80);
  const buyerLastName = cleanText(raw.buyerLastName, 80);
  const buyerEmail = cleanText(raw.buyerEmail, 160).toLowerCase();
  const buyerPhone = cleanText(raw.buyerPhone, 32);
  const recipientFirstName = cleanText(raw.recipientFirstName, 80);
  const recipientLastName = cleanText(raw.recipientLastName, 80);
  const recipientEmail = cleanText(raw.recipientEmail, 160).toLowerCase();
  const recipientPhone = cleanText(raw.recipientPhone, 32);
  const instrumentSlug = cleanText(raw.instrumentSlug, 40);
  const personalMessage = cleanText(raw.personalMessage, 280);
  const deliveryRaw = cleanText(raw.deliveryMode, 24);
  const packCount = Number(raw.packCount);

  if (!buyerFirstName || !buyerLastName) {
    return { ok: false, message: "Inserisci nome e cognome dell'acquirente." };
  }
  if (!buyerEmail || !EMAIL_RE.test(buyerEmail)) {
    return { ok: false, message: "Email acquirente non valida." };
  }
  if (!buyerPhone || !PHONE_RE.test(buyerPhone)) {
    return { ok: false, message: "Telefono acquirente non valido." };
  }
  if (!recipientFirstName || !recipientLastName) {
    return { ok: false, message: "Inserisci nome e cognome del destinatario." };
  }
  if (!recipientEmail || !EMAIL_RE.test(recipientEmail)) {
    return { ok: false, message: "Email destinatario non valida." };
  }
  if (!recipientPhone || !PHONE_RE.test(recipientPhone)) {
    return { ok: false, message: "Telefono destinatario non valido." };
  }
  if (!Number.isInteger(packCount) || packCount < 1 || packCount > giftMaxPacks()) {
    return {
      ok: false,
      message: `Scegli da 1 a ${giftMaxPacks()} pacchetti.`,
    };
  }

  const instrument = instrumentBySlug(instrumentSlug);
  if (!instrument) {
    return { ok: false, message: "Scegli uno strumento per il buono." };
  }

  const deliveryMode = normalizeGiftDeliveryMode(deliveryRaw);
  if (!deliveryMode) {
    return { ok: false, message: "Scegli come consegnare il buono." };
  }

  const schedule = parseBeneficiaryNotifyAt(raw.beneficiaryNotifyScheduledAt);
  if (!schedule.ok) {
    return { ok: false, message: schedule.message };
  }

  void giftPackHours();

  return {
    ok: true,
    data: {
      buyerFirstName,
      buyerLastName,
      buyerEmail,
      buyerPhone,
      recipientFirstName,
      recipientLastName,
      recipientEmail,
      recipientPhone,
      packCount,
      instrumentSlug: instrument.slug,
      personalMessage,
      deliveryMode,
      beneficiaryNotifyScheduledAt: schedule.iso,
    },
  };
}