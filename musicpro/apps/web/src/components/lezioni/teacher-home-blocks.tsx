"use client";

import Link from "next/link";
import { Children, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";

import { cancelLessonAsSchool } from "@musicpro/database";

import { createClient } from "@/lib/supabase/client";
import { logUsage } from "@/lib/usage-log";

export function CollapsibleHomeSection({
  title,
  href,
  count,
  empty,
  defaultOpen = false,
  children,
}: {
  title: string;
  href: string;
  count?: number;
  empty: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const hasRows = Children.toArray(children).length > 0;

  return (
    <section className="glass-card min-w-0 max-w-full overflow-hidden p-0">
      <div className="flex min-w-0 max-w-full items-center gap-2 border-b border-white/60 px-4 py-3">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          <span aria-hidden className="text-xs text-neutral-500">
            {open ? "▾" : "▸"}
          </span>
          <h2 className="min-w-0 truncate text-xs font-semibold uppercase tracking-wider text-[var(--brand-accent)]">
            {title}
            {count != null && count > 0 ? (
              <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold normal-case tracking-normal text-amber-950">
                {count}
              </span>
            ) : null}
          </h2>
        </button>
        <Link
          href={href}
          className="shrink-0 text-sm font-medium text-[var(--brand)] hover:underline"
        >
          Apri
        </Link>
      </div>
      {open ? (
        hasRows ? (
          <ul className="divide-y divide-neutral-100">{children}</ul>
        ) : (
          <p className="px-4 py-3 text-sm text-neutral-600">{empty}</p>
        )
      ) : null}
    </section>
  );
}

export type UpcomingLessonRow = {
  id: string;
  title: string;
  meta: string;
  href: string;
  canCancel: boolean;
};

export function UpcomingLessonsSection({
  actorMemberId,
  lessons,
}: {
  actorMemberId: string;
  lessons: UpcomingLessonRow[];
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [rows, setRows] = useState(lessons);
  const [pending, setPending] = useState<UpcomingLessonRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setRows(lessons);
  }, [lessons]);

  async function confirmCancel() {
    if (!pending || busy) return;
    setBusy(true);
    setError(null);
    const result = await cancelLessonAsSchool(supabase, pending.id, {
      memberId: actorMemberId,
      isStaff: false,
    });
    setBusy(false);
    if (!result.success) {
      setError(result.errorMessage ?? "Impossibile annullare la lezione.");
      return;
    }
    logUsage("lezioni.lesson.cancelled_school", {
      properties: { lessonId: pending.id, source: "teacher_home" },
    });
    setRows((current) => current.filter((row) => row.id !== pending.id));
    setPending(null);
    router.refresh();
  }

  return (
    <>
      <CollapsibleHomeSection
        title="Prossime lezioni"
        href="/lezioni/calendario"
        count={rows.length}
        empty="Nessuna lezione nei prossimi 14 giorni."
      >
        {rows.map((lesson) => (
          <li key={lesson.id} className="flex min-w-0 max-w-full flex-wrap items-center gap-2 px-4 py-2.5">
            <Link href={lesson.href} className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-neutral-900">
                {lesson.title}
              </span>
              <span className="block truncate text-xs text-neutral-600">
                {lesson.meta}
              </span>
            </Link>
            {lesson.canCancel ? (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setPending(lesson);
                }}
                className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1 text-xs font-medium text-neutral-800 hover:bg-neutral-50"
              >
                Annulla
              </button>
            ) : (
              <span className="text-xs text-neutral-500">Già presenziata</span>
            )}
          </li>
        ))}
      </CollapsibleHomeSection>

      {pending ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center"
          onClick={() => {
            if (!busy) setPending(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-lesson-title"
            className="flex max-h-[100dvh] min-h-0 min-w-0 w-full max-w-full flex-col overflow-hidden rounded-xl bg-white shadow-xl sm:max-w-md"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
              <h2
                id="cancel-lesson-title"
                className="text-base font-semibold text-[var(--brand)]"
              >
                Annullare questa lezione?
              </h2>
              <p className="mt-2 text-sm font-medium text-neutral-900">
                {pending.title}
              </p>
              <p className="mt-1 text-xs text-neutral-600">{pending.meta}</p>
              <p className="mt-3 text-sm text-neutral-700">
                Sparisce dal calendario e non genera compenso.
              </p>
              {error ? (
                <p className="mt-3 text-sm text-red-700">{error}</p>
              ) : null}
            </div>
            <div className="flex min-w-0 max-w-full flex-col gap-2 border-t border-neutral-200 px-4 py-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={busy}
                onClick={() => setPending(null)}
                className="max-w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-medium text-neutral-800 hover:bg-neutral-50 disabled:opacity-50"
              >
                Chiudi
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void confirmCancel()}
                className="max-w-full rounded-lg bg-[var(--brand)] px-3 py-2 text-sm font-medium text-white hover:bg-[var(--brand)]/90 disabled:opacity-50"
              >
                {busy ? "Annullamento…" : "Conferma annullamento"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
