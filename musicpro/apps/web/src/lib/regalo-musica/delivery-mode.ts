export type GiftDeliveryMode =
  | "musicpro_print"
  | "buyer_print"
  | "email_recipient";

const LABELS: Record<GiftDeliveryMode, string> = {
  musicpro_print: "Lo stampa MusicPro",
  buyer_print: "Lo stampi tu",
  email_recipient: "Lo invii via email",
};

export function normalizeGiftDeliveryMode(
  raw: string,
): GiftDeliveryMode | null {
  const v = raw.trim();
  if (v === "musicpro_print" || v === "buyer_print" || v === "email_recipient") {
    return v;
  }
  if (v === "pickup") return "musicpro_print";
  if (v === "email") return "buyer_print";
  return null;
}

export function giftDeliveryModeLabel(mode: GiftDeliveryMode): string {
  return LABELS[mode];
}

/** Template pergamena vs digitale */
export function giftDeliveryUsesSedeTemplate(
  mode: GiftDeliveryMode,
): boolean {
  return mode === "musicpro_print";
}

export function attachVoucherToBuyerAfterPayment(
  mode: GiftDeliveryMode,
): boolean {
  return mode === "buyer_print";
}

export function attachVoucherToBeneficiaryScheduled(
  mode: GiftDeliveryMode,
): boolean {
  return mode === "email_recipient";
}

export function staffDeliverySummary(mode: GiftDeliveryMode): string {
  switch (mode) {
    case "musicpro_print":
      return "Consegna: STAMPA IN SEDE — stampare su pergamena e consegnare all'acquirente";
    case "buyer_print":
      return "Consegna: JPG all'acquirente (stampa a casa)";
    case "email_recipient":
      return "Consegna: buono via email al beneficiario alla data programmata";
    default:
      return "";
  }
}