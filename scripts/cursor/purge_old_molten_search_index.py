#!/usr/bin/env python3
"""Rimuove sessioni vecchie dall'indice locale molten-search-index (lista/ricerca UI).

Non chiama l'API cloud: le agent cloud (bc-*) possono riapparire dopo sync.
Eseguire solo a Cursor chiuso.
"""
from __future__ import annotations

import argparse
import os
import sqlite3
import subprocess
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path


def repo_root() -> Path:
    return Path(__file__).resolve().parents[2]


def workspace_keys(root: Path) -> list[str]:
    keys: list[str] = []
    resolved = str(root.resolve())
    keys.append(resolved)
    try:
        url = subprocess.check_output(
            ["git", "remote", "get-url", "origin"],
            cwd=root,
            text=True,
            stderr=subprocess.DEVNULL,
        ).strip()
    except (subprocess.CalledProcessError, FileNotFoundError):
        return keys
    # https://github.com/Owner/repo.git → Owner/repo
    for sep in (":", "@"):
        if sep in url and "/" in url.split(sep, 1)[-1]:
            tail = url.split(sep, 1)[-1]
            break
    else:
        tail = url
    tail = tail.removesuffix(".git").strip("/")
    parts = [p for p in tail.split("/") if p]
    if len(parts) >= 2:
        slug = f"{parts[-2]}/{parts[-1]}"
        keys.append(slug)
        keys.append(slug.lower())
    return list(dict.fromkeys(keys))


def molten_search_db() -> Path:
    return Path.home() / "Library/Application Support/Cursor/molten/molten-search-index.sqlite"


def cursor_running() -> bool:
    if sys.platform != "darwin":
        return False
    try:
        out = subprocess.run(
            ["pgrep", "-x", "Cursor"],
            capture_output=True,
            text=True,
            check=False,
        )
        return out.returncode == 0
    except FileNotFoundError:
        return False


def purge(
    db_path: Path,
    workspace_keys: list[str],
    days: int,
    dry_run: bool,
) -> tuple[int, int]:
    if not db_path.is_file():
        print(f"Indice search assente (skip): {db_path}", file=sys.stderr)
        return 0, 0

    cut_ms = int(
        (datetime.now(timezone.utc) - timedelta(days=days)).timestamp() * 1000
    )
    placeholders = ",".join("?" * len(workspace_keys))
    sql_where = (
        f"workspace IN ({placeholders}) AND updated_at < ?"
    )
    params = [*workspace_keys, cut_ms]

    con = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
    try:
        session_ids = [
            row[0]
            for row in con.execute(
                f"SELECT id FROM sessions WHERE {sql_where}",
                params,
            )
        ]
        session_uuids = [
            row[0]
            for row in con.execute(
                f"SELECT session_id FROM sessions WHERE {sql_where}",
                params,
            )
        ]
    finally:
        con.close()

    if not session_ids:
        return 0, 0

    msg_count = 0
    if dry_run:
        print(
            f"[dry-run] Indice search: {len(session_ids)} sessioni "
            f"(>{days} gg, workspace {workspace_keys[0]}…)"
        )
        for sid, host in zip(
            session_uuids[:15],
            [
                r[0]
                for r in sqlite3.connect(db_path).execute(
                    f"SELECT host FROM sessions WHERE {sql_where} LIMIT 15",
                    params,
                )
            ],
        ):
            print(f"  - {sid} ({host})")
        if len(session_ids) > 15:
            print(f"  … e altre {len(session_ids) - 15}")
        return len(session_ids), 0

    if cursor_running():
        print(
            "Cursor è in esecuzione: salto pulizia molten-search-index "
            "(chiudi Cursor e rilancia, oppure usa --open-delete-dialog).",
            file=sys.stderr,
        )
        return 0, 0

    con = sqlite3.connect(db_path)
    try:
        id_list = ",".join("?" * len(session_ids))
        msg_ids = [
            r[0]
            for r in con.execute(
                f"SELECT id FROM messages WHERE session IN ({id_list})",
                session_ids,
            )
        ]
        if msg_ids:
            m_ph = ",".join("?" * len(msg_ids))
            con.execute(f"DELETE FROM bodies WHERE rowid IN ({m_ph})", msg_ids)
            con.execute(
                f"DELETE FROM messages WHERE session IN ({id_list})",
                session_ids,
            )
            msg_count = len(msg_ids)
        con.execute(f"DELETE FROM turns WHERE session IN ({id_list})", session_ids)
        con.execute(
            f"DELETE FROM titles WHERE rowid IN ({id_list})",
            session_ids,
        )
        con.execute(f"DELETE FROM sessions WHERE id IN ({id_list})", session_ids)
        con.commit()
    finally:
        con.close()

    return len(session_ids), msg_count


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--days", type=int, default=int(os.environ.get("DAYS", "30")))
    parser.add_argument("--dry-run", "-n", action="store_true")
    parser.add_argument("--root", type=Path, default=repo_root())
    args = parser.parse_args()

    if args.days < 1:
        print("days deve essere >= 1", file=sys.stderr)
        return 1

    keys = workspace_keys(args.root)
    db = molten_search_db()
    n_sess, n_msg = purge(db, keys, args.days, args.dry_run)
    if n_sess and not args.dry_run:
        print(
            f"Indice search: rimosse {n_sess} sessioni "
            f"({n_msg} messaggi indicizzati) in {db}"
        )
    elif not args.dry_run and n_sess == 0:
        print(f"Indice search: nessuna sessione > {args.days} gg per questo repo.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())