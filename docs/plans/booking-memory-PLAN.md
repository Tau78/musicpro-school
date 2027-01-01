# Prenotazioni sale — memoria associato («come l’ultima volta»)

```
STATUS: ATTIVA
```

Piano prodotto + tecnico per chip che **ricordano** sale e abitudini orarie del socio, con proposta di **slot libero uguale o simile**.  
**Fase 1 web** su `main`: hint API, chip «Le tue sale», modulo proposta (`BookingMemoryQuickPicks`, `GET /api/prenotazioni/booking-memory`).

**Riferimento audit:** sessione 2026-12-11 (wizard `/prenotazioni`, `listMyBookings`, `smart-slot-search`, pattern `LastMinuteQuickPicks`).

---

## Problema e obiettivo

| Oggi | Dopo (obiettivo) |
| :--- | :--- |
| Ogni prenotazione riparte da zero: sala, durata, scroll slot | Il wizard propone **2–4 scelte rapide** derivate dallo storico |
| Time-first aiuta solo se l’utente **sa** già data/ora | La **memoria** precompila sala + durata + candidato slot sul giorno scelto |
| Mobile non ha time-first | Stesso blocco chip compensa il flusso lineare |

**Obiettivo misurabile:** ridurre passi e tempo fino a conferma per soci con ≥2 prenotazioni sala negli ultimi 12 mesi; aumentare % prenotazioni che toccano una chip memoria.

**Non obiettivo:** ricorrenza automatica («ripeti ogni martedì» — **confermato**), raccomandazioni ML, preferenze esplicite salvate dall’utente (fase 1).

**Principio:** tap su chip Memory = **proposta**, non prenotazione. Si apre un **modulo riepilogo precompilato** (sala, **data**, orario, durata, band, extras ammessi) **tutto modificabile** prima di «Prenota» / pagamento. Lead time, PROVI, band obbligatoria e pagamento si validano solo alla conferma.

---

## Personas e impatto atteso

| Segmento | Impatto | Note |
| :--- | :--- | :--- |
| Band / prove settimanali stessa sala | **Alto** | Pattern stabile giorno+ora |
| Socio occasionale / prima prenotazione | **Nullo** | Nessuna chip (vedi soglie) |
| Chi alterna molte sale | **Medio** | Chip multiple per sala, non una sola «preferita» |
| Musica Insieme | **Fuori MVP** | Escluso dallo storio «prova sala» |
| Staff / collaboratore | **Fuori scope MVP** | Solo flusso associato standard |

---

## Definizioni prodotto

### Cosa conta come «storico memoria»

Inclusione (tutte AND):

- `member_id` = socio loggato
- `source` ≠ `'lesson'` (occupazione lezione, non prenotazione sala)
- `booking_kind` = `'standard'` (esclude Musica Insieme e altri kind futuri non prove)
- `status = 'confirmed'` (solo prenotazioni effettuate; **no** pending, anche se poi annullate)
- `source` ∈ `{ booking, calendar }` — **sì** agli import **SuperSaaS** migrati in `bookings` (stesso trattamento del resto dello storico sala)
- `start_at` negli ultimi **365 giorni** (Roma)
- Sala ancora `active` / prenotabile in `listRooms`
- Socio non `members.is_test_account`

Esclusione esplicita (**storico non rumoroso**):

- `status = cancelled` e **pending annullati** / non conclusi — **non contare**
- Prenotazioni di **test** (account `is_test_account`; eventuali flag test futuri su `bookings` se aggiunti)
- `source = 'lesson'`

### Ranking sale (per chip «spesso qui»)

Per ogni `room_id`:

1. Conteggio prenotazioni valide nel periodo
2. Tie-break: `max(start_at)` più recente

Mostrare fino a **3 sale** con conteggio ≥ **2**, oppure **1 sala** se conteggio ≥ **1** e nessun’altra sala (socio mono-sala).

### «Ultima volta» per sala

Per la sala S: ultima prenotazione valida (max `start_at`), da cui derivare:

- `duration_minutes` (o delta `end_at - start_at`)
- Ora locale Roma: `HH:mm` inizio
- Giorno settimana Roma (lun…dom) — **prima** dimensione del match (vedi sotto)
- `band_id`, extras ammessi dall’ultima in sala (per prefill modulo)

