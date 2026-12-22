# Last minute — rifornimento flusso (sale + storie)

**STATUS: ATTIVA** — implementazione in corso (dic 2026).

## Obiettivo

Quando una sala si libera in fascia serata (es. **Verde alle 20:30**), entro pochi minuti:

1. Campagna `last_minute_campaigns` phase1/2 su sale reali (no sandbox).
2. Card in **Prenotazioni → Last minute** (`/api/prenotazioni/last-minute-offers`).
3. Digest **storia IG** accodato/aggiornato su Eventi (hash slot cambiato).

## Pipeline

```mermaid
flowchart LR
  A[Slot libero] --> B[Sync LM]
  B --> C[Campagne DB]
  B --> D[Digest PNG → Eventi]
  C --> E[Quick picks UI]
```

| Trigger | Quando | `includeDynamicSlots` | Digest |
| :--- | :--- | :---: | :---: |
| Conferma prenotazione serata | `process-booking-email` confirm | sì | sì |
| Annullamento (admin / associato) | cancel + email cancelled | sì | sì |
| Cron giornaliero ~10:30–11:30 Roma (09:30 UTC) | `GET /api/cron/last-minute` | no (anchor) | sì (publish IG **12:00 Roma**) |
| Giorno + sera ogni 30 min (09–22 Roma) | GHA `.github/workflows/last-minute-evening.yml` → `GET /api/cron/last-minute-evening` | sì | sì |
| Apertura wizard LM | `GET /api/prenotazioni/last-minute-offers` → sync supply debounce 10m (`last_minute_offers_sync_at`) | sì | sì |

## Prodotto (deciso dic 2026)

| Fascia | Giorno Roma slot | Sconto max |
| :--- | :--- | :--- |
| **Stasera** | Oggi | **30%** |
| **Domani** | Giorno successivo | **15%** |
| **Entro 48h** | Oltre domani, ancora in finestra | **10%** |

- **UI:** due blocchi chip — «Stasera» (più evidente) e «Prossimi giorni (fino a 48h)»; ordine per urgenza.
- **Cooldown** (`price_blocked_until`): chip **visibili** (evidenza LM) ma **solo prezzo di listino**, nessun −% né barrato.
- **Checkout:** stessa scala su `booking_apply_last_minute_price` (migration 150).

## Regole slot

- **Fascia serata:** LM su tutti i buchi liberi fino a **`bandEnd`** operativo (es. **00:30** giorno dopo), non solo dopo la prima prenotazione confermata.
- **Anchor:** griglia da `default_duration_minutes` sala (es. 2h da 20:00).
- **Dinamico (sempre dopo busy):** start non in griglia (es. 20:30) se il buco ≥ anchor e resta in fascia.
- **Coda (tail):** buco **&lt; anchor** ma ≥ 30 min fino a `bandEnd` (es. occupato fino 22:30 → 22:30–24:00); `end_at` campagna = fine buco reale; prezzo LM sulla durata intera del buco.

## Prerequisiti invariati

- Giorno abilitato in impostazioni settimanali LM.
- **Oggi:** sync chip/campagne su **tutta la fascia serata** weekday (come domani); lead-time serata resta legato a `booking_evening_operational_active`.
- **Domani+ (in finestra 48h):** sync su **tutta la fascia** operativa se non c’è ancora occupazione (chip con **15% / 10%**).
- Slot dentro finestra occupazione LM e ≤ 48h.

## Monitoraggio

- Admin: `/admin/prenotazioni/calendario` marker LM.
- Log Vercel: `[lm-sync-hook]`, `[lm-sync-release]`, `[cron/last-minute-evening]`.
- Email report giornaliero cron (fase1 create, digest).

## Cooldown post-acquisto

Migration **151**: alla conferma con `last_minute_campaign_id`, `price_blocked_until = now() + cooldownDays` (default **14**, modificabile in admin). Vedi `docs/plans/last-minute-phase2-PLAN.md`.

## Fuori scope (fase 2)

- Webhook Supabase su `bookings` update (elimina doppio hook email).
- Push associati per nuova promo.
- LM su slot &lt; 2h (durata minima prodotto).