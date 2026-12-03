#!/usr/bin/env python3
"""Compose 9:16 «Sala del giorno» — foto + scritte da manifest, tipografia grafica (TTF).

- Foto creative: inbox da Mauro, sala in manifest.
- Copy: solo testi forniti nel manifest (mai inventati in produzione).
- Scritte = parte del layout (nastri inclinati, placca titolo, pill corpo).
"""
from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps

W, H = 1080, 1920
SAFE_X, SAFE_Y, SAFE_W, SAFE_H = 65, 269, 950, 979
SAFE_CENTER_X = SAFE_X + SAFE_W // 2
SAFE_BOTTOM = SAFE_Y + SAFE_H
CTA_BASELINE_MAX = 1180
LOGO_MAX_W = 480

NAVY_DARK = (12, 24, 40)
NAVY = (30, 58, 95)
GOLD = (201, 162, 39)
WHITE = (255, 255, 255)
BLACK = (0, 0, 0)
CREAM = (248, 244, 236)

ROOMS = ("Rossa", "Verde", "Arancio")
ROOM_ACCENT = {
    "Rossa": (178, 59, 62),
    "Verde": (56, 118, 75),
    "Arancio": (210, 118, 42),
}

ROOT = Path(__file__).resolve().parent.parent
FONTS_DIR = ROOT / "docs" / "assets" / "school" / "fonts"
EVERGREEN = ROOT / "docs" / "assets" / "school" / "storie-evergreen"
OUT_DIR = EVERGREEN / "out"
LOGO_PATH = ROOT / "assets" / "music-pro-logo.png"

FONT_BOLD = FONTS_DIR / "Montserrat-Bold.ttf"
FONT_EXTRABOLD = FONTS_DIR / "Montserrat-ExtraBold.ttf"
FONT_BEBAS = FONTS_DIR / "BebasNeue-Regular.ttf"


def die(msg: str, code: int = 1) -> None:
    print(msg, file=sys.stderr)
    raise SystemExit(code)


def load_font(path: Path, size: int) -> ImageFont.FreeTypeFont:
    try:
        return ImageFont.truetype(str(path), size=size)
    except OSError as exc:
        die(f"error: font non caricabile: {path} ({exc})")
        raise


def require_fonts() -> None:
    missing = [p for p in (FONT_BOLD, FONT_EXTRABOLD, FONT_BEBAS) if not p.is_file()]
    if missing:
        die(f"error: font mancanti: {missing}")


def cover_crop(im: Image.Image, tw: int, th: int) -> Image.Image:
    src = im.convert("RGBA")
    sw, sh = src.size
    scale = max(tw / sw, th / sh)
    nw, nh = max(1, round(sw * scale)), max(1, round(sh * scale))
    resized = src.resize((nw, nh), Image.Resampling.LANCZOS)
    left, top = (nw - tw) // 2, (nh - th) // 2
    return resized.crop((left, top, left + tw, top + th))


def vertical_gradient(c1: tuple[int, int, int], c2: tuple[int, int, int]) -> Image.Image:
    top = Image.new("RGB", (W, H), c1)
    bot = Image.new("RGB", (W, H), c2)
    mask = Image.linear_gradient("L").resize((W, H))
    return Image.composite(bot, top, mask)


def text_size(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.FreeTypeFont) -> tuple[int, int]:
    bbox = draw.textbbox((0, 0), text, font=font)
    return bbox[2] - bbox[0], bbox[3] - bbox[1]


def draw_tracked(
    draw: ImageDraw.ImageDraw,
    xy: tuple[float, float],
    text: str,
    font: ImageFont.FreeTypeFont,
    fill: tuple[int, int, int],
    tracking: float = 7,
    anchor: str = "mt",
) -> None:
    widths = [font.getlength(ch) for ch in text]
    total = sum(widths) + tracking * max(0, len(text) - 1)
    x, y = xy
    if "m" in anchor:
        x -= total / 2
    for ch, cw in zip(text, widths):
        draw.text((x, y), ch, font=font, fill=fill, anchor="lt")
        x += cw + tracking


