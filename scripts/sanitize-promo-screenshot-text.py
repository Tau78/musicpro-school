#!/usr/bin/env python3
"""Copre su PNG nomi di test residui (Demo, Sala test…) con etichette marketing."""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

FONT_SANS_B = Path("/System/Library/Fonts/Supplemental/Arial Bold.ttf")
FONT_SERIF = Path("/System/Library/Fonts/Supplemental/Georgia Bold.ttf")

RULES = [
    ({"sala"}, "Sala Prova A, A", "Sala Prova A", False),
    ({"alfa"}, "Alfa Marco", "Luca Rossi", False),
    ({"beta"}, "Sara B Marco", "Sara Bianchi", False),
    ({"sala"}, "Sala test lezioni", "Sala Prova A", False),
    ({"sala"}, "Sala test", "Sala Prova A", False),
    ({"demo"}, "Ciao, Demo", "Ciao, Marco", True),
    ({"demo"}, "Demo", "Marco", True),
    ({"playwright"}, "Ciao, Playwright", "Ciao, Marco", True),
    ({"playwright"}, "Playwright Associato Test", "Marco Rossi", False),
    ({"playwright"}, "Playwright", "Marco", True),
    ({"mauro"}, "Ciao, Mauro", "Ciao, Marco", True),
    ({"alfa"}, "Alfa Demo", "Luca Rossi", False),
    ({"beta"}, "Beta Demo", "Sara Bianchi", False),
]


def ocr_words(path: Path) -> list[tuple[int, int, int, int, str]]:
    proc = subprocess.run(
        ["tesseract", str(path), "stdout", "-l", "ita+eng", "--psm", "6", "tsv"],
        check=True,
        capture_output=True,
        text=True,
    )
    words = []
    for line in proc.stdout.splitlines()[1:]:
        cols = line.split("\t")
        if len(cols) < 12:
            continue
        text = cols[11].strip()
        if not text:
            continue
        left, top, width, height = (int(cols[i]) for i in (6, 7, 8, 9))
        if width < 2 or height < 2:
            continue
        words.append((left, top, left + width, top + height, text))
    return words


