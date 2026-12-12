# Handoff — Log invii SMTP Google (finestra 9:00 → 9:00 Roma)

**Da:** sessione APP Eventi (WS-AUTOMATIONS / quota Workspace condivisa)  
**A:** agente / task sul repo **MusicPro School**  
**Data:** 2026-12-12  
**Priorità:** 🟡 operativa (spiega buchi conteggio vs Eventi + 550 su iscrizione)

## Problema

- **School** e **Eventi/Graficone** usano la **stessa casella Google Workspace** (`GOOGLE_SMTP_USER`, Vercel School → `musicpro/apps/web/src/lib/iscrizione/google-workspace-smtp.ts` e `email-transport.ts`).
- Il tetto Google (~**2.000 invii/giorno**, reset ~**09:00 Europe/Rome**) è **unico per utenza**, non per app.
- Supabase **Eventi** conta tutto in `email_queue`; Supabase **School** espone soprattutto **`booking_email_log`** → link iscrizione / rubrica / magic link spesso **senza riga** se falliscono o non passano da booking.
- Esempio finestra Google chiusa **11/12 09:00 → 12/12 09:00**: Eventi **1.866** + School **6** tracciati ≠ spiegazione completa dei **550** visti su «Invia link iscrizione».

## Obiettivo

1. **Conteggio affidabile** di ogni invio SMTP Google (e opzionale Resend) nella **finestra quota Google** (non “giorno Roma Graficone”).
2. Allineamento definizione finestra a Eventi: timezone **`America/Los_Angeles`**, bounds come RPC Eventi `admin_get_google_workspace_email_quota_status` / `_google_workspace_quota_window_start` (documentare equivalente in School o riusare helper condiviso se esiste).
3. Report one-shot per operazioni: «quante mail School in fascia 9→9?».

## Perimetro codice School

| Punto | File / area |
|-------|-------------|
| SMTP iscrizione | `musicpro/apps/web/src/lib/iscrizione/google-workspace-smtp.ts`, `email-transport.ts` |
| Registro deliverer globale | `musicpro/apps/web/src/lib/email/register-google-smtp-deliverer.ts` |
| Magic link / rubrica | `musicpro/apps/web/src/lib/auth/send-magic-link.ts`, `api/admin/members/send-access-link/route.ts`, `components/admin/cash-enrollment-card.tsx`, `lib/iscrizione/enrollment-service.ts` |
| Booking (già log parziale) | `booking_email_log` — migration `017_booking_email.sql` |
| Campagne | `packages/database/src/messaging.ts` |

**Fuori scope:** cambiare mailbox Eventi, tetto marketing Graficone, migrazioni repo Eventi.

## Proposta implementazione (minima)

### 1. Tabella `outbound_email_log` (o estendere `booking_email_log` con `source_app`, `kind`, `provider`)

Campi suggeriti:

- `id`, `created_at`, `sent_at` (null se fallito)
- `provider` — `google_smtp` | `resend` | `skipped`
- `status` — `sent` | `failed`
- `kind` — es. `iscrizione_link`, `magic_link`, `booking_confirm`, `campaign`, `receipt`, `gift`, …
- `recipient_email`, `cc_count`, `subject` (truncated)
- `error_code` / `error_message` (es. estrarre `550-5.4.5` da messaggio SMTP)
- `metadata` jsonb — `member_id`, `enrollment_id`, `booking_id`, `smtp_mode` oauth|password
- **No** corpo HTML completo (GDPR / size)

RLS: staff admin read; insert solo service role / server routes.

### 2. Hook unico

In **`sendEnrollmentEmail`** (e idealmente `registerEmailDeliverer`): dopo ogni tentativo, `insert` log. Non duplicare in ogni route.

### 3. RPC o script report

- `npm run report:google-smtp-window` (o `scripts/report-google-smtp-window.mjs`)
- Args: `--ref=2026-12-12T10:00:00+01:00` oppure `--window-end=2026-12-12T08:00:00Z`
- Output JSON: `window_start`, `window_end`, `total_sent`, `by_kind`, `failed_550_count`

### 4. (Opzionale P1) Banner admin — **[non implementato]**

