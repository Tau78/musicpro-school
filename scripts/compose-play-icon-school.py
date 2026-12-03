#!/usr/bin/env python3
"""Play Store icon 512: sfondo navy + logo RGBA, solo alpha_composite (niente keying)."""
from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_DRIVE = Path.home() / (
    "Library/CloudStorage/GoogleDrive-andreoni.mauro@gmail.com/"
    "Drive condivisi/MusicPro/MusicPro/Pubblicità/Logos/2017/NERO/SCHOOL"
)
RGBA_CACHE = ROOT / "docs/assets/school/music-pro-school-nero-rgba.png"
OUT = ROOT / "store/android/it-IT/images/icon-512.png"
NAVY = (30, 58, 95, 255)
SIZE = 512
PAD = 0.08


def _load_logo() -> Image.Image:
    src_png = Path(
        os.environ.get(
            "SCHOOL_PLAY_ICON_SRC",
            DEFAULT_DRIVE / "Music Pro School NERO.png",
        )
    )
    rgba_override = Path(os.environ.get("SCHOOL_PLAY_ICON_RGBA", RGBA_CACHE))
    if rgba_override.is_file():
        logo = Image.open(rgba_override).convert("RGBA")
        if logo.getchannel("A").getextrema()[0] < 255:
            return logo
    pdf = src_png.with_suffix(".pdf")
    if pdf.is_file():
        tmp = Path(os.environ.get("TMPDIR", "/tmp")) / "mps-school-nero-pdf.png"
        subprocess.run(
            [
                "pdftocairo",
                "-png",
                "-transp",
                "-singlefile",
                "-f",
                "1",
                "-l",
                "1",
                "-r",
                "200",
                str(pdf),
                str(tmp.with_suffix("")),
            ],
            check=True,
        )
        logo = Image.open(tmp).convert("RGBA")
        logo.save(RGBA_CACHE)
        return logo
    logo = Image.open(src_png).convert("RGBA")
    if logo.getchannel("A").getextrema() == (255, 255):
        print(
            "ATTENZIONE: PNG senza alpha; esporta RGBA o usa PDF.adj.",
            file=sys.stderr,
        )
    return logo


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