def sample_bg(im: Image.Image, box: tuple[int, int, int, int]) -> tuple[int, int, int]:
    x0, y0, x1, y1 = box
    w, h = im.size
    cols = []
    for y in [y0, y1 - 1, (y0 + y1) // 2]:
        if not 0 <= y < h:
            continue
        for x in range(max(0, x0 - 8), min(w, x0)):
            cols.append(im.getpixel((x, y))[:3])
    if not cols:
        return im.getpixel((max(0, x0 - 1), y0))[:3]
    cols.sort(key=lambda c: sum(c))
    return cols[len(cols) // 2]


def ink_color(im: Image.Image, box: tuple[int, int, int, int], bg: tuple[int, int, int]) -> tuple[int, int, int]:
    x0, y0, x1, y1 = box
    bg_l = sum(bg)
    best = None
    best_d = 0
    for y in range(y0, y1):
        for x in range(x0, x1, 2):
            p = im.getpixel((x, y))[:3]
            d = abs(sum(p) - bg_l)
            if d > best_d:
                best_d = d
                best = p
    if best is None or best_d < 35:
        return (30, 58, 95) if bg_l > 400 else (255, 255, 255)
    return best


def fit_font(text: str, bw: int, bh: int, serif: bool) -> ImageFont.FreeTypeFont:
    path = FONT_SERIF if serif else FONT_SANS_B
    size = max(10, bh)
    while size > 8:
        f = ImageFont.truetype(str(path), size=size)
        bbox = f.getbbox(text)
        if bbox[2] - bbox[0] <= bw + 2 and bbox[3] - bbox[1] <= bh + 2:
            return f
        size -= 1
    return ImageFont.truetype(str(path), size=10)


def paint(im: Image.Image, box: tuple[int, int, int, int], label: str, *, serif: bool) -> None:
    x0, y0, x1, y1 = box
    x0, y0 = max(0, x0 - 2), max(0, y0 - 1)
    x1, y1 = min(im.width, x1 + 3), min(im.height, y1 + 2)
    bg = sample_bg(im, (x0, y0, x1, y1))
    color = ink_color(im, (x0, y0, x1, y1), bg)
    draw = ImageDraw.Draw(im)
    draw.rectangle((x0, y0, x1, y1), fill=bg)
    f = fit_font(label, x1 - x0, y1 - y0, serif)
    bbox = f.getbbox(label)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    tx = x0 + 1
    ty = y0 + max(0, (y1 - y0 - th) // 2 - bbox[1])
    draw.text((tx, ty), label, fill=color, font=f)


def scale_box(box: tuple[int, int, int, int], sw: float, sh: float) -> tuple[int, int, int, int]:
    x0, y0, x1, y1 = box
    return (int(x0 * sw), int(y0 * sh), int(x1 * sw), int(y1 * sh))


def manual_marketing_polish(im: Image.Image, path: Path) -> None:
    """Riquadri noti su capture Play 1080×1920 (da viewport ~471×1024)."""
    w, h = im.size
    if w != 1080 or h != 1920:
        return
    sw, sh = 1080 / 471, 1920 / 1024
    name = path.name
    if name in ("01_dashboard.png", "02-area-personale.png", "03_pacchetti_lezioni.png"):
        paint(im, scale_box((28, 272, 230, 312), sw, sh), "Ciao, Marco", serif=True)
        paint(im, scale_box((32, 358, 340, 388), sw, sh), "Sala Prova A", serif=False)
    if name in ("06_docenti.png", "04-lezioni.png"):
        paint(im, scale_box((28, 272, 175, 296), sw, sh), "Luca Rossi", serif=False)
        paint(im, scale_box((28, 346, 175, 370), sw, sh), "Sara Bianchi", serif=False)
        paint(im, scale_box((28, 168, 160, 192), sw, sh), "Ciao, Marco", serif=False)


def main() -> None:
    if len(sys.argv) < 2:
        sys.exit(0)
    path = Path(sys.argv[1])
    if not path.is_file():
        sys.exit(0)
    try:
        words = ocr_words(path)
    except (subprocess.CalledProcessError, FileNotFoundError):
        words = []

    im = Image.open(path).convert("RGB")
    manual_marketing_polish(im, path)

    def flush_run(run: list[tuple[int, int, int, int, str]], target: str, repl: str, serif: bool) -> None:
        if not run:
            return
        text = " ".join(w[4] for w in run)
        if target.lower() not in text.lower() and text != target:
            if text != target:
                return
        x0 = min(w[0] for w in run)
        y0 = min(w[1] for w in run)
        x1 = max(w[2] for w in run)
        y1 = max(w[3] for w in run)
        paint(im, (x0, y0, x1, y1), repl, serif=serif)
        run.clear()

    # frasi multi-parola
    for _sens, target, repl, serif in RULES:
        if " " in target:
            tokens = target.lower().split()
            i = 0
            while i < len(words):
                chunk = []
                j = i
                while j < len(words) and len(chunk) < len(tokens):
                    if words[j][4].lower().strip(".,—") == tokens[len(chunk)]:
                        chunk.append(words[j])
                        j += 1
                    else:
                        break
                if len(chunk) == len(tokens):
                    x0 = min(w[0] for w in chunk)
                    y0 = min(w[1] for w in chunk)
                    x1 = max(w[2] for w in chunk)
                    y1 = max(w[3] for w in chunk)
                    paint(im, (x0, y0, x1, y1), repl, serif="ciao" in target.lower())
                    i = j
                else:
                    i += 1

    for w in words:
        token = w[4]
        low = token.lower().strip(".,—")
        for _sens, target, repl, serif in RULES:
            if " " in target:
                continue
            if low != target.lower() and token != target:
                continue
            if target == "Demo" and low == "demo":
                paint(im, w[:4], repl, serif=serif)
            elif target != "Demo":
                paint(im, w[:4], repl, serif=serif)

    im.save(path, format="PNG", optimize=True)


if __name__ == "__main__":
    main()