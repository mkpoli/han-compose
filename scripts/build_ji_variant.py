"""Build 卽 U+E0102, with two bars below 白 on a continuous upright.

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

OUT = Path(__file__).resolve().parents[1] / "js/src/ji-variant.json"


def drawing(face, style):
    def read(char):
        return composer(face.contours(char, None), face, style)

    # The upper end of 丨 runs into the left wall of 白. Each face keeps
    # its native 卩 and both of its own bar endings from 二.
    stem, bar_x, bar_y = {
        "woodblock": ((65, -105, 126, 441), 493, (90, 246)),
        "regular": ((164, -36, 224, 461), 510, (94, 246)),
        "pen-writing": ((152, -85, 204, 413), 484, (72, 219)),
        "fangsong": ((148, -105, 209, 397), 493, (35, 179)),
    }[style]
    if style == "fangsong":
        # Zhuque has no standalone 卽. Cut 卩 from 即.
        head = fit(read("白"), (126, 315, 495, 796)) + [read("即")[0]]
    else:
        drop = 2 if style == "woodblock" else 4
        head = [c for i, c in enumerate(read("卽")) if i != drop]
    bars = sorted(read("二"), key=lambda c: bounds([c])[1])
    result = head + fit(read("丨"), stem)
    for bar, y in zip(bars, bar_y, strict=True):
        height = bounds([bar])[3] - bounds([bar])[1]
        result.extend(fit([bar], (stem[0] + 25, y, bar_x, y + height * 0.74)))
    return result


def record(style):
    font = C.Font.of(style)
    shape = pathops.simplify(outline(drawing(Face(font.font), style)), clockwise=True)
    pen = RecordingPen()
    shape.draw(pen)
    contours = [C.Contour(ops, p, p) for ops, p in C._contours(pen, quadratic=True)]
    heavy, width = font._own_heavy("卽", contours)
    for c, h in zip(contours, heavy, strict=True):
        c.heavy, c.width = h, width
    return {"v": 1, **web_export.part_record(C.Part(contours))}


if __name__ == "__main__":
    data = {s: record(s) for s in ("woodblock", "fangsong", "regular", "pen-writing")}
    OUT.write_text(json.dumps(data, indent=2) + "\n")
