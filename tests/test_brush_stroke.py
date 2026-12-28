"""A ㇏ drawn out as one written stroke; `js/tests/brush-stroke.test.js` holds the same cases.

`js/tests/fixtures/swept-strokes.json` holds the glyph each face puts round the lower left of ⿺X口 (麥 of ⿺麥牟), as it is
placed, and where 口 starts (`edge`)."""

import json
from pathlib import Path

import numpy as np
import pytest

from han_compose.brush_stroke import cut_stroke, stroke_map
from han_compose.compose import Contour, Part, Placed, _swept_foot
from han_compose.foot_line import NAMES

STROKES = json.loads((Path(__file__).parents[1] / "js/tests/fixtures/swept-strokes.json").read_text())
CASES = [(style, char) for style, glyphs in STROKES.items() for char in glyphs]


def placed(style, char):
    glyph = STROKES[style][char]
    contours = [Contour([(NAMES.get(kind, kind), count, bool(implied)) for kind, count, implied in c["ops"]],
                        np.array(c["light"], float).reshape(-1, 2), np.array(c["heavy"], float).reshape(-1, 2),
                        tuple(c.get("width") or (70.0, 40.0))) for c in glyph["contours"]]
    return Placed(Part(contours), tuple(glyph["source"]), tuple(glyph["target"]), tuple(glyph["weight"]), glyph["native"], "x")


def measured(rings, start):
    """The ㇏ of a drawing read down a hundred columns of the outline that holds its tip, from the share
    `start` of its width, short of its cut end: the greatest turn of its upper edge in degrees from one
    stretch of four columns to the next, the greatest rise of that edge in shares of the width, the deepest
    dip on either side of its thickest column, in shares of its thickness, and where that column stands."""
    ring = max(rings, key=lambda points: points[:, 0].max())
    a, b = np.roll(ring, 1, axis=0), ring
    column = np.ptp(ring[:, 0]) / 100
    rows = []
    for x in ring[:, 0].min() + (np.arange(100) + 0.5) * column:
        over = (a[:, 0] <= x) != (b[:, 0] <= x)
        ys = a[over, 1] + (x - a[over, 0]) / (b[over, 0] - a[over, 0]) * (b[over, 1] - a[over, 1])
        rows.append((ys.max(), ys.min()))
    top, low = np.array(rows).T
    way = np.arctan2(top[4:] - top[:-4], 4 * column)
    turn = np.degrees(abs(way[4:] - way[:-4])[start:84].max())
    rise = (top[start:92] - np.minimum.accumulate(top[start:92])).max() / (100 * column)
    thick = (top - low)[start:92] * np.cos(way[start - 2:90])
    heel = int(thick.argmax())
    sides = thick[:heel + 1], thick[heel:][::-1]
    dip = max((np.maximum.accumulate(side) - side).max() for side in sides) / thick[heel]
    return turn, rise, dip, (start + heel) / 100


@pytest.mark.parametrize(("style", "char"), CASES)
def test_it_is_one_written_stroke(style, char):
    # The brush faces draw it as an outline of its own, read from its crossing on, and so do the others where
    # it is free of other strokes; else they join it to the strokes on its left.
    brush = style in ("fangsong", "regular")
    whole = brush or (char not in "之休" if style == "pen-writing" else style != "woodblock" and char in "反攵")
    rings = [ring for part in _swept_foot(placed(style, char), STROKES[style][char]["edge"], style) for ring in part.contours()]
    turn, rise, dip, heel = measured(rings, 30 if whole else 60)
    assert turn < 8
    assert dip < 0.05
    # Woodblock's own ㇏ turns up to its end.
    assert rise < (0.05 if style == "woodblock" else 0.01)
    assert not brush or 0.55 < heel < 0.8


def outline(points):
    return [("L" if i else "M", [np.array(point, float)]) for i, point in enumerate(points)]


@pytest.mark.parametrize("points", [
    # Corners only beside the tip.
    [(0, 0), (1000, 0), (1000, 20), (980, 20), (980, 40), (1000, 40), (1000, 1000), (0, 1000)],
    # Two edges on one line.
    [(500, 500), (520, 380), (600, 0), (400, 0), (480, 620), (0, 620), (0, 1000), (900, 1000), (900, 500)],
])
def test_it_is_looked_for_once_round_an_outline(points):
    cut = cut_stroke([(outline(points), outline(points))], lambda light, heavy: light)
    assert cut is None or cut.stroke


def test_an_outline_of_a_single_point_is_passed_over():
    stroke, dot = outline([(0, 100), (500, 0), (500, 40), (0, 140)]), outline([(50, 50), (50, 50)])
    assert cut_stroke([(stroke, stroke), (dot, dot)], lambda light, heavy: light).rest == []
    assert cut_stroke([(dot, dot)], lambda light, heavy: light) is None


def test_a_broad_flat_head_is_kept_as_it_is():
    stroke = np.array([(0, 380), (43, 372), (40, 340), (72, 290), (180, 150), (260, 75), (350, 20), (350, 12), (225, 8), (85, 205), (22, 340), (0, 372)], float)
    left, corner, neck = stroke_map(stroke, 0, 460)(stroke)[0][:3]
    assert np.hypot(*(corner - left)) == pytest.approx(np.hypot(43, 8), rel=0.05)
    assert np.hypot(*(corner - neck)) == pytest.approx(np.hypot(3, 32), rel=0.05)


@pytest.mark.parametrize("points", [
    [(0, 0), (50, 100), (100, 0), (50, -100), (0, 0)],
    [(0, 100), (100, 100), (100, 0), (0, 0), (0, 100)],
])
def test_no_stroke_is_found_where_the_points_enclose_nothing(points):
    a, b, c, d, e = (np.array(point, float) for point in points)
    loop = [("M", [a]), ("Q", [b, c]), ("Q", [d, e])]
    assert cut_stroke([(loop, loop)], lambda light, heavy: light) is None


def test_a_point_that_only_the_heavy_outline_moves_is_kept():
    light = [(0, 0), (0, 0), (100, 0), (100, 100), (0, 100)]
    heavy = [(0, 0), (50, -100), (100, 0), (100, 100), (0, 100)]
    cut = cut_stroke([(outline(light), outline(heavy))], lambda light, heavy: heavy)
    assert min(segment.points[-1][2][1] for segment in cut.stroke) == -100
