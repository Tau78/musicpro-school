"use client";

import Link from "next/link";
import { Children, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";

import {
  cancelLessonAsSchool,
  moveLesson,
  requestLessonMove,
  romeLocalInputToUtcIso,
  todayInRome,
  utcIsoToRomeLocalInput,
} from "@musicpro/database";

import type { CalendarLesson } from "@/components/lezioni/lessons-calendar";
import type { MoveNotifyFlags, MoveScope } from "@/components/lezioni/lessons-calendar";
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
  lesson: CalendarLesson;
};

type DialogMode = "menu" | "cancel" | "move";

export function UpcomingLessonsSection({
  actorMemberId,
  canReschedule,
  rooms,
  lessons,
}: {
  actorMemberId: string;
  canReschedule: boolean;
  rooms: { id: string; name: string }[];
  lessons: UpcomingLessonRow[];
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const today = todayInRome();
  const [rows, setRows] = useState(lessons);
  const [pending, setPending] = useState<UpcomingLessonRow | null>(null);
  const [dialogMode, setDialogMode] = useState<DialogMode>("menu");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [startsLocal, setStartsLocal] = useState("");
  const [roomId, setRoomId] = useState("");
  const [note, setNote] = useState("");
  const [notifyTeacher, setNotifyTeacher] = useState(true);
  const [notifyFamily, setNotifyFamily] = useState(true);

  useEffect(() => {
    setRows(lessons);
  }, [lessons]);

  function openDialog(lesson: UpcomingLessonRow) {
    setError(null);
    setPending(lesson);
    setDialogMode("menu");
    const lessonRow = lesson.lesson;
    setStartsLocal(
      lessonRow.startsAt
        ? utcIsoToRomeLocalInput(lessonRow.startsAt)
        : `${today}T10:00`,
    );
    setRoomId(lessonRow.roomId ?? "");
    setNote("");
    setNotifyTeacher(true);
    setNotifyFamily(true);
  }

  function closeDialog() {
    if (busy) return;
    setPending(null);
    setDialogMode("menu");
    setError(null);
  }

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
    closeDialog();
    router.refresh();
  }

  async function submitMove(scope: MoveScope) {
    if (!pending || busy) return;
    setBusy(true);
    setError(null);

    let startsAt: string;
    try {
      startsAt = romeLocalInputToUtcIso(startsLocal);
    } catch {
      setBusy(false);
      setError("Data e ora non valide.");
      return;
    }

    const notify: MoveNotifyFlags = {
      teacher: notifyTeacher,
      family: notifyFamily,
    };

    try {
      if (canReschedule) {
        const result = await moveLesson(supabase, pending.id, {
          startsAt,
          roomId: roomId || null,
          scope,
          notifyTeacher: notify.teacher,
          notifyFamily: notify.family,
          actor: {
            memberId: actorMemberId,
            isStaff: false,
            canReschedule: true,
          },
        });
        if (!result.success) {
          setError(result.errorMessage ?? "Impossibile spostare la lezione.");
          return;
        }
        if (result.warnings?.length) {
          setError(result.warnings.join(" "));
        }
      } else {
        const result = await requestLessonMove(supabase, {
          lessonId: pending.id,
          startsAt,
          roomId: roomId || null,
          scope,
          note,
          createdBy: actorMemberId,
        });
        if (!result.success) {
          setError(
            result.errorMessage ?? "Impossibile inviare la richiesta di spostamento.",
          );
          return;
        }
      }
      closeDialog();
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Operazione non riuscita.",
      );
    } finally {
      setBusy(false);
    }
  }

  const seriesMove =
    pending != null && pending.lesson.courseStatus === "attivo";

  return (
    <>
      <CollapsibleHomeSection
        title="Prossime lezioni"
        href="/lezioni/calendario"
        count={rows.length}
        empty="Nessuna lezione nei prossimi 14 giorni."
        defaultOpen
      >
        {rows.map((lesson) => (
          <li
            key={lesson.id}
            className="flex min-w-0 max-w-full flex-wrap items-center gap-2 px-4 py-2.5"
          >
            <Link href={lesson.href} className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-neutral-900">
                {lesson.title}
              </span>
              <span className="block text-xs leading-snug text-neutral-600">
                {lesson.meta}
              </span>
            </Link>
            {lesson.canCancel ? (
              <button
                type="button"
                onClick={() => openDialog(lesson)}
                className="min-h-[36px] rounded-lg border border-neutral-300 bg-white px-2.5 py-1 text-xs font-medium text-neutral-800 touch-manipulation hover:bg-neutral-50"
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
          onClick={closeDialog}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="flex max-h-[100dvh] min-h-0 min-w-0 w-full max-w-full flex-col overflow-hidden rounded-xl bg-white shadow-xl sm:max-w-md"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="min-h-0 flex-1 overflow-y-auto overflow-x-clip px-4 py-3">
              {dialogMode === "menu" ? (
                <>
                  <h2 className="text-base font-semibold text-[var(--brand)]">
                    Lezione
                  </h2>
                  <p className="mt-2 text-sm font-medium text-neutral-900">
                    {pending.title}
                  </p>
                  <p className="mt-1 text-xs text-neutral-600">{pending.meta}</p>
                  <p className="mt-3 text-sm text-neutral-700">
                    Puoi spostarla a un&apos;altra data/ora o annullarla.
                  </p>
                </>
              ) : null}

              {dialogMode === "cancel" ? (
                <>
                  <h2 className="text-base font-semibold text-[var(--brand)]">
                    Annullare questa lezione?
                  </h2>
                  <p className="mt-2 text-sm font-medium text-neutral-900">
                    {pending.title}
                  </p>
                  <p className="mt-1 text-xs text-neutral-600">{pending.meta}</p>
                  <p className="mt-3 text-sm text-neutral-700">
                    Sparisce dal calendario e non genera compenso.
                  </p>
                </>
              ) : null}

              {dialogMode === "move" ? (
                <>
                  <h2 className="text-base font-semibold text-[var(--brand)]">
                    {canReschedule ? "Sposta lezione" : "Richiedi spostamento"}
                  </h2>
                  <p className="mt-2 text-sm text-neutral-600">{pending.title}</p>
                  <label className="mt-4 block text-xs font-medium text-neutral-600">
                    Data e ora
                    <input
                      type="datetime-local"
                      value={startsLocal}
                      disabled={busy}
                      onChange={(event) => setStartsLocal(event.target.value)}
                      className="mt-1 w-full min-w-0 max-w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:border-[var(--brand)] focus:outline-none focus:ring-1 focus:ring-[var(--brand)]"
                    />
                  </label>
                  {pending.lesson.courseKind !== "online" && rooms.length > 0 ? (
                    <label className="mt-3 block text-xs font-medium text-neutral-600">
                      Sala
                      <select
                        value={roomId}
                        disabled={busy}
                        onChange={(event) => setRoomId(event.target.value)}
                        className="mt-1 w-full min-w-0 max-w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:border-[var(--brand)] focus:outline-none focus:ring-1 focus:ring-[var(--brand)]"
                      >
                        <option value="">Nessuna sala</option>
                        {rooms.map((room) => (
                          <option key={room.id} value={room.id}>
                            {room.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}
                  {!canReschedule ? (
                    <label className="mt-3 block text-xs font-medium text-neutral-600">
                      Nota per la segreteria
                      <textarea
                        value={note}
                        disabled={busy}
                        rows={2}
                        onChange={(event) => setNote(event.target.value)}
                        className="mt-1 w-full min-w-0 max-w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:border-[var(--brand)] focus:outline-none focus:ring-1 focus:ring-[var(--brand)]"
                      />
                    </label>
                  ) : (
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
                      <label className="inline-flex items-center gap-1.5 text-sm text-neutral-800">
                        <input
                          type="checkbox"
                          checked={notifyTeacher}
                          disabled={busy}
                          onChange={(event) =>
                            setNotifyTeacher(event.target.checked)
                          }
                        />
                        Avvisa il docente
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-sm text-neutral-800">
                        <input
                          type="checkbox"
                          checked={notifyFamily}
                          disabled={busy}
                          onChange={(event) =>
                            setNotifyFamily(event.target.checked)
                          }
                        />
                        Avvisa l&apos;allievo/tutore
                      </label>
                    </div>
                  )}
                  {seriesMove ? (
                    <p className="mt-4 text-sm font-medium text-neutral-800">
                      Sposto solo questa o tutte le successive?
                    </p>
                  ) : null}
                </>
              ) : null}

              {error ? (
                <p className="mt-3 text-sm text-red-700">{error}</p>
              ) : null}
            </div>

            <div className="flex min-w-0 max-w-full flex-col gap-2 border-t border-neutral-200 px-4 py-3 sm:flex-row sm:flex-wrap sm:justify-end">
              {dialogMode === "menu" ? (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={closeDialog}
                    className="max-w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-medium text-neutral-800 hover:bg-neutral-50 disabled:opacity-50"
                  >
                    Chiudi
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setError(null);
                      setDialogMode("move");
                    }}
                    className="max-w-full rounded-lg border border-[var(--brand)] bg-white px-3 py-2 text-sm font-medium text-[var(--brand)] hover:bg-[var(--brand)]/5 disabled:opacity-50"
                  >
                    Sposta
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setError(null);
                      setDialogMode("cancel");
                    }}
                    className="max-w-full rounded-lg bg-[var(--brand)] px-3 py-2 text-sm font-medium text-white hover:bg-[var(--brand)]/90 disabled:opacity-50"
                  >
                    Annulla lezione
                  </button>
                </>
              ) : null}

              {dialogMode === "cancel" ? (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setError(null);
                      setDialogMode("menu");
                    }}
                    className="max-w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-medium text-neutral-800 hover:bg-neutral-50 disabled:opacity-50"
                  >
                    Indietro
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void confirmCancel()}
                    className="max-w-full rounded-lg bg-[var(--brand)] px-3 py-2 text-sm font-medium text-white hover:bg-[var(--brand)]/90 disabled:opacity-50"
                  >
                    {busy ? "Annullamento…" : "Conferma annullamento"}
                  </button>
                </>
              ) : null}

              {dialogMode === "move" ? (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setError(null);
                      setDialogMode("menu");
                    }}
                    className="max-w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-medium text-neutral-800 hover:bg-neutral-50 disabled:opacity-50"
                  >
                    Indietro
                  </button>
                  {seriesMove ? (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void submitMove("this")}
                        className="max-w-full rounded-lg border border-[var(--brand)] px-3 py-2 text-sm font-medium text-[var(--brand)] hover:bg-[var(--brand)]/5 disabled:opacity-50"
                      >
                        {busy ? "Spostamento…" : "Solo questa"}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void submitMove("future")}
                        className="max-w-full rounded-lg bg-[var(--brand)] px-3 py-2 text-sm font-medium text-white hover:bg-[var(--brand)]/90 disabled:opacity-50"
                      >
                        {busy ? "Spostamento…" : "Tutte le successive"}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void submitMove("this")}
                      className="max-w-full rounded-lg bg-[var(--brand)] px-3 py-2 text-sm font-medium text-white hover:bg-[var(--brand)]/90 disabled:opacity-50"
                    >
                      {busy
                        ? canReschedule
                          ? "Spostamento…"
                          : "Invio…"
                        : canReschedule
                          ? "Conferma spostamento"
                          : "Invia richiesta"}
                    </button>
                  )}
                </>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}