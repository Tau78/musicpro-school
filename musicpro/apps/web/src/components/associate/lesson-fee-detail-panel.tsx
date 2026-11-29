"use client";

import { formatEuro, type LessonFeeRow } from "@musicpro/database";

import { AssociationBankTransfer } from "@/components/associate/association-bank-transfer";
import { LessonFeePayButton } from "@/components/associate/my-lesson-fees-panel";

function formatShortDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-");
  if (!year || !month || !day) return isoDate;
  return `${day}/${month}/${year}`;
}

function feeTitle(fee: LessonFeeRow): string {
  if (fee.kind === "quota") return "Quota associativa";
  return fee.courseName || "Pacchetto lezioni";
}

function feeCausale(fee: LessonFeeRow): string {
  const base = feeTitle(fee);
  const student = fee.studentLabel?.trim();
  if (student) return `${base} — ${student}`;
  return base;
}

type LessonFeeDetailPanelProps = {
  fee: LessonFeeRow;
  overdue: boolean;
};

export function LessonFeeDetailPanel({ fee, overdue }: LessonFeeDetailPanelProps) {
  return (
    <div className="space-y-5">
      <div className="glass-card px-5 py-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
          Ordine di pagamento
        </p>
        <h2 className="font-display mt-2 text-2xl font-semibold text-[var(--brand)]">
          {feeTitle(fee)}
        </h2>
        {fee.studentLabel ? (
          <p className="mt-1 text-sm text-neutral-700">
            Allievo: <span className="font-medium">{fee.studentLabel}</span>
          </p>
        ) : null}
        {fee.teacherLabel && fee.kind === "pack" ? (
          <p className="mt-0.5 text-sm text-neutral-600">Docente: {fee.teacherLabel}</p>
        ) : null}
        <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-neutral-500">Scadenza</dt>
            <dd className={overdue ? "font-medium text-red-700" : "font-medium text-neutral-900"}>
              {formatShortDate(fee.dueOn)}
              {overdue ? " · scaduta" : ""}
            </dd>
          </div>
          <div>
            <dt className="text-neutral-500">Importo da saldare</dt>
            <dd className="text-lg font-semibold tabular-nums text-[var(--brand)]">
              {formatEuro(fee.remainingEur)}
            </dd>
          </div>
          {fee.status === "parziale" ? (
            <div className="sm:col-span-2">
              <dt className="text-neutral-500">Stato</dt>
              <dd className="text-neutral-800">Saldo residuo (pagamento parziale)</dd>
            </div>
          ) : null}
        </dl>
        <div className="mt-5">
          <LessonFeePayButton fee={fee} label="Paga ora" prominent />
        </div>
      </div>

      <AssociationBankTransfer causaleHint={feeCausale(fee)} />
    </div>
  );
}