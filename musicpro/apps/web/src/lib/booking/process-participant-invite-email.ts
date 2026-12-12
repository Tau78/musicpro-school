import { formatEuro } from "@musicpro/database";
import { createClient } from "@supabase/supabase-js";

import { authPublicOrigin } from "@/lib/auth/redirect-url";
import {
  escapeEmailHtml,
  schoolEmailHeroHtml,
  schoolEmailTextFooter,
  wrapSchoolEmail,
} from "@/lib/email/school-email-layout";
import { sendEnrollmentEmail } from "@/lib/iscrizione/email-transport";

const ROME = "Europe/Rome";

export const PARTICIPANT_INVITE_EMAIL_SUBJECT =
  "La tua quota sala — Musica di Insieme";

export type ParticipantInviteEmailResult = {
  success: boolean;
  skipped?: boolean;
  sent?: boolean;
  dev_mode?: boolean;
  message?: string;
  booking_id?: string;
  participant_id?: string;
  recipient?: string;
};

type ParticipantRow = {
  id: string;
  booking_id: string;
  email: string;
  first_name: string;
  last_name: string;
  price_eur: number;
  status: string;
  invite_token: string;
  bookings: {
    id: string;
    booking_kind: string | null;
    status: string;
    start_at: string;
    end_at: string;
    member_id: string;
    rooms: { name: string } | { name: string }[] | null;
    members:
      | { first_name: string; last_name: string }
      | { first_name: string; last_name: string }[]
      | null;
  } | null;
};

function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) {
    throw new Error("Config Supabase server mancante");
  }
  return createClient(url, key);
}

function appUrl(): string {
  return authPublicOrigin(process.env);
}

