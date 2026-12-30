"use client";

import { useEffect, useMemo, useState } from "react";

import {
  formatEuro,
  getCourseAccountingSummary,
  type CourseDetail,
  type LifecycleAccountingRow,
} from "@musicpro/database";

import { createClient } from "@/lib/supabase/client";

function formatCredits(value: number): string {
  const abs = Math.abs(value);
  const noun = abs === 1 ? "lezione" : "lezioni";
  if (value > 0) return `${value} ${noun} a credito`;
  if (value < 0) return `${abs} ${noun} da regolare`;
  return "Nessuna lezione a credito";
}

function rowSummary(row: LifecycleAccountingRow): string {
  const parts: string[] = [formatCredits(row.creditBalance)];
  if (row.openFeeCount > 0) {
    parts.push(
      `${row.openFeeCount} ${row.openFeeCount === 1 ? "retta" : "rette"} da pagare (${formatEuro(row.openFeesEur)})`,
    );
  }
  if (row.leftoverEurFamily > 0) {
    parts.push(`acconto famiglia ${formatEuro(row.leftoverEurFamily)}`);
  }
  return parts.join(" · ");
}

export function CourseEconomicBalance({
  course,
}: {
  course: CourseDetail;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [rows, setRows] = useState<LifecycleAccountingRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeEnrollments = course.enrollments.filter((row) => !row.leftAt);

  useEffect(() => {
    let cancelled = false;
    void getCourseAccountingSummary(supabase, course.id)
      .then((list) => {
        if (!cancelled) setRows(list);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Impossibile caricare il saldo economico.",
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [course.id, supabase]);

  if (course.isTrial) return null;
  if (activeEnrollments.length === 0 && !rows?.length) return null;

  return (
    <section className="rounded-xl bg-white px-3.5 py-3 shadow-sm ring-1 ring-black/5">
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--brand)]">
        Saldo economico
      </h3>
      {error ? (
        <p className="text-sm text-red-700">{error}</p>
      ) : rows === null ? (
        <p className="text-sm text-neutral-500">Caricamento…</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-neutral-500">Nessun iscritto attivo.</p>
      ) : (
        <ul className="space-y-2 text-sm">
          {rows.map((row) => (
            <li
              key={row.enrollmentId}
              className="flex min-w-0 flex-wrap items-baseline justify-between gap-2 rounded-lg bg-neutral-50 px-3 py-2"
            >
              <span className="font-medium text-neutral-900">
                {row.studentLabel}
              </span>
              <span className="min-w-0 text-neutral-700">{rowSummary(row)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}