#!/usr/bin/env python3
"""
Latent Brand Specimen & Logo Generator ("Refractive Witness") — Pass 2 Refined.
Renders a 2x supersampled museum-grade brand sheet PNG + PDF, standalone
1024x1024 app icon, and exact vector SVGs sharing one 64x64 optical grid.
"""

import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

OUT_DIR = Path("/Users/yanyuan/Documents/Develop/Hackthon/zama/latent/brand")
FONT_DIR = Path("/Users/yanyuan/.agents/skills/canvas-design/canvas-fonts")

# Palette ("Refractive Witness")
BG_DARK = (7, 11, 18)        # #070B12 Midnight marine-ink
SURF_1 = (13, 19, 32)        # #0D1320 Architectural ink surface
INK_LIGHT = (242, 245, 250)  # #F2F5FA Gallery mineral white
INK_SILVER = (196, 210, 232) # #C4D2E8 Cool silver secondary bracket
INK_SEC = (159, 176, 201)    # #9FB0C9 Cool silver text
INK_MUTED = (108, 126, 154)  # #6C7E9A Calibration ink
COBALT = (76, 154, 255)      # #4C9AFF Optical cobalt focal accent
PAPER = (242, 245, 250)      # #F2F5FA Gallery paper ground


def load_font(name: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(FONT_DIR / name), size)


# ---------------------------------------------------------------------------
# Refined mathematical geometry on [0..64] grid (Pass 2)
#   - Outer envelope:  [6..58]  (52u square)
#   - Stroke width:    9u       (architectural weight, crisp at 16px & 1024px)
#   - Optical slit:    12u      (clear separation between public L & witness bracket)
#   - Inner chamber:   [15..49] (34u interior void)
#   - Focal prism:     radius 9.5u centered at (32, 32) -> 7.5u clearance all around
# ---------------------------------------------------------------------------

PRIMARY_L_POLY = [
    (6.0, 6.0),
    (15.0, 6.0),
    (15.0, 49.0),
    (58.0, 49.0),
    (58.0, 58.0),
    (6.0, 58.0),
]

COUNTER_BRACKET_POLY = [
    (27.0, 6.0),
    (58.0, 6.0),
    (58.0, 37.0),
    (49.0, 37.0),
    (49.0, 15.0),
    (27.0, 15.0),
]

FOCAL_PRISM_POLY = [
    (32.0, 22.5),
    (41.5, 32.0),
    (32.0, 41.5),
    (22.5, 32.0),
]


def transform_poly(poly, ox, oy, size):
    s = size / 64.0
    return [(ox + x * s, oy + y * s) for x, y in poly]


def draw_latent_mark(draw: ImageDraw.ImageDraw, ox: float, oy: float, size: float,
                     fg=INK_LIGHT, secondary=INK_SILVER, accent=COBALT):
    draw.polygon(transform_poly(PRIMARY_L_POLY, ox, oy, size), fill=fg)
    draw.polygon(transform_poly(COUNTER_BRACKET_POLY, ox, oy, size), fill=secondary)
    draw.polygon(transform_poly(FOCAL_PRISM_POLY, ox, oy, size), fill=accent)


def draw_dashed_line(draw, p1, p2, color, width=1, dash=12, gap=10):
    x1, y1 = p1
    x2, y2 = p2
    dist = math.hypot(x2 - x1, y2 - y1)
    if dist == 0:
        return
    dx, dy = (x2 - x1) / dist, (y2 - y1) / dist
    pos = 0.0
    while pos < dist:
        end = min(pos + dash, dist)
        draw.line(
            [(x1 + dx * pos, y1 + dy * pos), (x1 + dx * end, y1 + dy * end)],
            fill=color,
            width=width,
        )
        pos += dash + gap


