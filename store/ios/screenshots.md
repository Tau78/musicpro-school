# Screenshot — App Store (MusicPro School)

Guideline **2.3.3**: app **in uso**, non splash / schermata vuota / solo logo. Niente testo TEST, REVIEW, SMOKE, Lorem, password in chiaro, errori di rete.

Formato: PNG o JPEG, **senza alpha**.

## iPhone — dimensioni accettate

| Orientamento | Pixel |
| --- | --- |
| Verticale | **1242 × 2688** |
| Orizzontale | **2688 × 1242** |
| Verticale | **1284 × 2778** |
| Orizzontale | **2778 × 1284** |

Cartelle: `store/ios/screenshots/1242x2688/`, `store/ios/screenshots/1284x2778/`

## iPad 13″ (obbligatorio se l’app gira su iPad)

| Orientamento | Pixel |
| --- | --- |
| Verticale | **2064 × 2752** (consigliato) |
| Orizzontale | **2752 × 2064** |
| Alternativa | **2048 × 2732** / **2732 × 2048** |

Cartella: `store/ios/screenshots/ipad-13-2064x2752/`

## Shot list (file in ogni cartella size)

| # | File | Contenuto |
| --- | --- | --- |
| 1 | `01-accedi.png` | Accedi |
| 2 | `02-area-personale.png` | Area personale (vista associato) |
| 3 | `03-prenotazioni.png` | Prenotazioni |
| 4 | `04-lezioni.png` | Lezioni |
| 5 | `05-prenota-sala.png` | Prenota sala |

Niente TEST/REVIEW/SMOKE, niente banner TestFlight. Rigenera: `node scripts/asc-capture-screenshots.mjs` → upload `ASC_VERSION_STRING=1.1.1 node scripts/asc-screenshots-upload.mjs` (versione **PREPARE_FOR_SUBMISSION**; la 1.1.0 live non è modificabile via API). Video: solo se Apple lo chiede in Resolution Center.