def make_photo_background(path: Path, accent: tuple[int, int, int]) -> Image.Image:
    if not path.is_file():
        die(f"error: foto non trovata: {path}")
    try:
        photo = Image.open(path)
    except OSError as exc:
        die(f"error: foto illeggibile: {path} ({exc})")
    covered = cover_crop(photo, W, H)
    # Scurisce soprattutto la zona copy (alto + centro)
    top_heavy = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    td = ImageDraw.Draw(top_heavy)
    td.rectangle((0, 0, W, int(H * 0.72)), fill=(0, 0, 0, 165))
    td.rectangle((0, int(H * 0.72), W, H), fill=(0, 0, 0, 95))
    vignette = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    vd = ImageDraw.Draw(vignette)
    vd.ellipse((-120, 600, W + 120, H + 400), fill=(*accent, 48))
    vignette = vignette.filter(ImageFilter.GaussianBlur(90))
    canvas = covered.convert("RGBA")
    canvas = Image.alpha_composite(canvas, top_heavy)
    canvas = Image.alpha_composite(canvas, vignette)
    return canvas


def make_fallback_background(accent: tuple[int, int, int]) -> Image.Image:
    base = vertical_gradient(NAVY_DARK, NAVY).convert("RGBA")
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse((80, 700, 1000, 1650), fill=(*accent, 70))
    glow = glow.filter(ImageFilter.GaussianBlur(120))
    return Image.alpha_composite(base, glow)


def logo_for_dark_bg(logo: Image.Image) -> Image.Image:
    out = logo.convert("RGBA")
    pixels = out.load()
    width, height = out.size
    ink_from_y = int(height * 0.58)
    for y in range(height):
        for x in range(width):
            r, g, b, a = pixels[x, y]
            if a < 12:
                pixels[x, y] = (0, 0, 0, 0)
                continue
            if y < ink_from_y:
                continue
            lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
            chroma = max(r, g, b) - min(r, g, b)
            if chroma < 45 and lum < 160:
                pixels[x, y] = (255, 255, 255, a)
    return out


def fit_logo(max_width: int = LOGO_MAX_W) -> Image.Image:
    if not LOGO_PATH.is_file():
        die(f"error: logo mancante: {LOGO_PATH}")
    logo = Image.open(LOGO_PATH).convert("RGBA")
    alpha = logo.getchannel("A")
    bbox = alpha.getbbox()
    if bbox:
        logo = logo.crop(bbox)
    lw, lh = logo.size
    if lw > max_width:
        nh = max(1, round(lh * max_width / lw))
        logo = logo.resize((max_width, nh), Image.Resampling.LANCZOS)
    return logo_for_dark_bg(logo)


def ribbon_layer(
    text: str,
    accent: tuple[int, int, int],
    skew: float,
    font_size: int = 42,
) -> Image.Image:
    """Nastro inclinato con copy — elemento grafico, non solo testo appoggiato."""
    font = load_font(FONT_EXTRABOLD, font_size)
    dummy = ImageDraw.Draw(Image.new("RGB", (8, 8)))
    tw, th = text_size(dummy, text, font)
    pad_x, pad_y = 38, 16
    bw, bh = tw + pad_x * 2 + 24, th + pad_y * 2 + 8
    band = Image.new("RGBA", (bw, bh), (0, 0, 0, 0))
    d = ImageDraw.Draw(band)
    d.rounded_rectangle((8, 4, bw - 8, bh - 4), radius=6, fill=(*accent, 240))
    d.rounded_rectangle((0, 0, bw - 12, bh - 8), radius=6, fill=(*NAVY_DARK, 200))
    d.text((pad_x + 6, pad_y), text, font=font, fill=WHITE, anchor="lt", stroke_width=1, stroke_fill=BLACK)
    # inclina
    out_w = bw + int(abs(skew) * bh) + 40
    out_h = bh + 30
    return band.transform(
        (out_w, out_h),
        Image.Transform.AFFINE,
        (1, skew, -skew * bh * 0.35, 0, 1, 8),
        resample=Image.Resampling.BICUBIC,
    )


