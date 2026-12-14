"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import {
  createCourse,
  MUSICA_INSIEME_SUBJECT_SLUG,
  minutesToTimeLabel,
  type CourseDurationMinutes,
  type CourseKind,
  type IsoWeekday,
  type MemberSummary,
} from "@musicpro/database";
import { memberFieldsMatchSearch } from "@musicpro/shared";

/** Allineato al wallet (rette pack): un pagamento = N lezioni a credito. */
export const COURSE_PACK_LESSON_COUNT = 4;

import {
  AssociateEnrollmentInviteForm,
  type InvitedAssociateSummary,
} from "@/components/lezioni/associate-enrollment-invite-form";
import { WEEKDAY_LABELS } from "@/components/lezioni/course-labels";
import { createClient } from "@/lib/supabase/client";

const DRAFT_KEY = "mps-course-create-draft-v2";

type CourseCreateDraft = {
  kind: CourseKind;
  subjectId: string;
  courseName: string;
  studentIds: string[];
  roomId: string;
  durationMinutes: CourseDurationMinutes;
  weeklyDow: IsoWeekday;
  weeklyStartMinute: number;
  startsOn: string;
  maxStudents: number;
  priceEur: string;
  openingPrepaid: string;
  titularMemberId: string;
};

function readDraft(): CourseCreateDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as CourseCreateDraft;
  } catch {
    return null;
  }
}

function writeDraft(draft: CourseCreateDraft): void {
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    /* ignore */
  }
}

function clearDraft(): void {
  try {
    sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    /* ignore */
  }
}
export type CourseCreateFormTerm = {
  id: string;
  label: string;
  startsOn: string;
  endsOn: string;
};

export type CourseCreateFormTeacher = {
  id: string;
  label: string;
};

export interface CourseCreateFormProps {
  actorMemberId: string;
  isStaff: boolean;
  canCreateCourses: boolean;
  subjects: { id: string; name: string; slug: string }[];
  rooms: { id: string; name: string }[];
  members: MemberSummary[];
  sundayVisible: boolean;
  gridOpenMinute: number;
  gridCloseMinute: number;
  slotGranularityMinutes: number;
  defaultGroupCapacity: number;
  currentTerm: CourseCreateFormTerm | null;
  teachers?: CourseCreateFormTeacher[];
  packPrices?: {
    courseKind: CourseKind;
    durationMinutes: number;
    amountEur: number | null;
  }[];
}

const MAX_GROUP_STUDENTS_AT_CREATE = 20;

const DURATIONS: CourseDurationMinutes[] = [30, 45, 60, 90];
const KINDS: { value: CourseKind; label: string }[] = [
  { value: "individuale", label: "Individuale" },
  { value: "gruppo", label: "Gruppo" },
  { value: "online", label: "Online" },
];

const inputClass =
  "w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:border-[var(--brand)] focus:outline-none focus:ring-1 focus:ring-[var(--brand)] disabled:bg-neutral-50 disabled:text-neutral-500";

