"""A part held over a swept foot stands clear of it; `js/tests/settle-sweeps.test.js` holds the same cases."""

import numpy as np

from han_compose import compose as C


def part(boxes, origin):
    ops = [("moveTo", 1, False)] + [("lineTo", 1, False)] * 3
    contours = [C.Contour(ops, p, p.copy()) for x0, y0, x1, y1 in boxes
                for p in [np.array([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], dtype=float)]]
    drawn = C.Part(contours)
    return C.Placed(drawn, drawn.box, drawn.box, native=1.0, origin=origin)


def settled(low):
    """The white left between a floor whose top is at 100 and a box that starts at `low`, and that box."""
    outer = [part([(0, 0, 1000, 100), (0, 0, 100, 1000)], "swept glyph 人")]
    inner = [part([(500, low, 900, 800)], "learned 扣")]
    resized = C._settle_sweeps([[outer, inner]], outer + inner, 40)
    return C._ink_box(inner)[1] - 100, inner[0].target, resized


def test_a_part_that_nearly_touches_a_swept_foot_stands_clear_inside_the_box_it_had():
    white, box, resized = settled(105)
    assert white >= 32 and resized
    assert box[2] <= 910 and box[3] <= 810 and box[3] - box[1] > 600


def test_a_small_part_on_the_foot_is_made_as_small_as_it_must_be():
    outer = [part([(0, 0, 1000, 100), (0, 0, 100, 1000)], "swept glyph 人")]
    inner = [part([(500, 95, 580, 180)], "learned 扣")]
    assert C._settle_sweeps([[outer, inner]], outer + inner, 40)
    assert C._ink_box(inner)[1] >= 132


def test_a_part_that_stands_clear_is_left_where_it_is():
    white, box, resized = settled(150)
    assert tuple(box) == (500, 150, 900, 800) and not resized


def test_weighted_ink_outside_its_box_stays_where_the_part_stood():
    outer = [part([(0, 0, 1000, 100), (0, 0, 100, 1000)], "swept glyph 人")]
    inner = [part([(500, 150, 900, 800)], "learned 扣")]
    inner[0].part.contours[0].heavy = np.array([[440, 90], [960, 90], [960, 860], [440, 860]], dtype=float)
    inner[0].weight = (1.0, 1.0)
    C._settle_sweeps([[outer, inner]], outer + inner, 40)
    left, low, right, top = C._ink_box(inner)
    assert low >= 132 and left >= 430 and right <= 970 and top <= 870


def test_a_pair_that_was_not_drawn_is_passed_over():
    outer, inner = [part([(0, 0, 1000, 100)], "swept glyph 人")], [part([(500, 105, 900, 800)], "learned 扣")]
    assert not C._settle_sweeps([[outer, inner], [outer]], outer, 40)
    assert tuple(inner[0].target) == (500, 105, 900, 800)
