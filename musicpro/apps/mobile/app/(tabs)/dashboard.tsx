import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useRouter } from "expo-router";

import {
  type BookingWithRoom,
  type CalendarLesson,
  adminUpdateBooking,
  bookingNeedsPayment,
  bookingStatusLabel,
  cancelBooking,
  requestBookingConfirmationEmail,
  cancelLessonAsSchool,
  formatCreditsCount,
  getLessonPackProgress,
  getMemberCreditBalance,
  listMyEnrollmentWallets,
  getRomeMinutesFromMidnight,
  getTeacherProfile,
  hasActiveCourseEnrollment,
  listBookingsInRange,
  subscribeToBookingChanges,
  listLessonsInRange,
  listMyBookings,
  minutesToTimeLabel,
  moveLesson,
  requestRoomBookingPaymentUrl,
  romeLocalInputToUtcIso,
  currentFiscalYear,
  todayInRome,
} from "@musicpro/database";
import { MemberRole } from "@musicpro/shared";

import { AssociateGradientBg } from "@/components/associate-gradient-bg";
import {
  TimeGridAddBar,
  TimeGridWeek,
  type TimeGridEvent,
} from "@/components/calendar/time-grid-week";
import { CreateLessonSheet } from "@/components/lezioni/create-lesson-sheet";
import { useAuthenticatedWeb } from "@/contexts/AuthenticatedWebContext";
import { useAuth } from "@/contexts/AuthContext";
import { lessonColor } from "@/lib/lezioni-colors";
import {
  addRomeDays,
  startOfWeekMonday,
} from "@/lib/lezioni-dates";
import { theme } from "@/lib/theme";
import { createClient } from "@/lib/supabase";

const MONTHS_IT = [
  "gennaio",
  "febbraio",
  "marzo",
  "aprile",
  "maggio",
  "giugno",
  "luglio",
  "agosto",
  "settembre",
  "ottobre",
  "novembre",
  "dicembre",
] as const;

function canManageSala(roles: string[]): boolean {
  return (
    roles.includes(MemberRole.Admin) || roles.includes(MemberRole.Segreteria)
  );
}

function weekLabel(weekStart: string, lastOffset = 5): string {
  const weekEnd = addRomeDays(weekStart, lastOffset);
  const startDay = Number(weekStart.slice(8, 10));
  const endDay = Number(weekEnd.slice(8, 10));
  const startMonth = MONTHS_IT[Number(weekStart.slice(5, 7)) - 1];
  const endMonth = MONTHS_IT[Number(weekEnd.slice(5, 7)) - 1];
  const year = weekEnd.slice(0, 4);
  if (startMonth === endMonth) {
    return `${startDay}–${endDay} ${startMonth} ${year}`;
  }
  return `${startDay} ${startMonth} – ${endDay} ${endMonth} ${year}`;
}

function dateInRome(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

function bookingAwaitingCardPayment(booking: BookingWithRoom): boolean {
  return bookingNeedsPayment(booking);
}

function pickDashboardBooking(
  upcoming: BookingWithRoom[],
): BookingWithRoom | null {
  return (
    upcoming.find((row) => bookingAwaitingCardPayment(row)) ??
    upcoming[0] ??
    null
  );
}

function UnpaidBookingPulse({
  children,
  onPress,
  disabled,
}: {
  children: ReactNode;
  onPress: () => void;
  disabled?: boolean;
}) {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 700,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: false,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 700,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: false,
        }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
    };
  }, [pulse]);

  const backgroundColor = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: ["#fff7ed", "#fdba74"],
  });
  const borderColor = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: ["#f59e0b", "#c2410c"],
  });

  return (
    <Pressable onPress={onPress} disabled={disabled}>
      <Animated.View
        style={[
          styles.heroCard,
          styles.heroCardUnpaid,
          { backgroundColor, borderColor },
        ]}
      >
        {children}
      </Animated.View>
    </Pressable>
  );
}

function WeekNav({
  label,
  onPrev,
  onNext,
}: {
  label: string;
  onPrev: () => void;
  onNext: () => void;
}) {
  return (
    <View style={styles.weekNav}>
      <Pressable onPress={onPrev} style={styles.weekNavBtn} accessibilityLabel="Precedente">
        <Text style={styles.weekNavBtnText}>‹</Text>
      </Pressable>
      <Text style={styles.weekNavLabel}>{label}</Text>
      <Pressable onPress={onNext} style={styles.weekNavBtn} accessibilityLabel="Successiva">
        <Text style={styles.weekNavBtnText}>›</Text>
      </Pressable>
    </View>
  );
}

