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


def lowered(top, child="口", origin="learned 右", region=EM):
    """The box of a part whose top is at `top`, after the rule."""
    host = SimpleNamespace(char="右", pieces=[CORNER])
    composer = SimpleNamespace(font=SimpleNamespace(glyph=lambda _: WHOLE), sequences={"右": "⿸𠂇口"},
                               _ranked=lambda *_: [((), host, 0)], face=EM)
    inner = C.Placed(SQUARE, EM, C.mapped((400, 0, 900, top), EM, region), origin="glyph")
    C.Composer._clear_of_bar(composer, ["𠂇", child], [[C.Placed(CORNER, EM, region, origin=origin)], [inner]],
                               region, region, True)
    return tuple(C.mapped(inner.target, region, EM))


@pytest.mark.parametrize(("top", "child"), [(690, "口"), (640, "口"), (700, "石"), (740, "石")])
def test_lowers_a_part_against_the_bar_to_the_gap_of_the_font(top, child):
    box = lowered(top, child)
    assert box[:3] == (400, 0, 900)
    assert abs(box[3] - 500) < (45 if top > 700 else 10)


def test_leaves_a_part_clear_of_the_bar_and_one_under_a_frame_drawn_from_parts():
    assert lowered(590)[3] == 590
    assert lowered(670, "石")[3] == 670
    assert lowered(690, origin="glyph 𠂇")[3] == 690


def test_scales_the_gap_for_a_corner_drawn_in_part_of_the_em():
    half = (0, 0, 500, 500)
    assert lowered(590, region=half)[3] == pytest.approx(590)
    assert abs(lowered(690, region=half)[3] - 500) < 10


def test_takes_a_falling_stroke_for_no_bar():
    size = np.arange(256)
    rows, columns = np.meshgrid(size, size, indexing="ij")
    held = (columns >= 100) & (columns < 230) & (rows >= 80)
    fall = abs(columns - (180 - 0.6 * rows)) < 12
    level = (rows >= 60) & (rows < 70)
    assert C._bar_gap(fall, held) is None
    assert C._bar_gap(level, held) == 10


def test_tells_a_level_top_from_a_tip():
    rows, columns = np.meshgrid(np.arange(256), np.arange(256), indexing="ij")
    level = (columns >= 100) & (columns < 230) & (rows >= 80)
    assert C._level_top(level)
    assert not C._level_top((level & (rows >= 150)) | (level & (columns >= 160) & (columns < 175)))
    assert not C._level_top(np.zeros((256, 256), bool))


@pytest.mark.parametrize(("hand", "box"), [("𠂇", "口"), ("龵", "目"), ("𠂇", "日"), ("龵", "田")])
def test_reference_preserves_weight_and_only_shares_the_gap_with_crossbars(hand, box):
    host = SimpleNamespace(char="右" if hand == "𠂇" else "看", pieces=[CORNER])
    composer = SimpleNamespace(font=SimpleNamespace(glyph=lambda _: WHOLE), exclude=set(),
                               _ranked=lambda *_: [((), host, 0)], face=EM, ink=lambda *_: 12)
    parts = [C.Placed(CORNER, EM, EM, weight=(0.5, 0.6), origin="learned 友"),
             C.Placed(SQUARE, EM, (350, 0, 880, 690), origin="glyph")]
    C.Composer._fit_bar_box(composer, ("⿸", hand, box), parts)
    assert parts[0].origin == f"learned {host.char}"
    assert parts[0].weight == (0.5, 0.6)
    if box in ("日", "田"):
        assert 550 < parts[1].target[3] < 650
    else:
        assert parts[1].target[3] == pytest.approx(500, abs=5)
