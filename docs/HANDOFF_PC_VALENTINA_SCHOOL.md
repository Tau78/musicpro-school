# Handoff — PC Valentina (MUSICPRO-VAL) · MusicPro School

**Data:** 2026-12-28 (Europe/Rome)  
**Per:** agente nel repo **MusicPro School** (configurazione posto segreteria)  
**Contesto Generatore/Cervellone:** allowlist Pulsantiere test + sync Drive già fatti; dettaglio tecnico PC in `Generatore/meta/cervellone-val-pc.json`

---

## Scopo del posto

| Priorità | Uso |
| -------- | --- |
| **1** | **MusicPro School** — Valentina (segretaria): dashboard web, prenotazioni, lezioni, attività amministrative su `https://school.musicproeventi.it` |
| **2** | Windows quotidiano (Chrome, Drive file condivisi, email se prevista) |
| **3 (secondario)** | **Pulsantiere / Cervellone** — PC **bench** per prove overlay (non PC di sala né animatore serata) |

Non trattare questo ferro come «kit animatore completo» in sala: non serve REGIA, non serve patch exe, non pubblicare PLA su Drive da qui senza gate Mauro.

---

## Identità macchina

| Campo | Valore |
| ----- | ------ |
| Hostname | **MUSICPRO-VAL** (ex `DESKTOP-B5R2FCD`, rename 2026-12-28) |
| `machineId` (GUID) | `549792c9-8b62-4989-8e48-7aaef4a94b5d` |
| Etichetta Drive (`machine-labels.json`) | `Valentina — MUSICPRO-VAL (bench Pulsantiere, LAN)` — in seguito si può aggiungere «segretaria / School» se serve in flotta |
| LAN | **192.168.1.39** · `MUSICPRO-VAL.local` |
| Utente Windows | **Il Cervellone** (profilo ancora sotto cartella `Il Cervellone.DESKTOP-B5R2FCD` — normale dopo rename) |
| Google Drive | Lettera **G:** · sync root `G:\Il mio Drive\Cervellone-Sync` |
| Repo meta (Mac) | `/Users/mauroandreoni/Generatore/meta/cervellone-val-pc.json` |

**Bench SSH (solo finché Mauro non chiude il kit):** chiave Mac `~/.ssh/cervellone-bench-MUSICPRO-GABRY`, utente `Il Cervellone@192.168.1.39`. Alla consegna ufficiale segreteria: **rimuovere OpenSSH** (regola kit Cervellone in `Generatore/.cursor/skills/gen-pc-kit/`).

---

## Già fatto (sessione Generatore 2026-12-28)

