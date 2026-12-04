#!/usr/bin/env python3
"""Play feature graphic 1024×500: navy + wordmark BIANCO (solo logo, niente testo extra)."""
from __future__ import annotations

import os
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_SRC = (
    Path.home()
    / "Library/CloudStorage/GoogleDrive-andreoni.mauro@gmail.com/Drive condivisi/"
    "MusicPro/MusicPro/Pubblicità/Logos/2017/BIANCO/SCHOOL/MusicPro School.png"
)
CACHE = ROOT / "docs/assets/school/musicpro-school-bianco-source.png"
OUT = ROOT / "store/android/it-IT/images/feature-graphic-1024x500.png"
W, H = 1024, 500
NAVY = (30, 58, 95, 255)
PAD_X, PAD_Y = 48, 40


def main() -> None:
    src = Path(os.environ.get("SCHOOL_PLAY_ICON_RGBA", DEFAULT_SRC))
    if not src.is_file() and CACHE.is_file():
        src = CACHE
    logo = Image.open(src).convert("RGBA")
    avail_w, avail_h = W - 2 * PAD_X, H - 2 * PAD_Y
    logo.thumbnail((avail_w, avail_h), Image.Resampling.LANCZOS)
    bg = Image.new("RGBA", (W, H), NAVY)
    bg.alpha_composite(logo, ((W - logo.width) // 2, (H - logo.height) // 2))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    bg.convert("RGB").save(OUT, format="PNG", optimize=True)
    print(f"OK {OUT} logo {logo.width}x{logo.height}")


if __name__ == "__main__":
    main()