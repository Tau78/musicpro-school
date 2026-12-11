# Prenotazioni sale — memoria associato («come l’ultima volta»)

```
STATUS: DRAFT (NON IMPLEMENTARE)
```

Piano prodotto + tecnico per chip che **ricordano** sale e abitudini orarie del socio, con proposta di **slot libero uguale o simile**.  
Fino a promozione **ATTIVA** nelle mappe skill: **nessun** codice UI/API aggiuntivo oltre a questo doc.

**Riferimento audit:** sessione 2026-12-11 (wizard `/prenotazioni`, `listMyBookings`, `smart-slot-search`, pattern `LastMinuteQuickPicks`).

---

## Problema e obiettivo

| Oggi | Dopo (obiettivo) |
| :--- | :--- |
| Ogni prenotazione riparte da zero: sala, durata, scroll slot | Il wizard propone **2–4 scelte rapide** derivate dallo storico |
| Time-first aiuta solo se l’utente **sa** già data/ora | La **memoria** precompila sala + durata + candidato slot sul giorno scelto |
| Mobile non ha time-first | Stesso blocco chip compensa il flusso lineare |

**Obiettivo misurabile:** ridurre passi e tempo fino a conferma per soci con ≥2 prenotazioni sala negli ultimi 12 mesi; aumentare % prenotazioni che toccano una chip memoria.

**Non obiettivo:** ricorrenza automatica («ogni martedì»), raccomandazioni ML, preferenze esplicite salvate dall’utente (fase 1).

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
- `status` ∈ `{ confirmed, pending }` con slot che **occupa** oggi (`bookingOccupiesSlot` lato TS per pending non scaduti)
- `start_at` negli ultimi **365 giorni** (Roma)
- Sala ancora `active` / prenotabile in `listRooms`

Esclusione esplicita:

- `status = cancelled`
- Prenotazioni `pending` scadute (non occupano slot)
- Eventuali import legacy: includere `source = booking|calendar`; se in futuro si marca `external_source`, valutare filtro in fase 2

### Ranking sale (per chip «spesso qui»)

Per ogni `room_id`:

1. Conteggio prenotazioni valide nel periodo
2. Tie-break: `max(start_at)` più recente

Mostrare fino a **3 sale** con conteggio ≥ **2**, oppure **1 sala** se conteggio ≥ **1** e nessun’altra sala (socio mono-sala).

### «Ultima volta» per sala

Per la sala S: ultima prenotazione valida (max `start_at`), da cui derivare:

- `duration_minutes` (o delta `end_at - start_at`)
- Ora locale Roma: `HH:mm` inizio
- Giorno settimana (lun…dom) — solo per copy, non per vincolare data

### Slot «uguale o simile»

Dato giorno D scelto dall’utente (default oggi se lead time ok, altrimenti primo giorno prenotabile):

1. `getRoomAvailability` / `fetchRoomAvailability` per sala S, data D, durata = ultima durata (clamp `room.min/max`)
2. Tra slot `available` e prenotabili (`leadTime` ≠ `too_late`):
   - **Primario:** stessa `HH:mm` dello storico su D
   - **Secondario:** `pickClosestSlot` con `preferredTime` = storico, flex implicito **120 min** (riuso logica time-first, non espone flex all’utente in MVP)
3. Se nessuno libero: chip resta valida per **sala + durata**; badge slot assente con copy «scegli orario» (non nascondere la chip)

**Copy onesto:** mai promettere «stesso slot» senza verifica availability; usare **«orario simile»** o **«come l’ultima volta (~18:00)»**.

---

## UX — posizione e comportamento

### Web (`/prenotazioni`, wizard `room_first` default)

Blocco **`BookingMemoryQuickPicks`** (nome lavorativo) **sopra** griglia sale, **sotto** titolo step sala (o sotto LM se entrambi visibili: **memoria prima**, LM dopo — abitudine vs promo).

| Tipo chip | Label (IT) | Tap |
| :--- | :--- | :--- |
| Sala abituale | `{NomeSala}` + sottotitolo «Prenotata {N} volte» se N≥2 | `selectedRoomId`, prefill `durationMinutes`, resta su step data/slot |
| Ultima in quella sala | «Come l’ultima volta» · `{sala}` · `~{HH:mm}` · `{durata}` | Come sopra + se giorno corrente selezionato, **scroll/evidenzia** slot candidato (`data-memory-slot`) |
| Nessuno storico | — | Non renderizzare il blocco (no placeholder vuoto) |

**Interazione wizard:** stesso pattern di `applyLastMinuteQuickPick` in `prenotazioni/page.tsx` — un handler `applyBookingMemoryPick` che imposta stato e eventualmente salta sottopassi già soddisfatti (durata).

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
| Chip ultima volta | **Come l’ultima volta** — `{roomName}`, ~{HH:mm}, {duration} min |
| Slot trovato | Badge sullo slot: **Simile all’ultima volta** |
| Slot non trovato quel giorno | Hint sotto griglia slot: «Nessun orario simile libero in questa data. Scegli un altro slot.» |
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

### Slot candidato

- **Client:** dopo scelta data, chiamata availability esistente + `pickClosestSlot` (`smart-slot-search.ts`)
- **Non** persistere slot suggerito lato server fino a tap prenota (evita race con realtime `subscribeToBookings`)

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
| **1** | Web room_first: hint query + chip + highlight slot | E2E manuale socio con storico; chip nascosta senza dati |
| **1.5** | Web time_first: prefill preferredTime da ultima sala top | Coerente con `loadSmartRooms` |
| **2** | Mobile parità chip + API | Stesso JSON hint; smoke prenotazioni mobile |
| **3** | Prefill band / microfoni / extras da ultima in sala (se regole lo consentono) | Non bypass `BAND_REQUIRED` / PROVI |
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
3. Slot storico occupato → hint «nessun orario simile» + altri slot selezionabili
4. Pending pagamento altrui non deve influenzare **proprio** hint
5. LM + memoria insieme senza overlap visivo confuso

---

## Fuori scope

- Ricorrenza / «ripeti ogni settimana»
- Notifiche push «il tuo solito slot è libero»
- Suggerire **altra sala** se la abituale è piena (cross-room optimization)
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

## Decisioni aperte (risolvere prima di ONDA fase 1)

1. **Pending propri** annullati: includerli nello storico finché non scadono? (Proposta: **sì** se occupano slot; **no** dopo `cancelled`.)
2. **Durata** se ultima prenotazione usava tariffa / regole ora dismesse: clamp silenzioso vs messaggio?
3. **Ordine** rispetto a Last minute: memoria sopra LM (proposta: **sì**).
4. Ship **web-only** fase 1 senza mobile: accettabile? (Proposta: **sì**, con fase 2 entro stesso epic se priorità mobile alta.)

Quando le decisioni sono chiuse e Mauro approva implementazione: cambiare header a `STATUS: ATTIVA` e aggiornare mappe skill nello stesso PR del codice.