- Rinomina host **MUSICPRO-VAL** + report su Drive (`rinomina-musicpro-val-risultato.txt`).
- **Cervellone-Sync** installato: task `CervelloneDriveSync`, crealink/quiz/media, idle, reel `main.dat`, wallpaper, harvest Played.
- **Pulsantiere** in allowlist (`pulsantiere-live.json`, job `install-pulsantiere --machine val`):
  - File in `%LOCALAPPDATA%\MusicPro\BonusCalcolatrice\`
  - `BonusCalcolatrice.authorized` = `val`
  - Task **MusicProBonusCalcolatrice** all’accesso
  - Watchdog attivo; overlay quando **Il Cervellone** è aperto
  - SHA256 exe locale già in `bonus-exe-profiles.json` → BONUS RAM ok con gioco aperto
- Fix applicati sul sync script: gate «Test PC» non deve scattare su etichetta «Pulsantiere»; task pianificato con `Register-ScheduledTask` (path utente con spazio).

**Non assumere** che barra, desktop, Chrome predefinito, debloat, alimentazione e AnyDesk siano già allineati al PC Mauro — verificare in sede.

---

## Lavoro School (agente repo School) — checklist suggerita

Usa skill **`/school`** e `docs/AGENT_INBOX.md` del monorepo School.

### Già fatto (School 2026-12-28)

- Scorciatoia **MusicPro School Admin** → Chrome apre `https://school.musicproeventi.it/admin` su **desktop** e in **barra applicazioni** (SSH `MUSICPRO-VAL` / `192.168.1.39`). Script ripetibile: `scripts/pc-valentina/school-admin-shortcuts.ps1`.
- Se l’icona in barra non compare subito: logout/login o riavvio Explorer sulla postazione.
- **Chrome predefinito** (`https` → `ChromeHTML`). **Edge:** `msedge.exe` assente sul PC; script `scripts/pc-valentina/chrome-default-remove-edge.ps1`.
- **Account Valentina** `valentinabellu82@gmail.com` — ruolo **`segreteria`** (già in DB), password reimpostata via service role. Copia locale (gitignored): `scripts/pc-valentina/.credentials.local`. Ripeti: `node scripts/pc-valentina/setup-segreteria-user.mjs <email>`.
- **Chrome UX:** preferiti in barra (homepage + admin), ripristino sessione all’avvio. **PWA:** dopo deploy con `manifest.ts` + `sw.js`, usare «Installa MusicPro School» (alternativa a `--app` / collegamento manuale). Login sessione: `generate-login-link.mjs` + `open-login-link.ps1` sul PC (link monouso). Script batch: `chrome-school-pwa-bookmarks.ps1`.
- **Avvio Windows:** collegamento in cartella Startup → admin **a schermo intero** (`chrome-school-startup-fullscreen.ps1`). Usa il profilo Chrome dove Valentina ha già fatto login con password.
- **Chrome / «Benvenuto Cervellone»:** il saluto veniva dall’account Google `cervellonegenova@gmail.com` nel browser (non da School). Profilo Chrome rinominato **Valentina**, account Google rimossi da Chrome (`patch-chrome-profile-segreteria.mjs`). Login School resta `valentinabellu82@gmail.com` → in admin deve comparire **Ciao Valentina**.
- **Avatar Windows:** `MusicPro-School-user-448.jpg` in `C:\Users\Public\` + registro account picture (PNG spesso non compare in login Win11).
- **Barra applicazioni (2026-12-30):** script `scripts/pc-valentina/pin-taskbar-segreteria.ps1` — **MusicPro School** (finestra app `/admin`) + **Scuola Semplice** (`https://musicproeventi.scuolasemplice.it/login`). Su Win11 il pin via cartella non basta: lo script usa verbo «Aggiungi alla barra» e refresh Explorer. Se il PC non è in LAN: copia lo script su `C:\Users\Public\` ed eseguilo loggati come **Vale**.
- **Debloat segreteria (2026-12-30):** `debloat-segreteria-vale.ps1` + report `audit-startup.ps1` → `C:\Users\Public\audit-startup-last.txt`. Disabilitati task Pulsantiere/idle/lab; rimossi collegamenti barra animatore; Appx consumer (Xbox, Your Phone, ecc.). **Tenuti:** School avvio, Chrome, Drive, `CervelloneDriveSync` (lettera G:).
- **Debloat passata 2–3:** AnyDesk rimosso; `debloat-segreteria-pass3.ps1` / `debloat-segreteria-pass3-finish.ps1` — Win11 Installation Assistant, Adobe Acrobat + Refresh Manager, task update Adobe, **stisvc** disabilitato, Appx Copilot/Bing/Dev Home/OneNote/Xbox residui dove presenti. Log: `C:\Users\Public\debloat-pass3-last.txt`.

### Accesso prodotto

1. **Browser:** Chrome (installare / rendere predefinito se ancora Edge).
2. **Homepage fissa o segnalibro:** `https://school.musicproeventi.it` (login associato/staff — account e ruolo da definire con Mauro, non inventare credenziali). *(Admin: usare collegamento desktop/barra.)*
3. **Verifica login reale** con l’utente di Valentina (dashboard, prenotazioni, eventuale backoffice se ha ruolo staff).
4. **App mobile opzionale:** se Valentina userà telefono, Play/App Store **MusicPro School** (`it.musicproeventi.school`) — fuori perimetro PC, ma utile in onboarding.
5. **PWA / collegamento desktop:** valutare «Installa app» da Chrome per accesso rapido (solo UX, niente deploy).

### Posto segreteria (da chiarire con Mauro se non in repo)

- Stampante / PDF / scanner per iscrizioni e moduli.
- Accesso **iscrizione** `https://iscrizione.musicproeventi.it` se serve invio link ai genitori.
- Email / calendario (Google Workspace vs account locale) — **non** nel repo Generatore.
- Permessi Supabase / ruolo School: eventuali migration o seed ruolo «segretaria» vanno nel perimetro `school-data` / `school-admin`, non su Generatore.

