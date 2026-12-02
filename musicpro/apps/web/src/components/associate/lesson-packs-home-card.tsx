import Link from "next/link";

import { getLessonPackProgress } from "@musicpro/database";

import type { LessonPackHomeRow } from "@/lib/lezioni/associate-lesson-packs";

import { PrepaidPackPayButton } from "./prepaid-pack-pay-button";

const STATUS_BADGE: Record<string, string> = {
  pay_required: "bg-red-100 text-red-900",
  no_credits: "bg-neutral-200 text-neutral-800",
  last_lesson: "bg-amber-100 text-amber-950",
  finishing: "bg-amber-50 text-amber-900",
  active: "bg-[var(--brand)]/10 text-[var(--brand)]",
  prepaid_extra: "bg-emerald-50 text-emerald-900",
};

function statusBadgeLabel(status: string): string {
  switch (status) {
    case "pay_required":
      return "Da pagare";
    case "no_credits":
      return "Esaurito";
    case "last_lesson":
      return "Ultima lezione";
    case "finishing":
      return "In completamento";
    case "prepaid_extra":
      return "Pacchetti in anticipo";
    default:
      return "In corso";
  }
}

export function LessonPacksHomeCard({ rows }: { rows: LessonPackHomeRow[] }) {
  if (rows.length === 0) return null;

  return (
    <section className="glass-card overflow-hidden p-0">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/60 bg-gradient-to-br from-[var(--brand)]/[0.06] to-transparent px-5 py-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--brand-accent)]">
          I tuoi pacchetti lezione
        </p>
        <Link
          href="/dashboard/rette"
          className="text-xs font-medium text-[var(--brand)] hover:underline"
        >
          Rette →
        </Link>
      </div>
      <ul className="divide-y divide-neutral-200/80">
        {rows.map((row) => {
          const progress = getLessonPackProgress(row.balance, {
            hasOpenPackFee: row.hasOpenPackFee,
          });
          const usedPct = Math.round(
            (progress.usedInCurrentPack / progress.packSize) * 100,
          );
          const badgeClass =
            STATUS_BADGE[progress.status] ?? STATUS_BADGE.active;

          return (
            <li key={row.enrollmentId} className="space-y-3 px-5 py-4">
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-[var(--brand)]">
                    {row.courseName || "Corso"}
                    {row.studentLabel ? (
                      <span className="font-normal text-neutral-600">
                        {" "}
                        · {row.studentLabel}
                      </span>
                    ) : null}
                  </p>
                  <p className="mt-0.5 text-sm text-neutral-700">
                    {progress.headline}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${badgeClass}`}
                >
                  {statusBadgeLabel(progress.status)}
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs text-neutral-600">
                  <span>Avanzamento pacchetto</span>
                  <span className="tabular-nums font-medium text-neutral-800">
                    {progress.progressFraction}
                  </span>
                </div>
                <div
                  className="h-2 overflow-hidden rounded-full bg-neutral-200/90"
                  role="progressbar"
                  aria-valuenow={usedPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`Lezioni svolte ${progress.progressFraction}`}
                >
                  <div
                    className="h-full rounded-full bg-[var(--brand)] transition-[width]"
                    style={{ width: `${usedPct}%` }}
                  />
                </div>
                {progress.detail ? (
                  <p className="text-xs text-neutral-600">{progress.detail}</p>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {row.hasOpenPackFee ? (
                  <Link
                    href="/dashboard/rette"
                    className="btn-brand inline-flex rounded-lg px-3 py-1.5 text-xs font-medium text-white"
                  >
                    Vai a pagare
                  </Link>
                ) : null}
                {row.canPrepay ? (
                  <PrepaidPackPayButton
                    enrollmentId={row.enrollmentId}
                    compact
                  />
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}