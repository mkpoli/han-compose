"""What stands in 門 keeps clear of its bars and its hook once both carry their weights."""

from types import SimpleNamespace

import numpy as np

from han_compose.compose import Composer, Contour, Part, Placed, _near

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
    stand_in = SimpleNamespace(ink=lambda *_: 1.0, font=SimpleNamespace(width=lambda *_: 60.0), _gates=[([outer], [inner])])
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
