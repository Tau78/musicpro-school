# Prenotazioni — decisioni prodotto (da AskQuestion)

Registro risposte ai form tappable. Aggiornare dopo ogni batch.

**Fonte:** [`.cursor/askquestion/prenotazione-sala-musica-insieme.md`](../.cursor/askquestion/prenotazione-sala-musica-insieme.md)

**Agente ripresa:** `bc-01a1bb56-af32-707a-ab28-41bab7eb36c5` → chat locale `cursor/prenotazione-sala-musica-insieme-9bd7`

---

## Stato avanzamento

| Batch | Focus | Stato | Data |
|-------|--------|-------|------|
| 1 | Musica di Insieme — scope e regole | ☑ | 2026-11-29 |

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