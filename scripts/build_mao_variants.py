"""Fit the two open tops of 冒 to all six faces (project environment with skia-pathops 0.9.2).

GlyphWiki contributors, dump 2026-11-15, https://glyphwiki.org/wiki/u5192-ue0101
and https://glyphwiki.org/wiki/u5192-g. See also Unicode Consortium, IVD 2026-08-03,
https://www.unicode.org/ivd/data/2026-08-03/. The single IDS ⿱冃目 cannot specify
whether the inner strokes reach the left side.

    uv run --with skia-pathops==0.9.2 python scripts/build_mao_variants.py
"""
import json
from pathlib import Path

import numpy as np
import pathops
from fontTools.pens.recordingPen import RecordingPen

from build_ucv_dot_forms import Face, bounds, box, composer, fit, outline
from han_compose import compose as C, web_export

OUT = Path(__file__).resolve().parents[1] / "js/src/mao-variants.json"
PY_OUT = Path(__file__).resolve().parents[1] / "src/han_compose/mao-variants.json"


def upper(face, style, joined):
    # Each face keeps the eye and the outside of its own upper frame.
    strokes = composer(face.contours("冒", None), face, style)
    if style == "pen-writing":
        # The closed box and its two counters share one middle bar. Open it
        # beside both walls. The lower rail becomes the second inner bar.
        frame = outline(strokes[:3])
        opening = pathops.Path()
        opening.moveTo(249, 380)
        opening.lineTo(218, 659)
        opening.lineTo(778, 685)
        opening.lineTo(751, 380)
        opening.close()
        frame = pathops.op(frame, opening, pathops.PathOp.DIFFERENCE)
        # Drop the projecting finish of the original bottom stroke.
        frame = pathops.op(frame, box(700, 380, 880, 511), pathops.PathOp.DIFFERENCE)
        first = RecordingPen()
        frame.draw(first)
        body = [first, *strokes[3:]]
        bar = max(composer(face.contours("二", None), face, style), key=lambda c: bounds([c])[1])
        left = 202 if joined else 289
        return body + [fit([bar], (left, y, 695, y + 64))[0] for y in (470, 565)]

    indices, start = {"woodblock": ((4, 5), 190), "regular": ((5, 6), 275),
                      "fangsong": ((3, 4), 234)}[style]
    body = [c for i, c in enumerate(strokes) if i not in indices]
    if style == "woodblock":
        # Remove the inward hook on the lower right corner.
        frame = pathops.op(outline([body.pop()]), box(645, 370, 778, 502), pathops.PathOp.DIFFERENCE)
        body.append(RecordingPen())
        frame.draw(body[-1])
    for index in indices:
        bar = strokes[index]
        left, bottom, right, top = bounds([bar])
        if style == "fangsong":
            left += 42
        body.extend(fit([bar], (start if joined else left, bottom, right, top)))
    return body


def _detach_bar(points: np.ndarray, target_left: float) -> np.ndarray:
    """Horizontally inset the left end of an upper inner bar to `target_left` while keeping its
    right end (and any serif) fixed in place."""
    out = points.copy()
    x0 = float(out[:, 0].min())
    x1 = float(out[:, 0].max())
    if x1 <= x0 or target_left <= x0:
        return out
    scale = (x1 - target_left) / (x1 - x0)
    out[:, 0] = x1 - (x1 - out[:, 0]) * scale
    return out


def pair_noto(style):
    """Build E0101 (native Noto IVS) and E0103 (bars detached from left wall) from Noto's own
    light and heavy masters — zero foreign font fallback."""
    font = C.Font.of(style)
    native = font.glyph("冒\U000E0101")
    assert native is not None, f"expected native 冒 E0101 in {style}"
    # Trigger lazy heavy weighing on all contours before serializing.
    for c in native.contours:
        _ = c.heavy
    yield {"v": 1, **web_export.part_record(native)}

    # Identify the two upper inner bars (y_min > 450, narrow horizontal bars inside the top 冂).
    bar_indices, target_left = {"sans": ({3, 4}, 245.0), "serif": ({7, 8}, 250.0)}[style]
    detached = []
    for i, c in enumerate(native.contours):
        if i in bar_indices:
            light = _detach_bar(c.light, target_left)
            heavy = _detach_bar(c.heavy, target_left)
            detached.append(C.Contour(c.ops, light, heavy, c.width))
        else:
            detached.append(C.Contour(c.ops, c.light.copy(), c.heavy.copy(), c.width))
    yield {"v": 1, **web_export.part_record(C.Part(detached))}


def pair(style):
    if style in ("sans", "serif"):
        yield from pair_noto(style)
        return
    font = C.Font.of(style)
    face = Face(font.font)
    for joined in (True, False):
        shape = pathops.simplify(outline(upper(face, style, joined)), clockwise=True)
        pen = RecordingPen()
        shape.draw(pen)
        contours = [C.Contour(ops, p, p) for ops, p in C._contours(pen, quadratic=True)]
        heavy, width = font._own_heavy("冒", contours)
        for c, h in zip(contours, heavy, strict=True):
            c.heavy, c.width = h, width
        yield {"v": 1, **web_export.part_record(C.Part(contours))}


if __name__ == "__main__":
    data = {s: list(pair(s)) for s in ("sans", "serif", "woodblock", "fangsong", "regular", "pen-writing")}
    payload = json.dumps(data, indent=2) + "\n"
    OUT.write_text(payload)
    PY_OUT.write_text(payload)
