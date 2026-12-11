import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { GiftDeliveryMode } from "./delivery-mode";
import { giftDeliveryUsesSedeTemplate } from "./delivery-mode";

const libDir = path.dirname(fileURLToPath(import.meta.url));

/**
 * Repo root (MusicPro School) — allineato a outputFileTracingRoot in next.config.
 * Cerca voucher-layout.json (6 livelli da lib/, cwd, …) per non rompere anteprima in dev/Vercel.
 */
export function regaloAssetRoot(): string {
  const candidates = [
    path.resolve(libDir, "../../../../../../"),
    path.resolve(libDir, "../../../../../"),
    process.cwd(),
    path.resolve(process.cwd(), ".."),
    path.resolve(process.cwd(), "../.."),
    path.resolve(process.cwd(), "../../.."),
  ];
  for (const root of candidates) {
    if (
      fs.existsSync(
        path.join(root, "assets/regalo-natale/voucher-layout.json"),
      )
    ) {
      return root;
    }
  }
  return path.resolve(libDir, "../../../../../../");
}

export function regaloTemplatesDir(): string {
  return path.join(regaloAssetRoot(), "assets/regalo-natale/templates");
}

export function voucherLayoutPath(): string {
  return path.join(regaloAssetRoot(), "assets/regalo-natale/voucher-layout.json");
}

export function templateFileForDelivery(deliveryMode: GiftDeliveryMode): string {
  const dir = regaloTemplatesDir();
  const name = giftDeliveryUsesSedeTemplate(deliveryMode)
    ? "vuoto-per-sede.jpg"
    : "pieno-per-email.jpg";
  const full = path.join(dir, name);
  if (!fs.existsSync(full)) {
    throw new Error(`Template buono non trovato: ${name}`);
  }
  return full;
}
