import {
  emailDomainError,
  normalizeInviteEmail,
  normalizePersonName,
  type Database,
} from "@musicpro/database";
import type { SupabaseClient } from "@supabase/supabase-js";

import { ensureMemberAuthAccess } from "@/lib/admin/staff-auth";
import { authPublicOrigin } from "@/lib/auth/redirect-url";
import {
  SCHOOL_APP_URL,
  schoolEmailBodyFromText,
  schoolEmailTextFooter,
  wrapSchoolEmail,
} from "@/lib/email/school-email-layout";
import { sendEnrollmentEmail } from "@/lib/iscrizione/email-transport";
import { createIscrizioneMagicLink } from "@/lib/iscrizione/enrollment-service";

type Db = SupabaseClient<Database>;

export type CompanionGuestInput = {
  firstName: string;
  lastName: string;
  email: string;
};

export type CompanionInviteResult = {
  firstName: string;
  lastName: string;
  email: string;
  path: "existing_member" | "enrollment" | "quota_ok" | null;
  sent: boolean;
  skipped?: boolean;
  inviteId?: string;
  message: string;
};

export type CompanionQuotaLookup = {
  found: boolean;
  quotaOk: boolean;
  memberId?: string;
};

type MemberMatch = {
  id: string;
  first_name: string;
  last_name: string;
  email: string | null;
};

const ENROLLMENT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const DEDUPE_MS = 24 * 60 * 60 * 1000;

function bookerLabel(first: string, last: string): string {
  return `${first} ${last}`.trim() || "un associato MusicPro";
}

async function findMemberByFullName(
  db: Db,
  firstName: string,
  lastName: string,
): Promise<MemberMatch | null> {
  const first = normalizePersonName(firstName);
  const last = normalizePersonName(lastName);
  if (!first || !last) return null;

  const { data, error } = await db
    .from("members")
    .select("id, first_name, last_name, email")
    .limit(3000);

  if (error) {
    throw new Error(error.message);
  }

  return (
    (data ?? []).find(
      (row) =>
        normalizePersonName(row.first_name) === first &&
        normalizePersonName(row.last_name) === last,
    ) ?? null
  );
}

export async function lookupCompanionQuota(
  db: Db,
  firstName: string,
  lastName: string,
): Promise<CompanionQuotaLookup> {
  const match = await findMemberByFullName(db, firstName, lastName);
  if (!match) return { found: false, quotaOk: false };

  const { data, error } = await db.rpc("member_quota_ok", {
    p_member_id: match.id,
  });
  if (error) {
    throw new Error(error.message);
  }
  return {
    found: true,
    quotaOk: data === true,
    memberId: match.id,
  };
}

async function recentlySent(
  db: Db,
  invitedByMemberId: string,
  email: string,
): Promise<boolean> {
  const since = new Date(Date.now() - DEDUPE_MS).toISOString();
  const { data } = await db
    .from("booking_companion_invites")
    .select("id")
    .eq("invited_by_member_id", invitedByMemberId)
    .eq("email", email)
    .eq("status", "sent")
    .gte("created_at", since)
    .limit(1);
  return (data ?? []).length > 0;
}

async function insertInvite(
  db: Db,
  row: Database["public"]["Tables"]["booking_companion_invites"]["Insert"],
): Promise<string | undefined> {
  const { data, error } = await db
    .from("booking_companion_invites")
    .insert(row)
    .select("id")
    .single();
  if (error) {
    console.error("[companion-invites] insert", error.message);
    return undefined;
  }
  return data.id;
}

async function createEnrollmentDraft(
  db: Db,
  firstName: string,
  lastName: string,
  email: string,
): Promise<string> {
  const { data, error } = await db
    .from("members")
    .insert({
      first_name: firstName.trim(),
      last_name: lastName.trim(),
      email,
      is_enrollment_draft: true,
      member_number: null,
      is_active: true,
      draft_expires_at: new Date(Date.now() + ENROLLMENT_TTL_MS).toISOString(),
    })
    .select("id")
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Impossibile creare la bozza iscrizione.");
  }
  return data.id;
}

