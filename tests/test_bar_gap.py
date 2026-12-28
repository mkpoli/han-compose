"""A part against the bar of a corner is lowered to the gap the font has there."""

from types import SimpleNamespace

import numpy as np
import pytest

from han_compose import compose as C


def rectangle(x0, y0, x1, y1):
    points = np.array([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], float)
    return C.Contour([("moveTo", 1, False)] + [("lineTo", 1, False)] * 3, points, points.copy())


EM = (0, 0, 1000, 1000)
BAR, SWEEP = rectangle(0, 700, 1000, 760), rectangle(0, 0, 200, 1000)
CORNER, SQUARE = C.Part([BAR, SWEEP]), C.Part([rectangle(*EM)])
WHOLE = C.Part([BAR, SWEEP, rectangle(400, 0, 900, 500)])


def lowered(top, child="口", origin="learned 右"):
    """The box of a part whose top is at `top`, after the rule."""
    host = SimpleNamespace(char="右", pieces=[CORNER])
    composer = SimpleNamespace(font=SimpleNamespace(glyph=lambda _: WHOLE), sequences={"右": "⿸𠂇口"},
                               _ranked=lambda *_: [((), host, 0)])
    inner = C.Placed(SQUARE, EM, (400, 0, 900, top), origin="glyph")
    C.Composer._clear_of_bar(composer, ["𠂇", child], [[C.Placed(CORNER, EM, EM, origin=origin)], [inner]], EM, EM, True)
    return tuple(inner.target)


@pytest.mark.parametrize(("top", "child"), [(690, "口"), (640, "口"), (700, "石"), (740, "石")])
def test_lowers_a_part_against_the_bar_to_the_gap_of_the_font(top, child):
    box = lowered(top, child)
    assert box[:3] == (400, 0, 900)
    assert abs(box[3] - 500) < (45 if top > 700 else 10)


def test_leaves_a_part_clear_of_the_bar_and_one_under_a_frame_drawn_from_parts():
    assert lowered(590)[3] == 590
    assert lowered(670, "石")[3] == 670
    assert lowered(690, origin="glyph 𠂇")[3] == 690