### Incastro slot (priorità prodotto)

Ordine di importanza per la **proposta** (non vincolo): **giorno settimana → sala → orario**.

1. **Giorno:** partire dall’**abitudine** (es. «di solito il martedì») = prossima data futura con quel weekday (Roma) che rispetti lead time; in copy chip usare nome giorno («Martedì», ecc.).
2. **Sala:** preferire la sala dello storico della chip; in fallback cross-sala solo dopo tentativi falliti sulla sala abituale.
3. **Orario:** stesso `HH:mm` abituale se libero; altrimenti **orario il più simile possibile** sulla stessa data (es. **+1h** sulla stessa sala).

**Scala di tentativi** (primo risultato valido vince; tutti verificati con `getRoomAvailability` / `fetchRoomAvailability`, durata = ultima con clamp `room.min/max`, slot prenotabili `leadTime` ≠ `too_late`):

| # | Giorno | Sala | Orario |
| :---: | :--- | :--- | :--- |
| A | stesso weekday | stessa sala abituale | stesso orario storico |
| B | stesso weekday | stessa sala | orario più vicino (es. +60 min, poi `pickClosestSlot` entro ±120 min) |
| C | stesso weekday | **altra sala** del set hint (o tutte le sale prenotabili) | stesso orario storico |
| D | stesso weekday | altra sala | orario più vicino |
| E | — | — | Nessun incastro: modulo si apre comunque con **giorno + sala + durata + band** prefill; orario vuoto o primo slot libero del giorno con hint «scegli orario» |

**Copy onesto:** chip e modulo dicono **«proposta»** / **«orario simile (~18:00)»** / **«martedì, Sala X»** — mai «stesso slot garantito».

### Modulo proposta (post-tap chip)

Sheet/dialog **Riassunto prenotazione** (riuso campi step conferma dove possibile):

- Precompila: **data** (da weekday scelto), **sala**, **slot** (se trovato), **durata**, **band**, extras
- Utente modifica qualsiasi campo; validazione standard al submit
- **Non** saltare direttamente a Nexi/crediti senza passaggio da questo modulo

---

## UX — posizione e comportamento

### Web (`/prenotazioni`, wizard `room_first` default)

Blocco **`BookingMemoryQuickPicks`** (nome lavorativo) **sopra** griglia sale, **sotto** titolo step sala (o sotto LM se entrambi visibili: **memoria prima**, LM dopo — abitudine vs promo).

| Tipo chip | Label (IT) | Tap |
| :--- | :--- | :--- |
| Abitudine | `{Giorno}` · `{NomeSala}` · `~{HH:mm}` (+ «Prenotata {N} volte» se N≥2) | Apre **modulo proposta** prefill (giorno→sala→orario→durata→band) |
| Nessuno storico | — | Non renderizzare il blocco (no placeholder vuoto) |

**Interazione:** handler `openBookingMemoryProposal(hint)` — calcolo incastro (tabella sopra), poi sheet modificabile; opzionale sync stato wizard sotto per chi preferisce ancora il flusso a step.

**Time-first:** opzionale fase 1.5 — chip memoria anche nel primo step «quando» che precompila `preferredTime` + sala preferita in `loadSmartRooms`. MVP può restare **solo room_first**.

**Musica Insieme** (`?musica_insieme=1`): blocco memoria **nascosto**.

### Mobile (`apps/mobile/(tabs)/prenotazioni.tsx`)

Stesso blocco chip (fase 2 del rollout se non in MVP unico).

- Caricamento hint: query leggera post-login (vedi API sotto) o Supabase diretto con stesso filtro RLS
- Tap → stesso prefill sala/durata/slot evidenziato

### Accessibilità e densità

- Chip in **riga scroll orizzontale** dentro contenitore `max-w-full overflow-x-auto` (regola stay-on-screen)
- Stile visivo distinto da LM (es. outline brand, non badge sconto)
- CTA navy: `text-white` / `btn-brand`

---

## Copy e microtesti (approvati per implementazione)

