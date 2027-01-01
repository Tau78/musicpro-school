# Band — rollout gennaio / febbraio 2027

**STATUS: ATTIVA (IN IMPLEMENTAZIONE — luce verde 2027-01-01)**  
**Ultimo allineamento prodotto:** 2027-01-01 (Mauro). **1 feb:** obbligatorietà automatica in app (`isBandBookingMandatoryRome`), senza solo toggle admin.

Piano implementativo: vedi backlog ONDA in fondo. Registro decisioni: [`PRENOTAZIONI_PRODOTTO_DECISIONS.md`](../PRENOTAZIONI_PRODOTTO_DECISIONS.md) batch 2.

---

## Calendario

| Fase | Periodo | Comportamento |
|------|---------|----------------|
| **Allineamento** | Tutto **gennaio 2027** | CTA + Band facoltativa in prenotazione; *«Fino a fine gennaio puoi ancora prenotare come oggi»*. |
| **Operativo** | Dal **1 febbraio 2027** (Europe/Rome) | Step modalità obbligatorio; gruppo via Band o associati → salva Band; solo **PROVI da solo** esente. |

---

## Copy UI (bloccato)

### Banner (breve)

- **Titolo:** Allineati alla novità  
- **Corpo:** Da **1 febbraio** dovrai indicare chi viene con te in sala durante le prove. Crea già ora la tua **Band** — la prenotazione sarà molto più semplice. **Fino a fine gennaio** puoi ancora prenotare come oggi.  
- **CTA:** **Crea Band** → `/dashboard/band`; **Prenota con Band** → `/prenotazioni` (o step Band quando attivo).  
- **Link:** «Perché questa novità?» → pannello testo lungo sotto.

### Pannello informativo (testo lungo)

> La nostra Associazione tutela, assicura e rispetta ogni associato: per ognuno di voi ci teniamo che sia «casa». Questo significa anche fare le cose per bene ed essere in regola con iscrizione e quote associative. Per questo **da febbraio** gli accessi andranno segnalati per singola persona. Ogni tanto possiamo verificare in sede che gli accessi corrispondano — è per tutelare le sale e chi le usa.

---

## Flusso prenotazione sala (standard, da febbraio)

```text
                    ┌─────────────────────┐
                    │  Slot / sala / …    │
                    └──────────┬──────────┘
                               │
                    ┌──────────▼──────────┐
                    │ Step modalità       │
                    │ PROVI da solo?      │
                    └──────────┬──────────┘
              sì │            │ no
    ┌────────────▼───┐   ┌────▼────────────────────────────┐
    │ Flusso PROVI   │   │ Provo con Band (gruppo)           │
    │ (esistente)    │   │ • Band prenotabile a cui appartengo│
    │ no band/       │   │ • OPPURE: scegli associati (≥2)   │
    │ associati      │   │   → fine: «Salva come Band?»+nome │
    └────────────────┘   └───────────────────────────────────┘
```

### Regole

1. **PROVI da solo** — Unica eccezione al gruppo: flusso attuale (`provi_da_solo`, `band_id` null, no companion obbligatorio). Solo se slot/consenti PROVI.
2. **Senza flag PROVI** — Obbligatorio percorso **gruppo**:
   - Se ho **Band prenotabile** (`listBookableBands`) → la scelgo; RPC `p_band_id` + quote membri.
   - Se **non** ho Band prenotabile → **scegli associati** (reuse lookup companion, ≥ **2 persone** io incluso).
   - **Fine prenotazione:** se ho scelto associati (non Band esistente) e ≥ 2 persone → dialog **«Vuoi salvare come Band?»** + nome → crea `bands` + `band_members`; da quel momento la Band appare nel wizard per tutti i membri (chip / step Band).
3. **Band non monocomponente** — Minimo **2 membri**; copy morbido nel pannello info (verifica accessi in sede).
4. **Niente** prenotazione in fascia normale «solo io» senza PROVI e senza gruppo.

### Gennaio (facoltativo)

- Stesso step Band / CTA dove possibile, con **skip** «continua senza Band» e companion come oggi.
- **Non** attivare solo `booking_band_required` senza UI completa.

---

## Stato codice oggi (gap)

| Pezzo | Stato |
|-------|--------|
| DB/RPC band, PROVI, `booking_band_required` | Pronto |
| `/dashboard/band`, inviti | Pronto |
| Wizard standard `/prenotazioni` | **Manca** step modalità, band su path standard, salva Band post-booking |
| `BandSelectStep` | Solo Musica di Insieme oggi |
| Mobile prenotazioni | WebView parità band (gen banner, feb solo wizard web) |

---

## Backlog ONDA (implementazione)

**Wave B — Gennaio**  
B1 Banner + pannello «Perché» · B2 Step Band opzionale + skip · B3 `bandId` su `createBooking` standard · B4 non togglare `booking_band_required`.

**Wave C — Febbraio**  
C1 Step modalità PROVI vs gruppo · C2 Ramo Band esistente · C3 Ramo associati + API salva Band post-booking (min 2) · C4 Obbligatorietà (flag admin e/o data Rome) · C5 Companion solo nel ramo associati pre-salvataggio; non duplicare con Band selezionata.

**Wave D — Qualità**  
Smoke band + PROVI · Playwright associato · Mobile (WebView o scope) · Aggiornare MAP skill · Runbook segreteria 1 feb.

**Open**  
- ~~Mobile WebView: parità wizard band~~ (Wave D — `(tabs)/prenotazioni` + `AuthenticatedWebSheet`).

---

## Vietato

- `booking_band_required = true` senza step modalità + gruppo / PROVI (blocca wizard attuale).
- Band salvata con **1 solo** membro.