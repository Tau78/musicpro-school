#!/usr/bin/env python3
"""Icone launcher Android (adaptive + legacy) da logo School BIANCO.

Sorgente: stesso flusso di compose-play-icon-school.py (RGBA wordmark).
Output: school-shell-android/app/src/main/res/mipmap-*/
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
RES = ROOT / "school-shell-android/app/src/main/res"
FULL_ICON = ROOT / "store/android/it-IT/images/icon-512.png"
NAVY = (30, 58, 95, 255)

# Adaptive foreground layer sizes (108dp × density)
FG_DP = {
    "mipmap-mdpi": 108,
    "mipmap-hdpi": 162,
    "mipmap-xhdpi": 216,
    "mipmap-xxhdpi": 324,
    "mipmap-xxxhdpi": 432,
}
# Legacy / fallback launcher bitmap (48dp)
LEGACY_DP = {
    "mipmap-mdpi": 48,
    "mipmap-hdpi": 72,
    "mipmap-xhdpi": 96,
    "mipmap-xxhdpi": 144,
    "mipmap-xxxhdpi": 192,
}


def load_logo_rgba() -> Image.Image:
    import importlib.util

    path = ROOT / "scripts" / "compose-play-icon-school.py"
    spec = importlib.util.spec_from_file_location("play_icon", path)
    if not spec or not spec.loader:
        raise RuntimeError("compose-play-icon-school.py non caricabile")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod._load_logo()


def composite_full(size: int, logo: Image.Image) -> Image.Image:
    pad = 0.06
    avail = int(size * (1 - 2 * pad))
    fit = logo.copy()
    fit.thumbnail((avail, avail), Image.Resampling.LANCZOS)
    bg = Image.new("RGBA", (size, size), NAVY)
    bg.alpha_composite(fit, ((size - fit.width) // 2, (size - fit.height) // 2))
    return bg.convert("RGB")


def composite_foreground(size: int, logo: Image.Image) -> Image.Image:
    """Logo su trasparente, ~72dp safe zone su 108dp canvas."""
    pad = 0.14
    avail = int(size * (1 - 2 * pad))
    fit = logo.copy()
    fit.thumbnail((avail, avail), Image.Resampling.LANCZOS)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.alpha_composite(fit, ((size - fit.width) // 2, (size - fit.height) // 2))
    return out


def save_png(path: Path, im: Image.Image) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path, format="PNG", optimize=True)
    print("OK", path.relative_to(ROOT))


def main() -> None:
    logo = load_logo_rgba()

    for folder, px in FG_DP.items():
        save_png(RES / folder / "ic_launcher_foreground.png", composite_foreground(px, logo))
    for folder, px in LEGACY_DP.items():
        full = composite_full(px, logo)
        save_png(RES / folder / "ic_launcher.png", full)
        save_png(RES / folder / "ic_launcher_round.png", full)

    # Play listing icon (RGB 512)
    FULL_ICON.parent.mkdir(parents=True, exist_ok=True)
    composite_full(512, logo).save(FULL_ICON, format="PNG", optimize=True)
    print(f"OK {FULL_ICON.relative_to(ROOT)}")

    ios_icon = ROOT / "school-shell/MusicProSchool/Assets.xcassets/AppIcon.appiconset/AppIcon.png"
    composite_full(1024, logo).save(ios_icon, format="PNG", optimize=True)
    print(f"OK {ios_icon.relative_to(ROOT)}")


if __name__ == "__main__":
    main()