| Chiave | Testo |
| :--- | :--- |
| Sezione titolo | **Le tue sale** |
| Chip sala (N≥2) | `{roomName}` — «Prenotata {N} volte» |
| Chip abitudine | **{Giorno}** · `{roomName}` · ~{HH:mm} |
| Titolo modulo | **La tua proposta** — modifica e conferma |
| Slot incastrato | Riga orario: «Orario simile all’abitudine (~{HH:mm})» |
| Slot non incastrato | «Nessun orario simile libero in questa data. Scegli sala, giorno e orario.» |
| Loading | «Caricamento…» (stesso tono LM) |
| Errore | «Non riusciamo a caricare le tue abitudini. Puoi prenotare come sempre.» + retry |

---

## Architettura tecnica (implementazione futura)

### Dati — nessuna migration obbligatoria MVP

Funzione in `@musicpro/database` (nome suggerito: `getMemberBookingMemoryHints`):

- Input: `memberId`, opzioni `{ lookbackDays: 365, maxRooms: 3 }`
- Output serializzabile:

```ts
type BookingMemoryRoomHint = {
  roomId: string;
  roomName: string;
  bookingCount: number;
  lastBooking: {
    startAt: string; // ISO
    durationMinutes: number;
    preferredTimeRome: string; // "HH:mm"
    weekdayRome: number; // 0=Sun … 6=Sat
    weekdayLabelIt: string; // "martedì"
    bandId: string | null;
    // extras serializzabili per prefill modulo
  };
};
```

Implementazione: una query `bookings` + join `rooms` con `order start_at desc`, aggregazione in TS, oppure SQL `DISTINCT ON (room_id)` se preferito.

### API (consigliata per web + mobile)

`GET /api/prenotazioni/booking-memory`

- Auth: member corrente
- Response: `{ rooms: BookingMemoryRoomHint[] }`
- Cache: `private, max-age=60` o cache client sessionStorage TTL 10m (simile `last-minute-quick-picks-cache`)

**Alternativa MVP solo web:** caricamento in Server Component parent + pass props serializzabili al client wizard (no nuova route).

### Calcolo incastro (client o API)

- Funzione dedicata `resolveBookingMemoryProposal(hint, rooms, todayRome)` che implementa scala A→E
- Riutilizza `pickClosestSlot` / `filterSlotsByFlex` per step B e D
- Cross-sala (C/D): iterare sale candidate per conteggio storico decrescente
- **Non** persistere fino a conferma modulo (race realtime `subscribeToBookings`)

### Telemetria (anonima, server o client log strutturato)

Eventi (nome suggerito):

| Evento | Quando |
| :--- | :--- |
| `booking_memory_shown` | `{ roomCount }` |
| `booking_memory_chip_select` | `{ roomId, kind: 'habitual' \| 'last_time' }` |
| `booking_memory_slot_highlighted` | `{ roomId, matched: boolean, deltaMinutes? }` |
| `booking_memory_booking_confirmed` | `{ roomId, usedMemory: boolean }` |

Storage: fase 1 log Vercel / tabella analytics futura; non bloccare ship senza dashboard.

### Sicurezza

- Solo proprio `member_id`; mai esporre storico altrui
- Risposta API non include prezzi/band di altri
- RLS esistente su `bookings` già permette select ampio per calendario; API **deve** filtrare `member_id` server-side

---

## Fasi di rollout

| Fase | Scope | Done quando |
| :---: | :--- | :--- |
| **0** | Questo piano + stato DRAFT in mappe | ✓ |
| **1** | Web: hint query + chip + **modulo proposta** (giorno→sala→orario→durata→band) + incastro A→E | E2E socio con storico; chip nascosta senza dati |
| **1.5** | Web time_first: stesse chip memoria anche nel primo step «quando» | Coerente con `loadSmartRooms` |
| **2** | Mobile parità chip + modulo proposta + API | Stesso JSON hint; smoke prenotazioni mobile |
| **3** | Affinamenti UX (microfoni/extras, messaggi se band obsoleta) | Non bypass `BAND_REQUIRED` / PROVI |
| **4** (opz.) | Tabella `member_booking_hints` materializzata + cron refresh | Solo se query >100ms p95 su storici lunghi |

**Promozione ATTIVA:** aggiornare `school-web` `MAP_REPO.md` (entry point chip), `RELEASE.md` (smoke/gate), eventualmente riga in `school-data` se fase 4.

