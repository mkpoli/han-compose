"""Pen Writing's seats, after its font's own characters (`pen_fit`, `js/src/pen-fit.js`)."""

import numpy as np
import pytest

from han_compose.compose import STYLES, Contour, Part, Placed
from han_compose.pen_fit import (
    Level,
    centre_tops,
    fill_face,
    ink_gap,
    is_triple,
    keep_slope,
    levels_of,
    own_widths,
    rise_to_cover,
    seat_triple,
    settle_lines,
    settle_seams,
)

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
    """A part squeezed narrow takes width back; one already filling most of its stack stays put."""
    for tall, wider in ((600, True), (300, False)):
        lid, low = bar(100, 640, 900, 800), bar(0, 0, 600, 600, target=(400, 20, 700, 20 + tall))
        own_widths(levels_of(("⿱", "罒", "日"), [lid, low]), lambda *_: [])
        assert (low.target[2] - low.target[0] > 300) == wider
        assert low.target[0] >= 100 and low.target[2] <= 900
    top, mid = bar(100, 640, 700, 800), bar(0, 0, 600, 300, target=(180, 200, 620, 500))
    own_widths(levels_of(("⿱", "亠", "吕"), [top, mid]), lambda *_: [])
    assert mid.target[2] - mid.target[0] == pytest.approx(440)


def test_part_takes_the_width_of_its_cuts():
    top, low = bar(0, 0, 100, 100, target=(20, 500, 980, 800)), bar(0, 0, 100, 100, target=(0, 0, 1000, 480))
    own_widths(levels_of(("⿱", "吅", "厂"), [top, low]), lambda part, *_: [(0.7, 0.5)] * 6 if part == "吅" else [])
    assert top.target == pytest.approx((150, 500, 850, 800))
    left, right = bar(0, 0, 100, 100, target=(0, 0, 450, 800)), bar(0, 0, 100, 100, target=(470, 0, 1000, 800))
    own_widths(levels_of(("⿰", "彳", "复"), [left, right]), lambda part, *_: [(0.4, 0.2)] * 6 if part == "彳" else [])
    assert (left.target[2], right.target[0]) == pytest.approx((400, 420))


@pytest.mark.parametrize("leg, width", [(200, 480), (490, 810)])
def test_part_narrowed_between_the_legs_over_it_stays_there(leg, width):
    """朩 between the legs of 其."""
    boxes = ((0, 500, 1000, 800), (0, leg, 200, 500), (800, leg, 1000, 500))
    lines = [contour((x0, y0), (x1, y0), (x1, y1), (x0, y1)) for x0, y0, x1, y1 in boxes]
    top = Placed(Part(lines), (0, leg, 1000, 800), (0, leg, 1000, 800))
    foot = bar(0, 0, 100, 100, target=(260, 0, 740, 440))
    own_widths(levels_of(("⿱", "其", "朩"), [top, foot]), lambda part, *_: [(0.9, 0.5)] * 6 if part == "朩" else [])
    assert foot.target[2] - foot.target[0] == pytest.approx(width)


def test_top_stands_over_the_bar_it_covers():
    top, beam, foot = bar(100, 600, 500, 800), bar(200, 540, 900, 580), bar(0, 0, 60, 400)
    centre_tops([Level(("⿱", "吅", "厂"), 1, [[top], [beam, foot]])])
    assert top.target == pytest.approx((350, 600, 750, 800))


def test_each_half_rises_to_its_cover():
    lid, left, right = bar(0, 700, 900, 800), bar(0, 0, 400, 600), bar(430, 0, 900, 676)
    rise_to_cover(levels_of(("⿱", "冖", ("⿰", "彳", "复")), [lid, left, right]))
    assert (left.target[3], right.target[3]) == pytest.approx((672, 676))
    roof = Placed(Part([contour((0, 700), (900, 700), (900, 800), (0, 800)), contour((0, 540), (40, 540), (40, 700), (0, 700))]), (0, 540, 900, 800), (0, 540, 900, 800))
    chi, stack = bar(100, 0, 340, 600), bar(400, 0, 900, 614)
    rise_to_cover(levels_of(("⿱", "冖", ("⿰", "彳", "复")), [roof, chi, stack]))
    assert (chi.target[3], stack.target[3]) == pytest.approx((614, 614))


def test_two_stacks_share_their_lines_and_fill_the_face():
    out = [bar(80, 400, 450, 760), bar(80, -40, 450, 380), bar(480, 400, 930, 790), bar(480, -80, 930, 380)]
    tree = ("⿰", ("⿱", "民", "日"), ("⿱", "攴", "山"))
    fill_face(tree, out, FACE)
    settle_lines(levels_of(tree, out))
    assert (out[0].target[0], out[3].target[1], out[2].target[2], out[2].target[3]) == pytest.approx(FACE)
    assert out[2].target[3] - out[0].target[3] <= 15.01
    assert out[1].target[1] - out[3].target[1] <= 15.01
