# Inbox — Sala del giorno (tue foto + tue scritte)

## Cosa mettere qui

1. **Foto** in `inbox/foto/` — una o più per sala. Naming consigliato:  
   `{Sala}-{descrizione-breve}.jpg`  
   Esempi: `Verde-registra-01.jpg`, `Rossa-band-02.png`

2. **Testi** nel manifest (non nei nomi file): `../manifest.json`  
   Tu scrivi le frasi esatte; il compose le disegna come **grafica** (font veri, niente AI sulle lettere).

## Manifest

- Template: `../manifest.template.json`
- Attivo: `../manifest.json` (parti copiando il template)

Per ogni storia:

| Campo | Tu fornisci |
|---|---|
| `id` | slug unico (`verde-registra-01`) |
| `sala` | `Rossa` \| `Verde` \| `Arancio` |
| `photo` | path relativo a `storie-evergreen/` |
| `layout` | `editorial` (default creativo) o `minimal` |
| `copy.kicker` | es. `SALA DEL GIORNO` |
| `copy.title` | riga grande (spesso nome sala) |
| `copy.ribbons[]` | 1–3 righe corte su **nastro inclinato** accento |
| `copy.body` | riga supporto (su pill scura se serve leggibilità) |
| `copy.cta` | es. `Prenota la sala` |
| `copy.url` | opzionale (default prenotazioni) |

Array **`rotation`**: ordine in cui vanno in pubblicazione (round-robin).

## Compose

```bash
# Tutte le storie abilitate nel manifest
python3 scripts/compose-sala-giorno-story.py --manifest docs/assets/school/storie-evergreen/manifest.json --build-all

# Una sola
python3 scripts/compose-sala-giorno-story.py --manifest …/manifest.json --id verde-registra-01

# Prossima in rotazione → PNG in out/ + aggiorna rotation-state.json
python3 scripts/compose-sala-giorno-story.py --manifest …/manifest.json --rotate
```

Output: `out/SDG-<id>.png`

## Rotazione verso Eventi (dopo OK)

Stesso ponte di last minute (`queue-lm-story-to-eventi.mjs`): uno slot alla volta da `out/`, piano evergreen separato dal digest LM.