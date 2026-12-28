# Store release

`#release` / skill `.cursor/skills/store-release`. TestFlight = `npm run testflight` → guscio nativo `school-shell/` (WKWebView → `https://school.musicproeventi.it/dashboard`). Xcode locale, niente Expo/EAS. ≠ Submit for Review.
Metadati ASC: `store/ios/` + `bash scripts/asc-metadata.sh`. Submit: `bash scripts/asc-submit.sh` solo a pacchetto completo.
Segreti: skill `secrets.md` / `~/.app-store/asc-api/`. Telefono pubblico `+393716752550`.

# File grafici

Banner, card, icone, foto sale, screenshot: skill `file-grafici` (`.cursor/skills/file-grafici/` o `~/.cursor/skills/file-grafici/`). In questo repo l’agente è il grafico e usa **sempre ONDA** (`~/.cursor/skills/onda/`).

# School (dominio)

Skill `/school` — user store `skills/school/` (MAP_REPO, MAP_DATA, RELEASE); puntatore `.cursor/skills/school/`. Auto-update: `.cursor/rules/skill-map-auto-update.mdc`.

# Agent inbox

A inizio sessione leggi `docs/AGENT_INBOX.md` (voci senza `✓ letto`). Pagamenti Nexi: anche `docs/NEXI_MIGRATION.md`.

# Pulizia chat Cursor

Skill `.cursor/skills/cursor-chat-purge/` — `npm run cursor-purge-chats` (opz. `--dry-run`, `--open-delete-dialog`). Script: `scripts/cursor/purge_old_agent_transcripts.sh`.