async function sendExistingMemberEmail(params: {
  to: string;
  firstName: string;
  bookerName: string;
  loginUrl: string;
}): Promise<{ sent: boolean; error?: string }> {
  const subject = "Quota associativa MusicPro — accedi alla tua area";
  const memberParagraphs = [
    `Ciao ${params.firstName},`,
    "",
    `${params.bookerName} ti ha indicato come persona che entra in sala prove.`,
    "Accedi alla tua area associato per versare la quota (se non è in regola) e controllare che i dati siano aggiornati:",
    params.loginUrl,
    "",
    "Se non ti aspettavi questo messaggio, puoi ignorarlo.",
  ].join("\n");
  const text = memberParagraphs + schoolEmailTextFooter();

  const htmlBodyParagraphs = [
    `Ciao ${params.firstName},`,
    "",
    `${params.bookerName} ti ha indicato come persona che entra in sala prove.`,
    "Accedi alla tua area associato per versare la quota (se non è in regola) e controllare che i dati siano aggiornati.",
    "",
    "Se non ti aspettavi questo messaggio, puoi ignorarlo.",
  ].join("\n");
  const html = wrapSchoolEmail({
    appOrigin: SCHOOL_APP_URL,
    title: "Quota associativa",
    htmlBody: schoolEmailBodyFromText(htmlBodyParagraphs),
    ctas: [{ href: params.loginUrl, label: "Apri area associato" }],
    lockupLine: "SALA PROVE",
  });

  return sendEnrollmentEmail({
    to: [params.to],
    subject,
    text,
    html,
    preferGoogleSmtp: true,
    emailLog: { kind: "booking_companion_invite" },
  });
}

async function sendEnrollmentRequestEmail(params: {
  to: string;
  firstName: string;
  bookerName: string;
  enrollUrl: string;
}): Promise<{ sent: boolean; error?: string }> {
  const subject = "Iscrizione MusicPro — completa i dati";
  const memberParagraphs = [
    `Ciao ${params.firstName},`,
    "",
    `${params.bookerName} ti ha indicato per entrare in sala prove.`,
    "Non risulti ancora in anagrafica: completa l'iscrizione da questo link (modulo precompilato, modificabile):",
    params.enrollUrl,
    "",
    "Il link è valido 7 giorni.",
  ].join("\n");
  const text = memberParagraphs + schoolEmailTextFooter();

  const htmlBodyParagraphs = [
    `Ciao ${params.firstName},`,
    "",
    `${params.bookerName} ti ha indicato per entrare in sala prove.`,
    "Non risulti ancora in anagrafica: completa l'iscrizione da questo link (modulo precompilato, modificabile):",
    "",
    "Il link è valido 7 giorni.",
  ].join("\n");
  const html = wrapSchoolEmail({
    appOrigin: SCHOOL_APP_URL,
    title: "Completa i dati",
    htmlBody: schoolEmailBodyFromText(htmlBodyParagraphs),
    ctas: [{ href: params.enrollUrl, label: "Completa iscrizione" }],
    lockupLine: "SALA PROVE",
  });

  return sendEnrollmentEmail({
    to: [params.to],
    subject,
    text,
    html,
    preferGoogleSmtp: true,
    emailLog: { kind: "booking_companion_invite" },
  });
}

async function magicLinkToAssociateArea(
  db: Db,
  email: string,
): Promise<string> {
  const origin = authPublicOrigin(process.env);
  const next = "/dashboard/impostazioni";
  const { data, error } = await db.auth.admin.generateLink({
    type: "magiclink",
    email,
    options: {
      redirectTo: `${origin}/auth/callback?redirect=${encodeURIComponent(next)}`,
    },
  });
  if (error || !data) {
    throw new Error(error?.message || "Impossibile generare il link di accesso.");
  }

  const hashedToken =
    data.properties?.hashed_token?.trim() ||
    data.properties?.email_otp?.trim() ||
    "";
  if (hashedToken) {
    return `${origin}/auth/confirm?token_hash=${encodeURIComponent(hashedToken)}&type=magiclink&next=${encodeURIComponent(next)}`;
  }
  const action = data.properties?.action_link?.trim();
  if (!action) {
    throw new Error("Link di accesso all'area associato non disponibile.");
  }
  return action;
}