Se `error_code` contiene `550-5.4.5` nelle ultime 2h → messaggio operativo in dashboard staff: «Casella giornaliera piena — copia link a mano» (no jargon stack).

## Definition of Done

- [x] Ogni `sendEnrollmentEmail` / deliverer registrato lascia riga `sent` o `failed` con `error_message` su 550.
- [x] Script report riproduce finestra **9→9 Roma** e somma per `kind`.
- [x] Doc breve in `docs/` (o `MAP_DATA` skill School): chiave env SMTP, finestra Google, link a questo handoff.
- [x] Smoke: invio test sandbox → 1 riga in log (no mail a associati reali se possibile: destinatario `@sandbox…`).

## Dati di riferimento (finestra chiusa 11→12 dic 2026)

| Fonte | Invii contati |
|-------|----------------|
| Eventi marketing | 1.800 |
| Eventi servizio (coda) | 66 |
| School `booking_email_log` | 6 |
| School iscrizione/rubrica in DB | 0 |

Progetto School: Supabase **`mlsiagbrejjylqvcnfbe`** (MusicProSchool).

## Fase 2 — governatore condiviso (Eventi, 2026-12-12)

Repo **APP Eventi** — **live su `main` `df1320ff`** (2026-12-12 ~11:57 Europe/Rome):

- Migration `20261212113000_workspace_mailbox_governor.sql` applicata cloud Eventi (`fvxdghqpavdcohczrvsc`).
- Edge deployate: `process-notification-queue`, `workspace-smtp-governor`, code coda email collegati.
- Doc: `musicpro-eventi-app/docs/WORKSPACE_MAILBOX_GOVERNOR.md`
- RPC School (service_role Eventi, **non** Edge obbligatoria):  
  `service_assert_workspace_smtp_send_allowed(p_recipient_count, p_lane: 'school')`  
  `service_report_workspace_smtp_sends(p_source: 'school', …)`  
  `service_workspace_mailbox_on_hard_stop(p_error)` su risposta **550**
- Edge opzionale **`workspace-smtp-governor`**: GET `/assert?lane=school&count=1` o POST equivalente (service_role).

**Vercel School (obbligatorio per Fase 2 attiva):**

- `EVENTI_SUPABASE_URL` = `https://fvxdghqpavdcohczrvsc.supabase.co`
- `EVENTI_SUPABASE_SERVICE_ROLE_KEY` = stesso service role Eventi (già usato per LM stories / market).

**Smoke post-deploy School:** root repo, `.env` School (`SUPABASE_*` → `mlsiagbrejjylqvcnfbe`) **più** `EVENTI_SUPABASE_URL` + `EVENTI_SUPABASE_SERVICE_ROLE_KEY` → **`fvxdghqpavdcohczrvsc`** (service role Eventi, come LM/market). **Non** mappare `SUPABASE_URL` School su Eventi: lo smoke rifiuta ref errati.

`npm run smoke:outbound-email-log -- --insert-test` → `OK insert+delete … outbound_email_log` + `OK workspace_smtp_ledger source=school`.

Alternativa locale senza duplicare secret: `EVENTI_ENV_FILE=/path/to/APP Eventi/.../headless/.env` (lo script carica solo per il blocco ledger).

Se compare `Could not find the function … service_report_workspace_smtp_sends` con ref **School** nell’errore: credenziali Eventi sbagliate. Con ref Eventi corretto e migration governatore applicata, la RPC risponde (verificato 12/12).

**School codice:** su `main` (#362) — `workspace-mailbox-governor.ts`, hook `email-transport.ts`, mig. `158` pushata su School.

**Operativo 12/12:** `assert` Eventi può rispondere `exhausted_until` (casella in kill-switch fino a fine finestra) — il report ledger funziona comunque; invii Google in prod restano bloccati finché non scade `graphics_google_quota_exhausted_until`.

## Note per incrocio con Eventi

Report **unico** mailbox = `admin_get_google_workspace_email_quota_status` (include `workspaceMailboxSentInWindow`) + ledger School.

---

✓ preso in carico 2026-12-12  
✓ fatto 2026-12-12 — mig. `158_outbound_email_log`, hook transport, governatore Eventi opz., `npm run report:google-smtp-window`