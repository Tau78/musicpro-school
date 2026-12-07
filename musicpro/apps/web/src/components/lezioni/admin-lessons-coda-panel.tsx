import {
  getCourse,
  getLessonSchoolSettings,
  listPendingCourseCloseRequests,
  listPendingCourses,
  listPendingLessonChangeRequests,
  listRoomsForLessons,
  listTeacherCashAdvances,
  listUnplacedLessons,
  getTeacherProfile,
  minutesToTimeLabel,
  type CourseDetail,
  type IsoWeekday,
} from "@musicpro/database";
import { MemberRole, type MemberRoleValue } from "@musicpro/shared";

import { CashAdvanceActions } from "@/components/lezioni/cash-advance-actions";
import { ChangeRequestActions } from "@/components/lezioni/change-request-actions";
import { CloseRequestActions } from "@/components/lezioni/close-request-actions";
import { CourseQueueActions } from "@/components/lezioni/course-queue-actions";
import { LessonsCodaSection } from "@/components/lezioni/lessons-coda-plancia";
import { UnplacedLessonsBlock } from "@/components/lezioni/unplaced-lessons-block";
import { createClient } from "@/lib/supabase/server";

const DAY_LABELS: Record<IsoWeekday, string> = {
  1: "Lunedì",
  2: "Martedì",
  3: "Mercoledì",
  4: "Giovedì",
  5: "Venerdì",
  6: "Sabato",
  7: "Domenica",
};

const SCOPE_LABELS = {
  this: "Solo questa",
  future: "Tutte le successive",
} as const;

function formatIsoDateIt(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  if (!year || !month || !day) return isoDate;
  return new Date(year, month - 1, day).toLocaleDateString("it-IT");
}

