# Handoff — Memoria associato prenotazioni sale

**Data:** 2026-12-14 (Europe/Rome)  
**Per:** Mauro su Mac mini (locale) / agente successivo  
**Repo:** `MusicPro School` → `https://github.com/Tau78/musicpro-school`  
**Piano canonico:** [`docs/plans/booking-memory-PLAN.md`](./plans/booking-memory-PLAN.md)  
**PR piano (mergiata):** [#361](https://github.com/Tau78/musicpro-school/pull/361)

---

## Stato rapido

| Pezzo | Stato |
| :--- | :--- |
| Specifica prodotto + tecnica | ✅ su `main` (`booking-memory-PLAN.md`) |
| Decisioni Mauro (12/12) | ✅ incorporate nel piano |
| Codice UI / API / DB | ✅ **fase 1 web** su branch `cursor/booking-memory-fase1-54c1` |
| Mappe skill user store | Annotate DRAFT (`school-web` MAP_REPO/RELEASE, `school-data` MAP_DATA) |
| Implementazione | **Da avviare** in locale (fase 1 web) |

**Non è ricorrenza.** Tap chip = **proposta** → modulo riepilogo **prefill modificabile** (giorno → sala → orario → durata → band), poi conferma normale.

---

## Setup Mac mini (prima sessione)

```bash
cd "/Users/mauroandreoni/Cursor/MusicPro School"
git fetch origin && git checkout main && git pull origin main
```

Verifica piano presente:

```bash
test -f docs/plans/booking-memory-PLAN.md && head -6 docs/plans/booking-memory-PLAN.md
```

**Skill da caricare** prima di toccare codice (regola `skill-map-auto-update`):

| Dominio | Path user store |
| :--- | :--- |
| School overview | `~/Library/Application Support/Cursor/AgentStores/cursor_agent_stores/u317575614/files/skills/school/` |
| Web wizard | `.../skills/school-web/` |
| DB bookings | `.../skills/school-data/` (+ verticale sale già in `bookings.ts`) |
| API route | `.../skills/school-api/` |
| Ship | `.../skills/onda/` + `scripts/vai.sh` |

Puntatori repo: `.cursor/skills/school-web/SKILL.md`, ecc.

**Inbox:** leggi [`docs/AGENT_INBOX.md`](./AGENT_INBOX.md) (voce `[BOOKING MEMORY]`).

---

## Cosa implementare (fase 1 — web only)

Checklist derivata dal piano; dettaglio completo nel PLAN.

### 1. Database package (`@musicpro/database`)

- [ ] `getMemberBookingMemoryHints(client, memberId, opts?)` in `musicpro/packages/database/src/bookings.ts`
  - Filtri: `confirmed`, `booking_kind=standard`, `source≠lesson`, ultimi 365 gg Roma, no `is_test_account`
  - **Sì** SuperSaaS se riga in `bookings`
  - Output: top 3 sale + `lastBooking` (weekday, HH:mm, duration, bandId, extras)
- [ ] Export tipi `BookingMemoryRoomHint` (serializzabile)

### 2. API

- [ ] `GET /api/prenotazioni/booking-memory` — auth member, JSON `{ rooms: [...] }`
- [ ] Opzionale: cache client `sessionStorage` TTL 10m (copia pattern `last-minute-quick-picks-cache.ts`)

### 3. Logica incastro A→E

- [ ] `resolveBookingMemoryProposal(...)` in `musicpro/apps/web/src/lib/booking/` (nuovo file consigliato)
  - Priorità: **giorno settimana → sala → orario**
  - Fallback: +1h / ±120 min, poi altra sala stesso orario
  - Riutilizza `pickClosestSlot`, `fetchRoomAvailability`

### 4. UI web

- [ ] `BookingMemoryQuickPicks` (chip) — modello: `last-minute-quick-picks.tsx`
- [ ] Sheet/dialog **«La tua proposta»** — prefill sala/data/ora/durata/band, tutto editabile
- [ ] Integrazione `musicpro/apps/web/src/app/prenotazioni/page.tsx`:
  - Blocco **sopra** LM, sopra griglia sale
  - `openBookingMemoryProposal(hint)` (non one-tap conferma)
  - Nascondere se `?musica_insieme=1`
- [ ] RSC: **solo props serializzabili** verso client (regola repo)

### 5. Promozione feature

- [ ] Piano: `STATUS: ATTIVA` nello **stesso PR** del codice
- [ ] Aggiorna mappe skill (2–4 righe): `school-web` MAP_REPO entry chip + route API; `school-api` se route; `school-data` solo se migration (MVP senza)

### 6. Verifica pre-VAI

```bash
npm run lint -w @musicpro/web
npm run smoke:prenotazioni
npm run test:e2e:prenotazioni -w @musicpro/web   # estendere se possibile
```

Casi manuali: vedi sezione Test nel PLAN (6 punti).

---

## Decisioni prodotto già chiuse (non ridiscutere senza Mauro)

| Tema | Decisione |
| :--- | :--- |
| Storico | Solo `confirmed`; no pending annullati; no test account |
| SuperSaaS | Incluso |
| Prefill | Sala, data (weekday→prossima data), orario, durata, band |
| Match | Giorno → sala → orario (tabella A→E nel plan) |
| UX chip | Proposta + modulo modificabile |
| LM | Memoria **sopra** Last minute |
| Mobile | Fase 2 (dopo web) |
| Durata fuori range sala | Default tech: **clamp** + nota in modulo |

---

## File toccati (riferimento rapido)

| Ruolo | Path |
| :--- | :--- |
| Wizard | `musicpro/apps/web/src/app/prenotazioni/page.tsx` |
| Pattern chip LM | `musicpro/apps/web/src/components/prenotazioni/last-minute-quick-picks.tsx` |
| LM apply | `applyLastMinuteQuickPick` nello stesso `page.tsx` (~riga 829) |
| Slot | `musicpro/apps/web/src/lib/booking/smart-slot-search.ts` |
| Availability | `musicpro/apps/web/src/app/api/prenotazioni/availability/route.ts` |
| Dominio | `musicpro/packages/database/src/bookings.ts` |

**Fuori scope fase 1:** `apps/mobile/(tabs)/prenotazioni.tsx`, ricorrenza, push «slot libero».

---

## Come lavorare in locale (consiglio)

1. Nuova chat Cursor su Mac mini, pin `@docs/plans/booking-memory-PLAN.md` + questo handoff.
2. Scrivi **«Implementa fase 1 booking memory secondo piano»** oppure **ONDA** (skill `onda/` esegue wave + smoke).
3. Branch: `cursor/booking-memory-fase1-<suffisso>` da `main`.
4. A fine lavoro: **VAI** solo se smoke verde e Mauro lo chiede esplicitamente (`npm run vai`).

---

## Contesto sessione cloud (12/2026)

- Audit iniziale: storico già in `bookings`, nessuna UI memoria; time-first e LM coprono solo input manuale / promo.
- PR #361: solo documentazione; **nessun codice** mergiato oltre al plan.
- User store skill già annotato DRAFT; il Mac mini vede le stesse mappe se user store è condiviso (stesso account Cursor).

---

## Follow-up opzionali (post fase 1)

- Fase 1.5: chip anche in wizard **time-first** (`loadSmartRooms`)
- Fase 2: parità mobile + stessa API
- Telemetria eventi `booking_memory_*` (nel plan)
- Tabella materializzata hint solo se query lente (fase 4)

**Chiusura handoff:** quando fase 1 è in prod, marca `✓ letto` su voce AGENT_INBOX e aggiorna questo file con SHA deploy.