export default function DashboardScreen() {
  const router = useRouter();
  const {
    openAuthenticatedWeb,
    needsQuotaAttention,
    quotaAttentionWebPath,
    quotaAttentionKind,
    refreshOnboardingGate,
  } = useAuthenticatedWeb();
  const quotaFiscalYear = currentFiscalYear();
  const { member, roles, isLoading: authLoading } = useAuth();
  const supabase = useMemo(() => createClient(), []);
  const isDocente = roles.includes(MemberRole.Docente);
  const manageSala = canManageSala(roles);
  const isStaff =
    manageSala || roles.includes(MemberRole.Admin);
  const isSimpleAssociate = !isDocente && !manageSala;
  const today = todayInRome();

  const [salaWeekStart, setSalaWeekStart] = useState(() =>
    startOfWeekMonday(todayInRome()),
  );
  const [lezioniWeekStart, setLezioniWeekStart] = useState(() =>
    startOfWeekMonday(todayInRome()),
  );

  const [bookings, setBookings] = useState<BookingWithRoom[]>([]);
  const [lessons, setLessons] = useState<CalendarLesson[]>([]);
  const [canReschedule, setCanReschedule] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedBooking, setSelectedBooking] =
    useState<BookingWithRoom | null>(null);
  const [selectedLesson, setSelectedLesson] = useState<CalendarLesson | null>(
    null,
  );
  const [pendingLessonMove, setPendingLessonMove] = useState<{
    lesson: CalendarLesson;
    startLocal: string;
    notifyTeacher: boolean;
    notifyFamily: boolean;
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [payingId, setPayingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [nextLesson, setNextLesson] = useState<CalendarLesson | null>(null);
  const [nextLessonPackLabel, setNextLessonPackLabel] = useState<string | null>(
    null,
  );
  const [nextBooking, setNextBooking] = useState<BookingWithRoom | null>(null);
  const [isAllievo, setIsAllievo] = useState(false);
  const [creditAvailable, setCreditAvailable] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);
  const [createDate, setCreateDate] = useState<string | undefined>();
  const [createOra, setCreateOra] = useState<string | undefined>();

  function openCreateLesson(prefill?: { date?: string; ora?: string }) {
    setCreateDate(prefill?.date);
    setCreateOra(prefill?.ora);
    setCreateOpen(true);
  }

  const load = useCallback(
    async (mode: "initial" | "refresh" = "initial") => {
      if (!member?.id) {
        setBookings([]);
        setLessons([]);
        setNextLesson(null);
        setNextBooking(null);
        setIsAllievo(false);
        setCreditAvailable(0);
        setLoading(false);
        return;
      }

      if (mode === "initial") setLoading(true);
      else setRefreshing(true);
      setError(null);

      try {
        const salaTo = addRomeDays(salaWeekStart, 7);
        const lezioniTo = addRomeDays(lezioniWeekStart, 7);

        const [bookingRows, lessonRows, profile, allievo, upcomingMine, credits] =
          await Promise.all([
          manageSala
            ? listBookingsInRange(supabase, {
                from: salaWeekStart,
                to: salaTo,
              })
            : listMyBookings(supabase, member.id, "upcoming").then((rows) =>
                rows.filter((row) => {
                  const d = dateInRome(row.start_at);
                  return d >= salaWeekStart && d < salaTo;
                }),
              ),
          isDocente
            ? listLessonsInRange(supabase, {
                from: lezioniWeekStart,
                to: lezioniTo,
                teacherMemberId: member.id,
                includePendingHold: true,
              })
            : Promise.resolve([] as CalendarLesson[]),
          isDocente
            ? getTeacherProfile(supabase, member.id)
            : Promise.resolve(null),
          isSimpleAssociate
            ? hasActiveCourseEnrollment(supabase, member.id)
            : Promise.resolve(false),
          isSimpleAssociate
            ? listMyBookings(supabase, member.id, "upcoming")
            : Promise.resolve([] as BookingWithRoom[]),
          getMemberCreditBalance(supabase, member.id).catch(() => null),
        ]);

        const studentLessons =
          isSimpleAssociate && allievo
            ? await listLessonsInRange(supabase, {
                from: today,
                to: addRomeDays(today, 90),
                studentMemberId: member.id,
              })
            : ([] as CalendarLesson[]);

        setBookings(bookingRows);
        setLessons(lessonRows);
        setIsAllievo(allievo);
        setCreditAvailable(credits?.available ?? 0);
        const next = studentLessons[0] ?? null;
        setNextLesson(next);
        if (next) {
          const wallets = await listMyEnrollmentWallets(supabase);
          const wallet = wallets.find((row) => row.courseId === next.courseId);
          if (wallet) {
            const progress = getLessonPackProgress(wallet.balance);
            setNextLessonPackLabel(
              `Pacchetto ${progress.progressFraction} svolte · ${progress.headline}`,
            );
          } else {
            setNextLessonPackLabel(null);
          }
        } else {
          setNextLessonPackLabel(null);
        }
        setNextBooking(pickDashboardBooking(upcomingMine));
        setCanReschedule(Boolean(profile?.canReschedule) || isStaff);
        setSelectedBooking((current) =>
          current
            ? (bookingRows.find((row) => row.id === current.id) ?? null)
            : null,
        );
        setSelectedLesson((current) =>
          current
            ? (lessonRows.find((row) => row.id === current.id) ?? null)
            : null,
        );
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Impossibile caricare la dashboard.",
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
        void refreshOnboardingGate();
      }
    },
    [
      isDocente,
      isSimpleAssociate,
      isStaff,
      lezioniWeekStart,
      manageSala,
      member?.id,
      refreshOnboardingGate,
      salaWeekStart,
      supabase,
      today,
    ],
  );

  useEffect(() => {
    if (authLoading) return;
    void load("initial");
  }, [authLoading, load]);

  useEffect(() => {
    if (!manageSala) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = subscribeToBookingChanges(supabase, () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void load("refresh");
      }, 200);
    });
    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe();
    };
  }, [load, manageSala, supabase]);

  const bookingEvents: TimeGridEvent[] = useMemo(
    () =>
      bookings.map((booking) => {
        const startMinute = getRomeMinutesFromMidnight(booking.start_at);
        const endMinute = getRomeMinutesFromMidnight(booking.end_at);
        return {
          id: `booking:${booking.id}`,
          date: dateInRome(booking.start_at),
          startMinute,
          endMinute:
            endMinute > startMinute
              ? endMinute
              : endMinute === startMinute
                ? startMinute + 60
                : endMinute + 24 * 60,
          title: booking.room?.name ?? "Sala",
          subtitle: booking.title || bookingStatusLabel(booking.status),
          color: {
            bg: "#e8eef6",
            border: "#9db4d0",
            text: "#1e3a5f",
          },
          canDrag: manageSala,
        };
      }),
    [bookings, manageSala],
  );

  const lessonEvents: TimeGridEvent[] = useMemo(
    () =>
      lessons
        .filter((lesson) => lesson.startsAt && !lesson.id.startsWith("hold:"))
        .map((lesson) => {
          const startMinute = getRomeMinutesFromMidnight(lesson.startsAt!);
          const endMinute = lesson.endsAt
            ? getRomeMinutesFromMidnight(lesson.endsAt)
            : startMinute + 60;
          const color = lessonColor({
            courseKind: lesson.courseKind,
            isTrial: lesson.isTrial,
          });
          return {
            id: `lesson:${lesson.id}`,
            date: dateInRome(lesson.startsAt!),
            startMinute,
            endMinute:
              endMinute > startMinute
                ? endMinute
                : endMinute === startMinute
                  ? startMinute + 60
                  : endMinute + 24 * 60,
            title: lesson.courseName || "Lezione",
            subtitle: lesson.studentNames.join(", ") || lesson.roomName || undefined,
            color: {
              bg: color.bg,
              border: color.border,
              text: color.text,
            },
            canDrag: canReschedule && !lesson.hasAttendance,
          };
        }),
    [canReschedule, lessons],
  );

  async function handleCancelBooking(bookingId: string) {
    setBusyId(bookingId);
    setMessage(null);
    setError(null);
    try {
      const result = await cancelBooking(supabase, bookingId);
      if (!result.success) {
        setError(result.errorMessage ?? "Impossibile cancellare.");
        return;
      }
      setMessage("Prenotazione cancellata.");
      const apiBaseUrl = process.env.EXPO_PUBLIC_WEB_URL?.trim();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (apiBaseUrl && session?.access_token) {
        void requestBookingConfirmationEmail(bookingId, {
          apiBaseUrl,
          accessToken: session.access_token,
          template: "cancelled",
        });
      }
      setSelectedBooking(null);
      await load("refresh");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossibile cancellare la prenotazione.",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleMoveBooking(
    event: TimeGridEvent,
    next: { date: string; startMinute: number },
  ) {
    const bookingId = event.id.replace(/^booking:/, "");
    const booking = bookings.find((row) => row.id === bookingId);
    if (!booking || !manageSala) return;

    const duration = Math.max(
      15,
      Math.round(
        (new Date(booking.end_at).getTime() -
          new Date(booking.start_at).getTime()) /
          60_000,
      ),
    );
    const startLocal = `${next.date}T${minutesToTimeLabel(next.startMinute)}`;
    const endLocal = `${next.date}T${minutesToTimeLabel(next.startMinute + duration)}`;

    setBusyId(bookingId);
    setError(null);
    setMessage(null);
    try {
      const result = await adminUpdateBooking(supabase, bookingId, {
        roomId: booking.room_id,
        startAt: romeLocalInputToUtcIso(startLocal),
        endAt: romeLocalInputToUtcIso(endLocal),
      });
      if (!result.success) {
        setError(result.errorMessage ?? "Spostamento non riuscito.");
        return;
      }
      setMessage("Prenotazione spostata.");
      await load("refresh");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Spostamento non riuscito.",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function commitMoveLesson(
    lesson: CalendarLesson,
    startLocal: string,
    scope: "this" | "future",
    notify: { teacher: boolean; family: boolean },
  ) {
    if (!member?.id) return;
    setBusyId(lesson.id);
    setError(null);
    setMessage(null);
    try {
      const result = await moveLesson(supabase, lesson.id, {
        startsAt: romeLocalInputToUtcIso(startLocal),
        roomId: lesson.roomId,
        scope,
        notifyTeacher: notify.teacher,
        notifyFamily: notify.family,
        actor: {
          memberId: member.id,
          isStaff,
          canReschedule,
        },
      });
      if (!result.success) {
        setError(result.errorMessage ?? "Spostamento non riuscito.");
        return;
      }
      setMessage(
        scope === "future"
          ? "Lezione e successive spostate."
          : "Lezione spostata.",
      );
      setPendingLessonMove(null);
      await load("refresh");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Spostamento non riuscito.",
      );
    } finally {
      setBusyId(null);
    }
  }

  function handleMoveLesson(
    event: TimeGridEvent,
    next: { date: string; startMinute: number },
  ) {
    if (!member?.id) return;
    const lessonId = event.id.replace(/^lesson:/, "");
    const lesson = lessons.find((row) => row.id === lessonId);
    if (!lesson) return;

    const startLocal = `${next.date}T${minutesToTimeLabel(next.startMinute)}`;
    setPendingLessonMove({
      lesson,
      startLocal,
      notifyTeacher: true,
      notifyFamily: true,
    });
  }

  async function handleCancelLesson(lessonId: string) {
    if (!member?.id) return;
    setBusyId(lessonId);
    setError(null);
    setMessage(null);
    try {
      const result = await cancelLessonAsSchool(supabase, lessonId, {
        memberId: member.id,
        isStaff,
      });
      if (!result.success) {
        setError(result.errorMessage ?? "Impossibile cancellare la lezione.");
        return;
      }
      setMessage("Lezione cancellata.");
      setSelectedLesson(null);
      await load("refresh");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossibile cancellare la lezione.",
      );
    } finally {
      setBusyId(null);
    }
  }

  function formatNextLessonWhen(startsAt: string): string {
    const date = new Date(startsAt);
    const weekday = new Intl.DateTimeFormat("it-IT", {
      weekday: "short",
      timeZone: "Europe/Rome",
    }).format(date);
    const time = new Intl.DateTimeFormat("it-IT", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Europe/Rome",
    }).format(date);
    return `${weekday} ${time}`;
  }

  async function handlePayBooking(booking: BookingWithRoom) {
    if (!bookingAwaitingCardPayment(booking)) {
      router.push("/mie-prenotazioni");
      return;
    }

    const apiBaseUrl = process.env.EXPO_PUBLIC_WEB_URL?.trim();
    if (!apiBaseUrl) {
      setError("EXPO_PUBLIC_WEB_URL non configurato per il pagamento.");
      return;
    }

    setPayingId(booking.id);
    setMessage(null);
    setError(null);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const result = await requestRoomBookingPaymentUrl(booking.id, {
        apiBaseUrl,
        accessToken: session?.access_token,
      });

      if (!result.success || !result.url) {
        setError(result.message ?? "Impossibile avviare il pagamento.");
        return;
      }

      await Linking.openURL(result.url);
      setMessage("Pagamento aperto nel browser. Torna qui dopo aver completato.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossibile avviare il pagamento.",
      );
    } finally {
      setPayingId(null);
    }
  }

  function formatNextBookingWhen(startAt: string, endAt: string): string {
    const start = new Date(startAt);
    const day = new Intl.DateTimeFormat("it-IT", {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone: "Europe/Rome",
    }).format(start);
    const startTime = new Intl.DateTimeFormat("it-IT", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Europe/Rome",
    }).format(start);
    const endTime = new Intl.DateTimeFormat("it-IT", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Europe/Rome",
    }).format(new Date(endAt));
    return `${day} · ${startTime}–${endTime}`;
  }

  return (
    <>
    <AssociateGradientBg>
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void load("refresh")}
          tintColor="#1e3a5f"
        />
      }
    >
      {loading ? (
        <ActivityIndicator style={styles.loader} color="#1e3a5f" />
      ) : null}
      {error ? (
        <View style={styles.alertError}>
          <Text style={styles.alertErrorText}>{error}</Text>
        </View>
      ) : null}
      {message ? (
        <View style={styles.alertOk}>
          <Text style={styles.alertOkText}>{message}</Text>
        </View>
      ) : null}

      {isSimpleAssociate ? (
        <View style={styles.homeSection}>
          <Text style={styles.homeGreeting}>
            Ciao, {member?.firstName ?? "associato"}
          </Text>
          <Text style={styles.homeSubtitle}>
            Benvenuto nella tua area personale
          </Text>

          {needsQuotaAttention && quotaAttentionWebPath ? (
            <Pressable
              style={styles.quotaBanner}
              onPress={() =>
                openAuthenticatedWeb(quotaAttentionWebPath, {
                  title: "Quota associativa",
                })
              }
            >
              <Text style={styles.quotaBannerText}>
                {quotaAttentionKind === "wards"
                  ? `Ciao${member?.firstName ? ` ${member.firstName}` : ""}, ci sono quote associative ${quotaFiscalYear} da versare per i tutorati. È urgente.`
                  : quotaAttentionKind === "both"
                    ? `Ciao${member?.firstName ? ` ${member.firstName}` : ""}, devi versare quote associative ${quotaFiscalYear} (tua e tutorati).`
                    : `Ciao${member?.firstName ? ` ${member.firstName}` : ""}, per proseguire devi versare la quota associativa ${quotaFiscalYear}.`}
              </Text>
              <Text style={styles.quotaBannerCta}>Vai a versare →</Text>
            </Pressable>
          ) : null}

          {isAllievo ? (
            <View style={styles.homeBlock}>
              <Text style={styles.sectionEyebrow}>LEZIONI</Text>
              <View style={styles.heroCard}>
                <Text style={styles.heroEyebrow}>PROSSIMA LEZIONE</Text>
                {nextLesson?.startsAt ? (
                  <>
                    <Text style={styles.heroTitle}>{nextLesson.subjectName}</Text>
                    <Text style={styles.heroMeta}>
                      {formatNextLessonWhen(nextLesson.startsAt)} · Docente{" "}
                      {`${nextLesson.titularFirstName} ${nextLesson.titularLastName}`.trim()}
                    </Text>
                    {nextLessonPackLabel ? (
                      <Text style={styles.heroPackMeta}>{nextLessonPackLabel}</Text>
                    ) : null}
                  </>
                ) : (
                  <>
                    <Text style={styles.heroTitle}>
                      Nessuna lezione in programma
                    </Text>
                    <Text style={styles.heroMeta}>
                      Quando la segreteria fissa un corso, lo vedrai qui.
                    </Text>
                  </>
                )}
              </View>
            </View>
          ) : null}

          {nextBooking ? (
            <View style={styles.homeBlock}>
              <Text style={styles.sectionEyebrow}>SALA PROVE</Text>
              {bookingAwaitingCardPayment(nextBooking) ? (
                <UnpaidBookingPulse
                  disabled={payingId === nextBooking.id}
                  onPress={() => void handlePayBooking(nextBooking)}
                >
                  <Text style={[styles.heroEyebrow, { color: "#c2410c" }]}>
                    PAGAMENTO DA COMPLETARE
                  </Text>
                  <Text style={styles.heroTitle}>
                    {nextBooking.room?.name ?? "Sala"}
                  </Text>
                  <Text style={styles.heroMeta}>
                    {formatNextBookingWhen(
                      nextBooking.start_at,
                      nextBooking.end_at,
                    )}
                  </Text>
                  <Text style={styles.heroPayHint}>
                    {payingId === nextBooking.id
                      ? "Apertura pagamento…"
                      : "Tocca per pagare"}
                  </Text>
                </UnpaidBookingPulse>
              ) : (
                <Pressable
                  style={styles.heroCard}
                  onPress={() => router.push("/mie-prenotazioni")}
                >
                  <Text style={[styles.heroEyebrow, { color: "#38764B" }]}>
                    PROSSIMA PRENOTAZIONE
                  </Text>
                  <Text style={styles.heroTitle}>
                    {nextBooking.room?.name ?? "Sala"}
                  </Text>
                  <Text style={styles.heroMeta}>
                    {formatNextBookingWhen(
                      nextBooking.start_at,
                      nextBooking.end_at,
                    )}
                  </Text>
                </Pressable>
              )}
            </View>
          ) : null}

          <View style={styles.homeBlock}>
            <Text style={styles.sectionEyebrow}>
              {nextBooking ? "AZIONI" : "SALA PROVE"}
            </Text>
            <View style={styles.actionRow}>
              <Pressable
                style={styles.actionCard}
                onPress={() => router.push("/(tabs)/prenotazioni")}
              >
                <Text style={styles.actionEmoji}>📅</Text>
                <Text style={styles.actionTitle}>Prenota sala</Text>
                <Text style={styles.actionHint}>Scegli sala e orario</Text>
              </Pressable>
              <Pressable
                style={styles.actionCard}
                onPress={() =>
                  openAuthenticatedWeb("/dashboard/shop", {
                    title: "Crediti sala prove",
                  })
                }
              >
                <Text style={styles.actionEmoji}>🎟️</Text>
                <Text style={styles.actionTitle}>Crediti sala prove</Text>
                <Text style={styles.actionHint}>
                  {creditAvailable > 0
                    ? `${formatCreditsCount(creditAvailable)} · solo sala prove`
                    : "Solo per sala prove e le prove"}
                </Text>
              </Pressable>
            </View>
            <View style={[styles.actionRow, { marginTop: 12 }]}>
              <Pressable
                style={styles.actionCard}
                onPress={() => router.push("/mie-prenotazioni")}
              >
                <Text style={styles.actionEmoji}>🗓️</Text>
                <Text style={styles.actionTitle}>Le mie prenotazioni</Text>
                <Text style={styles.actionHint}>Prossime prove</Text>
              </Pressable>
              <Pressable
                style={styles.actionCard}
                onPress={() => router.push("/impostazioni")}
              >
                <Text style={styles.actionEmoji}>📋</Text>
                <Text style={styles.actionTitle}>La mia scheda</Text>
                <Text style={styles.actionHint}>Profilo, band e crediti</Text>
              </Pressable>
            </View>
          </View>

          <Text style={styles.tagline}>
            La tua passione, il nostro palcoscenico
          </Text>
        </View>
      ) : (
      <>
      <View style={[styles.section, styles.sectionFirst]}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Prenotazioni</Text>
        </View>
        <WeekNav
          label={weekLabel(salaWeekStart, 6)}
          onPrev={() => setSalaWeekStart((d) => addRomeDays(d, -7))}
          onNext={() => setSalaWeekStart((d) => addRomeDays(d, 7))}
        />
        {!loading ? (
          <TimeGridWeek
            weekStart={salaWeekStart}
            today={today}
            dayCount={7}
            events={bookingEvents}
            selectedId={
              selectedBooking ? `booking:${selectedBooking.id}` : null
            }
            onSelect={(event) => {
              const id = event.id.replace(/^booking:/, "");
              setSelectedBooking(bookings.find((b) => b.id === id) ?? null);
              setSelectedLesson(null);
            }}
            onMove={manageSala ? handleMoveBooking : undefined}
            onEmptyPress={({ date, startMinute }) => {
              setSelectedBooking(null);
              router.push({
                pathname: "/(tabs)/prenotazioni",
                params: {
                  date,
                  ora: minutesToTimeLabel(startMinute),
                },
              });
            }}
          />
        ) : null}

        {selectedBooking ? (
          <View style={styles.detailCard}>
            <Text style={styles.detailTitle}>
              {selectedBooking.room?.name ?? "Sala"}
            </Text>
            <Text style={styles.detailMuted}>
              {bookingStatusLabel(selectedBooking.status)} ·{" "}
              {minutesToTimeLabel(
                getRomeMinutesFromMidnight(selectedBooking.start_at),
              )}
              –
              {minutesToTimeLabel(
                getRomeMinutesFromMidnight(selectedBooking.end_at),
              )}
            </Text>
            <View style={styles.cardActions}>
              <Pressable
                style={styles.secondaryBtn}
                onPress={() => router.push("/mie-prenotazioni")}
              >
                <Text style={styles.secondaryBtnText}>Dettaglio</Text>
              </Pressable>
              <Pressable
                style={styles.dangerBtn}
                disabled={busyId === selectedBooking.id}
                onPress={() => void handleCancelBooking(selectedBooking.id)}
              >
                <Text style={styles.dangerBtnText}>
                  {busyId === selectedBooking.id ? "…" : "Elimina"}
                </Text>
              </Pressable>
              <Pressable
                style={styles.ghostBtn}
                onPress={() => setSelectedBooking(null)}
              >
                <Text style={styles.ghostBtnText}>Chiudi</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        <TimeGridAddBar
          label="+ Aggiungi prenotazione"
          onPress={() => router.push("/(tabs)/prenotazioni")}
        />
      </View>

      {isStaff && !isDocente ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Lezioni</Text>
          <TimeGridAddBar
            label="+ Aggiungi lezione"
            onPress={() => openCreateLesson()}
          />
        </View>
      ) : null}

      {isDocente ? (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Lezioni</Text>
            <Pressable
              onPress={() => router.push("/calendario-lezioni")}
              hitSlop={8}
            >
              <Text style={styles.secondaryBtnText}>Calendario completo</Text>
            </Pressable>
          </View>
          <WeekNav
            label={weekLabel(lezioniWeekStart)}
            onPrev={() => setLezioniWeekStart((d) => addRomeDays(d, -7))}
            onNext={() => setLezioniWeekStart((d) => addRomeDays(d, 7))}
          />
          {!loading ? (
            <TimeGridWeek
              weekStart={lezioniWeekStart}
              today={today}
              events={lessonEvents}
              selectedId={
                selectedLesson ? `lesson:${selectedLesson.id}` : null
              }
              onSelect={(event) => {
                const id = event.id.replace(/^lesson:/, "");
                setSelectedLesson(lessons.find((l) => l.id === id) ?? null);
                setSelectedBooking(null);
              }}
              onMove={canReschedule ? handleMoveLesson : undefined}
              onEmptyPress={({ date, startMinute }) =>
                openCreateLesson({
                  date,
                  ora: minutesToTimeLabel(startMinute),
                })
              }
            />
          ) : null}

          {pendingLessonMove ? (
            <View style={styles.detailCard}>
              <Text style={styles.detailTitle}>
                Sposta {pendingLessonMove.lesson.courseName || "lezione"}
              </Text>
              {pendingLessonMove.lesson.courseStatus === "attivo" ? (
                <Text style={styles.scopeQuestion}>
                  Sposto solo questa o tutte le successive?
                </Text>
              ) : null}
              <View style={styles.flagRow}>
                <Pressable
                  style={styles.flag}
                  disabled={busyId === pendingLessonMove.lesson.id}
                  onPress={() =>
                    setPendingLessonMove((current) =>
                      current
                        ? { ...current, notifyTeacher: !current.notifyTeacher }
                        : current,
                    )
                  }
                >
                  <View
                    style={[
                      styles.flagBox,
                      pendingLessonMove.notifyTeacher && styles.flagBoxOn,
                    ]}
                  >
                    {pendingLessonMove.notifyTeacher ? (
                      <Text style={styles.flagTick}>✓</Text>
                    ) : null}
                  </View>
                  <Text style={styles.flagLabel}>Avvisa il docente</Text>
                </Pressable>
                <Pressable
                  style={styles.flag}
                  disabled={busyId === pendingLessonMove.lesson.id}
                  onPress={() =>
                    setPendingLessonMove((current) =>
                      current
                        ? { ...current, notifyFamily: !current.notifyFamily }
                        : current,
                    )
                  }
                >
                  <View
                    style={[
                      styles.flagBox,
                      pendingLessonMove.notifyFamily && styles.flagBoxOn,
                    ]}
                  >
                    {pendingLessonMove.notifyFamily ? (
                      <Text style={styles.flagTick}>✓</Text>
                    ) : null}
                  </View>
                  <Text style={styles.flagLabel}>Avvisa l{"'"}allievo/tutore</Text>
                </Pressable>
              </View>
              <View style={styles.cardActions}>
                <Pressable
                  style={styles.ghostBtn}
                  disabled={busyId === pendingLessonMove.lesson.id}
                  onPress={() => setPendingLessonMove(null)}
                >
                  <Text style={styles.ghostBtnText}>Annulla</Text>
                </Pressable>
                {pendingLessonMove.lesson.courseStatus === "attivo" ? (
                  <>
                    <Pressable
                      style={styles.secondaryBtn}
                      disabled={busyId === pendingLessonMove.lesson.id}
                      onPress={() =>
                        void commitMoveLesson(
                          pendingLessonMove.lesson,
                          pendingLessonMove.startLocal,
                          "this",
                          {
                            teacher: pendingLessonMove.notifyTeacher,
                            family: pendingLessonMove.notifyFamily,
                          },
                        )
                      }
                    >
                      <Text style={styles.secondaryBtnText}>Solo questa</Text>
                    </Pressable>
                    <Pressable
                      style={styles.primaryBtn}
                      disabled={busyId === pendingLessonMove.lesson.id}
                      onPress={() =>
                        void commitMoveLesson(
                          pendingLessonMove.lesson,
                          pendingLessonMove.startLocal,
                          "future",
                          {
                            teacher: pendingLessonMove.notifyTeacher,
                            family: pendingLessonMove.notifyFamily,
                          },
                        )
                      }
                    >
                      <Text style={styles.primaryBtnText}>
                        Tutte le successive
                      </Text>
                    </Pressable>
                  </>
                ) : (
                  <Pressable
                    style={styles.primaryBtn}
                    disabled={busyId === pendingLessonMove.lesson.id}
                    onPress={() =>
                      void commitMoveLesson(
                        pendingLessonMove.lesson,
                        pendingLessonMove.startLocal,
                        "this",
                        {
                          teacher: pendingLessonMove.notifyTeacher,
                          family: pendingLessonMove.notifyFamily,
                        },
                      )
                    }
                  >
                    <Text style={styles.primaryBtnText}>Conferma</Text>
                  </Pressable>
                )}
              </View>
            </View>
          ) : null}

          {selectedLesson ? (
            <View style={styles.detailCard}>
              <Text style={styles.detailTitle}>
                {selectedLesson.courseName || "Lezione"}
              </Text>
              <Text style={styles.detailMuted}>
                {selectedLesson.studentNames.join(", ") || "—"}
                {selectedLesson.roomName
                  ? ` · ${selectedLesson.roomName}`
                  : ""}
              </Text>
              <View style={styles.cardActions}>
                <Pressable
                  style={styles.secondaryBtn}
                  onPress={() => router.push("/calendario-lezioni")}
                >
                  <Text style={styles.secondaryBtnText}>Modifica</Text>
                </Pressable>
                <Pressable
                  style={styles.dangerBtn}
                  disabled={busyId === selectedLesson.id}
                  onPress={() => void handleCancelLesson(selectedLesson.id)}
                >
                  <Text style={styles.dangerBtnText}>
                    {busyId === selectedLesson.id ? "…" : "Elimina"}
                  </Text>
                </Pressable>
                <Pressable
                  style={styles.ghostBtn}
                  onPress={() => setSelectedLesson(null)}
                >
                  <Text style={styles.ghostBtnText}>Chiudi</Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          <TimeGridAddBar
            label="+ Aggiungi lezione"
            onPress={() => openCreateLesson()}
          />
        </View>
      ) : null}
      </>
      )}
    </ScrollView>
    </AssociateGradientBg>

    {member?.id ? (
      <CreateLessonSheet
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={() => {
          void load("refresh");
        }}
        actorMemberId={member.id}
        roles={roles}
        initialDate={createDate}
        initialOra={createOra}
      />
    ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "transparent" },
  content: { padding: 20, paddingBottom: 48 },
  homeSection: { gap: 20 },
  homeBlock: { gap: 10 },
  sectionEyebrow: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.8,
    color: theme.accent,
  },
  homeGreeting: {
    fontSize: 28,
    fontWeight: "600",
    color: theme.brand,
  },
  homeSubtitle: {
    marginTop: -8,
    fontSize: 14,
    color: "#666",
  },
  heroCard: {
    padding: 18,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.glassBorder,
    backgroundColor: theme.glass,
  },
  heroCardUnpaid: {
    borderWidth: 2,
  },
  heroPayHint: {
    marginTop: 10,
    fontSize: 13,
    fontWeight: "700",
    color: "#9a3412",
  },
  heroEyebrow: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.8,
    color: theme.accent,
  },
  heroTitle: {
    marginTop: 8,
    fontSize: 20,
    fontWeight: "600",
    color: theme.brand,
  },
  heroMeta: {
    marginTop: 6,
    fontSize: 14,
    color: "#666",
    lineHeight: 20,
  },
  heroPackMeta: {
    marginTop: 8,
    fontSize: 13,
    fontWeight: "600",
    color: theme.brand,
  },
  actionRow: {
    flexDirection: "row",
    gap: 12,
  },
  actionCard: {
    flex: 1,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: theme.glassBorder,
    backgroundColor: theme.glass,
  },
  actionCardFull: {
    width: "100%",
  },
  actionEmoji: { fontSize: 22 },
  actionTitle: {
    marginTop: 8,
    fontSize: 15,
    fontWeight: "600",
    color: theme.brand,
  },
  actionHint: {
    marginTop: 4,
    fontSize: 12,
    color: "#666",
  },
  tagline: {
    marginTop: 8,
    textAlign: "center",
    fontSize: 13,
    fontStyle: "italic",
    color: "#888",
  },
  loader: { marginTop: 8 },
  section: { marginTop: 28 },
  sectionFirst: { marginTop: 0 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  sectionTitle: { fontSize: 20, fontWeight: "600", color: "#1e3a5f", marginBottom: 12 },
  weekNav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
    gap: 8,
  },
  weekNavBtn: {
    width: 36,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#d4d4d4",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fff",
  },
  weekNavBtnText: { fontSize: 22, color: "#1e3a5f", lineHeight: 24 },
  weekNavLabel: {
    flex: 1,
    textAlign: "center",
    fontSize: 14,
    fontWeight: "600",
    color: "#1e3a5f",
    textTransform: "capitalize",
  },
  detailCard: {
    marginTop: 12,
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: "#1e3a5f",
  },
  detailTitle: { fontSize: 15, fontWeight: "600", color: "#222" },
  detailMuted: { marginTop: 4, fontSize: 13, color: "#666" },
  cardActions: {
    marginTop: 12,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  secondaryBtn: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#d4d4d4",
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  secondaryBtnText: { color: "#1e3a5f", fontSize: 13, fontWeight: "600" },
  dangerBtn: {
    borderRadius: 8,
    backgroundColor: "#fef2f2",
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  dangerBtnText: { color: "#991b1b", fontSize: 13, fontWeight: "600" },
  ghostBtn: {
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  ghostBtnText: { color: "#666", fontSize: 13, fontWeight: "500" },
  primaryBtn: {
    borderRadius: 8,
    backgroundColor: "#1e3a5f",
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  primaryBtnText: { color: "#fff", fontSize: 13, fontWeight: "600" },
  scopeQuestion: {
    marginTop: 8,
    fontSize: 14,
    fontWeight: "600",
    color: "#1e3a5f",
  },
  flagRow: {
    marginTop: 10,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  flag: { flexDirection: "row", alignItems: "center", gap: 6 },
  flagBox: {
    width: 16,
    height: 16,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: "#1e3a5f",
    alignItems: "center",
    justifyContent: "center",
  },
  flagBoxOn: { backgroundColor: "#1e3a5f" },
  flagTick: { color: "#fff", fontSize: 11, fontWeight: "700" },
  flagLabel: { fontSize: 13, color: "#222" },
  quotaBanner: {
    marginTop: 12,
    padding: 12,
    borderRadius: 10,
    backgroundColor: "#fffbeb",
    borderWidth: 1,
    borderColor: "#fcd34d",
  },
  quotaBannerText: {
    fontSize: 14,
    lineHeight: 20,
    color: "#78350f",
    fontWeight: "500",
  },
  quotaBannerCta: {
    marginTop: 8,
    fontSize: 13,
    color: "#1e3a5f",
    fontWeight: "600",
  },
  alertError: {
    marginTop: 16,
    padding: 12,
    borderRadius: 8,
    backgroundColor: "#fef2f2",
    borderWidth: 1,
    borderColor: "#fecaca",
  },
  alertErrorText: { fontSize: 13, color: "#991b1b" },
  alertOk: {
    marginTop: 16,
    padding: 12,
    borderRadius: 8,
    backgroundColor: "#f0fdf4",
    borderWidth: 1,
    borderColor: "#bbf7d0",
  },
  alertOkText: { fontSize: 13, color: "#166534" },
});
