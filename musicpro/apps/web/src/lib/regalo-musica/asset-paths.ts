import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const libDir = path.dirname(fileURLToPath(import.meta.url));

/** Repo root (MusicPro School) — allineato a outputFileTracingRoot in next.config. */
export function regaloAssetRoot(): string {
  return path.resolve(libDir, "../../../../../");
}

export function regaloTemplatesDir(): string {
  return path.join(regaloAssetRoot(), "assets/regalo-natale/templates");
}

export function voucherLayoutPath(): string {
  return path.join(regaloAssetRoot(), "assets/regalo-natale/voucher-layout.json");
}

export function templateFileForDelivery(
  deliveryMode: "email" | "pickup",
): string {
  const dir = regaloTemplatesDir();
  const name =
    deliveryMode === "pickup" ? "vuoto-per-sede.jpg" : "pieno-per-email.jpg";
  const full = path.join(dir, name);
  if (!fs.existsSync(full)) {
    throw new Error(`Template buono non trovato: ${name}`);
  }
  return full;
}