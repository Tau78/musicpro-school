# AskQuestion — Prenotazione sala «musica insieme»

**Ripresa da:** agente `bc-01a1bb56-af32-707a-ab28-41bab7eb36c5`  
**Stato codice (main):** wizard `/prenotazioni` con tipo sessione band / PROVI DA SOLO, `BookingCompanionInvite` («Chi ci sarà con te?»), flag admin `booking_band_required` (oggi di solito off), Nexi/crediti, ruolo Collaboratore.

**Comando:** `#askquestion prenotazione musica insieme` → Batch **1** (questo file).

**Batch 1:** ☑ registrato 2026-11-29 → [`docs/PRENOTAZIONI_PRODOTTO_DECISIONS.md`](../../docs/PRENOTAZIONI_PRODOTTO_DECISIONS.md)

---

## Batch 1 — Scope e regole (obbligatorio)

| ID | Domanda | Tipo | Opzioni |
|----|---------|------|---------|
| `feature_meaning` | Cosa intendi con **prenotazione sala musica insieme**? | single | Sala con più persone **senza** band formale — uso il blocco companion oggi (consigliato) · Nuovo tipo sessione nel wizard (terza opzione oltre band / PROVI DA SOLO) · Legare il corso lezioni **Musica di Insieme** alla prenotazione sala · Solo migliorare copy/UX del companion esistente · Altro (lo scrivo in chat) |
| `band_policy` | Obbligo **BAND** per chi suona in più? | single | **No** band obbligatoria: prenotazione personale + dichiarazione/inviti companion (consigliato) · Sì: attivare `booking_band_required` e solo band ufficiali · Ibrido: band se esiste, altrimenti companion · Altro (lo scrivo in chat) |
| `quota_check` | Quota associativa dei compagni | single | Lookup nome+cognome + email invito se serve quota (come oggi) (consigliato) · Blocco pagamento finché ogni compagno non risulta ok · Solo checkbox autodichiarazione del prenotante · Altro (lo scrivo in chat) |
| `pricing` | Prezzo quando siete in più in sala | single | Un pagante, tariffa sala normale (consigliato) · Tariffa × numero persone dichiarate · Sconto ensemble dedicato (config admin) · Altro (lo scrivo in chat) |
| `ship_where` | Dove implementare per primo | single | Solo web `/prenotazioni` (consigliato) · Web + tab Expo `prenotazioni` in parità · Solo admin (prenotazione al volo segreteria) · Altro (lo scrivo in chat) |

---

## Per l’agente

1. Dopo le risposte: creare/aggiornare `docs/PRENOTAZIONI_PRODOTTO_DECISIONS.md` (tabella ID → scelta).
2. Branch lavoro: `cursor/prenotazione-sala-musica-insieme-9bd7`.
3. Nessun VAI finché Mauro non lo chiede.