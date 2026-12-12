# Log invii email School e finestra quota Google

Handoff origine: [`handoff/GOOGLE_SMTP_QUOTA_9_9_LOGGING.md`](./handoff/GOOGLE_SMTP_QUOTA_9_9_LOGGING.md).

## Casella e env (nomi solo)

- **Google SMTP:** `GOOGLE_SMTP_USER`, `GOOGLE_SMTP_APP_PASSWORD` e/o OAuth (`GOOGLE_OAUTH_*`, `GOOGLE_SMTP_REFRESH_TOKEN`).
- **Resend (fallback auth/iscrizione):** `RESEND_API_KEY`.
- **From:** `EMAIL_FROM`, `BOOKING_EMAIL_FROM`, `GOOGLE_SMTP_FROM`.
- **Governatore cross-app Eventi (opz.):** `EVENTI_SUPABASE_URL`, `EVENTI_SUPABASE_SERVICE_ROLE_KEY` — assert/report RPC `service_assert_workspace_smtp_send_allowed` / `service_report_workspace_smtp_sends`.

School e APP Eventi condividono la stessa utenza Workspace: il tetto ~2.000 invii/giorno è **unico**.

## Finestra «giorno Google»

Allineata ad Eventi: timezone **`America/Los_Angeles`**, bounds RPC `_google_workspace_quota_window_start` / `_end` (migration `158_outbound_email_log.sql`). In inverno corrisponde circa **09:00 → 09:00 Europe/Rome**.

## Tabella `outbound_email_log`

Ogni `sendEnrollmentEmail` (e invii Resend-only da `deliverSingleEmail` in campagne) scrive `sent` o `failed`, con `kind`, `provider`, `error_code` (es. `550-5.4.5`).

RLS: lettura staff (`is_admin_or_segreteria`); insert solo service role.

## Report operativo

```bash
npm run report:google-smtp-window
npm run report:google-smtp-window -- --ref=2026-12-12T10:00:00+01:00
```

Output JSON: `window_start`, `window_end`, `total_sent`, `total_sent_google_smtp`, `by_kind`, `failed_550_count`.

Per il totale mailbox (Eventi + School) usare anche `admin_get_google_workspace_email_quota_status` su Supabase **Eventi** dopo deploy governatore.

## Smoke

```bash
npm run smoke:outbound-email-log
npm run smoke:outbound-email-log -- --insert-test
```