function firstRel<T>(value: T | T[] | null | undefined): T | null {
  if (value == null) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function formatWhen(startAt: string, endAt: string): string {
  const startFmt = new Intl.DateTimeFormat("it-IT", {
    timeZone: ROME,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  const endFmt = new Intl.DateTimeFormat("it-IT", {
    timeZone: ROME,
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${startFmt.format(new Date(startAt))} – ${endFmt.format(new Date(endAt))}`;
}

async function logBookingEmail(params: {
  bookingId: string;
  recipientEmail: string;
  subject: string;
  status: "sent" | "failed" | "skipped";
  error?: string | null;
}): Promise<void> {
  const client = serviceClient();
  const { error } = await client.from("booking_email_log").insert({
    booking_id: params.bookingId,
    recipient_email: params.recipientEmail,
    subject: params.subject,
    status: params.status,
    error: params.error ?? null,
  });
  if (error) {
    console.error("[participant-invite-email] log insert failed:", error.message);
  }
}

async function hasRecentInviteToRecipient(
  bookingId: string,
  recipientEmail: string,
): Promise<boolean> {
  const client = serviceClient();
  const { data, error } = await client
    .from("booking_email_log")
    .select("id")
    .eq("booking_id", bookingId)
    .eq("recipient_email", recipientEmail.toLowerCase())
    .eq("subject", PARTICIPANT_INVITE_EMAIL_SUBJECT)
    .eq("status", "sent")
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("[participant-invite-email] duplicate check:", error.message);
    return false;
  }
  return Boolean(data);
}

function buildInviteContent(row: ParticipantRow): {
  to: string;
  subject: string;
  html: string;
  text: string;
} {
  const booking = row.bookings;
  if (!booking) {
    throw new Error("Prenotazione non trovata");
  }
  if (booking.booking_kind !== "musica_insieme") {
    throw new Error("Tipo prenotazione non valido per invito partecipante");
  }

  const room = firstRel(booking.rooms);
  const host = firstRel(booking.members);
  const hostName = host
    ? `${host.first_name} ${host.last_name}`.trim()
    : "il docente";
  const participantName =
    `${row.first_name} ${row.last_name}`.trim() || "Partecipante";
  const when = formatWhen(booking.start_at, booking.end_at);
  const payUrl = `${appUrl()}/prenotazioni/partecipa/${encodeURIComponent(row.invite_token)}`;

  const lines = [
    `Ciao ${participantName},`,
    "",
    `${hostName} ha prenotato una sessione Musica di Insieme in ${room?.name ?? "sala MusicPro"}.`,
    `Data e ora: ${when}.`,
    "",
    `La tua quota sala è ${formatEuro(row.price_eur)}.`,
    "Apri il link qui sotto per saldare online in modo sicuro.",
    "",
    payUrl,
    "",
    "Se non ti aspettavi questo messaggio, contatta la segreteria.",
  ];

  const roomName = room?.name ?? "Sala MusicPro";
  const htmlBody = `
    <p style="margin:0 0 12px;">Ciao <strong>${escapeEmailHtml(participantName)}</strong>,</p>
    <p style="margin:0 0 12px;">
      <strong>${escapeEmailHtml(hostName)}</strong> ha prenotato una sessione
      Musica di Insieme.
    </p>
    ${schoolEmailHeroHtml("Musica di Insieme", roomName, when, `Quota ${formatEuro(row.price_eur)}`)}
    <p style="margin:16px 0 0;">Usa il pulsante qui sotto per aprire la pagina personale di pagamento.</p>
  `;

  const html = wrapSchoolEmail({
    appOrigin: appUrl(),
    preheader: `Quota sala · ${roomName}`,
    kicker: "Sala prove",
    title: "La tua quota sala",
    htmlBody,
    ctas: [
      {
        href: payUrl,
        label: "Paga la tua quota",
      },
    ],
    showAppDownload: true,
    lockupLine: "MUSICPRO SCHOOL",
  });

  const text = `${lines.join("\n")}\n\n${schoolEmailTextFooter()}`;

  return {
    to: row.email.trim().toLowerCase(),
    subject: PARTICIPANT_INVITE_EMAIL_SUBJECT,
    html,
    text,
  };
}

async function loadParticipant(participantId: string): Promise<ParticipantRow | null> {
  const client = serviceClient();
  const { data, error } = await client
    .from("booking_participants")
    .select(
      `
      id,
      booking_id,
      email,
      first_name,
      last_name,
      price_eur,
      status,
      invite_token,
      bookings (
        id,
        booking_kind,
        status,
        start_at,
        end_at,
        member_id,
        rooms ( name ),
        members:member_id ( first_name, last_name )
      )
    `,
    )
    .eq("id", participantId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }
  return data as unknown as ParticipantRow;
}

async function loadParticipantsForBooking(
  bookingId: string,
): Promise<ParticipantRow[]> {
  const client = serviceClient();
  const { data, error } = await client
    .from("booking_participants")
    .select(
      `
      id,
      booking_id,
      email,
      first_name,
      last_name,
      price_eur,
      status,
      invite_token,
      bookings (
        id,
        booking_kind,
        status,
        start_at,
        end_at,
        member_id,
        rooms ( name ),
        members:member_id ( first_name, last_name )
      )
    `,
    )
    .eq("booking_id", bookingId)
    .order("created_at", { ascending: true });

  if (error || !data) {
    return [];
  }
  return data as unknown as ParticipantRow[];
}

export async function processParticipantInviteEmail(params: {
  participantId: string;
  force?: boolean;
}): Promise<ParticipantInviteEmailResult> {
  const participantId = params.participantId.trim();
  const force = params.force === true;

  const row = await loadParticipant(participantId);
  if (!row?.bookings) {
    return {
      success: false,
      message: "Invitato non trovato",
      participant_id: participantId,
    };
  }

  if (row.status === "paid" || row.status === "waived") {
    return {
      success: true,
      skipped: true,
      message: "Invitato già saldato",
      booking_id: row.booking_id,
      participant_id: participantId,
    };
  }

  if (row.price_eur <= 0.009) {
    return {
      success: true,
      skipped: true,
      message: "Quota zero — nessuna email",
      booking_id: row.booking_id,
      participant_id: participantId,
    };
  }

  let content: ReturnType<typeof buildInviteContent>;
  try {
    content = buildInviteContent(row);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await logBookingEmail({
      bookingId: row.booking_id,
      recipientEmail: row.email,
      subject: PARTICIPANT_INVITE_EMAIL_SUBJECT,
      status: "failed",
      error: msg,
    });
    return {
      success: false,
      message: msg,
      booking_id: row.booking_id,
      participant_id: participantId,
    };
  }

  if (!force) {
    const already = await hasRecentInviteToRecipient(
      row.booking_id,
      content.to,
    );
    if (already) {
      await logBookingEmail({
        bookingId: row.booking_id,
        recipientEmail: content.to,
        subject: content.subject,
        status: "skipped",
        error: "Invito già inviato (usa force per reinviare)",
      });
      return {
        success: true,
        skipped: true,
        message: "Email già inviata",
        booking_id: row.booking_id,
        participant_id: participantId,
        recipient: content.to,
      };
    }
  }

  const delivery = await sendEnrollmentEmail({
    to: [content.to],
    subject: content.subject,
    text: content.text,
    html: content.html,
    preferGoogleSmtp: true,
    emailLog: { kind: "booking_participant_invite" },
  });

  if (!delivery.sent) {
    const isDevSkip =
      delivery.error?.includes("GOOGLE_SMTP") ||
      delivery.error?.includes("Nessun trasporto email");

    await logBookingEmail({
      bookingId: row.booking_id,
      recipientEmail: content.to,
      subject: content.subject,
      status: isDevSkip ? "skipped" : "failed",
      error: delivery.error ?? "Invio fallito",
    });

    if (isDevSkip) {
      return {
        success: true,
        skipped: true,
        dev_mode: true,
        message: "Trasporto email non configurato (dev)",
        booking_id: row.booking_id,
        participant_id: participantId,
        recipient: content.to,
      };
    }

    return {
      success: false,
      message: delivery.error ?? "Invio fallito",
      booking_id: row.booking_id,
      participant_id: participantId,
    };
  }

  await logBookingEmail({
    bookingId: row.booking_id,
    recipientEmail: content.to,
    subject: content.subject,
    status: "sent",
  });

  return {
    success: true,
    sent: true,
    booking_id: row.booking_id,
    participant_id: participantId,
    recipient: content.to,
  };
}

export type ParticipantInvitesBatchResult = {
  success: boolean;
  sent: number;
  skipped: number;
  failed: number;
  results: ParticipantInviteEmailResult[];
  message?: string;
  booking_id?: string;
};

export async function processParticipantInviteEmailsForBooking(params: {
  bookingId: string;
  force?: boolean;
  participantIds?: string[] | null;
}): Promise<ParticipantInvitesBatchResult> {
  const bookingId = params.bookingId.trim();
  const client = serviceClient();

  const { data: booking, error: bookingError } = await client
    .from("bookings")
    .select("id, booking_kind, status")
    .eq("id", bookingId)
    .maybeSingle();

  if (bookingError || !booking) {
    return {
      success: false,
      sent: 0,
      skipped: 0,
      failed: 0,
      results: [],
      message: "Prenotazione non trovata",
    };
  }

  if (booking.booking_kind !== "musica_insieme") {
    return {
      success: false,
      sent: 0,
      skipped: 0,
      failed: 0,
      results: [],
      message: "Non è una prenotazione Musica di Insieme",
      booking_id: bookingId,
    };
  }

  if (booking.status === "cancelled") {
    return {
      success: false,
      sent: 0,
      skipped: 0,
      failed: 0,
      results: [],
      message: "Prenotazione annullata",
      booking_id: bookingId,
    };
  }

  const all = await loadParticipantsForBooking(bookingId);
  const filterIds = params.participantIds?.map((id) => id.trim()).filter(Boolean);
  const rows =
    filterIds && filterIds.length > 0
      ? all.filter((row) => filterIds.includes(row.id))
      : all;

  if (rows.length === 0) {
    return {
      success: false,
      sent: 0,
      skipped: 0,
      failed: 0,
      results: [],
      message: "Nessun invitato da notificare",
      booking_id: bookingId,
    };
  }

  const results: ParticipantInviteEmailResult[] = [];
  let sent = 0;
  let skipped = 0;
  let failed = 0;

  for (const row of rows) {
    const result = await processParticipantInviteEmail({
      participantId: row.id,
      force: params.force,
    });
    results.push(result);
    if (result.sent) sent += 1;
    else if (result.skipped) skipped += 1;
    else if (!result.success) failed += 1;
  }

  return {
    success: failed === 0,
    sent,
    skipped,
    failed,
    results,
    booking_id: bookingId,
    message:
      failed > 0
        ? `${failed} invio/i falliti su ${rows.length}`
        : `${sent} inviate, ${skipped} saltate`,
  };
}