def render_brand_sheet(out_png: Path, out_pdf: Path):
    S = 2
    W, H = 2400 * S, 3000 * S

    img = Image.new("RGBA", (W, H), BG_DARK + (255,))
    draw = ImageDraw.Draw(img, "RGBA")

    margin = 160 * S

    # Outer plate hairline & corner registration marks
    draw.rectangle(
        [margin, margin, W - margin, H - margin],
        outline=(226, 234, 248, 28),
        width=1 * S,
    )
    tick = 26 * S
    gap = 14 * S
    for cx, cy, sx, sy in [
        (margin, margin, -1, -1),
        (W - margin, margin, 1, -1),
        (margin, H - margin, -1, 1),
        (W - margin, H - margin, 1, 1),
    ]:
        draw.line([(cx + sx * gap, cy), (cx + sx * (gap + tick), cy)], fill=(226, 234, 248, 72), width=1 * S)
        draw.line([(cx, cy + sy * gap), (cx, cy + sy * (gap + tick))], fill=(226, 234, 248, 72), width=1 * S)

    f_micro = load_font("IBMPlexMono-Regular.ttf", 21 * S)
    f_micro_bold = load_font("IBMPlexMono-Bold.ttf", 21 * S)
    f_label = load_font("IBMPlexMono-Regular.ttf", 23 * S)
    f_wordmark_lg = load_font("InstrumentSans-Bold.ttf", 142 * S)
    f_wordmark_sm = load_font("InstrumentSans-Bold.ttf", 50 * S)

    # Top clinical plate index bar
    top_y = margin + 40 * S
    draw.text((margin + 56 * S, top_y), "PLATE I  /  OPTICAL APERTURE MARK", font=f_micro, fill=INK_MUTED)
    rt_text = "GRID 64u  /  BN254"
    rt_w = draw.textlength(rt_text, font=f_micro)
    draw.text((W - margin - 56 * S - rt_w, top_y), rt_text, font=f_micro, fill=INK_MUTED)

    hdr_div_y = margin + 98 * S
    draw.line([(margin, hdr_div_y), (W - margin, hdr_div_y)], fill=(226, 234, 248, 24), width=1 * S)

    # -----------------------------------------------------------------------
    # HERO CONSTRUCTION STUDY — strictly contained inside its optical zone
    # -----------------------------------------------------------------------
    mark_size = 928 * S  # 14.5 * 64 * S -> exact clean multiples
    mark_ox = (W - mark_size) / 2
    mark_oy = hdr_div_y + 188 * S
    cx = mark_ox + mark_size / 2
    cy = mark_oy + mark_size / 2
    unit = mark_size / 64.0

    # 1. Contained 8x8 construction lattice (bounded tightly to [mark_ox..mark_ox+mark_size])
    step = mark_size / 8.0
    for i in range(0, 9):
        gx = mark_ox + i * step
        gy = mark_oy + i * step
        col = (226, 234, 248, 24) if i in (0, 4, 8) else (226, 234, 248, 13)
        draw.line([(gx, mark_oy), (gx, mark_oy + mark_size)], fill=col, width=1 * S)
        draw.line([(mark_ox, gy), (mark_ox + mark_size, gy)], fill=col, width=1 * S)

    # 2. Concentric optical circles strictly bounded inside construction zone
    for radius_units, alpha in [(9.5, 90), (17.0, 40), (26.0, 34), (35.5, 22)]:
        r = radius_units * unit
        col = (76, 154, 255, alpha) if radius_units == 9.5 else (226, 234, 248, alpha)
        draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=col, width=1 * S)

    # 3. 45-degree refraction axes bounded cleanly to outer circle (zero bleed into next section!)
    diag_r = 35.5 * unit * math.sqrt(0.5) * 1.04
    draw_dashed_line(
        draw,
        (cx - diag_r, cy - diag_r),
        (cx + diag_r, cy + diag_r),
        (76, 154, 255, 72),
        width=1 * S,
        dash=12 * S,
        gap=10 * S,
    )
    draw_dashed_line(
        draw,
        (cx - diag_r, cy + diag_r),
        (cx + diag_r, cy - diag_r),
        (226, 234, 248, 36),
        width=1 * S,
        dash=12 * S,
        gap=10 * S,
    )

    # 4. Cardinal precision instrument ticks around outer circle
    outer_r = 35.5 * unit
    for deg in range(0, 360, 15):
        rad = math.radians(deg)
        t_len = (16 if deg % 45 == 0 else 8) * S
        x0 = cx + math.cos(rad) * outer_r
        y0 = cy + math.sin(rad) * outer_r
        x1 = cx + math.cos(rad) * (outer_r + t_len)
        y1 = cy + math.sin(rad) * (outer_r + t_len)
        col = (76, 154, 255, 120) if deg % 90 == 0 else (226, 234, 248, 45)
        draw.line([(x0, y0), (x1, y1)], fill=col, width=1 * S)

    # 5. Monumental Latent Mark
    draw_latent_mark(draw, mark_ox, mark_oy, mark_size, fg=INK_LIGHT, secondary=INK_SILVER, accent=COBALT)

    # Clean dimension bar placed well below the outer circle (zero line overlap!)
    dim_y = cy + outer_r + 62 * S
    x_left = mark_ox + 6.0 * unit
    x_right = mark_ox + 58.0 * unit
    draw.line([(x_left, dim_y), (x_right, dim_y)], fill=(226, 234, 248, 52), width=1 * S)
    draw.line([(x_left, dim_y - 10 * S), (x_left, dim_y + 10 * S)], fill=(226, 234, 248, 80), width=1 * S)
    draw.line([(x_right, dim_y - 10 * S), (x_right, dim_y + 10 * S)], fill=(226, 234, 248, 80), width=1 * S)
    dim_lbl = "52u ENVELOPE  /  9u STROKE  /  12u SLIT  /  19u CORE"
    dl_w = draw.textlength(dim_lbl, font=f_micro)
    draw.text((cx - dl_w / 2, dim_y + 22 * S), dim_lbl, font=f_micro, fill=INK_MUTED)

    # -----------------------------------------------------------------------
    # PRIMARY WORDMARK LOCKUP SECTION
    # -----------------------------------------------------------------------
    wm_div_y = dim_y + 92 * S
    draw.line([(margin, wm_div_y), (W - margin, wm_div_y)], fill=(226, 234, 248, 24), width=1 * S)

    lockup_mark_size = 148 * S
    word = "Latent"
    word_w = draw.textlength(word, font=f_wordmark_lg)
    lockup_gap = 40 * S
    total_lockup_w = lockup_mark_size + lockup_gap + word_w
    lx = (W - total_lockup_w) / 2
    ly = wm_div_y + 124 * S

    draw_latent_mark(draw, lx, ly, lockup_mark_size, fg=INK_LIGHT, secondary=INK_SILVER, accent=COBALT)
    bbox = draw.textbbox((0, 0), word, font=f_wordmark_lg)
    text_h = bbox[3] - bbox[1]
    text_y = ly + (lockup_mark_size - text_h) / 2 - bbox[1] - 3 * S
    draw.text((lx + lockup_mark_size + lockup_gap, text_y), word, font=f_wordmark_lg, fill=INK_LIGHT)

    sub_text = "REFRACTIVE WITNESS"
    st_w = draw.textlength(sub_text, font=f_label)
    draw.text((W / 2 - st_w / 2, ly + lockup_mark_size + 52 * S), sub_text, font=f_label, fill=INK_MUTED)

    # -----------------------------------------------------------------------
    # LOWER SPECIMEN BAND: DARK / LIGHT / MONO PROOFS
    # -----------------------------------------------------------------------
    spec_div_y = ly + lockup_mark_size + 148 * S
    draw.line([(margin, spec_div_y), (W - margin, spec_div_y)], fill=(226, 234, 248, 24), width=1 * S)

    inner_x = margin + 56 * S
    inner_w = W - 2 * (margin + 56 * S)
    col_gap = 40 * S
    col_w = (inner_w - 2 * col_gap) / 3
    box_y = spec_div_y + 56 * S
    box_h = 330 * S

    specimens = [
        ("01  DARK GROUND", SURF_1, INK_LIGHT, INK_SILVER, COBALT, INK_LIGHT),
        ("02  GALLERY PAPER", PAPER, BG_DARK, (58, 76, 106), (36, 114, 224), BG_DARK),
        ("03  SILVER MONOCHROME", SURF_1, INK_LIGHT, (148, 166, 194), INK_LIGHT, INK_LIGHT),
    ]

    for idx, (lbl, bg, fg, sec, acc, word_col) in enumerate(specimens):
        bx = inner_x + idx * (col_w + col_gap)
        draw.rectangle([bx, box_y, bx + col_w, box_y + box_h], fill=bg, outline=(226, 234, 248, 30), width=1 * S)

        sm_size = 72 * S
        sm_w = draw.textlength("Latent", font=f_wordmark_sm)
        sm_gap = 22 * S
        tot_w = sm_size + sm_gap + sm_w
        mx = bx + (col_w - tot_w) / 2
        my = box_y + (box_h - sm_size) / 2

        draw_latent_mark(draw, mx, my, sm_size, fg=fg, secondary=sec, accent=acc)
        sb = draw.textbbox((0, 0), "Latent", font=f_wordmark_sm)
        sh = sb[3] - sb[1]
        draw.text((mx + sm_size + sm_gap, my + (sm_size - sh) / 2 - sb[1] - 2 * S), "Latent", font=f_wordmark_sm, fill=word_col)

        draw.text((bx, box_y + box_h + 20 * S), lbl, font=f_micro, fill=INK_MUTED)

    # Chromatic calibration strip cleanly centered in remaining lower band
    cal_y = box_y + box_h + 96 * S
    draw.line([(margin, cal_y), (W - margin, cal_y)], fill=(226, 234, 248, 24), width=1 * S)

    swatches = [
        ("MIDNIGHT INK", "#070B12", BG_DARK),
        ("SLATE SURFACE", "#0D1320", SURF_1),
        ("OPTICAL COBALT", "#4C9AFF", COBALT),
        ("MINERAL WHITE", "#F2F5FA", INK_LIGHT),
    ]
    sw_gap = 36 * S
    sw_w = (inner_w - 3 * sw_gap) / 4
    sw_y = cal_y + 44 * S
    sw_h = 64 * S
    for i, (name, hexcode, rgb) in enumerate(swatches):
        sx = inner_x + i * (sw_w + sw_gap)
        draw.rectangle([sx, sw_y, sx + sw_w, sw_y + sw_h], fill=rgb, outline=(226, 234, 248, 45), width=1 * S)
        draw.text((sx, sw_y + sw_h + 18 * S), name, font=f_micro_bold, fill=INK_SEC)
        draw.text((sx, sw_y + sw_h + 48 * S), hexcode, font=f_micro, fill=INK_MUTED)

    final = img.convert("RGB").resize((2400, 3000), Image.Resampling.LANCZOS)
    final.save(out_png, "PNG", optimize=True)
    final.save(out_pdf, "PDF", resolution=300.0)
    print(f"Rendered Pass 2 {out_png} ({out_png.stat().st_size // 1024} KB) and {out_pdf}")