function formatDateTimeIt(iso: string): string {
  return new Date(iso).toLocaleString("it-IT", {
    timeZone: "Europe/Rome",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function titularLabel(detail: CourseDetail | undefined): string {
  if (!detail?.titular) return "—";
  return `${detail.titular.lastName} ${detail.titular.firstName}`.trim() || "—";
}

function roomLabel(
  roomId: string | null,
  roomsById: Map<string, string>,
  online: boolean,
): string {
  if (online) return "Online";
  if (!roomId) return "Sala non assegnata";
  return roomsById.get(roomId) ?? "Sala non trovata";
}

function changeRequestRoomLabel(
  roomId: string | null,
  roomsById: Map<string, string>,
): string {
  if (!roomId) return "—";
  return roomsById.get(roomId) ?? "—";
}

function changeRequestWhenLabel(iso: string | null): string {
  if (!iso) return "—";
  return formatDateTimeIt(iso);
}

export type AdminLessonsCodaData = {
  loadError: string | null;
  pending: Awaited<ReturnType<typeof listPendingCourses>>;
  changeRequests: Awaited<ReturnType<typeof listPendingLessonChangeRequests>>;
  cashAdvances: Awaited<ReturnType<typeof listTeacherCashAdvances>>;
  closeRequests: Awaited<ReturnType<typeof listPendingCourseCloseRequests>>;
  unplacedLessons: Awaited<ReturnType<typeof listUnplacedLessons>>;
  rooms: Awaited<ReturnType<typeof listRoomsForLessons>>;
  settings: Awaited<ReturnType<typeof getLessonSchoolSettings>>;
  teacherCanReschedule: boolean;
  detailsById: Map<string, CourseDetail>;
  daFareCount: number;
};

export async function loadAdminLessonsCodaData(
  memberId: string,
  roles: MemberRoleValue[],
): Promise<AdminLessonsCodaData> {
  const supabase = await createClient();
  let loadError: string | null = null;
  let pending: AdminLessonsCodaData["pending"] = [];
  let changeRequests: AdminLessonsCodaData["changeRequests"] = [];
  let rooms: AdminLessonsCodaData["rooms"] = [];
  let settings: AdminLessonsCodaData["settings"] = null;
  let cashAdvances: AdminLessonsCodaData["cashAdvances"] = [];
  let closeRequests: AdminLessonsCodaData["closeRequests"] = [];
  let unplacedLessons: AdminLessonsCodaData["unplacedLessons"] = [];
  let teacherCanReschedule = false;
  const detailsById = new Map<string, CourseDetail>();

  try {
    const [
      pendingRows,
      requestRows,
      roomRows,
      schoolSettings,
      advanceRows,
      closeRequestRows,
      unplacedRows,
      teacherProfile,
    ] = await Promise.all([
      listPendingCourses(supabase),
      listPendingLessonChangeRequests(supabase),
      listRoomsForLessons(supabase),
      getLessonSchoolSettings(supabase),
      listTeacherCashAdvances(supabase, { status: "pending" }),
      listPendingCourseCloseRequests(supabase),
      listUnplacedLessons(supabase),
      roles.includes(MemberRole.Docente)
        ? getTeacherProfile(supabase, memberId)
        : Promise.resolve(null),
    ]);
    pending = pendingRows;
    changeRequests = requestRows;
    rooms = roomRows;
    settings = schoolSettings;
    cashAdvances = advanceRows;
    closeRequests = closeRequestRows;
    unplacedLessons = unplacedRows;
    teacherCanReschedule = teacherProfile?.canReschedule ?? false;

    const courseIds = [
      ...new Set([
        ...pending.map((course) => course.id),
        ...changeRequests.map((request) => request.courseId),
      ]),
    ];
    const details = await Promise.all(
      courseIds.map((id) => getCourse(supabase, id)),
    );
    for (const detail of details) {
      if (detail) detailsById.set(detail.id, detail);
    }
  } catch (error) {
    loadError =
      error instanceof Error
        ? error.message
        : "Impossibile caricare la coda lezioni.";
  }

  const daFareCount =
    pending.length +
    changeRequests.length +
    cashAdvances.length +
    closeRequests.length +
    unplacedLessons.length;

  return {
    loadError,
    pending,
    changeRequests,
    cashAdvances,
    closeRequests,
    unplacedLessons,
    rooms,
    settings,
    teacherCanReschedule,
    detailsById,
    daFareCount,
  };
}

export function AdminLessonsCodaPanel({
  memberId,
  data,
}: {
  memberId: string;
  data: AdminLessonsCodaData;
}) {
  const {
    loadError,
    pending,
    changeRequests,
    cashAdvances,
    closeRequests,
    unplacedLessons,
    rooms,
    settings,
    teacherCanReschedule,
    detailsById,
    daFareCount,
  } = data;

  const roomsById = new Map(rooms.map((room) => [room.id, room.name]));
  const roomOptions = rooms.map((room) => ({ id: room.id, name: room.name }));
  const slotStepMinutes = settings?.slotGranularityMinutes ?? 15;

  if (loadError) {
    return (
      <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
        {loadError}
      </p>
    );
  }

  if (daFareCount === 0) {
    return (
      <p className="text-sm text-neutral-600">Niente in coda al momento.</p>
    );
  }

  return (
    <div className="space-y-4">
      <UnplacedLessonsBlock
        lessons={unplacedLessons}
        actor={{
          memberId,
          isStaff: true,
          canReschedule: teacherCanReschedule,
        }}
        rooms={roomOptions}
        courseDetailBaseHref="/admin/lezioni/corsi"
        placeLessonHrefBase="/admin/lezioni/piazza"
        layout="embedded"
      />

      <LessonsCodaSection
        id="coda-anticipi"
        title="Anticipi"
        count={cashAdvances.length}
      >
        <CashAdvanceActions
          advances={cashAdvances}
          actorMemberId={memberId}
          embedded
        />
      </LessonsCodaSection>

      <LessonsCodaSection
        id="coda-chiusure"
        title="Chiusure"
        count={closeRequests.length}
      >
        <CloseRequestActions
          requests={closeRequests}
          actorMemberId={memberId}
          embedded
        />
      </LessonsCodaSection>

      <LessonsCodaSection
        id="coda-approvare"
        title="Da approvare"
        count={pending.length}
      >
        {pending.length === 0 ? (
          <p className="text-sm text-neutral-600">
            Nessun corso in attesa di approvazione.
          </p>
        ) : (
          <ul className="space-y-3">
            {pending.map((course) => {
              const detail = detailsById.get(course.id);
              const slot = `${DAY_LABELS[course.weeklyDow]} ${minutesToTimeLabel(course.weeklyStartMinute)}`;
              return (
                <li
                  key={course.id}
                  className="space-y-3 rounded-xl border border-neutral-200 bg-white p-4"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-medium text-neutral-900">{course.name}</p>
                    <p className="text-sm text-neutral-600">
                      Titolare: {titularLabel(detail)}
                    </p>
                  </div>
                  <dl className="grid gap-2 text-sm text-neutral-600 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <dt className="text-xs uppercase tracking-wide text-neutral-500">
                        Quando
                      </dt>
                      <dd>{slot}</dd>
                    </div>
                    <div>
                      <dt className="text-xs uppercase tracking-wide text-neutral-500">
                        Sala
                      </dt>
                      <dd>
                        {roomLabel(
                          course.roomId,
                          roomsById,
                          course.courseKind === "online",
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs uppercase tracking-wide text-neutral-500">
                        Inizio
                      </dt>
                      <dd>{formatIsoDateIt(course.startsOn)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs uppercase tracking-wide text-neutral-500">
                        Riservata fino a
                      </dt>
                      <dd>
                        {course.holdUntil
                          ? formatDateTimeIt(course.holdUntil)
                          : "—"}
                      </dd>
                    </div>
                  </dl>
                  <CourseQueueActions
                    courseId={course.id}
                    actorMemberId={memberId}
                    weeklyDow={course.weeklyDow}
                    weeklyStartMinute={course.weeklyStartMinute}
                    roomId={course.roomId}
                    rooms={roomOptions}
                    online={course.courseKind === "online"}
                    slotStepMinutes={slotStepMinutes}
                    defaultHoldHours={settings?.holdHours ?? 48}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </LessonsCodaSection>

      <LessonsCodaSection
        id="coda-spostamenti"
        title="Richieste spostamento"
        count={changeRequests.length}
      >
        {changeRequests.length === 0 ? (
          <p className="text-sm text-neutral-600">
            Nessuna richiesta di spostamento.
          </p>
        ) : (
          <ul className="space-y-3">
            {changeRequests.map((request) => {
              const detail = detailsById.get(request.courseId);
              return (
                <li
                  key={request.id}
                  className="space-y-3 rounded-xl border border-neutral-200 bg-white p-4"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-medium text-neutral-900">
                      {detail?.name ?? "Corso"}
                    </p>
                    <p className="text-sm text-neutral-600">
                      {SCOPE_LABELS[request.scope] ?? request.scope}
                    </p>
                  </div>
                  <dl className="grid gap-2 text-sm text-neutral-600 sm:grid-cols-2">
                    <div>
                      <dt className="text-xs uppercase tracking-wide text-neutral-500">
                        Da
                      </dt>
                      <dd>
                        {changeRequestWhenLabel(request.originalStartsAt)}
                        {" · "}
                        {changeRequestRoomLabel(
                          request.originalRoomId,
                          roomsById,
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs uppercase tracking-wide text-neutral-500">
                        A
                      </dt>
                      <dd>
                        {formatDateTimeIt(request.requestedStartsAt)}
                        {" · "}
                        {changeRequestRoomLabel(
                          request.requestedRoomId,
                          roomsById,
                        )}
                      </dd>
                    </div>
                    {request.note ? (
                      <div className="sm:col-span-2">
                        <dt className="text-xs uppercase tracking-wide text-neutral-500">
                          Nota
                        </dt>
                        <dd>{request.note}</dd>
                      </div>
                    ) : null}
                  </dl>
                  <ChangeRequestActions
                    requestId={request.id}
                    actorMemberId={memberId}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </LessonsCodaSection>
    </div>
  );
}