### Smoke minimi School (dopo configurazione browser)

Dalla root MusicPro School, smoke pertinenti da `package.json` solo se tocchi codice; per solo setup PC basta prove manuali:

- Login → dashboard senza errori console bloccanti.
- Una flow tipica segreteria (es. elenco prenotazioni o anagrafica — path da Mauro).

### Fuori perimetro School (non aprire ticket qui)

- Deploy Vercel / migration Supabase School → VAI e skill repo School.
- Cervellone PLA, reel flotta, Pulsantiere publish → repo **Generatore**, gate Drive.

---

## Lavoro Windows condiviso (se serve ancora sul PC)

Riferimento operativo: `Generatore/.cursor/skills/gen-pc-kit/SKILL.md` e `COMANDI.md` — adattare a **segretaria**, non copiare tutta la barra «serata» se superflua.

| Voce | Obiettivo segreteria |
| ---- | -------------------- |
| Alimentazione | Standby/schermo spenti off; piano prestazioni |
| Chrome | Predefinito; in barra |
| Google Drive | Già presente; collegamento in barra se usato ogni giorno |
| Desktop | Pulito (no file sparsi, icone sistema come Mauro se vuoi coerenza) |
| Barra | **Non obbligatorio** Il Cervellone / VLC / Editor Manches se Valentina lavora solo School — tenere solo ciò che usa |
| Il Cervellone 4 + PULSANTIERE | Restano per **test** Pulsantiere; non forzare in onboarding Valentina se non serve |
| Spotify | Installato ok; fuori da barra e da avvio automatico |
| AnyDesk | Utile assistenza remota segreteria; password unattended solo su NAS kit, mai in git |
| SSH | Chiudere kit: disinstallare OpenSSH prima della consegna |

---

## Comandi Mac utili (cross-repo, finché LAN/SSH attivi)

```bash
# Generatore — publish solo script/overlay (già autorizzato standing)
cd /Users/mauroandreoni/Generatore
python3 scripts/pla/sync_to_drive.py --bonus-only
npm run cervellone-job -- install-pulsantiere --machine val

# Sync immediato sul PC (bench)
ssh -i ~/.ssh/cervellone-bench-MUSICPRO-GABRY -o BatchMode=yes \
  "Il Cervellone@192.168.1.39" \
  "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden \
   -File C:\\ProgramData\\CervelloneDelta\\Run-CervelloneDriveSync.ps1"
```

Report sync: `Cervellone-Sync/sync-runs/` e `jobs/inbox/549792c9-8b62-4989-8e48-7aaef4a94b5d/` su Drive.

---

## Aggiornamenti etichetta flotta (opzionale, repo Generatore)

Se in futuro il PC deve comparire chiaramente come segreteria School nelle run sync:

- `Generatore/scripts/pla/windows/machine-labels.json` → es.  
  `Valentina — MUSICPRO-VAL (segretaria School; bench Pulsantiere)`
- `python3 scripts/pla/sync_to_drive.py --bonus-only` (solo `meta/machine-labels.json`)

---

## Confusioni da evitare

| Non è | È |
| ----- | - |
| PC **Test** flotta (`ff79d305…`, `WIN-R00JJ6EVQOQ`) | GUID **549792c9…**, hostname **MUSICPRO-VAL** |
| Dell **MusicPro-Gabry** (kit Gabri, evento) | HP ex-Gabry, meta `cervellone-val-pc.json` |
| PC sala Mauro / Christian (Pulsantiere produzione) | Bench Pulsantiere + **uso primario School** |

---

## File da aprire nel primo turno (School)

1. Questo handoff.
2. `docs/AGENT_INBOX.md` (School).
3. `.cursor/skills/school/SKILL.md` (o skill globale `/school`).
4. Se serve contesto Cervellone solo per Pulsantiere: `@Generatore/meta/cervellone-val-pc.json` e `Generatore/DOCS/cervellone/` (workspace separato).

**Prompt suggerito in chat School:**

> Configura il PC Valentina (MUSICPRO-VAL) per uso quotidiano MusicPro School seguendo `docs/HANDOFF_PC_VALENTINA_SCHOOL.md`. Parti da Chrome e login school.musicproeventi.it; chiedi ad Mauro account/ruolo se mancano.