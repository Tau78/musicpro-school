"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import {
  createTeacherExtraLesson,
  listTitularActiveEnrollments,
  romeLocalInputToUtcIso,
  suggestExtraLessonSlotAlternatives,
  todayInRome,
  utcIsoToRomeLocalInput,
  type PlaceLessonSuggestion,
  type TitularEnrollmentOption,
} from "@musicpro/database";

import { createClient } from "@/lib/supabase/client";
import { teacherAbsenceButtonClass } from "@/components/lezioni/teacher-absence-dialog";

const inputClass =
  "w-full min-w-0 max-w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:border-[var(--brand)] focus:outline-none focus:ring-1 focus:ring-[var(--brand)] disabled:bg-neutral-50";

export function TeacherExtraLessonOpenButton({
  actorMemberId,
  rooms,
}: {
  actorMemberId: string;
  rooms: { id: string; name: string }[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`${teacherAbsenceButtonClass} shrink-0`}
      >
        + Lezione extra
      </button>
      {open ? (
        <TeacherExtraLessonDialog
          actorMemberId={actorMemberId}
          rooms={rooms}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

function TeacherExtraLessonDialog({
  actorMemberId,
  rooms,
  onClose,
}: {
  actorMemberId: string;
  rooms: { id: string; name: string }[];
  onClose: () => void;
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const today = todayInRome();

  const [enrollments, setEnrollments] = useState<TitularEnrollmentOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [enrollmentId, setEnrollmentId] = useState("");
  const [startsLocal, setStartsLocal] = useState(`${today}T10:00`);
  const [roomId, setRoomId] = useState("");
  const [freeRecovery, setFreeRecovery] = useState(false);
  const [suggestions, setSuggestions] = useState<PlaceLessonSuggestion[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selected = enrollments.find((row) => row.enrollmentId === enrollmentId);
  const online = selected?.courseKind === "online";

  useEffect(() => {
    let cancelled = false;
    void listTitularActiveEnrollments(supabase, actorMemberId)
      .then((rows) => {
        if (!cancelled) {
          setEnrollments(rows);
          if (rows.length === 1) {
            setEnrollmentId(rows[0].enrollmentId);
            setRoomId(rows[0].defaultRoomId ?? "");
          }
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Impossibile caricare gli allievi.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [actorMemberId, supabase]);

  const refreshSuggestions = useCallback(async () => {
    if (!selected || online || !roomId || !startsLocal) {
      setSuggestions([]);
      return;
    }
    try {
      const startsAt = romeLocalInputToUtcIso(startsLocal);
      const rows = await suggestExtraLessonSlotAlternatives(supabase, {
        courseId: selected.courseId,
        roomId,
        startsAt,
      });
      setSuggestions(rows);
    } catch {
      setSuggestions([]);
    }
  }, [online, roomId, selected, startsLocal, supabase]);

  useEffect(() => {
    void refreshSuggestions();
  }, [refreshSuggestions]);

  function pickEnrollment(id: string) {
    setEnrollmentId(id);
    const row = enrollments.find((r) => r.enrollmentId === id);
    setRoomId(row?.defaultRoomId ?? "");
    setError(null);
  }

  function applySuggestion(row: PlaceLessonSuggestion) {
    setRoomId(row.roomId ?? "");
    setStartsLocal(utcIsoToRomeLocalInput(row.startsAt));
    setError(null);
  }

  async function handleSave() {
    if (!selected) {
      setError("Seleziona un allievo.");
      return;
    }
  if (!online && !roomId) {
      setError("Seleziona una sala.");
      return;
    }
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

    const result = await createTeacherExtraLesson(supabase, {
      enrollmentId: selected.enrollmentId,
      startsAt,
      roomId: online ? null : roomId,
      freeRecovery,
      actor: {
        memberId: actorMemberId,
        isStaff: false,
        canReschedule: true,
      },
    });
    setBusy(false);
    if (!result.success) {
      setError(result.errorMessage ?? "Impossibile salvare la lezione.");
      return;
    }
    onClose();
    router.refresh();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex min-w-0 items-end justify-center bg-black/40 p-4 sm:items-center"
      role="presentation"
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal
        className="max-h-[min(100dvh,36rem)] w-full min-w-0 max-w-md overflow-y-auto rounded-xl bg-white p-4 shadow-xl"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-semibold text-[var(--brand)]">
          Lezione extra
        </h2>
        <p className="mt-1 text-sm text-neutral-600">
          Aggiunge una lezione al calendario del corso (scala credito e notula,
          salvo recupero gratuito).
        </p>

        {error ? (
          <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        ) : null}

        <div className="mt-4 space-y-3">
          <label className="block text-sm">
            <span className="mb-1 block text-neutral-600">Allievo</span>
            {loading ? (
              <span className="text-neutral-500">Caricamento…</span>
            ) : (
              <select
                value={enrollmentId}
                disabled={busy}
                onChange={(e) => pickEnrollment(e.target.value)}
                className={inputClass}
              >
                <option value="">Seleziona…</option>
                {enrollments.map((row) => (
                  <option key={row.enrollmentId} value={row.enrollmentId}>
                    {row.studentLabel} — {row.courseName}
                  </option>
                ))}
              </select>
            )}
          </label>

          {selected && !online ? (
            <label className="block text-sm">
              <span className="mb-1 block text-neutral-600">Sala</span>
              <select
                value={roomId}
                disabled={busy}
                onChange={(e) => setRoomId(e.target.value)}
                className={inputClass}
              >
                <option value="">Seleziona…</option>
                {rooms.map((room) => (
                  <option key={room.id} value={room.id}>
                    {room.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <label className="block text-sm">
            <span className="mb-1 block text-neutral-600">Data e ora</span>
            <input
              type="datetime-local"
              value={startsLocal}
              disabled={busy}
              onChange={(e) => setStartsLocal(e.target.value)}
              className={inputClass}
            />
          </label>

          {suggestions.length > 0 ? (
            <div className="space-y-1">
              <p className="text-xs font-medium text-neutral-500">
                Alternative libere
              </p>
              <ul className="flex flex-wrap gap-2">
                {suggestions.map((row) => (
                  <li key={row.id}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => applySuggestion(row)}
                      className="rounded-full border border-neutral-200 bg-neutral-50 px-2 py-1 text-xs text-neutral-800 hover:bg-neutral-100"
                    >
                      {row.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <label className="flex items-center gap-2 text-sm text-neutral-700">
            <input
              type="checkbox"
              checked={freeRecovery}
              disabled={busy}
              onChange={(e) => setFreeRecovery(e.target.checked)}
              className="rounded border-neutral-300"
            />
            Recupero gratuito (niente credito né notula)
          </label>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSave()}
            className="btn-brand rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50"
          >
            {busy ? "Salvataggio…" : "Salva"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-lg border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50"
          >
            Annulla
          </button>
        </div>
      </div>
    </div>
  );
}