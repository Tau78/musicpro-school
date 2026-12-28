---
name: cursor-chat-purge
description: >-
  Pulizia chat Cursor di MusicPro School oltre N giorni: transcript agente,
  indice UI locale, dialogo Delete Old Chats. Usa quando l'utente chiede
  ripulire chat vecchie, cronologia, transcript oltre 30 giorni.
---

# Pulizia chat Cursor (School)

Origine script: allineato a Generatore `gen-cursor-chat-purge`.

## Cosa può fare l’agente (automatico)

Dalla root del repo:

```bash
npm run cursor-purge-chats -- --dry-run
npm run cursor-purge-chats
```

Lo script `scripts/cursor/purge_old_agent_transcripts.sh` esegue:

| Fase | Cosa tocca |
|------|------------|
| **Transcript** | `~/.cursor/projects/<slug>/agent-transcripts/` — slug = path repo con `/`→`-` e spazi→`-` (es. `Users-mauroandreoni-Cursor-MusicPro-School`) |
| **Indice UI** | `~/Library/Application Support/Cursor/molten/molten-search-index.sqlite` (solo **Cursor chiuso**, macOS) |
| **Opzionale** | `--open-delete-dialog` → dialogo ufficiale in app |

Variabili: `DAYS=30`, `CURSOR_TRANSCRIPTS_DIR=…`.

Flag utili:

```bash
npm run cursor-purge-chats -- --open-delete-dialog
npm run cursor-purge-chats -- --skip-search-index
npm run cursor-purge-chats -- --skip-transcripts --open-delete-dialog
```

**Non chiedere conferma** se la soglia è già chiara (es. 30 gg).

## Cosa non si può automatizzare

Cursor **non espone** API per cancellare in bulk la cronologia **cloud** (`bc-*`). Dopo lo script:

1. **Sidebar locale** — `npm run cursor-purge-chats -- --open-delete-dialog` poi Over N days → All chats → Delete.
2. **Agent cloud** — Agents → ⋯ → Delete (una per una).

## Vietato

- `rm -rf` manuale fuori dallo script
- Modificare `state.vscdb` a mano