def render_standalone_icon(out_png: Path):
    S = 2
    size = 1024 * S
    img = Image.new("RGBA", (size, size), BG_DARK + (255,))
    draw = ImageDraw.Draw(img, "RGBA")

    pad = 152 * S
    draw_latent_mark(draw, pad, pad, size - 2 * pad, fg=INK_LIGHT, secondary=INK_SILVER, accent=COBALT)
    final = img.convert("RGB").resize((1024, 1024), Image.Resampling.LANCZOS)
    final.save(out_png, "PNG", optimize=True)
    print(f"Rendered Pass 2 {out_png} ({out_png.stat().st_size // 1024} KB)")


def write_svg_assets():
    mark_svg = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">
  <polygon points="6,6 15,6 15,49 58,49 58,58 6,58" fill="#F2F5FA"/>
  <polygon points="27,6 58,6 58,37 49,37 49,15 27,15" fill="#C4D2E8"/>
  <polygon points="32,22.5 41.5,32 32,41.5 22.5,32" fill="#4C9AFF"/>
</svg>
"""
    favicon_svg = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">
  <rect width="64" height="64" rx="14" fill="#070B12"/>
  <g transform="translate(8 8) scale(0.75)">
    <polygon points="6,6 15,6 15,49 58,49 58,58 6,58" fill="#F2F5FA"/>
    <polygon points="27,6 58,6 58,37 49,37 49,15 27,15" fill="#C4D2E8"/>
    <polygon points="32,22.5 41.5,32 32,41.5 22.5,32" fill="#4C9AFF"/>
  </g>
</svg>
"""
    (OUT_DIR / "latent-mark.svg").write_text(mark_svg)
    (OUT_DIR / "latent-favicon.svg").write_text(favicon_svg)
    print("Wrote refined latent-mark.svg and latent-favicon.svg")


if __name__ == "__main__":
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    render_brand_sheet(OUT_DIR / "latent-logo-sheet.png", OUT_DIR / "latent-logo-sheet.pdf")
    render_standalone_icon(OUT_DIR / "latent-icon-1024.png")
    write_svg_assets()
