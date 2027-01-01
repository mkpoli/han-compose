"""Draw the swept left side of 幵 in all six faces from each face's own native 开/幵 (skia-pathops 0.9.2).

GlyphWiki contributors, dump of 2026-11-15, https://glyphwiki.org/wiki/u5e75-h
and https://glyphwiki.org/wiki/u5e75-g. Unicode Consortium, IVD 2026-08-03,
https://www.unicode.org/ivd/data/2026-08-03/.

    uv run --with skia-pathops==0.9.2 python scripts/build_jian_variants.py
"""
import argparse
import json
from pathlib import Path

import pathops
from fontTools.pens.recordingPen import RecordingPen

from build_ucv_dot_forms import Face, bounds, box, composer, fit, outline
from han_compose import compose as C, web_export

OUT = Path(__file__).resolve().parents[1] / "js/src/jian-variants.json"
ALL_FACES = ("sans", "serif", "woodblock", "fangsong", "regular", "pen-writing")


def halves(face, style, rising):
    def read(char):
        return composer(face.contours(char, None), face, style)

    if style == "woodblock" and rising:
        return read("幵")
    # 开 has the falling stroke in its left half. Separate the shared
    # horizontals between its two uprights and retain the curve of the foot.
    split = {"sans": 500, "serif": 500, "woodblock": 482, "regular": 511, "pen-writing": 505, "fangsong": 510}[style]
    left = pathops.op(outline(read("开")), box(0, -150, split, 900), pathops.PathOp.INTERSECTION)
    pen = RecordingPen()
    left.draw(pen)
    if style == "fangsong":
        # A standalone 干 becomes hair-thin at half width. Use the right
        # stem of the same 开, which the font already draws at this size.
        rest = pathops.op(outline(read("开")), box(split, -150, 1000, 900), pathops.PathOp.INTERSECTION)
        right_pen = RecordingPen()
        rest.draw(right_pen)
        right = fit([right_pen], (508, -88, 930, 751))
    elif style in ("sans", "serif"):
        # Variable Sans/Serif keep each stroke as a separate contour (3 per half).
        right = [c for c in read("幵") if bounds([c])[0] >= 480]
    else:
        right = [max(read("幵"), key=lambda c: bounds([c])[0])]
    x, y, _, top = bounds(right)
    left = fit([pen], (55, y - 12, x - 37, top))
    if rising:
        # E0102 lifts the left crossbar toward the centre, leaving the
        # top and the foot in place. The right half stays level.
        def lift(a, b):
            return a, b + (a - 265) * 0.31 * max(0, 1 - abs(b - 375) / 265)
        moved = RecordingPen()
        for op, points in left[0].value:
            getattr(moved, op)(*(lift(*p) for p in points))
        left = [moved]
    return left + right


def pair(style, cache=None):
    font = C.Font.of(style, cache=cache)
    face = Face(font.font)
    for rising in (True, False):
        shape = pathops.simplify(outline(halves(face, style, rising)), clockwise=True)
        pen = RecordingPen()
        shape.draw(pen)
        contours = [C.Contour(ops, p, p) for ops, p in C._contours(pen, quadratic=True)]
        if font.static:
            heavy, width = font._own_heavy("幵", contours)
        else:
            # Synthesised pathops topology differs from the VF glyph's contour count; grow
            # spine-aware heavy outlines directly from the native light contours.
            by = -C.STATIC_GROW if C._ink_on_left(contours) else C.STATIC_GROW
            width = font._measured(contours)
            rings = C._rings(contours, [c.light for c in contours], steps=4)
            heavy = C.grow_spine_aware(contours, rings, (by, by), width)
        for c, h in zip(contours, heavy, strict=True):
            c.heavy, c.width = h, width
        yield {"v": 1, **web_export.part_record(C.Part(contours))}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--cache", type=Path, default=None)
    args = parser.parse_args()
    cache = args.cache
    if cache is None:
        default_cache = Path(__file__).resolve().parents[1] / "cache"
        if default_cache.is_dir():
            cache = default_cache
    data = {s: list(pair(s, cache=cache)) for s in ALL_FACES}
    OUT.write_text(json.dumps(data, indent=2) + "\n")
