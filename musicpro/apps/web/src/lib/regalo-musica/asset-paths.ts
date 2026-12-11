import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { GiftDeliveryMode } from "./delivery-mode";
import { giftDeliveryUsesSedeTemplate } from "./delivery-mode";

const libDir = path.dirname(fileURLToPath(import.meta.url));

/**
 * Directory `…/regalo-natale` con voucher-layout.json + templates + fonts.
 * Preferisce la copia sotto `apps/web/assets` (dentro rootDirectory Vercel);
 * fallback alla copia in root repo per script locali.
 */
export function regaloNataleDir(): string {
  const candidates = [
    // apps/web/assets/regalo-natale (da src/lib/regalo-musica)
    path.resolve(libDir, "../../../../assets/regalo-natale"),
    path.join(process.cwd(), "assets/regalo-natale"),
    // repo root assets/regalo-natale (dev / script)
    path.resolve(libDir, "../../../../../../assets/regalo-natale"),
    path.resolve(process.cwd(), "../../assets/regalo-natale"),
    path.resolve(process.cwd(), "../../../assets/regalo-natale"),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, "voucher-layout.json"))) {
      return dir;
    }
  }
  return path.resolve(libDir, "../../../../assets/regalo-natale");
}

/** @deprecated Prefer `regaloNataleDir()` — root parent of the bundle. */
export function regaloAssetRoot(): string {
  return path.dirname(regaloNataleDir());
}

export function regaloTemplatesDir(): string {
  return path.join(regaloNataleDir(), "templates");
}

export function voucherLayoutPath(): string {
  return path.join(regaloNataleDir(), "voucher-layout.json");
}

export function voucherFontPath(): string {
  return path.join(regaloNataleDir(), "fonts/AlfaSlabOne-Regular.ttf");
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