export function parseCompanionGuests(
  raw: CompanionGuestInput[],
): { guests: CompanionGuestInput[]; errors: string[] } {
  const guests: CompanionGuestInput[] = [];
  const errors: string[] = [];

  raw.forEach((row, index) => {
    const firstName = row.firstName.trim();
    const lastName = row.lastName.trim();
    const email = normalizeInviteEmail(row.email);
    const empty = !firstName && !lastName && !email;
    if (empty) return;

    const label = `Riga ${index + 1}`;
    if (!firstName || !lastName) {
      errors.push(`${label}: nome e cognome obbligatori.`);
    }
    const domainError = emailDomainError(row.email);
    if (domainError) {
      errors.push(`${label}: ${domainError}`);
    }
    if (firstName && lastName && !domainError) {
      guests.push({ firstName, lastName, email });
    }
  });

  return { guests, errors };
}

export async function sendCompanionInvites(params: {
  db: Db;
  invitedByMemberId: string;
  bookerFirstName: string;
  bookerLastName: string;
  guests: CompanionGuestInput[];
}): Promise<CompanionInviteResult[]> {
  const bookerName = bookerLabel(params.bookerFirstName, params.bookerLastName);
  const results: CompanionInviteResult[] = [];

  for (const guest of params.guests) {
    try {
      if (await recentlySent(params.db, params.invitedByMemberId, guest.email)) {
        results.push({
          ...guest,
          path: null,
          sent: true,
          message: "Email già inviata di recente.",
        });
        continue;
      }

      const match = await findMemberByFullName(
        params.db,
        guest.firstName,
        guest.lastName,
      );

      if (match) {
        const { data: quotaOk, error: quotaError } = await params.db.rpc(
          "member_quota_ok",
          { p_member_id: match.id },
        );
        if (quotaError) {
          throw new Error(quotaError.message);
        }
        if (quotaOk === true) {
          results.push({
            ...guest,
            path: "quota_ok",
            sent: false,
            skipped: true,
            message: "Ok Quota: già in regola, nessuna email inviata.",
          });
          continue;
        }
        const auth = await ensureMemberAuthAccess(params.db, match.id, {
          email: guest.email,
        });
        if (auth.status === "invalid_email" || auth.status === "no_email") {
          throw new Error("Email non valida per l'accesso associato.");
        }
        const loginUrl = await magicLinkToAssociateArea(params.db, guest.email);
        const mail = await sendExistingMemberEmail({
          to: guest.email,
          firstName: guest.firstName,
          bookerName,
          loginUrl,
        });
        const inviteId = await insertInvite(params.db, {
          invited_by_member_id: params.invitedByMemberId,
          first_name: guest.firstName,
          last_name: guest.lastName,
          email: guest.email,
          path: "existing_member",
          matched_member_id: match.id,
          status: mail.sent ? "sent" : "failed",
          error: mail.sent ? null : mail.error ?? "Invio email fallito",
        });
        results.push({
          ...guest,
          path: "existing_member",
          sent: mail.sent,
          inviteId,
          message: mail.sent
            ? "Inviato link di accesso all'area associato."
            : mail.error ?? "Invio email fallito.",
        });
        continue;
      }

      const draftId = await createEnrollmentDraft(
        params.db,
        guest.firstName,
        guest.lastName,
        guest.email,
      );
      const enrollUrl = await createIscrizioneMagicLink(
        params.db,
        guest.email,
        ENROLLMENT_TTL_MS,
        draftId,
      );
      const mail = await sendEnrollmentRequestEmail({
        to: guest.email,
        firstName: guest.firstName,
        bookerName,
        enrollUrl,
      });
      const inviteId = await insertInvite(params.db, {
        invited_by_member_id: params.invitedByMemberId,
        first_name: guest.firstName,
        last_name: guest.lastName,
        email: guest.email,
        path: "enrollment",
        matched_member_id: draftId,
        status: mail.sent ? "sent" : "failed",
        error: mail.sent ? null : mail.error ?? "Invio email fallito",
      });
      results.push({
        ...guest,
        path: "enrollment",
        sent: mail.sent,
        inviteId,
        message: mail.sent
          ? "Inviata richiesta di iscrizione."
          : mail.error ?? "Invio email fallito.",
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const inviteId = await insertInvite(params.db, {
        invited_by_member_id: params.invitedByMemberId,
        first_name: guest.firstName,
        last_name: guest.lastName,
        email: guest.email,
        path: "enrollment",
        status: "failed",
        error: message,
      });
      results.push({
        ...guest,
        path: null,
        sent: false,
        inviteId,
        message,
      });
    }
  }

  return results;
}

export async function attachDeclaredCompanionMembersToBooking(
  db: Db,
  invitedByMemberId: string,
  bookingId: string,
  memberIds: string[],
  declaration: "all_ok" | "need_quota",
): Promise<void> {
  const { data: booking, error: bookingError } = await db
    .from("bookings")
    .select("member_id")
    .eq("id", bookingId)
    .maybeSingle();

  if (bookingError) {
    throw new Error(bookingError.message);
  }
  if (!booking || booking.member_id !== invitedByMemberId) {
    throw new Error("Prenotazione non trovata.");
  }

  await attachCompanionInvitesToBooking(
    db,
    invitedByMemberId,
    bookingId,
    [],
    declaration,
  );

  const unique = [...new Set(memberIds.filter(Boolean))].filter(
    (id) => id !== invitedByMemberId,
  );
  if (unique.length === 0) {
    throw new Error("Nessun associato dichiarato.");
  }

  const { data: members, error: loadError } = await db
    .from("members")
    .select("id, first_name, last_name, email")
    .in("id", unique);

  if (loadError) {
    throw new Error(loadError.message);
  }

  if ((members ?? []).length !== unique.length) {
    throw new Error("Uno o più associati dichiarati non sono stati trovati.");
  }

  let attached = 0;
  for (const member of members ?? []) {
    const { data: quotaOk, error: quotaError } = await db.rpc(
      "member_quota_ok",
      { p_member_id: member.id },
    );
    if (quotaError) {
      throw new Error(quotaError.message);
    }
    if (quotaOk !== true) {
      throw new Error(
        "Un associato dichiarato non ha la quota in regola.",
      );
    }

    const email = (member.email ?? "").trim().toLowerCase();
    if (!email || emailDomainError(email)) {
      throw new Error(
        "Un associato dichiarato non ha un'email valida in anagrafica.",
      );
    }
    const { error } = await db.from("booking_companion_invites").insert({
      invited_by_member_id: invitedByMemberId,
      booking_id: bookingId,
      first_name: member.first_name,
      last_name: member.last_name,
      email,
      path: "existing_member",
      matched_member_id: member.id,
      status: "sent",
    });
    if (error) {
      throw new Error(error.message);
    }
    attached += 1;
  }

  if (attached === 0) {
    throw new Error(
      "Impossibile registrare gli associati dichiarati per questa prenotazione.",
    );
  }
}

export async function attachCompanionInvitesToBooking(
  db: Db,
  invitedByMemberId: string,
  bookingId: string,
  inviteIds: string[],
  declaration: "all_ok" | "need_quota",
): Promise<void> {
  const { error: declError } = await db
    .from("bookings")
    .update({ companion_declaration: declaration })
    .eq("id", bookingId)
    .eq("member_id", invitedByMemberId);

  if (declError) {
    console.error("[companion-invites] declaration", declError.message);
  }

  const ids = inviteIds.filter(Boolean);
  if (ids.length === 0) return;

  const { error } = await db
    .from("booking_companion_invites")
    .update({ booking_id: bookingId })
    .eq("invited_by_member_id", invitedByMemberId)
    .in("id", ids)
    .is("booking_id", null);

  if (error) {
    console.error("[companion-invites] attach", error.message);
  }
}
