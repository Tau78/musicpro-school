---
name: school
description: >-
  Pointer: canonical MusicPro School skill lives in user store. Use /school,
  #school, school.musicproeventi.it.
---

# MusicPro School — puntatore

Skill canonica (MAP_REPO, MAP_DATA, RELEASE):

**User store:** `skills/school/` nel personal Agent Store  
Path tipico Mac: `~/Library/Application Support/Cursor/AgentStores/cursor_agent_stores/u317575614/files/skills/school/`

## Cosa leggere

1. `SKILL.md` — perimetro, guardrail, handoff ad altre skill
2. `MAP_REPO.md` — app, route, script, FTP
3. `MAP_DATA.md` — Supabase ref, tabelle/RPC, nomi env
4. `RELEASE.md` — VAI, smoke, recovery

## Repo-local (non duplicare nella skill)

| Skill | Path repo |
|-------|-----------|
| Moduli School | `.cursor/skills/{school-lezioni,school-data,school-api,school-web,school-admin,iscrizione}/` → user store |
| VAI | `.cursor/skills/vai/` |
| Grafica | `.cursor/skills/file-grafici/` |
| Store | `.cursor/skills/store-release/` |
| Import SS | `.cursor/skills/scuola-semplice-import/` |
| Auto-update mappe | `.cursor/rules/skill-map-auto-update.mdc` |

Pagamenti: `#nexi` (globale). Legacy Stripe doc: `#stripe` — School è su Nexi (`docs/NEXI_MIGRATION.md`).