def draw_title_graphic(
    canvas: Image.Image,
    title: str,
    accent: tuple[int, int, int],
    x: int,
    y: int,
) -> int:
    """Titolo placca: rettangolo accento + Bebas gigante con ombra."""
    font = load_font(FONT_BEBAS, 172)
    dummy = ImageDraw.Draw(Image.new("RGB", (8, 8)))
    tw, th = text_size(dummy, title, font)
    pad = 22
    layer = Image.new("RGBA", (tw + pad * 2 + 40, th + pad * 2 + 20), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.rectangle((pad, pad + 12, pad + tw + 8, pad + th + 20), fill=(*accent, 215))
    d.text(
        (pad + 6, pad),
        title,
        font=font,
        fill=WHITE,
        anchor="lt",
        stroke_width=5,
        stroke_fill=BLACK,
    )
    canvas.alpha_composite(layer, (x - pad, y - pad))
    return y + th + pad + 8


def draw_body_graphic(
    canvas: Image.Image,
    body: str,
    x: int,
    y: int,
    max_width: int = SAFE_W - 40,
) -> int:
    font = load_font(FONT_BOLD, 36)
    dummy = ImageDraw.Draw(Image.new("RGB", (8, 8)))
    tw, th = text_size(dummy, body, font)
    if tw > max_width:
        font = load_font(FONT_BOLD, 30)
        tw, th = text_size(dummy, body, font)
    pad_x, pad_y = 28, 18
    pill = Image.new("RGBA", (tw + pad_x * 2, th + pad_y * 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(pill)
    d.rounded_rectangle((0, 0, tw + pad_x * 2, th + pad_y * 2), radius=14, fill=(*NAVY_DARK, 210))
    d.text((pad_x, pad_y), body, font=font, fill=CREAM, anchor="lt")
    canvas.alpha_composite(pill, (x, y))
    return y + th + pad_y * 2 + 20


def draw_cta_pill(canvas: Image.Image, label: str, center_x: int, baseline_y: int) -> None:
    draw = ImageDraw.Draw(canvas)
    font = load_font(FONT_EXTRABOLD, 38)
    tw, th = text_size(draw, label, font)
    pad_x, pad_y = 46, 24
    pill_w = tw + pad_x * 2
    pill_h = th + pad_y * 2
    left = center_x - pill_w // 2
    top = baseline_y - th - pad_y
    draw.rounded_rectangle((left, top, left + pill_w, top + pill_h), radius=pill_h // 2, fill=NAVY)
    draw.text((center_x, baseline_y), label, font=font, fill=WHITE, anchor="mb")


def compose_from_copy(
    sala: str,
    bg_path: Path | None,
    copy: dict[str, Any],
    layout: str,
) -> Image.Image:
    accent = ROOM_ACCENT.get(sala)
    if not accent:
        die(f"error: sala non valida: {sala}")

    if bg_path:
        canvas = make_photo_background(bg_path, accent)
    else:
        canvas = make_fallback_background(accent)

    draw = ImageDraw.Draw(canvas)

    kicker = copy.get("kicker", "SALA DEL GIORNO")
    kicker_font = load_font(FONT_EXTRABOLD, 28)
    draw_tracked(draw, (SAFE_CENTER_X, SAFE_Y), kicker, kicker_font, GOLD, tracking=9, anchor="mt")

    title = copy.get("title", sala.upper())
    y = draw_title_graphic(canvas, title, accent, SAFE_X + 18, SAFE_Y + 56)

    ribbons: list[str] = copy.get("ribbons") or []
    skews = (-0.14, -0.08, -0.04)
    stagger_x = (0, 52, 104)
    for i, line in enumerate(ribbons[:3]):
        if not line.strip():
            continue
        layer = ribbon_layer(line.strip(), accent, skews[i % 3], font_size=40 if len(line) < 12 else 34)
        canvas.alpha_composite(layer, (SAFE_X + stagger_x[i % 3], y + i * 58))
    y += max(58 * len(ribbons[:3]), 12) + 36 if ribbons else 24

    body = copy.get("body", "").strip()
    if body:
        y = draw_body_graphic(canvas, body, SAFE_X + 12, y)

    if layout == "minimal":
        draw.line((SAFE_X + 12, y, SAFE_X + 280, y), fill=(*GOLD, 255), width=3)
        y += 24

    cta = copy.get("cta", "Prenota la sala")
    cta_y = min(max(y + 80, SAFE_Y + 520), CTA_BASELINE_MAX)
    draw_cta_pill(canvas, cta, SAFE_CENTER_X, cta_y)

    url = copy.get("url", "school.musicproeventi.it/prenotazioni")
    url_font = load_font(FONT_BOLD, 26)
    draw.text((SAFE_CENTER_X, cta_y + 52), url, font=url_font, fill=(210, 210, 210), anchor="mt")

    logo = fit_logo(440)
    lw, lh = logo.size
    lx = SAFE_CENTER_X - lw // 2
    ly = min(SAFE_BOTTOM - lh - 8, 1155)
    canvas.alpha_composite(logo, (lx, ly))
    return canvas


def load_manifest(path: Path) -> dict[str, Any]:
    if not path.is_file():
        die(f"error: manifest non trovato: {path}")
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        die(f"error: manifest JSON invalido: {exc}")
    if "stories" not in data:
        die("error: manifest senza array 'stories'")
    return data


def story_by_id(data: dict[str, Any], story_id: str) -> dict[str, Any]:
    for s in data["stories"]:
        if s.get("id") == story_id:
            return s
    die(f"error: id non nel manifest: {story_id}")
    raise AssertionError


def resolve_photo(base: Path, story: dict[str, Any]) -> Path | None:
    rel = story.get("photo")
    if not rel:
        return None
    p = base / rel
    return p


def validate_story(story: dict[str, Any]) -> None:
    sala = story.get("sala")
    if sala not in ROOMS:
        die(f"error: {story.get('id')}: sala deve essere Rossa|Verde|Arancio")
    copy = story.get("copy")
    if not isinstance(copy, dict):
        die(f"error: {story.get('id')}: manca oggetto copy")
    if not copy.get("title"):
        die(f"error: {story.get('id')}: copy.title obbligatorio")
    ribbons = copy.get("ribbons") or []
    body = copy.get("body") or ""
    if not ribbons and not body:
        die(f"error: {story.get('id')}: servono copy.ribbons e/o copy.body")


def build_story(base: Path, story: dict[str, Any]) -> Path:
    validate_story(story)
    story_id = story["id"]
    sala = story["sala"]
    layout = story.get("layout", "editorial")
    copy = story["copy"]
    photo = resolve_photo(base, story)
    if photo and not photo.is_file():
        die(f"error: {story_id}: foto mancante: {photo}")
    frame = compose_from_copy(sala, photo, copy, layout)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out = OUT_DIR / f"SDG-{story_id}.png"
    frame.convert("RGB").save(out, "PNG", optimize=True)
    return out


def enabled_rotation_ids(data: dict[str, Any]) -> list[str]:
    enabled = {s["id"] for s in data["stories"] if s.get("enabled", True)}
    order = data.get("rotation") or []
    ids = [i for i in order if i in enabled]
    for s in data["stories"]:
        if s.get("enabled", True) and s["id"] not in ids:
            ids.append(s["id"])
    return ids


def rotate_next(base: Path, manifest_path: Path) -> Path:
    data = load_manifest(manifest_path)
    ids = enabled_rotation_ids(data)
    if not ids:
        die("error: rotazione vuota — aggiungi storie enabled + array rotation nel manifest")

    state_path = base / "rotation-state.json"
    if state_path.is_file():
        state = json.loads(state_path.read_text(encoding="utf-8"))
    else:
        state = {"index": 0}

    idx = int(state.get("index", 0)) % len(ids)
    story_id = ids[idx]
    story = story_by_id(data, story_id)
    out = build_story(base, story)

    state["index"] = (idx + 1) % len(ids)
    state["last_id"] = story_id
    state["last_built_at"] = datetime.now(timezone.utc).isoformat()
    state_path.write_text(json.dumps(state, indent=2) + "\n", encoding="utf-8")
    print(f"rotate: next={story_id} index->{state['index']}")
    print(out)
    return out


def main() -> None:
    require_fonts()
    parser = argparse.ArgumentParser(description="Sala del giorno — manifest, foto Mauro, copy grafico")
    parser.add_argument("--manifest", type=Path, help="Path manifest.json")
    parser.add_argument("--id", help="Compose una storia per id")
    parser.add_argument("--build-all", action="store_true", help="Tutte le stories enabled")
    parser.add_argument("--rotate", action="store_true", help="Prossima in rotation + stato")
    args = parser.parse_args()

    if not args.manifest:
        die(
            "error: usa --manifest (es. docs/assets/school/storie-evergreen/manifest.json)\n"
            "Metti le foto in storie-evergreen/inbox/foto/ e le scritte nel manifest."
        )

    base = args.manifest.resolve().parent
    data = load_manifest(args.manifest)

    if args.rotate:
        rotate_next(base, args.manifest)
        return

    if args.build_all:
        for story in data["stories"]:
            if not story.get("enabled", True):
                continue
            print(build_story(base, story))
        return

    if args.id:
        print(build_story(base, story_by_id(data, args.id)))
        return

    die("error: specifica --id, --build-all o --rotate")


if __name__ == "__main__":
    main()