"""Build 𭕿 (䖝 without the upper bar of its 口) for the four faces whose font has no 𭕿.

The bar is the first part of the stroke 𠃍, so no stroke can be left out for it. Each face's own 䖝
is opened instead: the outline turns down into the two counters of 口 where the bar ran, and every
other point stays the font's. The Fangsong font has no 䖝 of its own and gives the one inside 虱,
thinned to the weight a 䖝 of full size has there.
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

from build_wu_minus_gun_forms import (
    FONT_FILES,
    _contours_to_compact,
    _fonts_dir,
    _split_contours,
)
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "js/src/open-kou-chong-forms.json"
Op = tuple[str, tuple[Any, ...]]


def _to(op: Op) -> Op:
    """A straight line to where `op` ends."""
    return ("lineTo", (op[1][-1],))


def _woodblock(cs: list[list[Op]]) -> list[Op]:
    left, right, body = cs
    return [*body[:11], _to(right[0]), *right[1:3], *body[11:19],
            *left[3:6], _to(left[0]), *left[1:3], *body[20:]]


def _fangsong(cs: list[list[Op]]) -> list[Op]:
    _, body, left, right = cs
    return [*body[:20], *left[2:4], _to(left[0]), left[1], *body[21:44],
            *right[1:5], _to(body[46]), *body[47:]]


def _regular(cs: list[list[Op]]) -> list[Op]:
    body, left, right = cs
    return [*body[:26], *left[4:8], *body[27:52], _to(right[0]), *right[1:6], _to(body[53]), *body[54:]]


def _pen_writing(cs: list[list[Op]]) -> list[Op]:
    body, right, left = cs
    return [("moveTo", (right[2][1][-1],)), *right[3:5], *right[6:9], *body[1:67],
            _to(left[2]), *left[3:8], _to(body[68]), *body[69:90], ("closePath", ())]


def _thinned(contour: list[Any], by: tuple[float, float]) -> list[Any]:
    """A clockwise `[ops, points]` with each point moved into the ink by `by`, along x and y."""
    ops, flat = contour
    points = list(zip(flat[::2], flat[1::2]))
    n, out = len(points), []
    for i, (x, y) in enumerate(points):
        # The nearest points that differ, so that a doubled point has a direction too.
        px, py = next(points[(i - k) % n] for k in range(1, n) if points[(i - k) % n] != (x, y))
        qx, qy = next(points[(i + k) % n] for k in range(1, n) if points[(i + k) % n] != (x, y))
        a, b = math.hypot(x - px, y - py), math.hypot(qx - x, qy - y)
        ax, ay, bx, by_ = (y - py) / a, (px - x) / a, (qy - y) / b, (x - qx) / b
        # Both edges move by the full amount where they meet at a corner; a sharp tip moves by twice it at most.
        share = 1 / max(0.5, 1 + ax * bx + ay * by_)
        out += [round(x + by[0] * (ax + bx) * share, 2), round(y + by[1] * (ay + by_) * share, 2)]
    return [ops, out]


FACES = {"woodblock": ("䖝", _woodblock), "fangsong": ("虱", _fangsong),
         "regular": ("䖝", _regular), "pen-writing": ("䖝", _pen_writing)}


def build() -> dict[str, dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    for style, (donor, opened) in FACES.items():
        font = TTFont(_fonts_dir() / FONT_FILES[style])
        glyphs = font.getGlyphSet()
        pen = DecomposingRecordingPen(glyphs)
        glyphs[font.getBestCmap()[ord(donor)]].draw(pen)
        contour = opened(_split_contours(pen.value))
        contours = _contours_to_compact([contour], float(font["head"].unitsPerEm))
        if style == "fangsong":
            contours = [_thinned(c, (6.0, 1.5)) for c in contours]
        out[style] = {"donor": donor, "contours": contours}
    return out


def main() -> None:
    OUT.write_text(json.dumps(build(), ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {OUT.relative_to(ROOT)} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
