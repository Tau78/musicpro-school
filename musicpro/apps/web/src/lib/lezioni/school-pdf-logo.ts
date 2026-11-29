import type { PDFDocument } from "pdf-lib";

import { RECEIPT_HEADER_LOGO_PNG_BASE64 } from "./receipt-header-logo-base64";

function bytesFromBase64(b64: string): Uint8Array {
  if (typeof Buffer !== "undefined") {
    return Uint8Array.from(Buffer.from(b64, "base64"));
  }
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function fetchLogo(urlPath: string): Promise<Uint8Array | null> {
  const bases: string[] = [];
  if (typeof window !== "undefined") bases.push(window.location.origin);
  else {
    const app = process.env.NEXT_PUBLIC_APP_URL?.trim();
    if (app) bases.push(app.replace(/\/$/, ""));
    bases.push("https://school.musicproeventi.it");
  }
  for (const base of bases) {
    try {
      const res = await fetch(`${base}${urlPath}`);
      if (res.ok) return new Uint8Array(await res.arrayBuffer());
    } catch {
      /* next */
    }
  }
  return null;
}

/** Logo header documenti School (stesso asset delle ricevute). */
export async function embedSchoolPdfLogo(doc: PDFDocument) {
  let bytes: Uint8Array | null = null;
  try {
    const embedded = bytesFromBase64(RECEIPT_HEADER_LOGO_PNG_BASE64);
    if (embedded.length > 32) bytes = embedded;
  } catch {
    bytes = null;
  }
  if (!bytes) {
    bytes =
      (await fetchLogo("/images/receipt-header-logo.png")) ??
      (await fetchLogo("/images/receipt-assoc-logo.png"));
  }
  if (!bytes) return null;
  try {
    return await doc.embedPng(bytes);
  } catch {
    return null;
  }
}