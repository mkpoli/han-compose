"""What stands in 門 keeps clear of its bars and its hook once both carry their weights."""

from types import SimpleNamespace

import numpy as np

from han_compose.compose import Composer, Contour, Part, Placed, _Gate, _near, parse

FACE = (0, 0, 1000, 1000)


def rect(x0: float, y0: float, x1: float, y1: float) -> Contour:
    points = np.array([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], float)
    return Contour([("moveTo", 1, False)] + [("lineTo", 1, False)] * 3, points, points.copy())


def placed(*contours: Contour) -> Placed:
    part = Part(list(contours))
    return Placed(part, part.box, part.box)


def gate() -> Placed:
    """門 with its bars filled down to 500 and a hook at the foot of the right leg."""
    return placed(rect(100, 0, 160, 900), rect(840, 0, 900, 900), rect(100, 500, 450, 900),
                  rect(550, 500, 900, 900), rect(740, 0, 840, 50))


def settle(outer: Placed, inner: Placed) -> bool:
    stand_in = SimpleNamespace(ink=lambda *_: 1.0, font=SimpleNamespace(width=lambda *_: 60.0), _gates=[_Gate([outer], [inner])])
    return Composer._settle_gates(stand_in, [outer, inner])


def test_part_is_brought_clear_of_bars_and_hook():
    outer, inner = gate(), placed(rect(220, 20, 780, 540))
    assert _near([outer], [inner], FACE, 0, 200)
    assert settle(outer, inner)
    assert not _near([outer], [inner], FACE, 10, 200)
    x0, y0, x1, y1 = inner.target
    assert y1 - y0 < 520
    assert abs((x1 - x0) / (y1 - y0) - 560 / 520) < 0.01


def test_part_that_stands_clear_is_left_alone():
    outer, inner = gate(), placed(rect(300, 120, 700, 420))
    before = inner.target
    assert not settle(outer, inner)
    assert inner.target == before


def test_offset_part_moves_in_both_directions_without_shrinking():
    outer, inner = gate(), placed(rect(185, 10, 585, 310))
    assert not settle(outer, inner)  # no reweighting for a translation
    left, bottom, right, top = inner.target
    assert np.allclose((right - left, top - bottom), (400, 300))
    assert abs((left + right) / 2 - 500) < 10
    assert abs((bottom + top) / 2 - 250) < 10
    assert not _near([outer], [inner], FACE, 10, 200)


def test_projecting_pair_stays_proportional_inside_its_original_extent():
    outer, inner = gate(), placed(rect(300, -100, 700, 200))
    settle(outer, inner)
    l, b, r, t = inner.target
    assert np.isclose((r - l) / (t - b), 4 / 3)
    assert np.allclose(outer.target, (100, -50, 900, 850))
    assert not _near([outer], [inner], FACE, 0, 200)


def test_weighted_overhang_stays_clear_of_bars():
    for heavy in [(220, 10, 700, 490), (220, 60, 650, 490)]:
        outline = rect(270, 60, 650, 440)
        outline.heavy = rect(*heavy).light
        outer, inner = gate(), placed(outline)
        inner.weight = (1., 1.)
        settle(outer, inner)
        assert not _near([outer], [inner], FACE, 0, 200)


def turned_gate(box, sequence="⿿⿵門口"):
    c = Composer(SimpleNamespace(glyph=lambda _: None, width=lambda *_: 60.), {}, hosted=False)
    c.ink = lambda *_: 1.
    outer, inner = gate(), placed(rect(*box))

    def child(*args):
        c._gates.append(_Gate([outer], [inner]))
        return [outer, inner]

    c._node = child
    parts = c._node_parts(parse(sequence), FACE)
    before = inner.target
    c._settle_gates(parts)
    return before, inner.target


def test_half_turn_keeps_the_inner_part_in_the_opening():
    before, after = turned_gate((460, 120, 540, 420))
    assert before == after == (460, 580, 540, 880)


def test_baked_rotation_does_not_trigger_an_upright_scan():
    before, after = turned_gate((460, 120, 540, 420), "⿿[30]⿵門口")
    assert before == after


def test_half_turn_centres_an_offset_part_as_in_the_upright_gate():
    box = (185, 10, 585, 310)
    outer, inner = gate(), placed(rect(*box))
    settle(outer, inner)
    x, y, right, top = inner.target
    assert np.allclose(turned_gate(box)[1], (1000 - right, 1000 - top, 1000 - x, 1000 - y))
