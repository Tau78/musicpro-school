#!/usr/bin/env bash
# Pulizia chat Cursor per il repo corrente:
# 1) transcript agente locali (~/.cursor/projects/<slug>/agent-transcripts)
# 2) indice ricerca UI (molten-search-index.sqlite) se Cursor è chiuso
# 3) opzionale --open-delete-dialog: apre il dialogo ufficiale "Delete Old Chats"
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
DAYS="${DAYS:-30}"
DRY_RUN=0
SKIP_TRANSCRIPTS=0
SKIP_SEARCH_INDEX=0
OPEN_DELETE_DIALOG=0

usage() {
  cat <<EOF
Uso: bash scripts/cursor/purge_old_agent_transcripts.sh [opzioni]

Opzioni:
  --dry-run, -n              Anteprima (transcript + indice search)
  --skip-transcripts         Solo indice search / dialogo UI
  --skip-search-index        Solo cartelle agent-transcripts
  --open-delete-dialog       Apre in Cursor il dialogo "Delete Old Chats"
                             (30/60/90/180 gg — conferma manuale in UI)

Variabili:
  DAYS=30
  CURSOR_TRANSCRIPTS_DIR=…   override agent-transcripts

macOS: l'indice search si tocca solo a Cursor chiuso.
Il cloud Cursor non ha API pubblica: le agent bc-* vanno eliminate dal dialogo
o dalla lista Agents (⋯ → Delete); possono tornare dopo sync.
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dry-run | -n) DRY_RUN=1; shift ;;
    --skip-transcripts) SKIP_TRANSCRIPTS=1; shift ;;
    --skip-search-index) SKIP_SEARCH_INDEX=1; shift ;;
    --open-delete-dialog) OPEN_DELETE_DIALOG=1; shift ;;
    -h | --help) usage; exit 0 ;;
    *) echo "Argomento sconosciuto: $1" >&2; usage; exit 1 ;;
  esac
done

if ! [[ "$DAYS" =~ ^[0-9]+$ ]] || [[ "$DAYS" -lt 1 ]]; then
  echo "DAYS deve essere un intero >= 1 (ora: $DAYS)" >&2
  exit 1
fi

purge_transcripts() {
  if [[ -n "${CURSOR_TRANSCRIPTS_DIR:-}" ]]; then
    BASE="$CURSOR_TRANSCRIPTS_DIR"
  else
    local slug
    slug="$(python3 - "$ROOT" <<'PY'
import pathlib
import sys
root = pathlib.Path(sys.argv[1]).resolve()
print(str(root).lstrip("/").replace("/", "-").replace(" ", "-"))
PY
)"
    BASE="${HOME}/.cursor/projects/${slug}/agent-transcripts"
  fi

  if [[ ! -d "$BASE" ]]; then
    echo "Transcript: cartella assente (skip): $BASE" >&2
    return 0
  fi

  local old_list count total_kb deleted remain
  old_list="$(mktemp)"
  find "$BASE" -mindepth 1 -maxdepth 1 -type d -mtime +"$DAYS" -print 2>/dev/null | sort >"$old_list"
  count="$(wc -l <"$old_list" | tr -d ' ')"

  if [[ "$count" -eq 0 ]]; then
    rm -f "$old_list"
    remain="$(find "$BASE" -mindepth 1 -maxdepth 1 -type d 2>/dev/null | wc -l | tr -d ' ')"
    echo "Transcript: nessuna chat > ${DAYS} gg in $BASE (restano ${remain})."
    return 0
  fi

  total_kb=0
  while IFS= read -r dir; do
    [[ -z "$dir" ]] && continue
    total_kb=$((total_kb + $(du -sk "$dir" 2>/dev/null | awk '{print $1}')))
  done <"$old_list"

  echo "Transcript: $BASE — ${count} sessioni (~${total_kb} KB), soglia > ${DAYS} gg"

  if [[ "$DRY_RUN" -eq 1 ]]; then
    cat "$old_list"
    rm -f "$old_list"
    return 0
  fi

  deleted=0
  while IFS= read -r dir; do
    [[ -z "$dir" ]] && continue
    rm -rf "$dir"
    deleted=$((deleted + 1))
  done <"$old_list"
  rm -f "$old_list"
  remain="$(find "$BASE" -mindepth 1 -maxdepth 1 -type d 2>/dev/null | wc -l | tr -d ' ')"
  echo "Transcript: eliminate ${deleted} chat, restano ${remain}."
}

purge_search_index() {
  local py_args=(--days "$DAYS")
  [[ "$DRY_RUN" -eq 1 ]] && py_args+=(--dry-run)
  DAYS="$DAYS" python3 "$SCRIPT_DIR/purge_old_molten_search_index.py" "${py_args[@]}"
}

open_delete_dialog() {
  if [[ "$(uname -s)" != Darwin ]]; then
    echo "Dialogo UI: solo macOS (apri Cursor → Delete Old Chats)." >&2
    return 0
  fi
  local url
  url="$(python3 <<'PY'
import json
import urllib.parse

payload = json.dumps([{"command": "deleteOldChats"}], separators=(",", ":"))
print("cursor://vscode.runCommands?" + urllib.parse.quote(payload, safe=""))
PY
)"
  if [[ "$DRY_RUN" -eq 1 ]]; then
    echo "Dialogo UI: aprirebbe $url"
    echo "  In Cursor: Over 30 days → All chats → Delete (o Archived)."
    return 0
  fi
  open "$url" 2>/dev/null || true
  echo "Dialogo UI: aperto in Cursor — scegli «Over ${DAYS} days» e «All chats», poi Delete."
  echo "  (Comando alternativo: palette → Developer: Delete Old Chats…)"
}

echo "Repo: $ROOT"

if [[ "$SKIP_TRANSCRIPTS" -eq 0 ]]; then
  purge_transcripts
fi

if [[ "$SKIP_SEARCH_INDEX" -eq 0 ]]; then
  purge_search_index
fi

if [[ "$OPEN_DELETE_DIALOG" -eq 1 ]]; then
  open_delete_dialog
fi

if [[ "$SKIP_TRANSCRIPTS" -eq 1 && "$SKIP_SEARCH_INDEX" -eq 1 && "$OPEN_DELETE_DIALOG" -eq 0 ]]; then
  echo "Niente da fare: abilita almeno transcript, search-index o --open-delete-dialog." >&2
  exit 1
fi