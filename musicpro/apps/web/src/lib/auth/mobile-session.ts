import { createHmac, timingSafeEqual } from "node:crypto";

import { safeAuthNextPath } from "@/lib/auth/redirect-url";

const HANDOFF_TTL_MS = 60_000;

const ALLOWED_WEB_PATH_PREFIXES = [
  "/onboarding",
  "/dashboard",
  "/dashboard/shop",
  "/dashboard/rette",
  "/dashboard/market",
  "/dashboard/band",
  "/dashboard/impostazioni",
  "/lezioni/fatture",
  "/lezioni/notule",
  "/signup",
  "/forgot-password",
  "/reset-password",
] as const;

function handoffSecret(env: NodeJS.ProcessEnv = process.env): string {
  const explicit = env.MOBILE_SESSION_HANDOFF_SECRET?.trim();
  if (explicit) {
    return explicit;
  }
  const service = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!service) {
    throw new Error("mobile_session_handoff_secret_missing");
  }
  return service;
}

function signPayload(encodedPayload: string, env: NodeJS.ProcessEnv): string {
  return createHmac("sha256", handoffSecret(env))
    .update(encodedPayload)
    .digest("base64url");
}

export type MobileSessionHandoffPayload = {
  accessToken: string;
  refreshToken: string;
  next: string;
  exp: number;
};

/** Path interni ammessi per redirect post-bridge (anti open-redirect). */
export function safeMobileWebNextPath(
  value: string | null | undefined,
  fallback = "/dashboard",
): string {
  const safe = safeAuthNextPath(value, fallback);
  const allowed = ALLOWED_WEB_PATH_PREFIXES.some(
    (prefix) => safe === prefix || safe.startsWith(`${prefix}/`),
  );
  return allowed ? safe : fallback;
}

export function createMobileSessionHandoff(
  input: Omit<MobileSessionHandoffPayload, "exp">,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const payload: MobileSessionHandoffPayload = {
    ...input,
    next: safeMobileWebNextPath(input.next),
    exp: Date.now() + HANDOFF_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const signature = signPayload(encoded, env);
  return `${encoded}.${signature}`;
}

export function verifyMobileSessionHandoff(
  token: string | null | undefined,
  env: NodeJS.ProcessEnv = process.env,
): MobileSessionHandoffPayload | null {
  const trimmed = token?.trim();
  if (!trimmed || !trimmed.includes(".")) {
    return null;
  }

  const [encoded, signature] = trimmed.split(".");
  if (!encoded || !signature) {
    return null;
  }

  const expected = signPayload(encoded, env);
  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as MobileSessionHandoffPayload;

    if (
      !parsed.accessToken?.trim() ||
      !parsed.refreshToken?.trim() ||
      !parsed.next?.trim()
    ) {
      return null;
    }

    if (!Number.isFinite(parsed.exp) || parsed.exp < Date.now()) {
      return null;
    }

    parsed.next = safeMobileWebNextPath(parsed.next);
    return parsed;
  } catch {
    return null;
  }
}