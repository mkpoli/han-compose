"""The foot of a glyph found from its mask; `js/tests/swept-foot.test.js` holds the same cases."""

from types import SimpleNamespace

import numpy as np
import pytest

from han_compose import compose
from han_compose.swept_foot import SIZE, foot_of

R, C = np.mgrid[:SIZE, :SIZE]
U = (SIZE - 1 - C) / 100
BAR = (C < 90) & (R >= 56) & (R < 64)


def falling(thick):
    """A stroke falling from (60, 80) to the lower right, `thick` cells tall."""
    return (C >= 60) & (abs(R - (80 + 0.6 * (C - 60))) <= thick / 2)


def test_a_sweep_that_is_a_stroke_of_its_own_is_a_foot_and_a_dot_is_none():
    sweep, dot = falling(4 + 12 * np.minimum(1, U / 0.4)), falling(20 - 14 * U)
    assert foot_of(sweep | BAR).start == 60
    assert foot_of(dot | BAR) is None
    assert foot_of(sweep) is None
    # The upper edge of its own tapered head is no other stroke.
    assert foot_of(sweep & (abs(R - (80 + 0.6 * (C - 60))) <= 0.5 + C - 60)) is None


def test_a_stem_within_the_columns_of_the_tip_ends_the_foot():
    low = R < 157
    hook = (R >= 145) & low & (C >= 125) | (C >= 125) & (C < 137) & (R >= 10) & low | (C >= 150) & (R >= 120) & low
    foot = foot_of(hook | (R >= 10) & (R < 22) & (C >= 60) & (C < 137))
    assert foot is not None and foot.start >= 137


@pytest.mark.parametrize("origin, swept", [("glyph 反", True), ("instance 䡊", True), ("learned 飯", False)])
def test_an_outer_part_cut_whole_from_a_character_is_swept_as_its_glyph_is(monkeypatch, origin, swept):
    # 反 in ⿰饣⿺反口 is taken from 䡊, where it fits the narrow cell better than the glyph does.
    contour = compose.Contour([("moveTo", 1, False)] + [("lineTo", 1, False)] * 3, *[np.array([(400, 0), (900, 0), (900, 800), (400, 800)], float)] * 2)
    part = compose.Part([contour])
    outer = compose.Placed(part, part.box, part.box, origin=origin)
    c = compose.Composer(None, {})
    c.font = SimpleNamespace(style=SimpleNamespace(name="sans"))
    c.layout, held = object(), (650, 200, 900, 700)
    c._learned_boxes = lambda op, keys, region: [part.box, held]
    monkeypatch.setattr(compose, "_swept_foot", lambda placed, edge, style: [placed])
    assert c._swept_under(["反", "口"], [outer], part.box) == (([outer], held) if swept else None)


def box(x0, y0, x1, y1):
    contour = compose.Contour([("moveTo", 1, False)] + [("lineTo", 1, False)] * 3, *[np.array([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], float)] * 2)
    part = compose.Part([contour])
    return [compose.Placed(part, part.box, part.box)]


def test_the_foot_under_the_held_part_is_no_stroke_beside_it():
    outer = box(100, 100, 400, 800) + box(400, 100, 900, 160)
    assert abs(compose._pressed_gap(outer, box(440, 300, 800, 700)) - 40) < 5


@pytest.mark.parametrize("folds", [((0, 500.0),), ((0, 500.0), (1, 400.0))])
def test_a_pair_mirrored_as_a_whole_keeps_the_gap_it_has_unmirrored(folds):
    def pair():
        return box(100, 100, 400, 800) + box(400, 100, 900, 160), box(410, 300, 800, 700)

    def cleared(outer, inner):
        c = compose.Composer(None, {})
        c._held_over = [(outer, inner)]
        c._clear_pressed([*outer, *inner])
        return inner[0]

    plain, (outer, inner) = cleared(*pair()), pair()
    for p in (*outer, *inner):
        for axis, about in folds:
            turned = p.flipped(axis, about)
            p.part, p.target, p.flips = turned.part, turned.target, (*p.flips, (axis, about))
    held = cleared(outer, inner)
    assert plain.target[0] > 410
    for axis, about in reversed(folds):
        held = held.flipped(axis, about)
    assert held.target == pytest.approx(plain.target)


def test_a_held_part_mirrored_alone_is_drawn_in_as_well():
    outer, inner = box(100, 100, 400, 800) + box(400, 100, 900, 160), box(410, 300, 800, 700)
    turned = inner[0].flipped(0, 605.0)
    inner[0].part, inner[0].target, inner[0].flips = turned.part, turned.target, ((0, 605.0),)
    c = compose.Composer(None, {})
    c._held_over = [(outer, inner)]
    c._clear_pressed([*outer, *inner])
    assert inner[0].target[0] > 410 and inner[0].target[2] == pytest.approx(800)


def test_a_row_is_as_near_as_the_next_line_brings_it():
    # A bar over the head of a stroke: no line holds both, and 40 apart across and 20 down.
    assert abs(compose._reached(box(100, 500, 400, 540), box(440, 100, 480, 480)) - np.hypot(40, 20)) < 7
    assert compose._reached(box(100, 100, 400, 540), box(380, 100, 480, 480)) <= 0


def test_a_stem_over_a_low_hook_ends_the_foot_and_a_closed_box_has_none():
    # 流: a stem no taller than half the glyph, close beside its hook. 口: a bar between two stems.
    low = (R >= 145) & (C >= 125) | (C >= 125) & (C < 137) & (R >= 85) | (C >= 150) & (R >= 115)
    foot = foot_of(low | (R >= 85) & (R < 97) & (C >= 60) & (C < 137))
    assert foot is not None and foot.start >= 137
    box = (C >= 60) & (R >= 97) & ((C < 72) | (C >= 148) | (R < 109) | (R >= 148))
    assert foot_of(box | (R < 97) & (C >= 60) & (C < 72)) is None