function todayInRome(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function defaultStartsOn(term: CourseCreateFormTerm): string {
  const today = todayInRome();
  if (today < term.startsOn) return term.startsOn;
  if (today > term.endsOn) return term.endsOn;
  return today;
}

function memberLabel(member: MemberSummary): string {
  const name = `${member.lastName} ${member.firstName}`.trim();
  const base =
    member.memberNumber != null ? `${name} (#${member.memberNumber})` : name;
  return member.isEnrollmentDraft ? `${base} · bozza` : base;
}

function buildStartMinutes(
  open: number,
  close: number,
  step: number,
): number[] {
  const minutes: number[] = [];
  const safeStep = step > 0 ? step : 15;
  for (let m = open; m < close; m += safeStep) {
    minutes.push(m);
  }
  return minutes;
}

export function CourseCreateForm({
  actorMemberId,
  isStaff,
  canCreateCourses,
  subjects,
  rooms,
  members,
  sundayVisible,
  gridOpenMinute,
  gridCloseMinute,
  slotGranularityMinutes,
  defaultGroupCapacity,
  currentTerm,
  teachers,
  packPrices = [],
}: CourseCreateFormProps) {
  const router = useRouter();
  const supabase = createClient();
  const listHref = isStaff ? "/admin/lezioni/corsi" : "/lezioni/corsi";
  const detailHref = (id: string) =>
    isStaff ? `/admin/lezioni/corsi/${id}` : `/lezioni/corsi/${id}`;

  const weekdays = (sundayVisible ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5, 6]) as IsoWeekday[];
  const startMinutes = useMemo(
    () =>
      buildStartMinutes(
        gridOpenMinute,
        gridCloseMinute,
        slotGranularityMinutes,
      ),
    [gridOpenMinute, gridCloseMinute, slotGranularityMinutes],
  );

  const [kind, setKind] = useState<CourseKind>("individuale");
  const [subjectId, setSubjectId] = useState(subjects[0]?.id ?? "");
  const [courseName, setCourseName] = useState("");
  const [studentIds, setStudentIds] = useState<string[]>([]);
  const [studentQuery, setStudentQuery] = useState("");
  const [roomId, setRoomId] = useState(rooms[0]?.id ?? "");
  const [durationMinutes, setDurationMinutes] =
    useState<CourseDurationMinutes>(60);
  const [weeklyDow, setWeeklyDow] = useState<IsoWeekday>(1);
  const [weeklyStartMinute, setWeeklyStartMinute] = useState(
    startMinutes[0] ?? gridOpenMinute,
  );
  const [startsOn, setStartsOn] = useState(
    currentTerm ? defaultStartsOn(currentTerm) : "",
  );
  const [maxStudents, setMaxStudents] = useState(defaultGroupCapacity);
  const [priceEur, setPriceEur] = useState("");
  const [priceManual, setPriceManual] = useState(false);
  const [openingPrepaid, setOpeningPrepaid] = useState("");
  const [titularMemberId, setTitularMemberId] = useState(
    teachers && teachers.length > 0 ? teachers[0].id : actorMemberId,
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [draftReady, setDraftReady] = useState(false);
  const [invitedMembers, setInvitedMembers] = useState<MemberSummary[]>([]);
  const [inviteNotice, setInviteNotice] = useState<{
    kind: "ok" | "err";
    text: string;
  } | null>(null);

  useEffect(() => {
    const draft = readDraft();
    if (draft) {
      if (draft.kind) setKind(draft.kind);
      if (draft.subjectId && subjects.some((s) => s.id === draft.subjectId)) {
        setSubjectId(draft.subjectId);
      }
      if (typeof draft.courseName === "string") {
        setCourseName(draft.courseName);
      }
      if (draft.studentIds?.length) {
        setStudentIds(
          draft.studentIds.filter((id) => members.some((m) => m.id === id)),
        );
      }
      if (draft.roomId && rooms.some((r) => r.id === draft.roomId)) {
        setRoomId(draft.roomId);
      }
      if (draft.durationMinutes && DURATIONS.includes(draft.durationMinutes)) {
        setDurationMinutes(draft.durationMinutes);
      }
      if (draft.weeklyDow) setWeeklyDow(draft.weeklyDow);
      if (typeof draft.weeklyStartMinute === "number") {
        setWeeklyStartMinute(draft.weeklyStartMinute);
      }
      if (draft.startsOn) setStartsOn(draft.startsOn);
      if (typeof draft.maxStudents === "number") {
        setMaxStudents(draft.maxStudents);
      }
      if (draft.priceEur != null) {
        setPriceEur(draft.priceEur);
        setPriceManual(true);
      }
      if (draft.openingPrepaid != null) setOpeningPrepaid(draft.openingPrepaid);
      if (
        draft.titularMemberId &&
        teachers?.some((t) => t.id === draft.titularMemberId)
      ) {
        setTitularMemberId(draft.titularMemberId);
      }
    }
    setDraftReady(true);
    // Solo idratazione iniziale dalla bozza di sessione.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!draftReady) return;
    writeDraft({
      kind,
      subjectId,
      courseName,
      studentIds,
      roomId,
      durationMinutes,
      weeklyDow,
      weeklyStartMinute,
      startsOn,
      maxStudents,
      priceEur,
      openingPrepaid,
      titularMemberId,
    });
  }, [
    draftReady,
    kind,
    subjectId,
    courseName,
    studentIds,
    roomId,
    durationMinutes,
    weeklyDow,
    weeklyStartMinute,
    startsOn,
    maxStudents,
    priceEur,
    openingPrepaid,
    titularMemberId,
  ]);

  const selectedSubject = useMemo(
    () => subjects.find((row) => row.id === subjectId),
    [subjects, subjectId],
  );
  const isMusicaInsiemeGruppo =
    kind === "gruppo" &&
    selectedSubject?.slug === MUSICA_INSIEME_SUBJECT_SLUG;

  const maxSelectable =
    kind === "gruppo"
      ? Math.min(maxStudents, MAX_GROUP_STUDENTS_AT_CREATE)
      : 1;
  const rosterMembers = useMemo(() => {
    const byId = new Map(members.map((row) => [row.id, row]));
    for (const invited of invitedMembers) {
      if (!byId.has(invited.id)) byId.set(invited.id, invited);
    }
    return [...byId.values()];
  }, [members, invitedMembers]);
  const membersById = useMemo(
    () => new Map(rosterMembers.map((row) => [row.id, row])),
    [rosterMembers],
  );
  const selectedStudents = studentIds
    .map((id) => membersById.get(id))
    .filter((row): row is MemberSummary => Boolean(row));

  const listinoPackEur = useMemo(() => {
    const row = packPrices.find(
      (p) =>
        p.courseKind === kind && p.durationMinutes === durationMinutes,
    );
    return row?.amountEur ?? null;
  }, [packPrices, kind, durationMinutes]);

  useEffect(() => {
    if (!isStaff || priceManual) return;
    if (listinoPackEur != null) {
      setPriceEur(String(listinoPackEur));
    }
  }, [isStaff, priceManual, listinoPackEur]);

  const studentMatches = useMemo(() => {
    const term = studentQuery.trim();
    const selected = new Set(studentIds);
    return rosterMembers
      .filter((row) => row.isActive && !selected.has(row.id))
      .filter((row) => memberFieldsMatchSearch(row, term))
      .slice(0, 8);
  }, [rosterMembers, studentIds, studentQuery]);

  function handleAssociateInvited(row: InvitedAssociateSummary) {
    const summary: MemberSummary = {
      id: row.id,
      firstName: row.firstName,
      lastName: row.lastName,
      email: row.email,
      memberNumber: null,
      phone: null,
      telegramChatId: null,
      isActive: true,
      isEnrollmentDraft: true,
      draftExpiresAt: null,
    };
    setInvitedMembers((prev) => {
      if (prev.some((item) => item.id === summary.id)) return prev;
      return [...prev, summary];
    });
    addStudent(summary.id);
  }

  function addStudent(id: string) {
    setStudentIds((prev) => {
      if (kind === "gruppo") {
        if (prev.includes(id) || prev.length >= maxSelectable) return prev;
        return [...prev, id];
      }
      return [id];
    });
    setStudentQuery("");
  }

  function removeStudent(id: string) {
    setStudentIds((prev) => prev.filter((row) => row !== id));
  }

  function handleKindChange(next: CourseKind) {
    setKind(next);
    if (next !== "gruppo") {
      setStudentIds((prev) => prev.slice(0, 1));
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setWarnings([]);
    setCreatedId(null);

    if (isMusicaInsiemeGruppo && courseName.trim().length < 2) {
      setSaving(false);
      setError("Inserisci un nome per il corso Musica di Insieme.");
      return;
    }

    const titular =
      isStaff && teachers && teachers.length > 0
        ? titularMemberId
        : actorMemberId;

    const parsedPrice = isStaff
      ? priceEur.trim() === ""
        ? 0
        : Number(priceEur)
      : undefined;

    let openingPrepaidLessons: number | undefined;
    if (isStaff) {
      const raw = openingPrepaid.trim();
      openingPrepaidLessons = raw === "" ? 0 : Number(raw);
      if (
        !Number.isInteger(openingPrepaidLessons) ||
        openingPrepaidLessons < 0
      ) {
        setSaving(false);
        setError("Le lezioni già pagate devono essere un intero ≥ 0.");
        return;
      }
    }

    const result = await createCourse(
      supabase,
      {
        courseKind: kind,
        subjectId,
        titularMemberId: titular,
        studentMemberIds: studentIds,
        roomId: kind === "online" ? null : roomId || null,
        durationMinutes,
        weeklyDow,
        weeklyStartMinute,
        startsOn,
        maxStudents: kind === "gruppo" ? maxStudents : 1,
        priceEur: parsedPrice,
        openingPrepaidLessons,
        courseName: isMusicaInsiemeGruppo ? courseName.trim() : undefined,
        // Bozza da link invito: warning su modulo/quota, non blocco (staff o docente abilitato).
        allowDraftEnrollment: isStaff || canCreateCourses,
      },
      { memberId: actorMemberId, isStaff, canCreateCourses },
    );

    setSaving(false);

    if (!result.success) {
      setError(result.errorMessage ?? "Impossibile creare il corso.");
      return;
    }

    if (result.warnings?.length && result.id) {
      clearDraft();
      router.push(detailHref(result.id));
      router.refresh();
      return;
    }

    if (result.warnings?.length) {
      clearDraft();
      setWarnings(result.warnings);
      setCreatedId(result.id ?? null);
      return;
    }

    if (result.id) {
      clearDraft();
      router.push(detailHref(result.id));
      router.refresh();
    }
  }

  if (!isStaff && !canCreateCourses) {
    return (
      <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
        Non puoi creare corsi in autonomia. Chiedi alla segreteria.
      </p>
    );
  }

  if (!currentTerm) {
    return (
      <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
        Imposta prima l’anno corsi
        {isStaff ? (
          <>
            .{" "}
            <Link
              href="/admin/lezioni/impostazioni"
              className="font-medium underline"
            >
              Vai alle impostazioni
            </Link>
          </>
        ) : (
          "."
        )}
      </p>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {inviteNotice ? (
        <p
          role="status"
          className={`rounded-lg border px-4 py-3 text-sm ${
            inviteNotice.kind === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {inviteNotice.text}
        </p>
      ) : null}
      {warnings.length > 0 ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <p className="font-medium">Corso creato, con avvisi:</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
          {createdId ? (
            <Link
              href={detailHref(createdId)}
              className="mt-3 inline-block font-medium underline"
            >
              Vai al corso
            </Link>
          ) : null}
        </div>
      ) : null}

      <fieldset className="space-y-4 rounded-xl border border-neutral-200 bg-white p-6">
        <legend className="px-1 text-sm font-semibold text-[var(--brand)]">
          Corso
        </legend>
        <p className="text-xs text-neutral-500">
          Anno corsi: <strong className="text-neutral-700">{currentTerm.label}</strong>
        </p>

        <div className="grid gap-4 border-b border-neutral-100 pb-4 sm:grid-cols-2">
          <Field label="Tipo *">
            <select
              value={kind}
              onChange={(e) => handleKindChange(e.target.value as CourseKind)}
              className={inputClass}
            >
              {KINDS.map((row) => (
                <option key={row.value} value={row.value}>
                  {row.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Materia *">
            <select
              required
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className={inputClass}
            >
              {subjects.length === 0 ? (
                <option value="">Nessuna materia</option>
              ) : null}
              {subjects.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.name}
                </option>
              ))}
            </select>
          </Field>
        </div>

        {isMusicaInsiemeGruppo ? (
          <div className="border-b border-neutral-100 pb-4">
            <Field label="Nome corso *">
              <input
                type="text"
                required
                maxLength={120}
                value={courseName}
                onChange={(e) => setCourseName(e.target.value)}
                placeholder="Es. Ensemble martedì · Folk 2026"
                className={inputClass}
              />
            </Field>
            <p className="mt-1 text-xs text-neutral-500">
              Identifica il gruppo in pagamenti, ricevute e notule. Dopo la
              creazione vedrai anche il codice numerico del corso.
            </p>
          </div>
        ) : null}

        <div className="space-y-2 border-b border-neutral-100 pb-4">
          <p className="text-sm font-medium text-neutral-800">
            {kind === "gruppo"
              ? `Allievi (opzionale, max ${maxSelectable})`
              : "Allievo *"}
          </p>
          {selectedStudents.length > 0 ? (
            <ul className="flex flex-wrap gap-1.5">
              {selectedStudents.map((student) => (
                <li
                  key={student.id}
                  className="flex items-center gap-1.5 rounded-full bg-neutral-100 px-2.5 py-0.5 text-sm text-neutral-800"
                >
                  {memberLabel(student)}
                  <button
                    type="button"
                    onClick={() => removeStudent(student.id)}
                    className="text-neutral-500 hover:text-neutral-900"
                    aria-label={`Rimuovi ${memberLabel(student)}`}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {studentIds.length < maxSelectable ? (
            <div className="space-y-1.5">
              <input
                type="search"
                value={studentQuery}
                onChange={(e) => setStudentQuery(e.target.value)}
                placeholder="Cerca associato…"
                className={inputClass}
              />
              {studentQuery.trim() || studentMatches.length > 0 ? (
                <ul className="max-h-40 divide-y divide-neutral-100 overflow-y-auto rounded-lg border border-neutral-200 bg-white">
                  {studentMatches.length === 0 ? (
                    <li className="px-3 py-2 text-sm text-neutral-500">
                      Nessun associato trovato.
                    </li>
                  ) : (
                    studentMatches.map((member) => (
                      <li key={member.id}>
                        <button
                          type="button"
                          onClick={() => addStudent(member.id)}
                          className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-neutral-50"
                        >
                          <span>{memberLabel(member)}</span>
                          {member.email ? (
                            <span className="truncate text-xs text-neutral-400">
                              {member.email}
                            </span>
                          ) : null}
                        </button>
                      </li>
                    ))
                  )}
                </ul>
              ) : null}
              <AssociateEnrollmentInviteForm
                onInvited={handleAssociateInvited}
                onNotice={(kind, text) => setInviteNotice({ kind, text })}
              />
            </div>
          ) : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {isStaff && teachers && teachers.length > 0 ? (
            <Field label="Titolare *" className="sm:col-span-2">
              <select
                required
                value={titularMemberId}
                onChange={(e) => setTitularMemberId(e.target.value)}
                className={inputClass}
              >
                {teachers.map((teacher) => (
                  <option key={teacher.id} value={teacher.id}>
                    {teacher.label}
                  </option>
                ))}
              </select>
            </Field>
          ) : null}
          {kind !== "online" ? (
            <Field label="Sala *">
              <select
                required
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                className={inputClass}
              >
                {rooms.length === 0 ? (
                  <option value="">Nessuna sala</option>
                ) : null}
                {rooms.map((room) => (
                  <option key={room.id} value={room.id}>
                    {room.name}
                  </option>
                ))}
              </select>
            </Field>
          ) : null}
          <Field label="Durata *">
            <select
              value={durationMinutes}
              onChange={(e) =>
                setDurationMinutes(Number(e.target.value) as CourseDurationMinutes)
              }
              className={inputClass}
            >
              {DURATIONS.map((minutes) => (
                <option key={minutes} value={minutes}>
                  {minutes === 30 ? "30 min (½ ora)" : `${minutes} min`}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Giorno *">
            <select
              value={weeklyDow}
              onChange={(e) =>
                setWeeklyDow(Number(e.target.value) as IsoWeekday)
              }
              className={inputClass}
            >
              {weekdays.map((day) => (
                <option key={day} value={day}>
                  {WEEKDAY_LABELS[day]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Orario *">
            <select
              value={weeklyStartMinute}
              onChange={(e) => setWeeklyStartMinute(Number(e.target.value))}
              className={inputClass}
            >
              {startMinutes.map((minute) => (
                <option key={minute} value={minute}>
                  {minutesToTimeLabel(minute)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Data inizio *">
            <input
              type="date"
              required
              min={currentTerm.startsOn}
              max={currentTerm.endsOn}
              value={startsOn}
              onChange={(e) => setStartsOn(e.target.value)}
              className={inputClass}
            />
          </Field>
          {kind === "gruppo" ? (
            <Field label="Capienza massima">
              <input
                type="number"
                min={1}
                max={MAX_GROUP_STUDENTS_AT_CREATE}
                value={maxStudents}
                onChange={(e) => {
                  const raw = Number(e.target.value) || 1;
                  const next = Math.min(
                    MAX_GROUP_STUDENTS_AT_CREATE,
                    Math.max(1, raw),
                  );
                  setMaxStudents(next);
                  setStudentIds((prev) =>
                    prev.slice(0, Math.min(next, MAX_GROUP_STUDENTS_AT_CREATE)),
                  );
                }}
                className={inputClass}
              />
            </Field>
          ) : null}
          {isStaff ? (
            <>
              <Field label="Pacchetto">
                <input
                  type="text"
                  readOnly
                  value={`${COURSE_PACK_LESSON_COUNT} lezioni`}
                  className={`${inputClass} bg-neutral-50 text-neutral-700`}
                  aria-describedby="course-pack-hint"
                />
              </Field>
              <Field label="Prezzo pack (€)">
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={priceEur}
                  onChange={(e) => {
                    setPriceManual(true);
                    setPriceEur(e.target.value);
                  }}
                  placeholder={
                    listinoPackEur != null ? String(listinoPackEur) : "0"
                  }
                  className={inputClass}
                />
              </Field>
              <p
                id="course-pack-hint"
                className="text-xs text-neutral-500 sm:col-span-2"
              >
                Ogni pagamento copre {COURSE_PACK_LESSON_COUNT} lezioni. Prezzi
                standard (es. 120€ / 60€ per ½ ora) in{" "}
                <Link
                  href="/admin/lezioni/impostazioni"
                  className="font-medium text-[var(--brand)] hover:underline"
                >
                  Impostazioni → Prezzi
                </Link>
                {listinoPackEur == null && priceEur.trim() === ""
                  ? " — listino non impostato per tipo/durata scelti."
                  : null}
              </p>
              <Field label="Lezioni già pagate" className="sm:col-span-2">
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={openingPrepaid}
                  onChange={(e) => setOpeningPrepaid(e.target.value)}
                  placeholder="Saldo iniziale (es. transizione ScuolaSemplice)"
                  className={inputClass}
                />
              </Field>
            </>
          ) : null}
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-[var(--brand)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--brand)]/90 disabled:opacity-50"
        >
          {saving ? "Creazione…" : "Crea corso"}
        </button>
        <Link
          href={listHref}
          onClick={() => clearDraft()}
          className="text-sm text-[var(--brand)] hover:underline"
        >
          Annulla
        </Link>
      </div>
    </form>
  );
}

function Field({
  label,
  children,
  className = "",
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`block text-sm ${className}`}>
      <span className="mb-1 block text-neutral-600">{label}</span>
      {children}
    </label>
  );
}
