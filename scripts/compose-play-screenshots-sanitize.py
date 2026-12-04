#!/usr/bin/env python3
"""Screenshot Play: sostituisce solo i nomi veri, poi 1080×1920 (9:16).

Niente riquadri a tutta card. Il padding laterale copia il colore del bordo
della schermata (non una fascia navy).
"""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "store/android/it-IT/images/phoneScreenshots"
ASSETS = Path(
    "/Users/mauroandreoni/.cursor/projects/Users-mauroandreoni-Cursor-MusicPro-School/assets"
)

FONT_SANS = Path("/System/Library/Fonts/Supplemental/Arial.ttf")
FONT_SANS_B = Path("/System/Library/Fonts/Supplemental/Arial Bold.ttf")
FONT_SERIF = Path("/System/Library/Fonts/Supplemental/Georgia Bold.ttf")

# parole intere (minuscolo) da coprire
SENSITIVE = {
    "mauro",
    "fiore",
    "anita",
    "isabella",
    "canepa",
    "annalia",
    "annali",
}

# nomi presenza non letti bene dall'OCR (x0,y0,x1,y1 sull'originale 471×1024)
MANUAL_TEACHER = [
    ((28, 272, 175, 296), "Luca Rossi"),
    ((28, 346, 155, 370), "Sara Bianchi"),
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


def group_lines(words: list[tuple[int, int, int, int, str]]):
    lines: list[list[tuple[int, int, int, int, str]]] = []
    for word in sorted(words, key=lambda w: (w[1], w[0])):
        placed = False
        cy = (word[1] + word[3]) / 2
        for line in lines:
            ly = sum((w[1] + w[3]) / 2 for w in line) / len(line)
            if abs(cy - ly) <= 8:
                line.append(word)
                placed = True
                break
        if not placed:
            lines.append([word])
    for line in lines:
        line.sort(key=lambda w: w[0])
    return lines


def sample_bg(im: Image.Image, box: tuple[int, int, int, int]) -> tuple[int, int, int]:
    x0, y0, x1, y1 = box
    w, h = im.size
    ys = [y0 - 3, y1 + 2, y0 + (y1 - y0) // 2]
    cols = []
    for y in ys:
        if not 0 <= y < h:
            continue
        for x in range(max(0, x0 - 6), min(w, x0)):
            cols.append(im.getpixel((x, y))[:3])
    if not cols:
        return im.getpixel((min(w - 1, x0), min(h - 1, y0)))[:3]
    cols.sort(key=lambda c: sum(c))
    return cols[len(cols) // 2]


def ink_color(im: Image.Image, box: tuple[int, int, int, int], bg: tuple[int, int, int]) -> tuple[int, int, int]:
    x0, y0, x1, y1 = box
    bg_l = sum(bg)
    best = None
    best_d = 0
    for y in range(y0, y1, 1):
        for x in range(x0, x1, 2):
            p = im.getpixel((x, y))[:3]
            d = abs(sum(p) - bg_l)
            if d > best_d:
                best_d = d
                best = p
    if best is None or best_d < 40:
        return (255, 255, 255) if bg_l < 400 else (23, 23, 23)
    return best


def fit_font(text: str, box_w: int, box_h: int, bold: bool, serif: bool) -> ImageFont.FreeTypeFont:
    path = FONT_SERIF if serif else (FONT_SANS_B if bold else FONT_SANS)
    size = max(8, box_h - 1)
    while size > 7:
        f = ImageFont.truetype(str(path), size=size)
        bbox = f.getbbox(text)
        if bbox[2] - bbox[0] <= box_w - 1 and bbox[3] - bbox[1] <= box_h + 1:
            return f
        size -= 1
    return ImageFont.truetype(str(path), size=8)


def paint(im: Image.Image, box: tuple[int, int, int, int], label: str, *, serif: bool = False) -> None:
    x0, y0, x1, y1 = box
    x0 = max(0, x0 - 1)
    y0 = max(0, y0 - 1)
    x1 = min(im.width, x1 + 2)
    y1 = min(im.height, y1 + 2)
    bg = sample_bg(im, (x0, y0, x1, y1))
    color = ink_color(im, box, bg)
    draw = ImageDraw.Draw(im)
    draw.rectangle((x0, y0, x1, y1), fill=bg)
    f = fit_font(label, x1 - x0, y1 - y0, bold=True, serif=serif)
    bbox = f.getbbox(label)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    tx = x0 + 1
    ty = y0 + max(0, ((y1 - y0) - th) // 2 - bbox[1])
    draw.text((tx, ty), label, fill=color, font=f)


def replacement_for(tokens: list[str], seen: dict[str, str]) -> str:
    key = " ".join(t.lower().strip(".,·—-") for t in tokens)
    if key in seen:
        return seen[key]
    if key == "mauro":
        label = "Demo"
    elif "canepa" in key or "annali" in key:
        label = "Beta Demo"
    else:
        label = "Alfa Demo"
    seen[key] = label
    return label


def marketing_labels(im: Image.Image, words: list[tuple[int, int, int, int, str]]) -> None:
    for line in group_lines(words):
        text = " ".join(w[4] for w in line)
        low = text.lower()
        if "ciao" in low and "demo" in low:
            x0 = min(w[0] for w in line) - 2
            y0 = min(w[1] for w in line) - 2
            x1 = max(w[2] for w in line) + 8
            y1 = max(w[3] for w in line) + 4
            paint(im, (x0, y0, x1, y1), "Ciao, Marco", serif=True)
        if "sala" in low and ("test" in low or "lezioni" in low):
            x0 = min(w[0] for w in line) - 2
            y0 = min(w[1] for w in line) - 2
            x1 = max(w[2] for w in line) + 12
            y1 = max(w[3] for w in line) + 4
            paint(im, (x0, y0, x1, y1), "Sala Prova A", serif=False)


def redact_ocr(im: Image.Image, words: list[tuple[int, int, int, int, str]]) -> None:
    seen: dict[str, str] = {}
    for line in group_lines(words):
        run: list[tuple[int, int, int, int, str]] = []

        def flush() -> None:
            if not run:
                return
            x0 = min(w[0] for w in run)
            y0 = min(w[1] for w in run)
            x1 = max(w[2] for w in run)
            y1 = max(w[3] for w in run)
            label = replacement_for([w[4] for w in run], seen)
            serif = (y1 - y0) >= 22
            paint(im, (x0, y0, x1, y1), label, serif=serif)
            run.clear()

        for word in line:
            token = word[4].lower().strip(".,·—-()«")
            if token in SENSITIVE:
                run.append(word)
            else:
                flush()
        flush()


def pad_9_16(im: Image.Image) -> Image.Image:
    im = im.convert("RGB")
    w, h = im.size
    target_w = round(h * 9 / 16)
    if target_w <= w:
        return im.resize((1080, 1920), Image.Resampling.LANCZOS)
    left = (target_w - w) // 2
    out = Image.new("RGB", (target_w, h))
    src = im.load()
    dst = out.load()
    for y in range(h):
        edge = src[min(3, w - 1), y]
        for x in range(target_w):
            if left <= x < left + w:
                dst[x, y] = src[x - left, y]
            else:
                dst[x, y] = edge
    return out.resize((1080, 1920), Image.Resampling.LANCZOS)


def save(im: Image.Image, name: str) -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    path = OUT_DIR / name
    pad_9_16(im).save(path, format="PNG", optimize=True)
    print("OK", path)


def main() -> None:
    associate = ASSETS / "Screenshot_2026-12-03__10.01.39_-a1d68a9c-e0f0-469c-9dd2-d19aa6c366ec.png"
    teacher = ASSETS / "Screenshot_2026-12-03__10.01.22_-8c6419fd-a96b-46be-a563-54734256e073.png"
    shell = ASSETS / "Screenshot_2026-12-03__10.00.48_-d6c59558-00bb-4826-b02b-eb934aa6acd7.png"
    for path in (associate, teacher, shell):
        if not path.is_file():
            print("manca", path, file=sys.stderr)
            sys.exit(1)

    a = Image.open(associate).convert("RGB")
    a_words = ocr_words(associate)
    redact_ocr(a, a_words)
    marketing_labels(a, a_words)
    save(a, "02-area-personale.png")

    t = Image.open(teacher).convert("RGB")
    t_words = ocr_words(teacher)
    redact_ocr(t, t_words)
    marketing_labels(t, t_words)
    for box, label in MANUAL_TEACHER:
        paint(t, box, label, serif=False)
    save(t, "04-lezioni.png")

    save(Image.open(shell).convert("RGB"), "01-shell.png")


if __name__ == "__main__":
    main()