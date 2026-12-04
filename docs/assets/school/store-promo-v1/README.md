# Store promo 9:16 — set v1

Dieci tavole **1080×1920** per Play / App Store / social. Template HTML/CSS: `scripts/compose-store-promo.mjs` + `manifest.json` (sottotitolo **25px**, +20% sul pilota).

## Rigenera

```bash
# 1. Screenshot reali (Playwright su produzione) → sources/
node scripts/capture-store-promo-screenshots.mjs

# 2. Composizione finale (tutte o una slide)
node scripts/compose-store-promo.mjs --all
node scripts/compose-store-promo.mjs 01_dashboard
```

Richiede `musicpro/.env.local` (Playwright) e Chromium (`npx playwright install chromium` da `musicpro/`).

## File

| Output | Screenshot sorgente |
| --- | --- |
| `01_dashboard.png` | Play `02-area-personale` (Demo → Marco, sala test → Sala Prova A) |
| `02_prenotazioni.png` | Live `/prenotazioni` + flusso sala |
| `03_pacchetti_lezioni.png` | Live dashboard pacchetti, fallback Play dashboard finché non c’è un 2/4 reale in demo |
| `04_mie_prenotazioni.png` | Live `/prenotazioni/mie` |
| `05_pagamenti_nexi.png` | Live `/dashboard/shop` |
| `06_docenti.png` | Play `04-lezioni` (presenze docente) |
| `07_famiglie_tutori.png` | Live `/dashboard/rette` |
| `08_mercatino.png` | Live `/dashboard/market` |
| `09_band.png` | Live `/dashboard/band` |
| `10_profilo.png` | Live `/dashboard/impostazioni` |

Sanitize testi: DOM in capture + `scripts/sanitize-promo-screenshot-text.py` (OCR). Non committare i PNG se non richiesto.