# Prenotazioni — decisioni prodotto (da AskQuestion)

Registro risposte ai form tappable. Aggiornare dopo ogni batch.

**Fonte:** [`.cursor/askquestion/prenotazione-sala-musica-insieme.md`](../.cursor/askquestion/prenotazione-sala-musica-insieme.md)

**Agente ripresa:** `bc-01a1bb56-af32-707a-ab28-41bab7eb36c5` → chat locale `cursor/prenotazione-sala-musica-insieme-9bd7`

---

## Stato avanzamento

| Batch | Focus | Stato | Data |
|-------|--------|-------|------|
| 1 | Musica di Insieme — scope e regole | ☑ | 2026-11-29 |
| 2 | Band sale prova — rollout 2027 | ☑ | 2027-01-01 |

---

## Batch 2 — Band sale prova (2027-01-01)

| ID | Scelta | Note |
|----|--------|------|
| `rollout_jan` | **Gennaio facoltativo** | CTA + Band opzionale; messaggio *fino a fine gennaio prenoti come oggi*. |
| `rollout_feb` | **1 febbraio obbligatorio** | Step modalità; no «solo» in fascia normale senza PROVI. |
| `mode_provi` | **PROVI da solo** | Flusso esistente; unica eccezione al gruppo. |
| `mode_group` | **Provo con Band** | Band prenotabile a cui appartengo **oppure** scegli associati (≥2) → a fine prenotazione *Salva come Band?* + nome; poi tutti i membri la vedono nel wizard. |
| `band_min_members` | **Minimo 2** | No band monocomponente; pannello info morbido su iscrizione/quote e verifica accessi in sede. |
| `copy_ui` | Banner + pannello | Vedi [`plans/band-rollout-2027-PLAN.md`](./plans/band-rollout-2027-PLAN.md). |
| `musica_insieme` | **Invariato batch 1** | Policy ibrida MI resta separata dal wizard standard. |

Piano: [`plans/band-rollout-2027-PLAN.md`](./plans/band-rollout-2027-PLAN.md).

---

## Batch 1 — 2026-11-29

| ID | Scelta | Note |
|----|--------|------|
| `feature_meaning` | **Solo il docente di Musica di Insieme** può aprire questo tipo di prenotazione. Modello simile a una **prova** in sala; **il docente non paga**; **gli invitati sì** (quota/pagamento loro). | Non è il corso-lezione interno: è prenotazione sala dedicata al titolare materia `musica-di-insieme` (`lesson_subjects` / `teacher_subjects`). |
| `band_policy` | **Ibrido** | Se il gruppo ha già una BAND usabile → step band; altrimenti companion + inviti come oggi. |
| `quota_check` | **Lookup nome + invito** | Come `BookingCompanionInvite` e `/api/prenotazioni/companion-invites`. |
| `pricing` | **Ognuno versa per sé**; docente a **€ 0**. | Serve modello multi-pagante (oggi una prenotazione = un pagante Nexi/crediti). |
| `ship_where` | **Web `/prenotazioni`** e **admin** (prenotazione al volo / calendario staff) | Parità Expo dopo web + smoke. |

---

## Implicazioni tecniche (sintesi)

Vedi piano dettagliato: [`PIANO_PRENOTAZIONE_MUSICA_INSIEME.md`](./PIANO_PRENOTAZIONE_MUSICA_INSIEME.md).

- Gate docente: materia **Musica di Insieme** (`slug` `musica-di-insieme`) o ruolo staff in delega.
- Nuovo **kind** prenotazione (es. `musica_insieme`) distinto da `band` / `provi_da_solo`.
- Host: prenotazione confermata senza checkout; slot bloccati come prova.
- Partecipanti: righe collegate + link pagamento individuali (Nexi/crediti), crediti proporzionali al tempo sala condiviso.
- Admin: stesso flusso nel dialog calendario / quick booking.