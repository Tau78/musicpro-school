import { createHmac, timingSafeEqual } from "crypto";

import { authPublicOrigin } from "@/lib/auth/redirect-url";

const STATE_TTL_MS = 10 * 60 * 1000;

export function teacherGcalOAuthRedirectUri(): string {
  return `${authPublicOrigin()}/api/lezioni/teacher-google-calendar/callback`;
}

export function readTeacherGcalOAuthEnv(): {
  clientId: string;
  clientSecret: string;
} | null {
  const clientId =
    process.env.GOOGLE_CALENDAR_TEACHER_CLIENT_ID?.trim() ||
    process.env.GOOGLE_OAUTH_CLIENT_ID?.trim() ||
    "";
  const clientSecret =
    process.env.GOOGLE_CALENDAR_TEACHER_CLIENT_SECRET?.trim() ||
    process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim() ||
    "";
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

export function isTeacherGcalOAuthConfigured(): boolean {
  return readTeacherGcalOAuthEnv() !== null;
}

function oauthStateSecret(): string {
  const secret =
    process.env.CRON_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!secret) {
    throw new Error("Manca segreto per OAuth state (CRON_SECRET).");
  }
  return secret;
}

export function signTeacherGcalState(memberId: string): string {
  const exp = Date.now() + STATE_TTL_MS;
  const payload = `${memberId}:${exp}`;
  const sig = createHmac("sha256", oauthStateSecret())
    .update(payload)
    .digest("base64url");
  return Buffer.from(`${payload}:${sig}`).toString("base64url");
}

export function verifyTeacherGcalState(
  state: string,
  expectedMemberId: string,
): boolean {
  try {
    const decoded = Buffer.from(state, "base64url").toString("utf8");
    const lastColon = decoded.lastIndexOf(":");
    if (lastColon <= 0) return false;
    const sig = decoded.slice(lastColon + 1);
    const rest = decoded.slice(0, lastColon);
    const secondColon = rest.indexOf(":");
    if (secondColon <= 0) return false;
    const memberId = rest.slice(0, secondColon);
    const expStr = rest.slice(secondColon + 1);
    if (memberId !== expectedMemberId) return false;
    if (Date.now() > Number(expStr)) return false;
    const payload = `${memberId}:${expStr}`;
    const expected = createHmac("sha256", oauthStateSecret())
      .update(payload)
      .digest("base64url");
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export const TEACHER_GCAL_SCOPES = [
  "https://www.googleapis.com/auth/calendar.events",
  "openid",
  "email",
].join(" ");