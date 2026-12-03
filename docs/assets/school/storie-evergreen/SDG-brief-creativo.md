# Sala del giorno — workflow (foto Mauro + scritte Mauro)

## Principi

1. **Foto creative** — le fornisci tu; indichi la **sala** nel manifest. Niente sfondi inventati in produzione.
2. **Scritte** — solo testo che scrivi tu nel manifest (mai placeholder casuali in rotazione).
3. **Tipografia = grafica** — nastri inclinati, placca titolo, pill corpo: layout `editorial` (font TTF veri, non AI sulle lettere).

Last minute resta separato (corallo / urgenza). Evergreen SDG = oro kicker + accento sala.

## Passi

1. Copia foto in `inbox/foto/` (es. `Verde-sessione-01.jpg`).
2. Aggiungi voce in `manifest.json` (vedi `manifest.template.json`).
3. Imposta `rotation: ["id-1", "id-2", …]` nell’ordine desiderato.
4. `python3 scripts/compose-sala-giorno-story.py --manifest …/manifest.json --build-all`
5. Quando ok: accoda su Eventi come LM (piano evergreen dedicato).

## Campi copy (tu li compili)

| Campo | Grafica |
|---|---|
| `kicker` | Gold tracked in alto |
| `title` | Placca Bebas + rettangolo accento |
| `ribbons[]` | 1–3 righe su **nastri inclinati** sfalsati |
| `body` | Pill scura semitrasparente |
| `cta` | Pill navy, **testo bianco** |
| `url` | Sotto CTA |

## Rotazione

```bash
python3 scripts/compose-sala-giorno-story.py \
  --manifest docs/assets/school/storie-evergreen/manifest.json \
  --rotate
```

Output: `out/SDG-<id>.png` · stato in `rotation-state.json`.

Dettaglio inbox: [inbox/README.md](inbox/README.md).