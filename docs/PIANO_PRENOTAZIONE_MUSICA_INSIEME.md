# Piano — Prenotazione sala «Musica di Insieme»

**Decisioni:** [`PRENOTAZIONI_PRODOTTO_DECISIONS.md`](./PRENOTAZIONI_PRODOTTO_DECISIONS.md)  
**Branch:** `cursor/prenotazione-sala-musica-insieme-9bd7`

---

## Obiettivo

Il **docente titolare** della materia Musica di Insieme prenota una sala per una sessione collettiva (come una prova). Il docente **non paga**. Ogni **invitato** versa la propria quota (sala e, se serve, quota associativa via flusso companion esistente).

---

## Chi può aprire il flusso

| Attore | Può aprire «Musica di Insieme»? |
|--------|------------------------------|
| Docente con `teacher_subjects` → `lesson_subjects.slug = musica-di-insieme` | Sì |
| Segreteria / admin | Sì (admin calendario) |
| Associato generico / altri docenti | No |

Helper server: `member_teaches_subject(member_id, 'musica-di-insieme')` (SQL o `@musicpro/database`).

---

## Flusso UX (web)

1. In `/prenotazioni`, se il gate docente è soddisfatto, compare **terza voce** tipo sessione (accanto band / PROVI DA SOLO), label prodotto da definire in copy (es. «Musica di Insieme»).
2. **Ibrido band:** step band se `booking_band_required` o band attiva del docente; altrimenti salta a sala/durata/slot.
3. Step **Chi partecipa:** riusa `BookingCompanionInvite` (lookup + inviti quota).
4. **Conferma docente:** nessun pulsante carta/crediti; RPC crea prenotazione host con `total_price_eur = 0`, `payment_method` es. `musica_insieme_host`, stato `pending_guests` finché non tutti i partecipanti pagano o scadenza.
5. **Email** a ogni partecipante con link personale (`/prenotazioni/partecipa/[token]` o reuse pattern invito quota con estensione pagamento sala).

Admin: stesso kind nel `BookingCalendarDialog` (create) con selezione docente host + lista partecipanti.

---

## Modello dati (proposta)

### `bookings`

- Colonna `booking_kind` `text` CHECK in (`standard`, `provi_da_solo`, `musica_insieme`, …) — default `standard` per righe esistenti.
- Host: `member_id` = docente; `band_id` opzionale; `provi_da_solo = false`.

### `booking_participants` (nuova)

| Colonna | Uso |
|---------|-----|
| `booking_id` | FK prenotazione host |
| `member_id` | Null finché non registrato; poi membro risolto |
| `email`, `first_name`, `last_name` | Invitato |
| `price_eur`, `status` | `pending_payment` \| `paid` \| `waived` |
| `payment_id` | FK `nexi` / ledger crediti |
| `invite_token` | Link una tantum |

Quota associativa: resta su `booking_companion_invites` esistente; pagamento **sala** sulla riga partecipante.

### RPC

- `create_musica_insieme_booking(...)` — valida docente, slot, companion/band; crea host + partecipanti; **non** addebita host.
- `confirm_booking_participant_payment(...)` — dopo Nexi notify, segna partecipante pagato; quando tutti pagati → host `status = confirmed` (o policy: conferma parziale con minimo N paganti).

---

## Pagamento

- **Quote parte sala:** ripartizione **uguale** del prezzo slot tra partecipanti **paganti** (il docente escluso dal denominatore). Arrotondamento centesimi sull’ultimo pagante.
- **Crediti:** un partecipante può usare wallet proprio (come oggi) sul proprio importo.
- **Nexi:** una sessione Nexi per partecipante (come quota multi-pay band, vedi `022_bands`).

---

## Fasi implementazione

| Fase | Contenuto | Fatto |
|------|-----------|-------|
| **0** | Decisioni AskQuestion + questo piano | ☑ |
| **1** | Migration `booking_kind` + `booking_participants` + RPC host a €0 | ☑ |
| **2** | Wizard web (tipo sessione + gate docente + conferma senza pagamento) | ☑ |
| **3** | Landing pagamento partecipante + hook Nexi | ☑ (POST + `room_booking_participant` + notify) |
| **4** | Admin calendario + quick booking | ☑ (host staff + lista partecipanti + RPC `p_host_member_id`) |
| **5** | Smoke E2E + email invitati | ☑ (`send-participant-invites`, wizard + admin) |
| **6** | Expo (dopo smoke web) | ☐ |

---

## Fuori scope V1

- Billing automatico lezioni-collettivo (corso `gruppo` su calendario lezioni).
- Split pagamento famiglia / tutore unico per più invitati.
- Last minute IG per questo tipo (valutare dopo go-live).

---

## Riferimenti codice oggi

- Wizard: `musicpro/apps/web/src/app/prenotazioni/page.tsx`
- Companion: `booking-companion-invite.tsx`, `companion-invites.ts`
- Band: `BandSelectStep`, `booking_band_required`
- Admin: `staff-quick-booking-action.tsx`, `booking-calendar-dialog.tsx`
- Materia seed: `supabase/migrations/029_lessons_foundation_schema.sql`