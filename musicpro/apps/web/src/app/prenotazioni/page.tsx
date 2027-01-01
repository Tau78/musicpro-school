"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  type BookingStatus,
  type CreateBookingResult,
  type MyBandSummary,
  type Room,
  type TimeSlot,
  bookingStatusLabel,
  calculateBookingPrice,
  applyMemberBookingDiscount,
  proviDaSoloDiscountTotalEur,
  cancelBooking,
  createBooking,
  confirmCollaboratorBooking,
  creditsForBookingPrice,
  durationOptionsForRoom,
  formatDateItalian,
  formatDurationLabel,
  formatEuro,
  getBookingSettings,
  getCurrentMemberWithRoles,
  getMemberCreditBalance,
  fetchRoomAvailability,
  isSlotInProviSchedule,
  listMyBands,
  listProviSchedule,
  listRooms,
  peekRoomAvailabilityCache,
  requestBookingCreditsPayment,
  requestRoomBookingPaymentUrl,
  subscribeToBookings,
  invalidateRoomAvailabilityCache,
  todayInRome,
  canOpenMusicaInsiemeBooking,
  createMusicaInsiemeBooking,
  type MemberCreditBalance,
  type MusicaInsiemeParticipantInput,
  type ProviScheduleEntry,
  BOOKING_MICROPHONE_DEFAULT,
  type BookingMicrophoneCount,
  type BookingMemoryRoomHint,
} from "@musicpro/database";
import { mapUserFacingError, MemberRole } from "@musicpro/shared";
import { MemberQuotaAlert } from "@/components/associate/member-quota-alert";
import { AuthSignInPanel } from "@/components/auth/auth-sign-in-panel";
import { AssociateHeaderNav } from "@/components/dashboard/associate-header-nav";
import { SiteHeader } from "@/components/layout/site-header";
import { BandAlignmentBanner } from "@/components/prenotazioni/band-alignment-banner";
import { BandSelectStep } from "@/components/prenotazioni/band-select-step";
import { BookingGroupStep } from "@/components/prenotazioni/booking-group-step";
import {
  BookingSessionModeStep,
  type StandardSessionChoice,
} from "@/components/prenotazioni/booking-session-mode-step";
import { SaveBandPromptDialog } from "@/components/prenotazioni/save-band-prompt-dialog";
import { BookingShopCreditsCta } from "@/components/prenotazioni/booking-shop-credits-cta";
import { BookingWhenStep } from "@/components/prenotazioni/booking-when-step";
import { RoomPickerGrid } from "@/components/prenotazioni/room-picker-grid";
import { LastMinuteQuickPicks } from "@/components/prenotazioni/last-minute-quick-picks";
import { BookingMemoryQuickPicks } from "@/components/prenotazioni/booking-memory-quick-picks";
import { BookingMemoryProposalSheet } from "@/components/prenotazioni/booking-memory-proposal-sheet";
import { SmartRoomPicker } from "@/components/prenotazioni/smart-room-picker";
import { BookingPaymentReturnNotice } from "@/components/prenotazioni/booking-payment-return";
import { PrenotazioniWelcomeHero } from "@/components/prenotazioni/welcome-hero";
import {
  BookingCompanionInvite,
  type CompanionDeclaration,
  type PayingGuestRow,
} from "@/components/prenotazioni/booking-companion-invite";
import {
  BookingExtrasFields,
  bookingExtrasBlockedReason,
} from "@/components/prenotazioni/booking-extras-fields";
import {
  getMembershipStatus,
  hasAssociatoOnly,
  type MembershipStatus,
} from "@/lib/membership";
import { createClient } from "@/lib/supabase/client";
import { requestLastMinuteSyncAfterConfirm } from "@/lib/booking/request-lm-sync-after-confirm";
import { requestBookingConfirmationEmail } from "@/lib/booking/send-confirmation-email";
import { requestParticipantInviteEmails } from "@/lib/booking/send-participant-invite-emails";
import { requestBookingCalendarSync } from "@/lib/calendar/sync-booking";
import {
  lastMinuteQuickPickKey,
  lastMinuteSlotPickKey,
  quickPickToTimeSlot,
  type LastMinuteQuickPick,
} from "@/lib/booking/load-last-minute-quick-picks";
import {
  clearLastMinuteQuickPicksCache,
  readLastMinuteQuickPicksCache,
  writeLastMinuteQuickPicksCache,
} from "@/lib/booking/last-minute-quick-picks-cache";
import {
  clearBookingMemoryCache,
  readBookingMemoryCache,
  writeBookingMemoryCache,
} from "@/lib/booking/booking-memory-cache";
import {
  nextDateOnOrAfterWeekday,
  resolveBookingMemoryProposal,
  type BookingMemoryProposal,
} from "@/lib/booking/resolve-booking-memory-proposal";
import {
  filterSlotsByFlex,
  roomAvailabilityHint,
  type BookingFlexMinutes,
} from "@/lib/booking/smart-slot-search";
import {
  isBandAlignmentJanuaryRome,
  isBandBookingMandatoryRome,
} from "@/lib/booking/band-rollout-rome";

type WizardStepKey =
  | "session"
  | "band"
  | "when"
  | "smart_room"
  | "room"
  | "duration"
  | "slot"
  | "group"
  | "confirm";

type BookingWizardMode = "room_first" | "time_first";