---

## Metriche di successo (prime 4 settimane post-ship)

| KPI | Target indicativo | Fonte |
| :--- | :--- | :--- |
| % sessioni wizard con `booking_memory_shown` | Baseline poi +20% sessioni ripetenti | telemetria |
| % conferme con `usedMemory: true` | ≥15% delle prenotazioni standard web | telemetria |
| Mediana tempo step sala → conferma (cohort ≥3 prenotazioni storiche) | −25% vs settimana precedente | campione manuale / analytics |
| Ticket «non trovo la mia sala/orario» | stabile o ↓ | segreteria (qualitativo) |

---

## Test e gate pre-merge (quando ATTIVA)

```bash
npm run lint -w @musicpro/web
npm run test:e2e:prenotazioni -w @musicpro/web   # estendere con fixture socio storico se possibile
npm run smoke:prenotazioni
```

**Casi manuali obbligatori**

1. Socio senza storico → blocco assente
2. Mono-sala → 1 chip + slot simile su data libera
3. Slot occupato → fallback B (+1h) poi C (altra sala stesso orario) nel modulo
4. Modulo: cambio band/data invalida proposta senza bloccare il form
5. Storico SuperSaaS migrato compare negli hint se `confirmed`
6. LM + memoria insieme; memoria **sopra** LM

---

## Fuori scope

- Ricorrenza / «ripeti ogni martedì» (la memoria **suggerisce** un martedì, non crea serie)
- Notifiche push «il tuo solito slot è libero»
- Admin analytics memoria (fase 4+)
- Musica Insieme e prenotazioni `source=lesson`

---

## Dipendenze

- Prenotazioni sale **ATTIVE** (già su main)
- `pickClosestSlot`, `getRoomAvailability`, `listMyBookings` / query equivalente
- Pattern UI: `LastMinuteQuickPicks`, handler `applyLastMinuteQuickPick`

## Riferimenti codice

| Pezzo | Path |
| :--- | :--- |
| Wizard web | `musicpro/apps/web/src/app/prenotazioni/page.tsx` |
| Chip LM (modello) | `musicpro/apps/web/src/components/prenotazioni/last-minute-quick-picks.tsx` |
| Slot flex | `musicpro/apps/web/src/lib/booking/smart-slot-search.ts` |
| Availability API | `musicpro/apps/web/src/app/api/prenotazioni/availability/route.ts` |
| Dominio DB | `musicpro/packages/database/src/bookings.ts` |
| Mobile wizard | `musicpro/apps/mobile/app/(tabs)/prenotazioni.tsx` |

---

## Rischio prodotto — mitigazioni (confermate)

| Rischio | Mitigazione |
| :--- | :--- |
| Slot «uguale» spesso assente | Priorità **giorno → sala → orario**; scala A→E con fallback (+1h, altra sala); copy «simile» / «proposta» |
| Regole sala invalidano one-tap | Chip → **solo modulo prefill modificabile**; validazione a conferma |
| Storico rumoroso | Solo `confirmed`; no pending annullati; no test account; no cancelled |
| Confusione con ricorrenza | **Non** è ricorrenza: una proposta per tap, nessuna serie automatica |

---

## Decisioni prodotto (chiuse — Mauro 2026-12-12)

| # | Domanda | Decisione |
| :---: | :--- | :--- |
| 1 | Pending annullati nello storico? | **No** — solo `confirmed` |
| 2 | Import SuperSaaS? | **Sì** — inclusi se in `bookings` |
| 3 | Cosa prefill? | **Sala, data (giorno), orario, durata, band** (+ extras); modulo **tutto modificabile** |
| 4 | Priorità match | **Giorno settimana → sala → orario** (incastro A→E) |
| 5 | Ricorrenza? | **No** — confermato |
| 6 | Memoria vs Last minute | Memoria **sopra** LM |
| 7 | Ship web-only fase 1 | **Sì**; mobile fase 2 |

**Ancora da scegliere prima di code:** durata se regole sala cambiate (clamp silenzioso vs messaggio in modulo) — default implementazione: **clamp** + nota se durata corretta.

Quando Mauro approva implementazione: `STATUS: ATTIVA` nello stesso PR del codice + mappe skill.