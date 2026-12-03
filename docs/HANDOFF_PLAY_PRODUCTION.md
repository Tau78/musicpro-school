# Handoff — Google Play Production (MusicPro School)

**Data:** 2026-12-03 (Europe/Rome)  
**Package:** `it.musicproeventi.school`  
**Obiettivo:** prima pubblicazione **pubblica** su Play (iOS resta **Unlisted**).

---

## Stato rapido

| Pezzo | Stato |
| --- | --- |
| AAB **1.1.0 (versionCode 2)** | Upload OK su **internal**; **promosso** su **production** (bozza) via API |
| `targetSdk` / `compileSdk` | **36** in `school-shell-android/app/build.gradle.kts` |
| AAB stabile Mac | `~/.config/musicpro-school/dist/musicpro-school-1.1.0-2.aab` |
| Service account | `~/.config/rewavier/play-service-account.json` (`musicpro-play-submit@rewavier-app.iam.gserviceaccount.com`) |
| Script promote (no re-upload) | `PLAY_SKIP_UPLOAD=1` + `PLAY_VERSION_CODE=2` — commit **0718cbb** su `main` |
| Link Play store | **404** fino a production approvata e live |
| Link iOS | https://apps.apple.com/it/app/musicpro-school/id6806407450 |
| Landing / sito | `https://www.musicproeventi.it/appmusicpro/` (Website repo, FTP ok); School PR landing/redirect su branch `cursor/school-app-landing-0e30` / merge da verificare |

---

## Cosa ha fatto l’agente (API)

```bash
PLAY_TRACK=production PLAY_STATUS=draft PLAY_SKIP_UPLOAD=1 PLAY_VERSION_CODE=2 npm run play:submit:yes
```

→ Bundle **2** assegnato a track **production** in **draft** (stesso artifact già su internal).

**Attenzione:** `play-submit.mjs` cerca di default `musicpro-school-1.1.0-1.aab` se esiste; per upload nuovi usare:

```bash
PLAY_AAB=~/.config/musicpro-school/dist/musicpro-school-1.1.0-2.aab npm run play:submit:yes
```

Prossimo binario: bump `versionCode` a **3** in `build.gradle.kts`, `npm run android:aab`, copia in `dist/`.

---

## Cosa sta facendo Mauro (Console — MANUAL)

Checklist tipica dei **5 errori** che bloccavano **Salva** sulla release production (non il riquadro DEX/offuscamento — quelli sono **avvisi**).

### 1. Stato commerciante (account + app)

- **Account:** «Si tratta di un account commerciante» (MusicPro Eventi).
- **Per app:** Norme → **Contenuti app** → conferma commerciante + URL termini/privacy se richiesto.
- Privacy live (200): `https://www.musicproeventi.it/privacy.html`  
  (non usare `/privacy` senza `.html` — 404 sul sito).

### 2. Accesso all’app

- Risposta: **Sì** (login obbligatorio).
- Istruzioni IT per i revisori: login email/password → dashboard, prenotazioni, impostazioni.
- **Demo review** (stesso iOS): `appstore.review@musicproeventi.it` + password **solo** nel campo Console (vedi `store/ios/review-notes.txt`, non committare password).
- **Eliminazione account (5.1.1):** `https://school.musicproeventi.it/login?redirect=%2Fdashboard%2Fimpostazioni` — testi EN/IT in `store/android/PLAY_CONSOLE_COPY.md`

### 3. Altri blocchi frequenti (se ancora rossi)

| Voce | Menu |
| --- | --- |
| Scheda store | Crescita → Scheda principale dello store — testi `store/android/it-IT/`, icona, feature graphic, screenshot `store/android/it-IT/images/` |
| Sicurezza dei dati | Norme → Sicurezza dei dati |
| IARC | Norme → Classificazione contenuti |
| Altri policy forms | Norme → Contenuti app (pubblicità, ID pubblicità, ecc.) |

### 4. Release production (wizard)

1. Note rilascio **it-IT** (formato tag):

```xml
<it-IT>
Prima versione di MusicPro School su Google Play: accedi con il tuo account, consulta l’area personale e prenota le sale prova MusicPro Eventi.
</it-IT>
```

2. **Avanti** → errori **0** → **Salva** / **Invia per revisione**.

---

## Comandi Mac utili

```bash
cd "/Users/mauroandreoni/Cursor/MusicPro School"

# dry-run API
npm run play:submit

# nuovo upload internal
PLAY_AAB=~/.config/musicpro-school/dist/musicpro-school-1.1.0-2.aab \
  PLAY_TRACK=internal npm run play:submit:yes

# promote esistente su production (no upload)
PLAY_TRACK=production PLAY_STATUS=draft \
  PLAY_SKIP_UPLOAD=1 PLAY_VERSION_CODE=2 npm run play:submit:yes

# rebuild AAB
export ANDROID_HOME=/opt/homebrew/share/android-commandlinetools
export JAVA_HOME=/opt/homebrew/opt/openjdk@17
npm run android:aab
```

Playbook esteso: `store/android/PLAY_FIRST_PUBLISH.md`

---

## Repo collegati (opzionale dopo Play verde)

- **School:** push/merge landing app (`SCHOOL_APP_LANDING_URL`, redirect `/app`) se non ancora in prod Vercel.
- **MusicPro Website:** `main` locale `480ff7c` (appmusicpro + nav) — push origin se credenziali ok.

---

## Criterio “fatto”

- Play Console: production **in revisione** o **live** in Italia.
- `https://play.google.com/store/apps/details?id=it.musicproeventi.school` risponde 200.
- Sito: CTA «Scarica l’app» punta a Play + App Store.

---

## Chat locale

Nuova chat corta: `@docs/HANDOFF_PLAY_PRODUCTION.md` + eventuale screenshot errori Play **«Mostra altro»** sotto «5 errori».