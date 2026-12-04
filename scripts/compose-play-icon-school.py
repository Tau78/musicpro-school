#!/usr/bin/env python3
"""Play Store icon 512: sfondo navy + logo, alpha_composite.

Se il PNG non ha alpha reale (export “finto” da Preview), rimuove solo
lo sfondo grigio **connesso ai bordi** (flood fill), senza key sull’intero frame.
"""
from __future__ import annotations

import os
import sys
from collections import deque
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
LOGOS_DRIVE = Path.home() / (
    "Library/CloudStorage/GoogleDrive-andreoni.mauro@gmail.com/"
    "Drive condivisi/MusicPro/MusicPro/Pubblicità/Logos"
)
# Wordmark su sfondo scuro (Play icon navy): BIANCO con alpha reale
DEFAULT_SRC = LOGOS_DRIVE / "2017/BIANCO/SCHOOL/MusicPro School.png"
RGBA_CACHE = ROOT / "docs/assets/school/musicpro-school-bianco-source.png"
OUT = ROOT / "store/android/it-IT/images/icon-512.png"
NAVY = (30, 58, 95, 255)
SIZE = 512
PAD = 0.06
BG_TOL = 28


def _has_real_alpha(logo: Image.Image) -> bool:
    if logo.mode != "RGBA":
        return False
    lo, hi = logo.getchannel("A").getextrema()
    return lo < 250


def _flood_clear_paper_rgb(im: Image.Image) -> Image.Image:
    """RGB con carta grigia: solo sfondo esterno → alpha 0."""
    rgb = im.convert("RGB")
    w, h = rgb.size
    px = rgb.load()
    refs = [px[0, 0], px[w - 1, 0], px[0, h - 1], px[w - 1, h - 1]]
    bg = tuple(sum(c[i] for c in refs) // 4 for i in range(3))

    def near_bg(r: int, g: int, b: int) -> bool:
        return max(abs(r - bg[0]), abs(g - bg[1]), abs(b - bg[2])) <= BG_TOL

    is_bg = [[False] * w for _ in range(h)]
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        for y in (0, h - 1):
            if near_bg(*px[x, y]):
                is_bg[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if not is_bg[y][x] and near_bg(*px[x, y]):
                is_bg[y][x] = True
                q.append((x, y))
    while q:
        x, y = q.popleft()
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h and not is_bg[ny][nx] and near_bg(*px[nx, ny]):
                is_bg[ny][nx] = True
                q.append((nx, ny))

    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    op = out.load()
    for y in range(h):
        for x in range(w):
            if not is_bg[y][x]:
                r, g, b = px[x, y]
                op[x, y] = (r, g, b, 255)
    return out


def _load_logo() -> Image.Image:
    src_png = Path(os.environ.get("SCHOOL_PLAY_ICON_SRC", DEFAULT_SRC))
    rgba_override = Path(os.environ.get("SCHOOL_PLAY_ICON_RGBA", RGBA_CACHE))
    path = rgba_override if rgba_override.is_file() else src_png
    raw = Image.open(path)
    logo = raw.convert("RGBA")
    if _has_real_alpha(logo):
        return logo
    print(
        f"PNG senza alpha reale ({path.name}): flood fill bordo carta grigia.",
        file=sys.stderr,
    )
    return _flood_clear_paper_rgb(raw)


def main() -> None:
    logo = _load_logo()
    avail = int(SIZE * (1 - 2 * PAD))
    fit = logo.copy()
    fit.thumbnail((avail, avail), Image.Resampling.LANCZOS)
    bg = Image.new("RGBA", (SIZE, SIZE), NAVY)
    bg.alpha_composite(fit, ((SIZE - fit.width) // 2, (SIZE - fit.height) // 2))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    bg.convert("RGB").save(OUT, format="PNG", optimize=True)
    print(f"OK {OUT} ({fit.width}x{fit.height} logo on {SIZE}x{SIZE})")


if __name__ == "__main__":
    main()