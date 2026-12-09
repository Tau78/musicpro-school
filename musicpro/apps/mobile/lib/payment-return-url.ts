/**
 * URL di ritorno Nexi su school (parità `lib/nexi/return-urls.ts` web).
 */
export function isPaymentReturnPath(path: string): boolean {
  const queryStart = path.indexOf("?");
  if (queryStart < 0) {
    return false;
  }
  const params = new URLSearchParams(path.slice(queryStart + 1));
  if (params.get("dopoPagamento") === "1") {
    return true;
  }
  if (params.get("pagato") === "1") {
    return true;
  }
  return false;
}

/** Path web da usare nel re-bridge dopo pagamento (evita loop su quota già saldata). */
export function paymentReturnBridgePath(path: string): string {
  const [pathname] = path.split("?");
  if (pathname === "/onboarding/quota" || pathname?.startsWith("/onboarding/quota")) {
    return "/dashboard";
  }
  if (pathname?.startsWith("/")) {
    return pathname;
  }
  return "/dashboard";
}

export function isNexiCheckoutUrl(url: string, webBase: string): boolean {
  const lower = url.toLowerCase();
  if (lower.includes("paga-nexi.html")) {
    return true;
  }
  if (lower.includes("nexi.it")) {
    return true;
  }
  try {
    const parsed = new URL(url);
    const base = new URL(webBase);
    if (parsed.origin === base.origin && parsed.pathname.includes("paga-nexi")) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}