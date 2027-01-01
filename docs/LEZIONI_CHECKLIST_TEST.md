# Checklist test lezioni (15 passi)

**Account:** docente `andreoni.mauro@gmail.com` · allievo test `mauro.andreoni@gmail.com` (`is_test_account`)  
**Sala:** solo **Sala test lezioni** (`sandbox-test`)  
**Smoke:** `npm run smoke:lesson-pack` · `npm run smoke:lezioni` · live: `npm run smoke:lezioni:live`  
**E2E dati test:** `npm run test:lezioni-checklist-e2e` (corso `E2E CHECKLIST Pack Test`, solo sandbox + `mauro.andreoni@gmail.com`)

| # | Step | Esito |
|---|------|-------|
| 1 | DB allineato (`095`, `099` sala test, `100` wallet pack, `101` sezionale TEST) + deploy web | ☑ auto |
| 2 | Rubrica: allievo test con flag **Account test** attivo | ☑ auto |
| 3 | Crea corso individuale test (docente Andreoni, sala test, prezzo > 0) | ☑ `npm run test:lezioni-checklist-e2e` |
| 4 | Iscrivi solo `mauro.andreoni@gmail.com` | ☑ auto |
| 5 | Approva corso (staff) o crea come staff già attivo | ☑ auto (`attivo`) |
| 6 | Piazza 4 lezioni in calendario sulla sala test | ☑ auto |
| 7 | Primo pacchetto: incasso contanti o crediti lezione (+4 ledger) | ☑ auto (contanti + `apply_lesson_pack_payment`) |
| 8 | Lezioni 1–3: presenza **Presente** → consumo −1 ciascuna | ☑ auto |
| 9 | Lezione 4: **Presente** → saldo 0, retta pack **aperta**, email link Nexi all'allievo | ☑ wallet + pack aperto (email: manuale/UI) |
| 10 | Rette: verifica riga pack; link `/api/lezioni/checkout` → pagina Nexi (test) | ☐ manuale browser |
| 11 | Dopo pagamento Nexi test: +4 crediti, retta chiusa/allocata | ☑ auto (`apply_nexi_payment` simulato) |
| 12 | Sollecito: imposta scadenza passata + cron o invio manuale → mail su mauro.andreoni | ☐ manuale |
| 13 | Ricevuta incasso: codice **TEST/n/anno** (non S/) | ☑ es. `TEST/3/2026` |
| 14 | Notula mese docente test: serie **TEST** in bozza | ☐ manuale (se docente flag test) |
| 15 | Fine test: elimina righe `fiscal_receipts` section TEST + notule `document_series=TEST` | ☐ quando chiudi ciclo |

## Automazione

- Alla **4ª presenza** confermata: RPC wallet apre retta + UI chiama `/api/lezioni/pack-payment/request` (link Nexi + email).
- Prenotazioni sala live **non** usano la sala test (associati non la vedono).

## Pulizia dati test

```sql
DELETE FROM public.fiscal_receipt_lines
WHERE receipt_id IN (SELECT id FROM public.fiscal_receipts WHERE section = 'TEST');
DELETE FROM public.fiscal_receipts WHERE section = 'TEST';
DELETE FROM public.lesson_payroll_lines
WHERE payroll_id IN (SELECT id FROM public.lesson_payrolls WHERE document_series = 'TEST');
DELETE FROM public.lesson_payrolls WHERE document_series = 'TEST';
```
