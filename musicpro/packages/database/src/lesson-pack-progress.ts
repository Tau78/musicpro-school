/** Lezioni coperte da un singolo pagamento pacchetto (allineato a RPC SQL). */
export const LESSON_PACK_LESSON_COUNT = 4;

export type LessonPackProgressStatus =
  | "pay_required"
  | "no_credits"
  | "last_lesson"
  | "finishing"
  | "active"
  | "prepaid_extra";

export type LessonPackProgress = {
  packSize: number;
  totalAvailable: number;
  /** Lezioni ancora da consumare nel “tranche” corrente (1–packSize). */
  remainingInCurrentPack: number;
  /** Lezioni già consumate nel tranche corrente (0–packSize−1). */
  usedInCurrentPack: number;
  /** Pacchetti interi oltre il tranche corrente (anticipi). */
  extraFullPacks: number;
  status: LessonPackProgressStatus;
  /** Es. «2/4» — lezioni svolte nel pacchetto in corso. */
  progressFraction: string;
  headline: string;
  detail: string | null;
};

function clampNonNegInt(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.floor(value));
}

/**
 * Stato leggibile del pacchetto lezioni da saldo wallet.
 * `hasOpenPackFee` quando balance=0 e c’è una retta pack aperta.
 */
export function getLessonPackProgress(
  balanceInput: number,
  options?: { hasOpenPackFee?: boolean; packSize?: number },
): LessonPackProgress {
  const packSize = options?.packSize ?? LESSON_PACK_LESSON_COUNT;
  const hasOpenPackFee = options?.hasOpenPackFee === true;
  const balance = clampNonNegInt(balanceInput);

  if (balance <= 0) {
    if (hasOpenPackFee) {
      return {
        packSize,
        totalAvailable: 0,
        remainingInCurrentPack: 0,
        usedInCurrentPack: packSize,
        extraFullPacks: 0,
        status: "pay_required",
        progressFraction: `${packSize}/${packSize}`,
        headline: "Pacchetto da pagare",
        detail: "Salda la retta per sbloccare le prossime 4 lezioni.",
      };
    }
    return {
      packSize,
      totalAvailable: 0,
      remainingInCurrentPack: 0,
      usedInCurrentPack: 0,
      extraFullPacks: 0,
      status: "no_credits",
      progressFraction: `0/${packSize}`,
      headline: "Nessuna lezione disponibile",
      detail: "Contatta la segreteria se pensi sia un errore.",
    };
  }

  const remainder = balance % packSize;
  const remainingInCurrentPack = remainder === 0 ? packSize : remainder;
  const usedInCurrentPack = packSize - remainingInCurrentPack;
  const extraFullPacks =
    remainder === 0
      ? Math.max(0, balance / packSize - 1)
      : Math.floor(balance / packSize);

  let status: LessonPackProgressStatus = "active";
  if (extraFullPacks > 0) {
    status = "prepaid_extra";
  } else if (remainingInCurrentPack === 1) {
    status = "last_lesson";
  } else if (remainingInCurrentPack === 2) {
    status = "finishing";
  }

  const progressFraction = `${usedInCurrentPack}/${packSize}`;

  let headline: string;
  if (status === "prepaid_extra") {
    headline = `${balance} lezioni disponibili`;
  } else if (status === "last_lesson") {
    headline = "Ultima lezione del pacchetto";
  } else if (usedInCurrentPack === 0) {
    headline = `Pacchetto attivo · ${remainingInCurrentPack} su ${packSize}`;
  } else {
    headline = `${usedInCurrentPack} su ${packSize} lezioni svolte`;
  }

  let detail: string | null = null;
  if (status === "prepaid_extra") {
    const extra =
      extraFullPacks === 1
        ? "Hai già un pacchetto successivo pagato."
        : `Hai ${extraFullPacks} pacchetti già pagati in anticipo.`;
  detail = `${extra} Nel pacchetto in corso: ${progressFraction} svolte.`;
  } else if (status === "last_lesson") {
    detail = "Dopo questa lezione servirà un nuovo pacchetto (o pagarlo in anticipo).";
  } else if (status === "finishing") {
    detail = `Ancora ${remainingInCurrentPack} lezioni in questo pacchetto.`;
  } else if (remainingInCurrentPack === packSize) {
    detail = "Nessuna lezione consumata nel pacchetto corrente.";
  } else {
    detail = `Ancora ${remainingInCurrentPack} lezioni in questo pacchetto.`;
  }

  return {
    packSize,
    totalAvailable: balance,
    remainingInCurrentPack,
    usedInCurrentPack,
    extraFullPacks,
    status,
    progressFraction,
    headline,
    detail,
  };
}