function PrenotazioniPageInner() {
  const supabase = useMemo(() => createClient(), []);
  const searchParams = useSearchParams();
  const loadRequestId = useRef(0);
  /** Salti residui per l'effect sulla sala dopo un chip LM (sala ± cambio modalità wizard). */
  const skipRoomSlotResetRef = useRef(0);
  const dopoPagamentoQuota = searchParams.get("dopoPagamento") === "1";
  const musicaInsiemeEntry =
    searchParams.get("musica_insieme") === "1" ||
    searchParams.get("musica_insieme") === "true";

  const [stepIndex, setStepIndex] = useState(0);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [myBands, setMyBands] = useState<MyBandSummary[]>([]);
  const [selectedBandId, setSelectedBandId] = useState("");
  const [selectedRoomId, setSelectedRoomId] = useState<string>("");
  const [durationMinutes, setDurationMinutes] = useState<number>(120);
  const [selectedDate, setSelectedDate] = useState(todayInRome());
  const [selectedSlot, setSelectedSlot] = useState<TimeSlot | null>(null);
  const [slots, setSlots] = useState<TimeSlot[]>([]);
  const [memberId, setMemberId] = useState<string | null>(null);
  const [hasSession, setHasSession] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [payingWithCredits, setPayingWithCredits] = useState(false);
  const [creditBalance, setCreditBalance] = useState<MemberCreditBalance | null>(
    null,
  );
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [proviSchedule, setProviSchedule] = useState<ProviScheduleEntry[]>([]);
  const [proviDaSolo, setProviDaSolo] = useState(false);
  const [bandRequired, setBandRequired] = useState(false);
  const [bookingLocked, setBookingLocked] = useState(false);
  const [bookingLockedMessage, setBookingLockedMessage] = useState("");
  const [collaboratorDiscountPercent, setCollaboratorDiscountPercent] =
    useState(0);
  const [isCollaborator, setIsCollaborator] = useState(false);
  const [companionDeclaration, setCompanionDeclaration] =
    useState<CompanionDeclaration>("all_ok");
  const [companionInviteIds, setCompanionInviteIds] = useState<string[]>([]);
  const [companionQuotaOkCount, setCompanionQuotaOkCount] = useState(0);
  const [quotaStatus, setQuotaStatus] = useState<MembershipStatus | null>(null);
  const [quotaBlocksBooking, setQuotaBlocksBooking] = useState(false);
  const [microphoneCount, setMicrophoneCount] =
    useState<BookingMicrophoneCount>(BOOKING_MICROPHONE_DEFAULT);
  const [bookingNotes, setBookingNotes] = useState("");
  const [micZeroAcknowledged, setMicZeroAcknowledged] = useState(false);
  const [canMusicaInsieme, setCanMusicaInsieme] = useState(false);
  const [musicaInsiemeGuests, setMusicaInsiemeGuests] = useState<
    PayingGuestRow[]
  >([]);
  const [wizardMode, setWizardMode] = useState<BookingWizardMode>("room_first");
  const [preferredTime, setPreferredTime] = useState("18:00");
  const [flexMinutes, setFlexMinutes] = useState<BookingFlexMinutes>(60);
  const [smartRoomLoading, setSmartRoomLoading] = useState(false);
  const [smartSlotsByRoom, setSmartSlotsByRoom] = useState<
    Record<string, TimeSlot[]>
  >({});
  const [lastMinuteOffers, setLastMinuteOffers] = useState<
    LastMinuteQuickPick[]
  >([]);
  const [lastMinuteLoading, setLastMinuteLoading] = useState(false);
  const [lastMinuteError, setLastMinuteError] = useState<string | null>(null);
  const [lastMinutePromoEligible, setLastMinutePromoEligible] =
    useState(true);
  const [lastMinuteOverflowTonight, setLastMinuteOverflowTonight] = useState(0);
  const [lastMinuteOverflowUpcoming, setLastMinuteOverflowUpcoming] =
    useState(0);
  const [lastMinuteCollapsed, setLastMinuteCollapsed] = useState(false);
  const [bookingMemoryRooms, setBookingMemoryRooms] = useState<
    BookingMemoryRoomHint[]
  >([]);
  const [bookingMemoryLoading, setBookingMemoryLoading] = useState(false);
  const [bookingMemoryError, setBookingMemoryError] = useState<string | null>(
    null,
  );
  const [bookingMemoryResolving, setBookingMemoryResolving] = useState(false);
  const [bookingMemorySheetOpen, setBookingMemorySheetOpen] = useState(false);
  const [bookingMemoryProposal, setBookingMemoryProposal] =
    useState<BookingMemoryProposal | null>(null);
  const [standardSessionChoice, setStandardSessionChoice] =
    useState<StandardSessionChoice | null>(null);
  const [groupPath, setGroupPath] = useState<"band" | "associates" | null>(
    null,
  );
  const [companionMemberIds, setCompanionMemberIds] = useState<string[]>([]);
  const [saveBandOpen, setSaveBandOpen] = useState(false);
  const [saveBandLoading, setSaveBandLoading] = useState(false);
  const [saveBandError, setSaveBandError] = useState<string | null>(null);
  const [pendingSaveBand, setPendingSaveBand] = useState<{
    memberIds: string[];
    bookingId: string;
  } | null>(null);

  const selectedRoom = useMemo(
    () => rooms.find((r) => r.id === selectedRoomId) ?? null,
    [rooms, selectedRoomId],
  );

  const durationOptions = useMemo(
    () => (selectedRoom ? durationOptionsForRoom(selectedRoom) : []),
    [selectedRoom],
  );

  const globalDurationOptions = useMemo(() => {
    if (rooms.length === 0) return [120];
    const values = new Set<number>();
    for (const room of rooms) {
      for (const minutes of durationOptionsForRoom(room)) {
        values.add(minutes);
      }
    }
    return [...values].sort((a, b) => a - b);
  }, [rooms]);

  const pricingRoom = useMemo(
    () =>
      selectedRoom ??
      rooms.find((room) => room.id === selectedRoomId) ??
      rooms[0] ??
      null,
    [rooms, selectedRoom, selectedRoomId],
  );

  const smartHints = useMemo(() => {
    const hints: Record<string, string> = {};
    for (const room of rooms) {
      const matching = smartSlotsByRoom[room.id] ?? [];
      hints[room.id] = roomAvailabilityHint(
        matching,
        selectedDate,
        preferredTime,
        flexMinutes,
      );
    }
    return hints;
  }, [flexMinutes, preferredTime, rooms, selectedDate, smartSlotsByRoom]);

  const smartDisabledRoomIds = useMemo(() => {
    const disabled = new Set<string>();
    for (const room of rooms) {
      if ((smartSlotsByRoom[room.id] ?? []).length === 0) {
        disabled.add(room.id);
      }
    }
    return disabled;
  }, [rooms, smartSlotsByRoom]);

  const bookableBands = useMemo(
    () => myBands.filter((band) => band.myStatus === "active" && band.allQuotaOk),
    [myBands],
  );

  /** Flusso band / tipo sessione: solo piano prodotto — non nel wizard standard. */
  const musicaInsiemeMode = musicaInsiemeEntry && canMusicaInsieme;

  const musicaInsiemeNeedsBandStep =
    musicaInsiemeMode && (bandRequired || bookableBands.length > 0);

  const isMusicaInsiemeSession = musicaInsiemeMode;

  const standardBandRollout =
    hasSession && Boolean(memberId) && !musicaInsiemeMode;
  const bandMandatoryFeb =
    standardBandRollout && isBandBookingMandatoryRome();
  const bandAlignmentJan =
    standardBandRollout &&
    isBandAlignmentJanuaryRome() &&
    !bandMandatoryFeb;
  const showBandAlignmentBanner =
    bandAlignmentJan && !loading && Boolean(memberId);

  const previewPrice = useMemo(() => {
    if (isMusicaInsiemeSession) return 0;
    if (!selectedRoom) return null;
    const base =
      selectedSlot?.lastMinute?.finalPriceEur ??
      selectedSlot?.priceEur ??
      calculateBookingPrice(selectedRoom, durationMinutes);
    let total = base;
    if (
      proviDaSolo &&
      selectedRoom.provi_da_solo_enabled &&
      selectedRoom.provi_da_solo_discount_eur > 0
    ) {
      const discount = proviDaSoloDiscountTotalEur(
        selectedRoom.provi_da_solo_discount_eur,
        durationMinutes,
      );
      total = Math.max(0, Math.round((base - discount) * 100) / 100);
    }
    return applyMemberBookingDiscount(total, collaboratorDiscountPercent);
  }, [
    collaboratorDiscountPercent,
    durationMinutes,
    proviDaSolo,
    selectedRoom,
    selectedSlot,
    isMusicaInsiemeSession,
  ]);

  const slotAllowsProviDaSolo = useMemo(() => {
    if (!selectedRoom?.provi_da_solo_enabled || !selectedSlot) return false;
    return isSlotInProviSchedule(
      selectedSlot.startAt,
      selectedSlot.endAt,
      proviSchedule,
    );
  }, [proviSchedule, selectedRoom, selectedSlot]);

  const creditCost = useMemo(
    () => creditsForBookingPrice(previewPrice ?? 0),
    [previewPrice],
  );

  const availableCredits = creditBalance?.available ?? 0;

  const canPayWithCredits =
    creditBalance != null && availableCredits >= creditCost && creditCost > 0;

  const partialCredits =
    creditBalance != null && availableCredits > 0 && availableCredits < creditCost
      ? Math.round(availableCredits * 100) / 100
      : 0;

  const canPayPartialCredits = partialCredits > 0;

  const cardRemainderEur =
    canPayPartialCredits && previewPrice != null
      ? Math.round((previewPrice - partialCredits) * 100) / 100
      : 0;

  const wizardSteps = useMemo(() => {
    const steps: { key: WizardStepKey; label: string }[] = [];
    if (musicaInsiemeNeedsBandStep) {
      steps.push({ key: "band", label: "Band" });
    }
    if (wizardMode === "time_first" && !isMusicaInsiemeSession) {
      steps.push({ key: "when", label: "Quando" });
      steps.push({ key: "smart_room", label: "Sala libera" });
      steps.push({ key: "slot", label: "Orario" });
    } else {
      steps.push({ key: "room", label: "Sala" });
      steps.push({ key: "duration", label: "Durata" });
      steps.push({ key: "slot", label: "Data e orario" });
    }
    if (bandAlignmentJan && !isMusicaInsiemeSession) {
      steps.push({ key: "band", label: "Band" });
    }
    if (bandMandatoryFeb) {
      steps.push({ key: "session", label: "Modalità" });
      if (standardSessionChoice === "group") {
        steps.push({ key: "group", label: "Gruppo" });
      }
    }
    steps.push({ key: "confirm", label: "Conferma" });
    return steps;
  }, [
    bandAlignmentJan,
    bandMandatoryFeb,
    isMusicaInsiemeSession,
    musicaInsiemeNeedsBandStep,
    standardSessionChoice,
    wizardMode,
  ]);

  const currentStepKey = wizardSteps[stepIndex]?.key ?? "room";

  useEffect(() => {
    if (stepIndex >= wizardSteps.length) {
      setStepIndex(Math.max(0, wizardSteps.length - 1));
    }
  }, [stepIndex, wizardSteps.length]);

  const [returnedUnpaidBookingId, setReturnedUnpaidBookingId] = useState<
    string | null
  >(null);

  // Back da Nexi (bfcache / history): sblocca CTA e segnala prenotazione non pagata.
  useEffect(() => {
    async function onPageShow(event: PageTransitionEvent) {
      setSubmitting(false);
      setPayingWithCredits(false);

      let pendingId: string | null = null;
      try {
        pendingId = sessionStorage.getItem("mp_pending_booking_payment");
      } catch {
        /* ignore */
      }
      if (!pendingId?.trim()) return;

      if (!event.persisted && document.visibilityState !== "visible") return;

      try {
        const response = await fetch(
          `/api/prenotazioni/${encodeURIComponent(pendingId)}/payment-status`,
          { cache: "no-store" },
        );
        if (response.ok) {
          const body = (await response.json()) as {
            isPaid?: boolean;
            isConfirmed?: boolean;
          };
          if (body.isPaid && body.isConfirmed) {
            sessionStorage.removeItem("mp_pending_booking_payment");
            try {
              const raw = sessionStorage.getItem("mp_pending_save_band");
              if (raw) {
                sessionStorage.removeItem("mp_pending_save_band");
                const data = JSON.parse(raw) as {
                  memberIds: string[];
                  bookingId: string;
                };
                setPendingSaveBand(data);
                setSaveBandOpen(true);
              }
            } catch {
              /* ignore */
            }
            return;
          }
        }
      } catch {
        /* ignore */
      }

      sessionStorage.removeItem("mp_pending_booking_payment");
      setReturnedUnpaidBookingId(pendingId);
      setError(null);
      setMessage(null);
    }

    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.removeEventListener("pageshow", onPageShow);
    };
  }, []);

  const selectedBand = useMemo(
    () => bookableBands.find((band) => band.id === selectedBandId) ?? null,
    [bookableBands, selectedBandId],
  );

  const bookableSlots = useMemo(
    () => slots.filter((slot) => slot.available),
    [slots],
  );

  const selectedLmPickKey = useMemo(
    () => (selectedSlot ? lastMinuteSlotPickKey(selectedSlot) : null),
    [selectedSlot],
  );

  const loadAvailability = useCallback(async () => {
    if (wizardMode === "time_first") {
      return;
    }

    if (
      !selectedRoomId ||
      currentStepKey === "session" ||
      currentStepKey === "group" ||
      currentStepKey === "band" ||
      currentStepKey === "when" ||
      currentStepKey === "smart_room" ||
      currentStepKey === "room" ||
      currentStepKey === "duration"
    ) {
      return;
    }

    const requestId = ++loadRequestId.current;
    const cached = peekRoomAvailabilityCache(
      selectedRoomId,
      selectedDate,
      durationMinutes,
    );
    if (cached) {
      setSlots(cached.slots);
    }

    try {
      const availability = await fetchRoomAvailability(
        selectedRoomId,
        selectedDate,
        durationMinutes,
      );
      if (requestId !== loadRequestId.current) return;
      setSlots(availability.slots);
    } catch (err) {
      if (requestId !== loadRequestId.current) return;
      if (cached) return;
      setError(
        mapUserFacingError(
          err instanceof Error ? err.message : "",
          "Errore nel caricamento degli slot.",
        ),
      );
    }
  }, [
    currentStepKey,
    durationMinutes,
    selectedDate,
    selectedRoomId,
    supabase,
    wizardMode,
  ]);

  const loadSmartRooms = useCallback(async () => {
    if (rooms.length === 0) return;

    const requestId = ++loadRequestId.current;
    setSmartRoomLoading(true);
    setError(null);

    try {
      const entries = await Promise.all(
        rooms.map(async (room) => {
          try {
            const availability = await fetchRoomAvailability(
              room.id,
              selectedDate,
              durationMinutes,
            );
            const matching = filterSlotsByFlex(
              availability.slots,
              selectedDate,
              preferredTime,
              flexMinutes,
            );
            return [room.id, matching] as const;
          } catch {
            return [room.id, [] as TimeSlot[]] as const;
          }
        }),
      );

      if (requestId !== loadRequestId.current) return;

      const next: Record<string, TimeSlot[]> = {};
      for (const [roomId, matching] of entries) {
        next[roomId] = matching;
      }
      setSmartSlotsByRoom(next);
    } catch (err) {
      if (requestId !== loadRequestId.current) return;
      setError(
        mapUserFacingError(
          err instanceof Error ? err.message : "",
          "Impossibile verificare le sale libere.",
        ),
      );
    } finally {
      if (requestId === loadRequestId.current) {
        setSmartRoomLoading(false);
      }
    }
  }, [durationMinutes, flexMinutes, preferredTime, rooms, selectedDate]);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      setLoading(true);
      setError(null);

      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        const [roomList, member, bands, bookingSettings] = await Promise.all([
          user ? listRooms(supabase) : Promise.resolve([] as Room[]),
          user ? getCurrentMemberWithRoles(supabase) : Promise.resolve(null),
          user
            ? listMyBands(supabase).catch(() => [] as MyBandSummary[])
            : Promise.resolve([] as MyBandSummary[]),
          user
            ? getBookingSettings(supabase)
            : Promise.resolve({
                bandRequired: false,
                locked: false,
                lockedMessage: "",
                collaboratorDiscountPercent: 20,
              } as Awaited<ReturnType<typeof getBookingSettings>>),
        ]);

        if (cancelled) return;

        setHasSession(Boolean(user));
        setRooms(roomList);
        setMyBands(bands);
        setBandRequired(bookingSettings.bandRequired);
        setBookingLocked(bookingSettings.locked);
        setBookingLockedMessage(bookingSettings.lockedMessage);
        const collaborator =
          member?.roles.includes(MemberRole.Collaboratore) ?? false;
        setIsCollaborator(collaborator);
        setCollaboratorDiscountPercent(
          collaborator ? bookingSettings.collaboratorDiscountPercent : 0,
        );
        if (roomList.length > 0) {
          setSelectedRoomId(roomList[0].id);
          setDurationMinutes(roomList[0].default_duration_minutes);
        }
        const bookable = bands.filter(
          (band) => band.myStatus === "active" && band.allQuotaOk,
        );
        if (bookable.length > 0) {
          setSelectedBandId(bookable[0].id);
        }
        setMemberId(member?.id ?? null);

        if (member?.id) {
          const [membership, musicaGate] = await Promise.all([
            getMembershipStatus(supabase, member.id).catch(() => null),
            canOpenMusicaInsiemeBooking(supabase, member),
          ]);
          if (!cancelled) {
            setCanMusicaInsieme(musicaGate);
            setQuotaStatus(membership);
            setQuotaBlocksBooking(
              Boolean(
                membership &&
                  !membership.quotaPaid &&
                  hasAssociatoOnly(member.roles),
              ),
            );
          }
        } else if (!cancelled) {
          setCanMusicaInsieme(false);
          setQuotaStatus(null);
          setQuotaBlocksBooking(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            mapUserFacingError(
              err instanceof Error ? err.message : "",
              "Impossibile caricare le sale prova.",
            ),
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void init();

    return () => {
      cancelled = true;
    };
  }, [musicaInsiemeEntry, supabase]);

  useEffect(() => {
    if (!selectedRoom) return;
    if (skipRoomSlotResetRef.current > 0) {
      skipRoomSlotResetRef.current -= 1;
      return;
    }
    setSelectedSlot(null);
    if (wizardMode === "room_first") {
      setDurationMinutes(selectedRoom.default_duration_minutes);
    }
    setProviDaSolo(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- switchWizardMode azzera lo slot; qui reagiamo solo al cambio sala
  }, [selectedRoomId, selectedRoom]);

  useEffect(() => {
    if (!selectedRoomId) {
      setProviSchedule([]);
      return;
    }

    let cancelled = false;

    void listProviSchedule(supabase, selectedRoomId)
      .then((entries) => {
        if (!cancelled) setProviSchedule(entries);
      })
      .catch(() => {
        if (!cancelled) setProviSchedule([]);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedRoomId, supabase]);

  useEffect(() => {
    if (!slotAllowsProviDaSolo) {
      setProviDaSolo(false);
    }
  }, [slotAllowsProviDaSolo]);

  useEffect(() => {
    void loadAvailability();
  }, [loadAvailability]);

  useEffect(() => {
    if (wizardMode !== "time_first" || currentStepKey !== "smart_room") {
      return;
    }
    void loadSmartRooms();
  }, [currentStepKey, loadSmartRooms, wizardMode]);

  useEffect(() => {
    if (
      !selectedRoomId ||
      currentStepKey === "session" ||
      currentStepKey === "group" ||
      currentStepKey === "band" ||
      currentStepKey === "when" ||
      currentStepKey === "smart_room" ||
      currentStepKey === "room" ||
      currentStepKey === "duration"
    ) {
      return;
    }

    const unsubscribe = subscribeToBookings(supabase, selectedRoomId, () => {
      invalidateRoomAvailabilityCache(selectedRoomId);
      if (wizardMode === "time_first") {
        void loadSmartRooms();
      } else {
        void loadAvailability();
      }
    });

    return unsubscribe;
  }, [
    currentStepKey,
    loadAvailability,
    loadSmartRooms,
    selectedRoomId,
    supabase,
    wizardMode,
  ]);

  useEffect(() => {
    if (
      currentStepKey !== "confirm" ||
      !memberId ||
      isMusicaInsiemeSession
    ) {
      setCreditBalance(null);
      return;
    }

    let cancelled = false;

    void getMemberCreditBalance(supabase, memberId)
      .then((balance) => {
        if (!cancelled) setCreditBalance(balance);
      })
      .catch(() => {
        if (!cancelled) setCreditBalance(null);
      });

    return () => {
      cancelled = true;
    };
  }, [memberId, currentStepKey, isMusicaInsiemeSession, supabase]);

  function collapseLastMinuteOffers() {
    setLastMinuteCollapsed(true);
  }

  function goToStepIndex(next: number) {
    setError(null);
    setMessage(null);
    const clamped = Math.max(0, Math.min(next, wizardSteps.length - 1));
    if (clamped > 0) {
      collapseLastMinuteOffers();
    }
    setStepIndex(clamped);
  }

  function switchWizardMode(mode: BookingWizardMode) {
    if (mode === wizardMode) return;
    setWizardMode(mode);
    setStepIndex(0);
    setSelectedSlot(null);
    setSmartSlotsByRoom({});
    setLastMinuteCollapsed(false);
    setError(null);
    setMessage(null);
  }

  const loadLastMinuteOffers = useCallback(async () => {
    if (!memberId) {
      setLastMinuteOffers([]);
      setLastMinuteError(null);
      setLastMinuteLoading(false);
      return;
    }

    const cached = readLastMinuteQuickPicksCache(memberId);
    const hadVisibleOffers = cached != null;
    if (cached) {
      setLastMinuteOffers(cached.offers);
      setLastMinutePromoEligible(cached.promoPriceEligible);
      setLastMinuteOverflowTonight(cached.overflowTonight);
      setLastMinuteOverflowUpcoming(cached.overflowUpcoming);
      setLastMinuteError(null);
    }

    if (!hadVisibleOffers) {
      setLastMinuteLoading(true);
    }
    setLastMinuteError(null);

    const fetchOffers = async (): Promise<Response> =>
      fetch("/api/prenotazioni/last-minute-offers", {
        cache: "no-store",
        credentials: "same-origin",
      });

    try {
      let response = await fetchOffers();
      if (response.status === 401) {
        await new Promise((resolve) => window.setTimeout(resolve, 400));
        response = await fetchOffers();
      }

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          message?: string;
        } | null;
        if (!hadVisibleOffers) {
          setLastMinuteOffers([]);
        }
        setLastMinuteError(
          body?.message?.trim() ||
            "Non riesco a caricare le offerte last minute.",
        );
        return;
      }

      const body = (await response.json()) as {
        offers?: LastMinuteQuickPick[];
        promoPriceEligible?: boolean;
        overflowTonight?: number;
        overflowUpcoming?: number;
      };
      const offers = body.offers ?? [];
      setLastMinuteOffers(offers);
      setLastMinutePromoEligible(body.promoPriceEligible !== false);
      setLastMinuteOverflowTonight(body.overflowTonight ?? 0);
      setLastMinuteOverflowUpcoming(body.overflowUpcoming ?? 0);
      setLastMinuteError(null);
      writeLastMinuteQuickPicksCache({
        memberId,
        offers,
        promoPriceEligible: body.promoPriceEligible !== false,
        overflowTonight: body.overflowTonight ?? 0,
        overflowUpcoming: body.overflowUpcoming ?? 0,
      });
    } catch {
      if (!hadVisibleOffers) {
        setLastMinuteOffers([]);
      }
      setLastMinuteError("Connessione interrotta. Riprova tra poco.");
    } finally {
      setLastMinuteLoading(false);
    }
  }, [memberId]);

  useEffect(() => {
    if (!memberId || quotaBlocksBooking || bookingLocked) {
      setLastMinuteOffers([]);
      setLastMinuteError(null);
      setLastMinuteLoading(false);
      clearLastMinuteQuickPicksCache();
      return;
    }
    void loadLastMinuteOffers();
  }, [
    bookingLocked,
    loadLastMinuteOffers,
    memberId,
    quotaBlocksBooking,
  ]);

  const loadBookingMemory = useCallback(async () => {
    if (!memberId) {
      setBookingMemoryRooms([]);
      setBookingMemoryError(null);
      setBookingMemoryLoading(false);
      return;
    }

    const cached = readBookingMemoryCache(memberId);
    const hadVisible = cached != null && cached.rooms.length > 0;
    if (cached) {
      setBookingMemoryRooms(cached.rooms);
      setBookingMemoryError(null);
    }
    if (!hadVisible) {
      setBookingMemoryLoading(true);
    }
    setBookingMemoryError(null);

    try {
      let response = await fetch("/api/prenotazioni/booking-memory", {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (response.status === 401) {
        await new Promise((resolve) => window.setTimeout(resolve, 400));
        response = await fetch("/api/prenotazioni/booking-memory", {
          cache: "no-store",
          credentials: "same-origin",
        });
      }

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          message?: string;
        } | null;
        if (!hadVisible) {
          setBookingMemoryRooms([]);
        }
        setBookingMemoryError(
          body?.message?.trim() ||
            "Non riusciamo a caricare le tue abitudini. Puoi prenotare come sempre.",
        );
        return;
      }

      const body = (await response.json()) as {
        rooms?: BookingMemoryRoomHint[];
      };
      const roomsHints = body.rooms ?? [];
      setBookingMemoryRooms(roomsHints);
      setBookingMemoryError(null);
      writeBookingMemoryCache({ memberId, rooms: roomsHints });
    } catch {
      if (!hadVisible) {
        setBookingMemoryRooms([]);
      }
      setBookingMemoryError(
        "Non riusciamo a caricare le tue abitudini. Puoi prenotare come sempre.",
      );
    } finally {
      setBookingMemoryLoading(false);
    }
  }, [memberId]);

  useEffect(() => {
    if (!memberId || quotaBlocksBooking || bookingLocked) {
      setBookingMemoryRooms([]);
      setBookingMemoryError(null);
      setBookingMemoryLoading(false);
      clearBookingMemoryCache();
      return;
    }
    void loadBookingMemory();
  }, [bookingLocked, loadBookingMemory, memberId, quotaBlocksBooking]);

  async function openBookingMemoryProposal(hint: BookingMemoryRoomHint) {
    setBookingMemorySheetOpen(true);
    setBookingMemoryResolving(true);
    setBookingMemoryProposal(null);
    collapseLastMinuteOffers();
    try {
      const proposal = await resolveBookingMemoryProposal(
        hint,
        rooms,
        bookingMemoryRooms,
      );
      setBookingMemoryProposal(proposal);
    } catch {
      setBookingMemoryProposal({
        roomId: hint.roomId,
        date: nextDateOnOrAfterWeekday(
          hint.lastBooking.weekdayRome,
          todayInRome(),
        ),
        durationMinutes: hint.lastBooking.durationMinutes,
        preferredTime: hint.lastBooking.preferredTimeRome,
        slot: null,
        bandId: hint.lastBooking.bandId,
        microphoneCount: hint.lastBooking.microphoneCount,
        proviDaSolo: hint.lastBooking.proviDaSolo,
        slotMatched: false,
        slotHintMessage:
          "Nessun orario simile libero in questa data. Scegli sala, giorno e orario.",
        durationClampedNote: null,
      });
    } finally {
      setBookingMemoryResolving(false);
    }
  }

  async function applyBookingMemoryProposal(proposal: BookingMemoryProposal) {
    setBookingMemorySheetOpen(false);
    skipRoomSlotResetRef.current = wizardMode !== "room_first" ? 2 : 1;
    if (wizardMode !== "room_first") {
      setWizardMode("room_first");
      setSmartSlotsByRoom({});
    }
    setSelectedRoomId(proposal.roomId);
    setSelectedDate(proposal.date);
    setDurationMinutes(proposal.durationMinutes);
    if (proposal.bandId) {
      setSelectedBandId(proposal.bandId);
    }
    if (proposal.microphoneCount != null) {
      setMicrophoneCount(proposal.microphoneCount as BookingMicrophoneCount);
    }
    setProviDaSolo(proposal.proviDaSolo);
    setError(null);
    setMessage(null);

    if (proposal.slot) {
      setSlots([proposal.slot]);
      setSelectedSlot(proposal.slot);
      const confirmIndex = wizardSteps.findIndex((step) => step.key === "confirm");
      goToStepIndex(confirmIndex >= 0 ? confirmIndex : wizardSteps.length - 1);
      return;
    }

    try {
      const availability = await fetchRoomAvailability(
        proposal.roomId,
        proposal.date,
        proposal.durationMinutes,
      );
      setSlots(availability.slots.filter((slot) => slot.available));
      setSelectedSlot(null);
      const slotIndex = wizardSteps.findIndex((step) => step.key === "slot");
      goToStepIndex(slotIndex >= 0 ? slotIndex : 0);
    } catch {
      setError(
        "Non riesco a caricare gli orari. Scegli data e slot nel wizard.",
      );
      goToStepIndex(0);
    }
  }

  function clearLastMinuteQuickPickSelection() {
    setSelectedSlot(null);
    setSlots([]);
    setSelectedRoomId("");
    setSelectedDate(todayInRome());
    setDurationMinutes(120);
    setProviDaSolo(false);
    setError(null);
    setMessage(null);
    setStepIndex(0);
    setLastMinuteCollapsed(false);
  }

  function applyLastMinuteQuickPick(pick: LastMinuteQuickPick) {
    if (selectedLmPickKey === lastMinuteQuickPickKey(pick)) {
      clearLastMinuteQuickPickSelection();
      return;
    }

    const slot = quickPickToTimeSlot(pick);
    skipRoomSlotResetRef.current = wizardMode !== "room_first" ? 2 : 1;
    if (wizardMode !== "room_first") {
      setWizardMode("room_first");
      setSmartSlotsByRoom({});
    }
    setSelectedRoomId(pick.roomId);
    setSelectedDate(pick.date);
    setDurationMinutes(pick.durationMinutes);
    setSlots([slot]);
    setSelectedSlot(slot);
    setProviDaSolo(false);
    setError(null);
    setMessage(null);
    collapseLastMinuteOffers();
    const confirmIndex = wizardSteps.findIndex((step) => step.key === "confirm");
    goToStepIndex(confirmIndex >= 0 ? confirmIndex : wizardSteps.length - 1);
  }

  function handleSmartRoomSelect(roomId: string) {
    const matching = smartSlotsByRoom[roomId] ?? [];
    if (matching.length === 0) return;

    collapseLastMinuteOffers();
    setSelectedRoomId(roomId);
    setSlots(matching);

    if (matching.length === 1) {
      setSelectedSlot(matching[0]!);
      const confirmIndex = wizardSteps.findIndex((step) => step.key === "confirm");
      goToStepIndex(confirmIndex >= 0 ? confirmIndex : wizardSteps.length - 1);
      return;
    }

    setSelectedSlot(null);
    const slotIndex = wizardSteps.findIndex((step) => step.key === "slot");
    goToStepIndex(slotIndex >= 0 ? slotIndex : stepIndex + 1);
  }

  function handleStepTabClick(targetIndex: number) {
    if (targetIndex === stepIndex) return;
    if (targetIndex > stepIndex) return;

    if (wizardSteps[targetIndex]?.key !== "confirm") {
      setSelectedSlot(null);
    }
    goToStepIndex(targetIndex);
  }

  async function attachCompanionsForCurrentWizard(
    bookingId: string,
  ): Promise<string | null> {
    const isProviAtBooking =
      (bandMandatoryFeb && standardSessionChoice === "provi") ||
      (proviDaSolo && slotAllowsProviDaSolo);
    if (isProviAtBooking) return null;

    const useDeclaredMembers =
      bandMandatoryFeb &&
      standardSessionChoice === "group" &&
      groupPath === "associates" &&
      companionMemberIds.length > 0;
    const savedDeclaration: CompanionDeclaration = useDeclaredMembers
      ? "all_ok"
      : companionDeclaration === "need_quota" &&
          (companionInviteIds.length > 0 || companionQuotaOkCount > 0)
        ? "need_quota"
        : "all_ok";

    try {
      const attachRes = await fetch("/api/prenotazioni/companion-invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          bookingId,
          inviteIds: useDeclaredMembers ? [] : companionInviteIds,
          declaredMemberIds: useDeclaredMembers
            ? companionMemberIds
            : undefined,
          declaration: savedDeclaration,
        }),
      });
      const attachPayload = (await attachRes.json()) as {
        success?: boolean;
        message?: string;
      };
      if (!attachRes.ok || attachPayload.success === false) {
        return (
          attachPayload.message ??
          "Non abbiamo registrato chi viene in sala. Correggi e riprova."
        );
      }
    } catch {
      return "Non abbiamo registrato chi viene in sala. Correggi e riprova.";
    }
    return null;
  }

  async function finalizeBooking(
    result: CreateBookingResult,
    paidWithCredits: boolean,
    musicaInsieme = false,
  ): Promise<"redirect" | "done"> {
    const pendingSaveBandPayload =
      !musicaInsieme &&
      result.bookingId &&
      memberId &&
      bandMandatoryFeb &&
      standardSessionChoice === "group" &&
      groupPath === "associates" &&
      !resolveBookingBandId() &&
      companionMemberIds.length >= 1
        ? {
            memberIds: [...new Set(companionMemberIds)],
            bookingId: result.bookingId,
          }
        : null;

    const needsCardPayment =
      !paidWithCredits &&
      result.requiresPayment &&
      result.bookingId &&
      (result.status === "pending" ||
        result.status === "pending_approval" ||
        result.status === "confirmed");

    if (needsCardPayment) {
      const payment = await requestRoomBookingPaymentUrl(result.bookingId!);
      if (payment.success && payment.url) {
        try {
          sessionStorage.setItem(
            "mp_pending_booking_payment",
            result.bookingId!,
          );
          if (pendingSaveBandPayload) {
            sessionStorage.setItem(
              "mp_pending_save_band",
              JSON.stringify(pendingSaveBandPayload),
            );
          }
        } catch {
          /* ignore */
        }
        window.location.href = payment.url;
        return "redirect";
      }
      setError(
        mapUserFacingError(
          payment.message ?? "",
          "Impossibile avviare il pagamento. Riprova o contatta la segreteria.",
        ),
      );
      return "done";
    }

    if (result.requiresPayment && !paidWithCredits) {
      setError("Completa il pagamento per confermare la prenotazione.");
      return "done";
    }

    let successMessage = musicaInsieme
      ? "Sessione Musica di Insieme registrata. Gli invitati riceveranno un'email con il link personale per saldare quota associativa e quota sala."
      : "Prenotazione registrata.";
    if (paidWithCredits) {
      if (result.status === "pending_approval") {
        successMessage =
          "Richiesta inviata: crediti riservati, in attesa di approvazione dalla segreteria.";
      } else if (result.status === "confirmed") {
        successMessage = "Prenotazione confermata e pagata con crediti!";
      } else {
        successMessage = "Prenotazione registrata e pagata con crediti.";
      }
    } else if (result.status === "pending_approval") {
      successMessage =
        "Richiesta inviata: in attesa di approvazione dalla segreteria.";
    } else if (result.status === "confirmed") {
      successMessage = "Prenotazione confermata!";
    }

    if (pendingSaveBandPayload) {
      setPendingSaveBand(pendingSaveBandPayload);
      setSaveBandOpen(true);
    }

    setMessage(successMessage);
    setSelectedSlot(null);
    setCompanionDeclaration("all_ok");
    setCompanionInviteIds([]);
    setCompanionQuotaOkCount(0);
    setCompanionMemberIds([]);
    setMusicaInsiemeGuests([]);
    setStandardSessionChoice(null);
    setGroupPath(null);
    if (bookableBands.length > 0) {
      setSelectedBandId(bookableBands[0].id);
    }
    goToStepIndex(0);
    await loadAvailability();

    if (result.bookingId) {
      await requestBookingCalendarSync(result.bookingId);
      if (musicaInsieme) {
        void requestParticipantInviteEmails(result.bookingId);
      }
      if (
        result.status === "confirmed" ||
        result.status === "pending_approval"
      ) {
        void requestBookingConfirmationEmail(result.bookingId, { template: "confirm" });
      }
      if (result.status === "confirmed") {
        requestLastMinuteSyncAfterConfirm(result.bookingId);
      }
      void loadLastMinuteOffers();
    }

    if (paidWithCredits) {
      window.location.assign("/dashboard");
      return "redirect";
    }

    return "done";
  }

  function resolveBookingBandId(): string | undefined {
    if (
      isMusicaInsiemeSession &&
      musicaInsiemeNeedsBandStep &&
      selectedBandId
    ) {
      return selectedBandId;
    }
    if (!standardBandRollout || !selectedBandId) return undefined;
    if (bandAlignmentJan) return selectedBandId;
    if (
      bandMandatoryFeb &&
      standardSessionChoice === "group" &&
      groupPath === "band"
    ) {
      return selectedBandId;
    }
    return undefined;
  }

  async function submitSaveBandFromCompanions(name: string) {
    setSaveBandLoading(true);
    setSaveBandError(null);
    try {
      const res = await fetch("/api/bands/from-companions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          name,
          memberIds: pendingSaveBand?.memberIds ?? [],
          bookingId: pendingSaveBand?.bookingId,
        }),
      });
      const payload = (await res.json()) as {
        success?: boolean;
        message?: string;
      };
      if (!res.ok || !payload.success) {
        setSaveBandError(payload.message ?? "Impossibile salvare la Band.");
        return;
      }
      const bands = await listMyBands(supabase);
      setMyBands(bands);
      setSaveBandOpen(false);
      setMessage("Band salvata. La troverai al prossimo passo Band.");
    } catch {
      setSaveBandError("Impossibile salvare la Band.");
    } finally {
      setSaveBandLoading(false);
    }
  }

  async function handleConfirm(
    payMode: "card" | "credits_full" | "credits_partial" | "cash" = "card",
  ) {
    if (!memberId || !selectedSlot) {
      setError("Seleziona uno slot disponibile.");
      return;
    }

    if (submitting || payingWithCredits) return;

    if (bandMandatoryFeb && !isMusicaInsiemeSession) {
      if (!standardSessionChoice) {
        setError("Indica se provi da solo o con il gruppo.");
        return;
      }
      if (standardSessionChoice === "provi") {
        if (!slotAllowsProviDaSolo) {
          setError("Questa fascia non consente PROVI da solo: scegli il gruppo.");
          return;
        }
      } else if (groupPath === "band") {
        if (!selectedBandId) {
          setError("Seleziona una Band prenotabile.");
          return;
        }
      } else if (groupPath === "associates") {
        if (1 + companionMemberIds.length < 2) {
          setError(
            "Indica almeno un altro associato con quota in regola (minimo 2 persone).",
          );
          return;
        }
      } else {
        setError("Completa il passo Gruppo.");
        return;
      }
    }

    const isProviBookingEarly =
      (bandMandatoryFeb && standardSessionChoice === "provi" && slotAllowsProviDaSolo) ||
      (proviDaSolo && slotAllowsProviDaSolo);
    const extrasBlocked = bookingExtrasBlockedReason({
      microphoneCount,
      skipMicrophoneZeroNudge: isProviBookingEarly,
      micZeroAcknowledged,
    });
    if (extrasBlocked && !isMusicaInsiemeSession) {
      setError(extrasBlocked);
      return;
    }

    if (payMode === "credits_full" && !canPayWithCredits) {
      setError(
        creditBalance != null
          ? `Saldo crediti insufficiente: servono ${creditCost}, disponibili ${creditBalance.available}.`
          : "Impossibile verificare il saldo crediti.",
      );
      return;
    }

    if (payMode === "credits_partial" && !canPayPartialCredits) {
      setError("Non ci sono crediti da applicare in modo parziale.");
      return;
    }

    if (isMusicaInsiemeSession) {
      const participants: MusicaInsiemeParticipantInput[] =
        musicaInsiemeGuests
          .map((row) => ({
            firstName: row.firstName.trim(),
            lastName: row.lastName.trim(),
            email: row.email.trim(),
          }))
          .filter(
            (row) =>
              row.firstName.length > 0 &&
              row.lastName.length > 0 &&
              row.email.length > 0,
          );
      setSubmitting(true);
      setError(null);
      setMessage(null);
      let outcome: "redirect" | "done" = "done";
      try {
        const result = await createMusicaInsiemeBooking(supabase, {
          roomId: selectedRoomId,
          startAt: selectedSlot.startAt,
          endAt: selectedSlot.endAt,
          bandId:
            musicaInsiemeNeedsBandStep && selectedBandId
              ? selectedBandId
              : undefined,
          participants,
        });
        if (!result.success) {
          setError(
            result.errorMessage ??
              "Impossibile registrare la sessione Musica di Insieme.",
          );
          return;
        }
        outcome = await finalizeBooking(
          {
            success: result.success,
            bookingId: result.bookingId,
            status: result.status ?? "pending_guests",
            totalPriceEur: 0,
            requiresApproval: false,
            requiresPayment: false,
            errorCode: result.errorCode as CreateBookingResult["errorCode"],
            errorMessage: result.errorMessage,
          },
          false,
          true,
        );
      } finally {
        if (outcome !== "redirect") {
          setSubmitting(false);
        }
      }
      return;
    }

    if (payMode === "credits_full" || payMode === "credits_partial") {
      setPayingWithCredits(true);
    } else {
      setSubmitting(true);
    }
    setError(null);
    setMessage(null);

    const isProviBooking = isProviBookingEarly;

    let outcome: "redirect" | "done" = "done";

    try {
      const result: CreateBookingResult = await createBooking(supabase, {
        roomId: selectedRoomId,
        memberId,
        startAt: selectedSlot.startAt,
        endAt: selectedSlot.endAt,
        proviDaSolo: isProviBooking,
        microphoneCount,
        notes: bookingNotes.trim() || null,
        bandId: resolveBookingBandId(),
      });

      if (!result.success) {
        setError(result.errorMessage ?? "Prenotazione non riuscita.");
        return;
      }

      if (result.bookingId) {
        const attachError = await attachCompanionsForCurrentWizard(
          result.bookingId,
        );
        if (attachError) {
          const cancelled = await cancelBooking(supabase, result.bookingId);
          if (!cancelled.success) {
            setError(
              `${attachError} La prenotazione potrebbe essere rimasta attiva: contatta la segreteria.`,
            );
          } else {
            setError(attachError);
          }
          return;
        }
      }

      if (isCollaborator && result.bookingId && payMode === "cash") {
        const confirmed = await confirmCollaboratorBooking(
          supabase,
          result.bookingId,
          "cash",
        );
        if (!confirmed.success) {
          setError(confirmed.errorMessage ?? "Impossibile confermare la prenotazione.");
          return;
        }
        outcome = await finalizeBooking(
          { ...result, ...confirmed, requiresApproval: false, requiresPayment: false },
          false,
        );
        setMessage("Prenotazione confermata. Pagamento in contanti in sede.");
        return;
      }

      if (isCollaborator && result.bookingId && payMode === "card") {
        const confirmed = await confirmCollaboratorBooking(
          supabase,
          result.bookingId,
          "nexi",
        );
        if (!confirmed.success) {
          setError(confirmed.errorMessage ?? "Impossibile confermare la prenotazione.");
          return;
        }
        outcome = await finalizeBooking(
          {
            ...result,
            ...confirmed,
            status: "confirmed",
            requiresApproval: false,
            requiresPayment: true,
          },
          false,
        );
        return;
      }

      if (payMode === "credits_full" && result.bookingId) {
        const creditPayment = await requestBookingCreditsPayment(
          result.bookingId,
          { mode: "full" },
        );

        if (!creditPayment.success) {
          setError(
            mapUserFacingError(
              creditPayment.message ?? "",
              "Prenotazione registrata ma il pagamento con crediti non è riuscito. Puoi riprovare da «Le mie prenotazioni».",
            ),
          );
          return;
        }

        const afterCreditsStatus: BookingStatus =
          creditPayment.status === "pending_approval" ||
          creditPayment.status === "confirmed" ||
          creditPayment.status === "pending"
            ? creditPayment.status
            : creditPayment.action === "hold" || result.status === "pending_approval"
              ? "pending_approval"
              : "confirmed";

        if (isCollaborator) {
          const confirmed = await confirmCollaboratorBooking(
            supabase,
            result.bookingId,
            "credits",
          );
          if (!confirmed.success) {
            setError(
              confirmed.errorMessage ??
                "Crediti addebitati ma la conferma non è riuscita.",
            );
            return;
          }
        }

        outcome = await finalizeBooking(
          {
            ...result,
            status: isCollaborator ? "confirmed" : afterCreditsStatus,
            requiresApproval: isCollaborator ? false : result.requiresApproval,
            requiresPayment: false,
          },
          true,
        );
        return;
      }

      if (payMode === "credits_partial" && result.bookingId) {
        const creditPayment = await requestBookingCreditsPayment(
          result.bookingId,
          { mode: "partial" },
        );

        if (!creditPayment.success) {
          setError(
            mapUserFacingError(
              creditPayment.message ?? "",
              "Prenotazione registrata ma non è stato possibile usare i crediti. Puoi pagare tutto con carta da «Le mie prenotazioni».",
            ),
          );
          return;
        }

        if (isCollaborator) {
          const confirmed = await confirmCollaboratorBooking(
            supabase,
            result.bookingId,
            "nexi",
          );
          if (!confirmed.success) {
            setError(
              confirmed.errorMessage ??
                "Crediti applicati ma la conferma non è riuscita.",
            );
            return;
          }
        }

        outcome = await finalizeBooking(
          {
            ...result,
            status: isCollaborator ? "confirmed" : result.status,
            requiresApproval: isCollaborator ? false : result.requiresApproval,
            requiresPayment: true,
          },
          false,
        );
        return;
      }

      outcome = await finalizeBooking(result, false);
    } finally {
      if (outcome !== "redirect") {
        setSubmitting(false);
        setPayingWithCredits(false);
      }
    }
  }

  return (
    <main className="associate-gradient-page min-h-screen">
      <SiteHeader
        eyebrow="Sale prova"
        title="Prenota una sala"
        navLinks={
          hasSession
            ? [
                {
                  href: "/prenotazioni/mie",
                  label: "Le mie prenotazioni",
                },
              ]
            : []
        }
        actions={hasSession ? <AssociateHeaderNav /> : null}
      />

      {!loading && !hasSession ? (
        <div className="mx-auto max-w-5xl px-6 py-10 lg:py-14">
          <div className="grid items-start gap-10 lg:grid-cols-2 lg:gap-14">
            <PrenotazioniWelcomeHero />
            <Suspense
              fallback={
                <div className="rounded-2xl border border-neutral-200 bg-white p-8 text-sm text-neutral-500">
                  Caricamento accesso…
                </div>
              }
            >
              <AuthSignInPanel
                defaultRedirect="/prenotazioni"
                title="Accedi per prenotare"
                subtitle="Password, link email o recupero password. Se la quota dell'anno non è in regola, dopo l'accesso potrai versarla subito e prenotare."
              />
            </Suspense>
          </div>
        </div>
      ) : (
      <div className="mx-auto max-w-3xl px-4 py-4 sm:px-6 sm:py-6">
        {hasSession && !memberId && !loading && (
          <div className="mb-8 rounded-2xl border border-amber-200 bg-amber-50 p-6">
            <h2 className="text-lg font-semibold text-amber-900">Profilo non collegato</h2>
            <p className="mt-2 text-sm text-amber-800">
              Il tuo accesso è attivo ma non risulta un profilo associato per questa email.
              Contatta la segreteria MusicPro per collegare l&apos;account.
            </p>
          </div>
        )}

        {hasSession && memberId && bookingLocked ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
            <h2 className="text-lg font-semibold text-amber-900">
              Prenotazioni chiuse
            </h2>
            <p className="mt-2 text-sm text-amber-800">
              {bookingLockedMessage ||
                "Le prenotazioni sono temporaneamente chiuse."}
            </p>
          </div>
        ) : null}

        {hasSession &&
        memberId &&
        dopoPagamentoQuota &&
        !loading &&
        !quotaBlocksBooking ? (
          <p className="mb-4 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-900">
            Quota ricevuta. Puoi prenotare la sala.
          </p>
        ) : null}

        {hasSession &&
        memberId &&
        !bookingLocked &&
        quotaBlocksBooking &&
        quotaStatus ? (
          <div className="rounded-2xl border border-amber-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-medium text-[var(--brand)]">
              Quota associativa non saldata
            </h2>
            <p className="mt-2 text-sm text-neutral-600">
              Per prenotare le sale prova serve la quota associativa{" "}
              {quotaStatus.fiscalYear} in regola. Non è un problema di accesso:
              puoi versarla subito qui sotto e poi tornare a prenotare.
            </p>
            {dopoPagamentoQuota ? (
              <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                Pagamento in elaborazione. Se non si aggiorna, ricarica tra qualche
                secondo.
              </p>
            ) : null}
            <div className="mt-4">
              <MemberQuotaAlert {...quotaStatus} returnPath="/prenotazioni" />
            </div>
          </div>
        ) : null}

        {hasSession && memberId && !bookingLocked && !quotaBlocksBooking && (
        <>
        {!isMusicaInsiemeSession ? (
          <BookingMemoryQuickPicks
            rooms={bookingMemoryRooms}
            loading={bookingMemoryLoading}
            error={bookingMemoryError}
            resolving={bookingMemoryResolving}
            onRetry={() => void loadBookingMemory()}
            onSelect={(hint) => void openBookingMemoryProposal(hint)}
          />
        ) : null}
        {!isMusicaInsiemeSession ? (
          <LastMinuteQuickPicks
            offers={lastMinuteOffers}
            selectedPickKey={selectedLmPickKey}
            promoPriceEligible={lastMinutePromoEligible}
            overflowTonight={lastMinuteOverflowTonight}
            overflowUpcoming={lastMinuteOverflowUpcoming}
            loading={lastMinuteLoading}
            error={lastMinuteError}
            collapsed={lastMinuteCollapsed}
            onToggleCollapsed={() =>
              setLastMinuteCollapsed((collapsed) => !collapsed)
            }
            onRetry={() => void loadLastMinuteOffers()}
            onSelect={applyLastMinuteQuickPick}
          />
        ) : null}
        {showBandAlignmentBanner ? <BandAlignmentBanner /> : null}
        {!isMusicaInsiemeSession ? (
          <div
            className="mb-3 mt-3 flex min-w-0 max-w-full flex-nowrap gap-2"
            role="group"
            aria-label="Modalità prenotazione"
          >
            <button
              type="button"
              onClick={() => switchWizardMode("time_first")}
              className={`min-w-0 flex-1 rounded-xl px-2 py-3 text-center text-[11px] font-semibold uppercase leading-snug tracking-wide sm:text-xs ${
                wizardMode === "time_first"
                  ? "bg-[var(--brand)] text-white"
                  : "border border-neutral-200 bg-white text-neutral-700"
              }`}
            >
              Parti dal giorno
            </button>
            <button
              type="button"
              onClick={() => switchWizardMode("room_first")}
              className={`min-w-0 flex-1 rounded-xl px-2 py-3 text-center text-[11px] font-semibold uppercase leading-snug tracking-wide sm:text-xs ${
                wizardMode === "room_first"
                  ? "bg-[var(--brand)] text-white"
                  : "border border-neutral-200 bg-white text-neutral-700"
              }`}
            >
              Parti dalla sala
            </button>
          </div>
        ) : null}
        <ol
          className="flex min-w-0 max-w-full flex-nowrap gap-1 overflow-x-auto text-[10px] sm:text-sm"
          aria-label="Passaggi prenotazione"
        >
          {wizardSteps.map(({ key, label }, index) => {
            const isCurrent = stepIndex === index;
            const isCompleted = stepIndex > index;
            const isClickable = index <= stepIndex;

            const className = isCurrent
              ? "bg-[var(--brand)] text-white"
              : isCompleted
                ? "bg-[var(--brand)]/10 text-[var(--brand)] hover:bg-[var(--brand)]/20"
                : "bg-neutral-100 text-neutral-500";

            return (
              <li key={key} className="min-w-0 flex-1">
                {isClickable ? (
                  <button
                    type="button"
                    onClick={() => handleStepTabClick(index)}
                    aria-current={isCurrent ? "step" : undefined}
                    title={
                      isCurrent
                        ? undefined
                        : `Torna a: ${label}`
                    }
                    className={`block w-full min-w-0 max-w-full truncate rounded-full px-2.5 py-1 text-center font-medium transition sm:px-3 ${className} ${
                      isClickable && !isCurrent ? "cursor-pointer" : ""
                    }`}
                  >
                    {label}
                  </button>
                ) : (
                  <span
                    className={`block w-full min-w-0 max-w-full truncate rounded-full px-2.5 py-1 text-center sm:px-3 ${className}`}
                    aria-disabled="true"
                  >
                    {label}
                  </span>
                )}
              </li>
            );
          })}
        </ol>

        {loading && (
          <p className="mt-6 text-sm text-neutral-500">Caricamento…</p>
        )}

        {returnedUnpaidBookingId ? (
          <div className="mt-6">
            <BookingPaymentReturnNotice
              bookingId={returnedUnpaidBookingId}
              paymentCancelled
            />
          </div>
        ) : null}

        {error && (
          <p className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </p>
        )}

        {message && (
          <p className="mt-6 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
            {message}
            {" "}
            <Link href="/prenotazioni/mie" className="font-medium underline">
              Vai alle tue prenotazioni
            </Link>
          </p>
        )}

        {!loading && memberId && rooms.length === 0 && (
          <div className="mt-6 rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-medium text-[var(--brand)]">
              Nessuna sala disponibile
            </h2>
            <p className="mt-2 text-sm text-neutral-600">
              Non risultano sale prenotabili per il tuo profilo. Controlla di
              avere il ruolo associato attivo oppure scrivi alla segreteria.
            </p>
            <Link
              href="/dashboard"
              className="mt-4 inline-flex rounded-lg bg-[var(--brand)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--brand)]/90"
            >
              Vai alla dashboard
            </Link>
          </div>
        )}

        {currentStepKey === "when" && wizardMode === "time_first" && (
          <div className="mt-3 sm:mt-4">
            <BookingWhenStep
              selectedDate={selectedDate}
              onDateChange={(date) => {
                collapseLastMinuteOffers();
                setSelectedDate(date);
              }}
              preferredTime={preferredTime}
              onPreferredTimeChange={(time) => {
                collapseLastMinuteOffers();
                setPreferredTime(time);
              }}
              flexMinutes={flexMinutes}
              onFlexMinutesChange={(flex) => {
                collapseLastMinuteOffers();
                setFlexMinutes(flex);
              }}
              durationMinutes={durationMinutes}
              durationOptions={globalDurationOptions}
              selectedRoom={pricingRoom}
              onDurationChange={(minutes) => {
                collapseLastMinuteOffers();
                setDurationMinutes(minutes);
              }}
              minDate={todayInRome()}
              onContinue={() => goToStepIndex(stepIndex + 1)}
            />
          </div>
        )}

        {currentStepKey === "smart_room" && wizardMode === "time_first" && (
          <div className="mt-3 space-y-3 sm:mt-4">
            <SmartRoomPicker
              rooms={rooms}
              selectedRoomId={selectedRoomId}
              loading={smartRoomLoading}
              hintByRoomId={smartHints}
              disabledRoomIds={smartDisabledRoomIds}
              onSelectRoom={handleSmartRoomSelect}
            />
            <button
              type="button"
              onClick={() => goToStepIndex(stepIndex - 1)}
              className="text-sm text-neutral-600 underline"
            >
              Modifica giorno o fascia
            </button>
            <BookingShopCreditsCta />
          </div>
        )}

        {currentStepKey === "band" &&
          bandAlignmentJan &&
          !musicaInsiemeMode && (
          <div className="mt-3 sm:mt-4">
            <BandSelectStep
              bands={myBands}
              selectedBandId={selectedBandId}
              onSelectBand={setSelectedBandId}
              onContinue={() => goToStepIndex(stepIndex + 1)}
              onBack={() => goToStepIndex(stepIndex - 1)}
              onSkip={() => {
                setSelectedBandId("");
                goToStepIndex(stepIndex + 1);
              }}
              quotaStatus={quotaStatus}
            />
          </div>
        )}

        {currentStepKey === "session" && bandMandatoryFeb && (
          <BookingSessionModeStep
            slotAllowsProvi={slotAllowsProviDaSolo}
            choice={standardSessionChoice}
            onChoiceChange={(value) => {
              setStandardSessionChoice(value);
              if (value === "provi") {
                setProviDaSolo(true);
                setGroupPath(null);
              } else {
                setProviDaSolo(false);
              }
            }}
            onContinue={() => {
              if (standardSessionChoice === "group") {
                const path =
                  bookableBands.length > 0 ? "band" : "associates";
                setGroupPath(path);
                if (path === "associates") {
                  setCompanionDeclaration("need_quota");
                }
              }
              goToStepIndex(stepIndex + 1);
            }}
            onBack={() => goToStepIndex(stepIndex - 1)}
          />
        )}

        {currentStepKey === "group" &&
          bandMandatoryFeb &&
          standardSessionChoice === "group" &&
          groupPath && (
            <BookingGroupStep
              path={groupPath}
              onPathChange={(path) => {
                setGroupPath(path);
                if (path === "associates") {
                  setSelectedBandId("");
                  setCompanionDeclaration("need_quota");
                }
              }}
              bands={myBands}
              selectedBandId={selectedBandId}
              onSelectBand={setSelectedBandId}
              quotaStatus={quotaStatus}
              companionDeclaration={companionDeclaration}
              onCompanionDeclarationChange={(value) => {
                setCompanionDeclaration(value);
                if (value !== "need_quota") {
                  setCompanionMemberIds([]);
                }
              }}
              companionInviteIds={companionInviteIds}
              onCompanionInviteIds={setCompanionInviteIds}
              onCompanionQuotaOkCount={setCompanionQuotaOkCount}
              onResolvedMemberIds={setCompanionMemberIds}
              onContinue={() => {
                if (groupPath === "associates") {
                  if (1 + companionMemberIds.length < 2) {
                    setError(
                      "Indica almeno un altro associato con quota in regola.",
                    );
                    return;
                  }
                } else if (!selectedBandId) {
                  setError("Seleziona una Band.");
                  return;
                }
                setError(null);
                goToStepIndex(stepIndex + 1);
              }}
              onBack={() => goToStepIndex(stepIndex - 1)}
            />
          )}

        {currentStepKey === "band" && musicaInsiemeMode && (
          <div className="mt-3 space-y-3 sm:mt-4">
            {myBands.length === 0 ? (
              <section className="space-y-6 rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
                <div>
                  <h2 className="text-lg font-medium text-[var(--brand)]">
                    Crea una band
                  </h2>
                  <p className="mt-2 text-sm text-neutral-600">
                    Per una sessione Musica di Insieme con band collegata,
                    creane una dalla dashboard e invita i membri.
                  </p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <Link
                    href="/dashboard/band"
                    className="rounded-lg bg-[var(--brand)] px-5 py-2.5 text-sm font-medium text-white hover:bg-[var(--brand)]/90"
                  >
                    Vai alle band
                  </Link>
                  <button
                    type="button"
                    onClick={() => goToStepIndex(stepIndex - 1)}
                    className="rounded-lg border border-neutral-300 px-5 py-2.5 text-sm"
                  >
                    Indietro
                  </button>
                </div>
              </section>
            ) : (
              <BandSelectStep
                bands={myBands}
                selectedBandId={selectedBandId}
                onSelectBand={setSelectedBandId}
                onContinue={() => goToStepIndex(stepIndex + 1)}
                onBack={() => goToStepIndex(stepIndex - 1)}
                quotaStatus={quotaStatus}
              />
            )}
          </div>
        )}

        {rooms.length > 0 && currentStepKey === "room" && (
          <section className="glass-card mt-3 space-y-3 p-4 sm:mt-4 sm:space-y-4 sm:p-5">
            <RoomPickerGrid
              rooms={rooms}
              selectedRoomId={selectedRoomId}
              onSelectRoom={(roomId) => {
                collapseLastMinuteOffers();
                setSelectedRoomId(roomId);
                const room = rooms.find((r) => r.id === roomId);
                if (room) setDurationMinutes(room.default_duration_minutes);
              }}
            />
            {selectedRoom?.description ? (
              <p className="text-xs text-neutral-500 sm:text-sm">
                {selectedRoom.description}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => goToStepIndex(stepIndex + 1)}
                className="rounded-lg bg-[var(--brand)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--brand)]/90"
              >
                Continua
              </button>
              {stepIndex > 0 ? (
                <button
                  type="button"
                  onClick={() => goToStepIndex(stepIndex - 1)}
                  className="text-sm text-neutral-600 underline"
                >
                  Indietro
                </button>
              ) : null}
            </div>
            <BookingShopCreditsCta />
          </section>
        )}

        {rooms.length > 0 && currentStepKey === "duration" && (
          <section className="glass-card mt-3 space-y-3 p-4 sm:mt-4 sm:space-y-4 sm:p-5">
            <div className="flex flex-wrap gap-1.5 sm:gap-2">
              {durationOptions.map((minutes) => {
                const active = minutes === durationMinutes;
                return (
                  <button
                    key={minutes}
                    type="button"
                    onClick={() => {
                      collapseLastMinuteOffers();
                      setDurationMinutes(minutes);
                    }}
                    className={`rounded-full px-3 py-1.5 text-xs font-medium transition sm:px-4 sm:py-2 sm:text-sm ${
                      active
                        ? "bg-[var(--brand)] text-white"
                        : "border border-neutral-200 bg-white/80 text-neutral-700 hover:border-[var(--brand)]/30"
                    }`}
                  >
                    {formatDurationLabel(minutes)}
                    {selectedRoom
                      ? ` · ${formatEuro(calculateBookingPrice(selectedRoom, minutes))}`
                      : ""}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => goToStepIndex(stepIndex + 1)}
                className="rounded-lg bg-[var(--brand)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--brand)]/90"
              >
                Continua
              </button>
              <button
                type="button"
                onClick={() => goToStepIndex(stepIndex - 1)}
                className="text-sm text-neutral-600 underline"
              >
                Indietro
              </button>
            </div>
          </section>
        )}

        {rooms.length > 0 && currentStepKey === "slot" && (
          <section className="glass-card mt-3 space-y-3 p-4 sm:mt-4 sm:space-y-4 sm:p-5">
            {wizardMode === "time_first" ? (
              <p className="text-sm text-neutral-700">
                <span className="font-medium text-[var(--brand)]">
                  {selectedRoom?.name ?? "Sala"}
                </span>
                {" · "}
                <span className="capitalize">{formatDateItalian(selectedDate)}</span>
                {" · "}
                {formatDurationLabel(durationMinutes)}
              </p>
            ) : (
              <div className="min-w-0 max-w-full space-y-1.5">
                <label htmlFor="date" className="block min-w-0 max-w-full">
                  <span className="mb-1 block text-xs font-medium text-neutral-600">
                    Data
                  </span>
                  <input
                    id="date"
                    type="date"
                    value={selectedDate}
                    min={todayInRome()}
                    onChange={(e) => {
                      collapseLastMinuteOffers();
                      setSelectedDate(e.target.value);
                      setSelectedSlot(null);
                    }}
                    className="block w-full min-w-0 max-w-full rounded-lg border border-neutral-300 bg-white px-2.5 py-2 text-sm touch-manipulation"
                  />
                </label>
                <p className="min-w-0 text-xs capitalize leading-snug text-neutral-500 sm:text-sm">
                  {formatDateItalian(selectedDate)}
                </p>
              </div>
            )}

            <div>
              {bookableSlots.length === 0 ? (
                <p className="rounded-lg border border-dashed border-neutral-300 bg-neutral-50 px-3 py-4 text-center text-xs text-neutral-600 sm:text-sm">
                  {wizardMode === "time_first"
                    ? "Nessuna fascia nella finestra scelta. Torna indietro e amplia la flessibilità o cambia giorno."
                    : "Nessuno slot per questa data e durata. Cambia data, durata o sala."}
                </p>
              ) : (
                <ul className="grid gap-1.5 sm:grid-cols-2 sm:gap-2">
                  {bookableSlots.map((slot) => (
                    <li key={slot.startAt}>
                      <button
                        type="button"
                        onClick={() => {
                          collapseLastMinuteOffers();
                          setSelectedSlot(slot);
                          goToStepIndex(stepIndex + 1);
                        }}
                        className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-left text-sm transition hover:border-[var(--brand)] hover:bg-neutral-50"
                      >
                        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-medium">{slot.label}</span>
                          {slot.lastMinute ? (
                            <span className="inline-flex rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-rose-800">
                              LAST MINUTE!
                            </span>
                          ) : null}
                        </span>
                        <span className="mt-0.5 block text-xs text-neutral-600">
                          {slot.leadTimeCategory === "approval" && !isCollaborator ? (
                            <span className="mt-0.5 inline-flex rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-900">
                              Richiede approvazione
                            </span>
                          ) : slot.lastMinute?.finalPriceEur != null ? (
                            <span className="mt-0.5 block">
                              <span className="text-neutral-400 line-through">
                                {slot.priceEur != null
                                  ? formatEuro(slot.priceEur)
                                  : null}
                              </span>
                              <span className="ml-1 font-semibold text-rose-700">
                                {formatEuro(slot.lastMinute.finalPriceEur)}
                              </span>
                            </span>
                          ) : slot.priceEur != null ? (
                            formatEuro(slot.priceEur)
                          ) : (
                            "Disponibile"
                          )}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <button
              type="button"
              onClick={() => goToStepIndex(stepIndex - 1)}
              className="text-sm text-neutral-600 underline"
            >
              Indietro
            </button>
          </section>
        )}

        {currentStepKey === "confirm" && selectedSlot && selectedRoom && (
          <section className="mt-3 space-y-4 sm:mt-4">
            <div className="rounded-xl border border-neutral-200 bg-white p-4 sm:p-5">
              <h2 className="text-base font-medium text-[var(--brand)] sm:text-lg">
                Riepilogo
              </h2>
              <dl className="mt-3 space-y-1.5 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-neutral-500">Sala</dt>
                  <dd className="font-medium">{selectedRoom.name}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-neutral-500">Quando</dt>
                  <dd className="text-right font-medium">
                    {formatDateItalian(selectedDate)}
                    <br />
                    {selectedSlot.label}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-neutral-500">Durata</dt>
                  <dd className="font-medium">
                    {formatDurationLabel(durationMinutes)}
                  </dd>
                </div>
                {selectedBand &&
                  (isMusicaInsiemeSession || resolveBookingBandId()) && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-neutral-500">Band</dt>
                    <dd className="font-medium">{selectedBand.name}</dd>
                  </div>
                )}
                {isMusicaInsiemeSession && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-neutral-500">Musica di Insieme</dt>
                    <dd className="font-medium">Docente host</dd>
                  </div>
                )}
                {proviDaSolo && slotAllowsProviDaSolo && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-neutral-500">PROVI DA SOLO</dt>
                    <dd className="font-medium">Sì</dd>
                  </div>
                )}
                <div className="flex justify-between gap-4 border-t border-neutral-100 pt-2">
                  <dt className="text-neutral-500">Totale</dt>
                  <dd className="text-lg font-semibold text-[var(--brand)]">
                    {isMusicaInsiemeSession
                      ? "€ 0,00 (host)"
                      : previewPrice != null
                        ? formatEuro(previewPrice)
                        : "—"}
                  </dd>
                </div>
                {isMusicaInsiemeSession ? (
                  <p className="text-xs text-neutral-600 sm:text-sm">
                    Il docente non paga la sala; ogni invitato riceverà il link
                    per la propria quota.
                  </p>
                ) : null}
                {collaboratorDiscountPercent > 0 ? (
                  <p className="text-sm text-neutral-600">
                    Sconto collaboratore −{collaboratorDiscountPercent}%
                  </p>
                ) : null}
                {slotAllowsProviDaSolo &&
                  !isMusicaInsiemeSession &&
                  !bandMandatoryFeb && (
                  <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-3">
                    <label className="flex cursor-pointer items-start gap-3 text-sm">
                      <input
                        type="checkbox"
                        checked={proviDaSolo}
                        onChange={(e) => setProviDaSolo(e.target.checked)}
                        className="mt-0.5 rounded border-neutral-300"
                      />
                      <span>
                        <span className="font-medium text-neutral-900">
                          Provo da solo
                        </span>
                        {selectedRoom.provi_da_solo_discount_eur > 0 && (
                          <span className="mt-0.5 block text-neutral-600">
                            Sconto {formatEuro(selectedRoom.provi_da_solo_discount_eur)}
                            /ora
                          </span>
                        )}
                      </span>
                    </label>
                  </div>
                )}
                {creditBalance != null && !isMusicaInsiemeSession && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-neutral-500">Crediti</dt>
                    <dd className="text-right text-sm">
                      <span className="font-medium">
                        {creditBalance.available} disponibili
                      </span>
                      <span className="mt-0.5 block text-neutral-500">
                        Costo: {creditCost}{" "}
                        {creditCost === 1 ? "credito" : "crediti"} (
                        {formatDurationLabel(durationMinutes)})
                      </span>
                      {canPayPartialCredits ? (
                        <span className="mt-0.5 block text-neutral-600">
                          Con i tuoi crediti: −{formatEuro(partialCredits)}, resta{" "}
                          {formatEuro(cardRemainderEur)} con carta
                        </span>
                      ) : null}
                    </dd>
                  </div>
                )}
              </dl>
              {!isMusicaInsiemeSession ? (
                <BookingExtrasFields
                  microphoneCount={microphoneCount}
                  onMicrophoneCountChange={(value) => {
                    setMicrophoneCount(value);
                    setMicZeroAcknowledged(false);
                  }}
                  notes={bookingNotes}
                  onNotesChange={setBookingNotes}
                  skipMicrophoneZeroNudge={proviDaSolo && slotAllowsProviDaSolo}
                  micZeroAcknowledged={micZeroAcknowledged}
                  onMicZeroAcknowledge={() => setMicZeroAcknowledged(true)}
                />
              ) : null}
              <BookingCompanionInvite
                hidden={
                  isMusicaInsiemeSession
                    ? false
                    : bandMandatoryFeb
                      ? true
                      : proviDaSolo && slotAllowsProviDaSolo
                }
                declaration={companionDeclaration}
                onDeclarationChange={setCompanionDeclaration}
                inviteIds={companionInviteIds}
                onInviteIds={setCompanionInviteIds}
                onQuotaOkCount={setCompanionQuotaOkCount}
                requirePayingGuestList={isMusicaInsiemeSession}
                onPayingGuestsChange={
                  isMusicaInsiemeSession ? setMusicaInsiemeGuests : undefined
                }
              />
              {selectedSlot.leadTimeCategory === "approval" && !isCollaborator && (
                <p className="mt-4 text-sm text-amber-800">
                  Questa fascia richiede approvazione admin (6–12 ore prima
                  dell&apos;inizio).
                </p>
              )}
            </div>

            <div className="flex flex-wrap gap-3">
              {isMusicaInsiemeSession ? (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleConfirm("card")}
                  className="rounded-lg bg-[var(--brand)] px-5 py-2.5 text-sm font-medium text-white hover:bg-[var(--brand)]/90 disabled:opacity-60"
                >
                  {submitting ? "Registrazione…" : "Conferma sessione"}
                </button>
              ) : (
                <>
                  {isCollaborator ? (
                    <button
                      type="button"
                      disabled={submitting || payingWithCredits}
                      onClick={() => void handleConfirm("cash")}
                      className="rounded-lg bg-[var(--brand)] px-5 py-2.5 text-sm font-medium text-white hover:bg-[var(--brand)]/90 disabled:opacity-60"
                    >
                      {submitting ? "Conferma…" : "Contanti in sede"}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    disabled={submitting || payingWithCredits}
                    onClick={() => void handleConfirm("card")}
                    className={
                      isCollaborator
                        ? "rounded-lg border border-[var(--brand)] bg-white px-5 py-2.5 text-sm font-medium text-[var(--brand)] hover:bg-[var(--brand)]/5 disabled:opacity-60"
                        : "rounded-lg bg-[var(--brand)] px-5 py-2.5 text-sm font-medium text-white hover:bg-[var(--brand)]/90 disabled:opacity-60"
                    }
                  >
                    {submitting
                      ? "Reindirizzamento…"
                      : canPayPartialCredits
                        ? `Paga tutto con carta (${formatEuro(previewPrice ?? 0)})`
                        : "Procedi al pagamento"}
                  </button>
                  {canPayPartialCredits && (
                    <button
                      type="button"
                      disabled={submitting || payingWithCredits}
                      onClick={() => void handleConfirm("credits_partial")}
                      className="rounded-lg border border-[var(--brand)] bg-white px-5 py-2.5 text-sm font-medium text-[var(--brand)] hover:bg-[var(--brand)]/5 disabled:opacity-60"
                    >
                      {payingWithCredits
                        ? "Preparazione…"
                        : `Usa ${partialCredits} crediti + carta (${formatEuro(cardRemainderEur)})`}
                    </button>
                  )}
                  {canPayWithCredits && (
                    <button
                      type="button"
                      disabled={submitting || payingWithCredits}
                      onClick={() => void handleConfirm("credits_full")}
                      className="rounded-lg border border-[var(--brand)] bg-white px-5 py-2.5 text-sm font-medium text-[var(--brand)] hover:bg-[var(--brand)]/5 disabled:opacity-60"
                    >
                      {payingWithCredits
                        ? "Pagamento crediti…"
                        : `Paga con crediti (${creditCost})`}
                    </button>
                  )}
                </>
              )}
              <button
                type="button"
                onClick={() => goToStepIndex(stepIndex - 1)}
                className="rounded-lg border border-neutral-300 px-5 py-2.5 text-sm"
              >
                Indietro
              </button>
            </div>
          </section>
        )}
        </>
        )}
      </div>
      )}
      <SaveBandPromptDialog
        open={saveBandOpen}
        loading={saveBandLoading}
        error={saveBandError}
        onDismiss={() => setSaveBandOpen(false)}
        onSubmit={(name) => void submitSaveBandFromCompanions(name)}
      />
      <BookingMemoryProposalSheet
        open={bookingMemorySheetOpen}
        loading={bookingMemoryResolving}
        proposal={bookingMemoryProposal}
        rooms={rooms}
        bands={bookableBands}
        bandRequired={bandRequired}
        onClose={() => setBookingMemorySheetOpen(false)}
        onConfirm={(draft) => void applyBookingMemoryProposal(draft)}
      />
    </main>
  );
}

export default function PrenotazioniPage() {
  return (
    <Suspense
      fallback={
        <main className="associate-gradient-page min-h-screen">
          <div className="mx-auto max-w-3xl px-4 py-10 text-sm text-neutral-500">
            Caricamento…
          </div>
        </main>
      }
    >
      <PrenotazioniPageInner />
    </Suspense>
  );
}
