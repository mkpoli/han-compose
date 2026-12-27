"""Pen Writing's seats, after its font's own characters (`pen_fit`, `js/src/pen-fit.js`)."""

import numpy as np
import pytest

from han_compose.compose import STYLES, Contour, Part, Placed
from han_compose.pen_fit import fill_stacks, ink_gap, is_triple, keep_slope, seat_triple, settle_seams

FACE = (65.0, -88.0, 949.0, 799.0)
BOX = (60.0, -60.0, 940.0, 800.0)


def contour(*points):
    ops = [("moveTo" if i == 0 else "lineTo", 1, False) for i in range(len(points))]
    light = np.array(points, float)
    return Contour(ops, light, light.copy(), (50.0, 50.0))


def bar(x0, y0, x1, y1, target=None, **kwargs):
    part = Part([contour((x0, y0), (x1, y0), (x1, y1), (x0, y1))])
    return Placed(part, (x0, y0, x1, y1), target or (x0, y0, x1, y1), **kwargs)


def test_triple():
    assert is_triple(("⿱", "友", ("⿰", "友", "友")))
    assert not is_triple(("⿱", "友", ("⿰", "友", "又")))
    assert not is_triple(("⿰", "友", ("⿱", "友", "友")))


def test_pair_spans_and_top_is_narrower():
    out = [bar(*BOX), bar(*BOX, target=(200, -80, 490, 230)), bar(*BOX, target=(510, -80, 800, 230))]
    assert seat_triple(("⿱", "友", ("⿰", "友", "友")), out, FACE, FACE, BOX)
    top, left, right = (p.target for p in out)
    assert right[2] - left[0] > 860
    assert top[2] - top[0] < 0.85 * (right[2] - left[0])
    assert left[2] < right[0]


def test_form_of_one_weight_gives_way():
    out = [bar(*BOX), bar(*BOX, fixed=True), bar(*BOX, fixed=True)]
    seat_triple(("⿱", "天", ("⿰", "天", "天")), out, FACE, FACE, BOX)
    assert all(not p.fixed and p.part is out[0].part for p in out)


@pytest.mark.parametrize("left, right", [(480, 484), (400, 480)])
def test_row_is_brought_to_the_fonts_distance(left, right):
    a, b = bar(60, 0, left, 700), bar(right, 0, 940, 700)
    settle_seams([(0, [a], [b])], [a, b])
    assert 12 <= ink_gap([a], [b]) <= 45
    assert (a.target[0], b.target[2]) == (60, 940)


def test_lone_upright_reaches_the_stroke_over_it():
    lid, stem = bar(100, 400, 900, 700), bar(480, -80, 540, 360)
    settle_seams([(1, [lid], [stem])], [lid, stem])
    assert stem.target == pytest.approx((480, -80, 540, 414))


def test_narrowed_part_keeps_its_slope():
    lines = [contour((0, y), (800, y + 80), (800, y + 130), (0, y + 50)) for y in (0, 300)]
    part = Placed(Part(lines), (0, 0, 800, 430), (0, 0, 400, 430))
    keep_slope([part])
    light = part.part.contours[0].light
    assert (light[1][1] - light[0][1]) / 400 == pytest.approx(0.1)


def test_stem_curve_is_fitted():
    """Pen's strokes thin as a character grows denser, as every face's do."""
    for style in ("regular", "pen-writing"):
        assert all(slope < 0 for _, slope in STYLES[style].stem_curve)


def test_squeezed_part_takes_its_width_back():
    """吕 under the wide 亠 of R+0751; a part in its own proportions keeps its width."""
    for tall, wider in ((600, True), (300, False)):
        lid, low = bar(100, 640, 900, 800), bar(0, 0, 600, 600, target=(400, 20, 700, 20 + tall))
        fill_stacks([(1, [lid], [low])], [lid, low])
        assert (low.target[2] - low.target[0] > 300) == wider
        assert low.target[0] >= 100 and low.target[2] <= 900
