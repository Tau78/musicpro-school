# Play Console — immagini scheda Store (it-IT)

Package: `it.musicproeventi.school`  
**Logo SoT (Drive):** `~/Library/CloudStorage/GoogleDrive-andreoni.mauro@gmail.com/Drive condivisi/MusicPro/MusicPro/Pubblicità/Logos` — vedi `docs/assets/school/README.md`.  
Icona Play: da `…/2017/BIANCO/SCHOOL/MusicPro School.png` → `icon-512.png` (navy `#1e3a5f`).  
Screenshot sorgente: `store/ios/screenshots/` (sanitize con script). Feature: wordmark BIANCO su navy.  
Niente upload automatico: caricare a mano in Play Console → Scheda Store.

## File

| File | Size | Slot Play Console |
| --- | --- | --- |
| `icon-512.png` | 512×512 | Icona ad alta risoluzione |
| `feature-graphic-1024x500.png` | 1024×500 | Grafica funzione (feature graphic) |
| `phoneScreenshots/01-shell.png` | 1080×1920 | Shell / caricamento |
| `phoneScreenshots/02-area-personale.png` | 1080×1920 | Area personale — solo «Demo» al posto del nome |
| `phoneScreenshots/04-lezioni.png` | 1080×1920 | Lezioni — Alfa/Beta Demo al posto dei nomi |

## Note

- Screenshot telefono: rigenera da capture con `python3 scripts/compose-play-screenshots-sanitize.py` (DEMO, letterbox navy `#0B1F3A` 1080×1920).
- Icona Play (512): `python3 scripts/compose-play-icon-school.py` — scheda Store.
- Icona **in-app** (launcher): `python3 scripts/compose-android-launcher-icons.py` — mipmap + adaptive; dopo cambio, rebuild AAB e upload Play.
- Feature graphic: `python3 scripts/compose-play-feature-graphic.py` (stesso wordmark BIANCO su navy, solo logo).
- Per Play servono almeno **2** screenshot telefono; set attuale: shell + area personale + lezioni.
