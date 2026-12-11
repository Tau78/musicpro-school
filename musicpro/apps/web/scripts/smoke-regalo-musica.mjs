#!/usr/bin/env node
/**
 * Smoke regalo musica: import validators + delivery-mode (no rete).
 * Uso: npm run smoke:regalo-musica
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const WEB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function fail(msg) {
  console.error("FAIL:", msg);
  process.exitCode = 1;
}

function ok(msg) {
  console.log("OK:", msg);
}

const evalBody = `
import {
  normalizeGiftDeliveryMode,
  giftDeliveryModeLabel,
  attachVoucherToBeneficiaryScheduled,
} from "./src/lib/regalo-musica/delivery-mode.ts";
import { validateGiftWizardPayload } from "./src/lib/regalo-musica/validators.ts";
import { mapGiftOrderAdminRow, deliveryModeForRow } from "./src/lib/regalo-musica/gift-order-admin-map.ts";
import {
  GIFT_MUSIC_DEMO_BUYER_EMAIL,
  isGiftMusicSandboxBuyerEmail,
} from "./src/lib/regalo-musica/sandbox-demo.ts";
import { giftQuotaChargeCents } from "./src/lib/regalo-musica/quota-charge.ts";
import { GIFT_INSTRUMENTS } from "./src/lib/regalo-musica/config.ts";
import { voucherLayoutPath } from "./src/lib/regalo-musica/asset-paths.ts";
import fs from "node:fs";

const m1 = normalizeGiftDeliveryMode("pickup");
if (m1 !== "musicpro_print") throw new Error("pickup→musicpro_print");
const m2 = normalizeGiftDeliveryMode("email_recipient");
if (m2 !== "email_recipient") throw new Error("email_recipient");
if (!attachVoucherToBeneficiaryScheduled("email_recipient")) throw new Error("beneficiary attach");
void giftDeliveryModeLabel("buyer_print");

const bad = validateGiftWizardPayload({});
if (bad.ok) throw new Error("empty payload should fail");

const mode = deliveryModeForRow("musicpro_print");
if (mode !== "musicpro_print") throw new Error("deliveryModeForRow");

const dto = mapGiftOrderAdminRow(
  {
    id: "00000000-0000-4000-8000-000000000001",
    voucher_code: "TEST",
    paid_at: null,
    buyer_first_name: "A",
    buyer_last_name: "B",
    buyer_email: "a@b.it",
    recipient_first_name: "C",
    recipient_last_name: "D",
    recipient_email: "c@d.it",
    delivery_mode: "buyer_print",
    beneficiary_notify_scheduled_at: null,
    beneficiary_notify_sent_at: null,
    buyer_email_sent_at: null,
    staff_email_sent_at: null,
    beneficiary_notify_error: null,
    quota_fiscal_receipt_id: null,
    pack_fiscal_receipt_id: null,
    beneficiary_member_id: "00000000-0000-4000-8000-000000000002",
  },
  new Map(),
);
if (dto.delivery_mode_label !== "Lo stampi tu") throw new Error("admin map label");

if (!isGiftMusicSandboxBuyerEmail(GIFT_MUSIC_DEMO_BUYER_EMAIL)) {
  throw new Error("demo buyer email should be sandbox");
}
if (!isGiftMusicSandboxBuyerEmail("Mauro.Andreoni@gmail.com")) {
  throw new Error("demo buyer email case-insensitive");
}
if (isGiftMusicSandboxBuyerEmail("altro@example.com")) {
  throw new Error("non-demo email must not be sandbox");
}

if (giftQuotaChargeCents(1500, true) !== 0) {
  throw new Error("quota già versata deve essere 0");
}
if (giftQuotaChargeCents(1500, false) !== 1500) {
  throw new Error("quota non versata deve restare catalogo");
}

if (GIFT_INSTRUMENTS.some((r) => r.slug === "propedeutica")) {
  throw new Error("propedeutica non deve essere nel dropdown");
}
const piano = GIFT_INSTRUMENTS.find((r) => r.slug === "piano");
if (!piano || piano.label !== "Pianoforte e Tastiere") {
  throw new Error("label pianoforte attesa: Pianoforte e Tastiere");
}
if (!fs.existsSync(voucherLayoutPath())) {
  throw new Error("voucher-layout.json non risolto (apps/web/assets o repo assets)");
}
`;

const run = spawnSync(
  "npx",
  ["--yes", "tsx", "--eval", evalBody],
  { cwd: WEB_ROOT, encoding: "utf8" },
);

if (run.status !== 0) {
  fail(run.stderr || run.stdout || "import smoke exited non-zero");
} else {
  ok("validators + delivery-mode + gift-order-admin-map + quota-charge");
}