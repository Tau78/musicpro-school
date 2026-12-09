# Last minute — fase 2 (prodotto + ops)

**STATUS: ATTIVA** — implementazione dic 2026.

## Obiettivi (6 tracce)

| # | Traccia | Done quando |
| :---: | :--- | :--- |
| 1 | **Storie IG** | Digest separa conteggio **stasera / domani / oltre**; payoff e CTA coerenti con fasce 30/15/10 (no % giganti, skill storie). |
| 2 | **Push Expo** | Dopo sync serale: push solo se campagne **oggi Roma** o **phase2 &lt;12h**; esclusi soci in `price_blocked_until`. |
| 3 | **Admin** | Report vendite per **fascia sconto** al momento slot; form **% e cooldown** in `app_settings` (`last_minute_product_settings`). |
| 4 | **SQL dinamico** | `booking_apply_*` / `resolve_*` legano campagna per **start+anchor end**, senza `booking_is_lm_anchor_start`. |
| 5 | **Cooldown** | Alla **conferma** con `last_minute_campaign_id`: imposta `price_blocked_until` (+ giorni da settings, default 14). |
| 6 | **Chip UI** | Max **6 stasera** + **6 successivi**; API espone `overflowTonight` / `overflowUpcoming`; hint «Altre N offerte». |

## Settings (`app_settings.last_minute_product_settings`)

```json
{
  "discountTodayPercent": 30,
  "discountTomorrowPercent": 15,
  "discountLaterPercent": 10,
  "cooldownDays": 14,
  "chipMaxTonight": 6,
  "chipMaxUpcoming": 6
}
```

- **SQL** prezzo checkout legge le tre %.
- **TS** `getLastMinuteProductSettings()` per UI/enrich/push.
- Admin: tab Last minute in `/admin/prenotazioni/last-minute`.

## Push (Expo nativa, non WKWebView)

- Target: token in `member_expo_push_tokens`.
- Audience: associati **non** in cooldown prezzo (stessa regola chip senza sconto).
- Trigger: `sendLastMinuteExpoPushIfNeeded` da `/api/cron/last-minute-evening` (fingerprint giorno+urgency in settings).
- Deep link data: `{ "screen": "prenotazioni" }`.

## Dipendenze

- Fase 1 rifornimento + tier 150 già in PR #324.
- Migration **151** obbligatoria prima del prezzo su slot 20:30 in prod.

## Fuori scope fase 2

- Push a tutta l’anagrafica senza filtro cooldown.
- Modifica layout storia singola-per-sala (resta digest occupancy).
- Musica insieme / ospiti paganti LM.