"""Build 𭕿 (䖝 without the upper bar of its 口) for the four faces whose font has no 𭕿.

The bar is the first part of the stroke 𠃍, so cutting it from 䖝 leaves a bent 𠃍 corner instead
of an authentic 凵 stroke shape. Instead, each face's own 䖝 (or 虱 in Fangsong) supplies the
spine (丿 + 丨 + ㇀ + 丶) with 口 removed, paired with the same font's native 凵 fitted into the
exact 口 box and stroke-weight-matched so both vertical tops carry native 起筆 heads and the
right vertical terminates cleanly like 凵 / 䶹 / 𡳾 / 㞢 / 丱.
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
from fontTools.pens.recordingPen import DecomposingRecordingPen, RecordingPen
from fontTools.pens.reverseContourPen import ReverseContourPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "js/src/open-kou-chong-forms.json"
Op = tuple[str, tuple[Any, ...]]


def _to(op: Op) -> Op:
    """A straight line to where `op` ends."""
    return ("lineTo", (op[1][-1],))


def _woodblock_spine(cs: list[list[Op]]) -> list[Op]:
    _, _, body = cs
    return [*body[:6], _to(body[11]), *body[12:20], _to(body[25]), *body[26:]]


def _fangsong_spine(cs: list[list[Op]]) -> list[Op]:
    _, body, _, _ = cs
    return [*body[:6], _to(body[20]), *body[21:44], _to(body[57]), *body[58:]]


def _regular_spine(cs: list[list[Op]]) -> list[Op]:
    body, _, _ = cs
    return [*body[:14], _to(body[26]), *body[27:52], _to(body[62]), *body[63:]]


def _pen_writing_spine(cs: list[list[Op]]) -> list[Op]:
    body, _, _ = cs
    # Bridge directly from body[89] (right stem wall, x=523) to body[14] (x=518), skipping the
    # 4-unit rightward fillet at body[90]/body[0] (x=527) that turned into 口's top bar.
    return [("moveTo", (body[89][1][-1],)), _to(body[14]), *body[15:46], _to(body[68]), *body[69:90], ("closePath", ())]


def _signed_area(points: list[tuple[float, float]]) -> float:
    """Twice the signed area of `points` (y up): negative for clockwise, positive for counter-clockwise."""
    n = len(points)
    return sum(points[i][0] * points[(i + 1) % n][1] - points[(i + 1) % n][0] * points[i][1] for i in range(n))


def _thinned(contour: list[Any], by: tuple[float, float]) -> list[Any]:
    """Offset `[ops, points]` into the ink by `by` (positive thins inward, negative thickens outward),
    normalizing for either clockwise or counter-clockwise contour winding and preventing concave
    inner-corner bevels from folding past each other into self-intersecting spikes."""
    ops, flat = contour
    points = list(zip(flat[::2], flat[1::2]))
    # Clockwise in y-up has negative signed area; flip normal sign for counter-clockwise contours.
    wind = 1.0 if _signed_area(points) < 0 else -1.0
    n = len(points)
    deltas: list[list[float]] = []
    for i, (x, y) in enumerate(points):
        # The nearest points that differ, so that a doubled point has a direction too.
        px, py = next(points[(i - k) % n] for k in range(1, n) if points[(i - k) % n] != (x, y))
        qx, qy = next(points[(i + k) % n] for k in range(1, n) if points[(i + k) % n] != (x, y))
        a, b = math.hypot(x - px, y - py), math.hypot(qx - x, qy - y)
        ax, ay, bx, by_ = (y - py) / a, (px - x) / a, (qy - y) / b, (x - qx) / b
        # Both edges move by the full amount where they meet at a corner; a sharp tip moves by twice it at most.
        share = wind / max(0.5, 1 + ax * bx + ay * by_)
        deltas.append([by[0] * (ax + bx) * share, by[1] * (ay + by_) * share])

    # Clamp any short concave-corner edge whose offset would invert its direction and create a loop.
    for _ in range(8):
        changed = False
        for i in range(n):
            j = (i + 1) % n
            ex, ey = points[j][0] - points[i][0], points[j][1] - points[i][1]
            e2 = ex * ex + ey * ey
            if e2 < 1e-6:
                continue
            nex = ex + deltas[j][0] - deltas[i][0]
            ney = ey + deltas[j][1] - deltas[i][1]
            if ex * nex + ey * ney < 0.25 * e2:
                mx = 0.5 * (deltas[i][0] + deltas[j][0])
                my = 0.5 * (deltas[i][1] + deltas[j][1])
                deltas[i][0], deltas[i][1] = mx, my
                deltas[j][0], deltas[j][1] = mx, my
                changed = True
        if not changed:
            break

    out: list[float] = []
    for (x, y), (dx, dy) in zip(points, deltas):
        out += [round(x + dx, 2), round(y + dy, 2)]
    return [ops, out]


def _fit_contour(contour: list[Any], target: tuple[float, float, float, float]) -> list[Any]:
    """Map a `[ops, flat_points]` contour from its own bounding box into `target = (x0, y0, x1, y1)`."""
    ops, flat = contour
    xs, ys = flat[::2], flat[1::2]
    x0, y0, x1, y1 = min(xs), min(ys), max(xs), max(ys)
    tx0, ty0, tx1, ty1 = target
    sx = (tx1 - tx0) / max(x1 - x0, 1.0)
    sy = (ty1 - ty0) / max(y1 - y0, 1.0)
    out = []
    for x, y in zip(xs, ys):
        out.extend([round(tx0 + (x - x0) * sx, 2), round(ty0 + (y - y0) * sy, 2)])
    return [ops, out]


# (donor, spine_extractor, kan_target_box_in_1000_em, kan_offset_dx_dy, spine_thin_dx_dy)
# Negative kan_offset thickens scaled 凵 back to match 䖝's stem weight.
FACES: dict[str, tuple[str, Any, tuple[float, float, float, float], tuple[float, float], tuple[float, float] | None]] = {
    "woodblock": ("䖝", _woodblock_spine, (232.0, 235.0, 768.0, 580.0), (-9.0, -5.0), None),
    "fangsong": ("虱", _fangsong_spine, (204.0, 196.0, 622.0, 438.0), (-9.0, -5.0), (6.0, 1.5)),
    "regular": ("䖝", _regular_spine, (235.0, 232.0, 748.0, 480.0), (-7.0, -5.0), None),
    "pen-writing": ("䖝", _pen_writing_spine, (204.0, 232.0, 792.0, 538.0), (-7.0, -5.0), None),
}


def _ensure_cw(ops_list: list[Op]) -> list[Op]:
    """Return `ops_list` oriented clockwise (negative signed area in y-up) so overlapping
    spine and 凵 contours combine cleanly under nonzero fill without cancelling at crossings."""
    pts = [op[1][-1] for op in ops_list if op[1]]
    if len(pts) < 3 or _signed_area(pts) <= 0:
        return ops_list
    rec = RecordingPen()
    rev = ReverseContourPen(rec)
    for cmd, args in ops_list:
        getattr(rev, cmd)(*args)
    return rec.value


def build() -> dict[str, dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    for style, (donor, spine_fn, kan_box, kan_offset, spine_thin) in FACES.items():
        font = TTFont(_fonts_dir() / FONT_FILES[style])
        upm = float(font["head"].unitsPerEm)
        glyphs = font.getGlyphSet()
        cmap = font.getBestCmap()

        pen = DecomposingRecordingPen(glyphs)
        glyphs[cmap[ord(donor)]].draw(pen)
        spine = _ensure_cw(spine_fn(_split_contours(pen.value)))
        spine_contours = _contours_to_compact([spine], upm)
        if spine_thin is not None:
            spine_contours = [_thinned(c, spine_thin) for c in spine_contours]

        kan_pen = DecomposingRecordingPen(glyphs)
        glyphs[cmap[ord("凵")]].draw(kan_pen)
        kan_raw = [_ensure_cw(c) for c in _split_contours(kan_pen.value)]
        kan_contours = _contours_to_compact(kan_raw, upm)
        kan_contours = [_thinned(_fit_contour(c, kan_box), kan_offset) for c in kan_contours]

        out[style] = {"donor": donor, "donors": [donor, "凵"], "contours": [*spine_contours, *kan_contours]}
    return out


def main() -> None:
    OUT.write_text(json.dumps(build(), ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {OUT.relative_to(ROOT)} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
