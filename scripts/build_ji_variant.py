"""Build 卽 U+E0102 across all six faces, with two bars below 白 on a continuous upright.

Every face is composed strictly from its own primary font outlines (no foreign font fallback):
  - sans, serif, woodblock, regular, pen-writing: native 卽 (dropping lower 匕) + 丨 + 二
  - fangsong: native 白 + 卩 cut from 即 + 丨 + 二

GlyphWiki contributors, u2f830, dump 2026-11-15, https://glyphwiki.org/wiki/u2f830
Unicode Consortium, IVD 2026-08-03, https://www.unicode.org/ivd/data/2026-08-03/

    uv run --with skia-pathops==0.9.2 python scripts/build_ji_variant.py
"""
import json
from pathlib import Path

import pathops
from fontTools.pens.recordingPen import RecordingPen

from build_ucv_dot_forms import Face, bounds, composer, fit, outline
from han_compose import compose as C, web_export

ROOT = Path(__file__).resolve().parents[1]
OUTS = (ROOT / "js/src/ji-variant.json", ROOT / "src/han_compose/ji-variant.json")
STYLES = ("sans", "serif", "woodblock", "fangsong", "regular", "pen-writing")


def drawing(face, style):
    def read(char):
        return composer(face.contours(char, None), face, style)

    # The upper end of 丨 runs into the left wall of 白. Each face keeps
    # its native 卩 and both of its own bar endings from 二.
    stem, bar_x, bar_y, bar_scale = {
        "sans": ((84, -80, 155, 424), 489, (62, 214), 0.72),
        "serif": ((93, -78, 168, 409), 498, (46, 198), 0.74),
        "woodblock": ((65, -105, 126, 441), 493, (90, 246), 0.74),
        "regular": ((164, -36, 224, 461), 510, (94, 246), 0.74),
        "pen-writing": ((152, -85, 204, 413), 484, (72, 219), 0.74),
        "fangsong": ((148, -105, 209, 397), 493, (35, 179), 0.74),
    }[style]
    if style == "fangsong":
        # Zhuque has no standalone 卽. Cut 卩 from 即.
        head = fit(read("白"), (126, 315, 495, 796)) + [read("即")[0]]
    elif style == "sans":
        drop = {6, 7}
        head = [c for i, c in enumerate(read("卽")) if i not in drop]
    elif style == "serif":
        drop = {9, 10}
        head = [c for i, c in enumerate(read("卽")) if i not in drop]
    else:
        drop = {2 if style == "woodblock" else 4}
        head = [c for i, c in enumerate(read("卽")) if i not in drop]
    bars = sorted(read("二"), key=lambda c: bounds([c])[1])
    result = head + fit(read("丨"), stem)
    for bar, y in zip(bars, bar_y, strict=True):
        height = bounds([bar])[3] - bounds([bar])[1]
        result.extend(fit([bar], (stem[0] + 25, y, bar_x, y + height * bar_scale)))
    return result


def record(style, cache=None):
    # Open only the style's own primary font — never any fallback font.
    font = C.Font(C.font_file(cache, style), [], style)
    shape = pathops.simplify(outline(drawing(Face(font.font), style)), clockwise=True)
    pen = RecordingPen()
    shape.draw(pen)
    contours = [C.Contour(ops, p, p) for ops, p in C._contours(pen, quadratic=True)]
    if font.static:
        heavy, width = font._own_heavy("卽", contours)
    else:
        by = -C.STATIC_GROW if C._ink_on_left(contours) else C.STATIC_GROW
        width = font._measured(contours)
        rings = C._rings(contours, [c.light for c in contours], steps=4)
        heavy = C.grow_spine_aware(contours, rings, (by, by), width)
    for c, h in zip(contours, heavy, strict=True):
        c.heavy, c.width = h, width
    return {"v": 1, **web_export.part_record(C.Part(contours))}


if __name__ == "__main__":
    cache = Path.home() / "projects/Philology/han-compose/cache"
    if not (cache / "fonts").is_dir():
        cache = None
    data = {s: record(s, cache=cache) for s in STYLES}
    payload = json.dumps(data, indent=2) + "\n"
    for out in OUTS:
        out.write_text(payload)
