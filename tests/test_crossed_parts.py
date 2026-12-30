"""Stroke placement in the editable descriptions of 更 and 乃."""

from types import SimpleNamespace

import numpy as np
import pytest

from han_compose import compose as C


def _fixture(style):
    def rect(w, h):
        pts = np.array([[0, 0], [w, 0], [w, h], [0, h]], dtype=float)
        ops = (("moveTo", 1, False),) + (("lineTo", 1, False),) * 3
        return C.Part([C.Contour(ops=ops, light=pts, heavy=pts)])

    c = object.__new__(C.Composer)
    c.exclude = set()
    c.font = SimpleNamespace(style=SimpleNamespace(name=style), glyph=lambda ch: rect(900, 80 if ch == "一" else 900))
    c._leaf_glyph = c.font.glyph
    c._bent_sweep = lambda curve: rect(500, 900)
    c._stroke_width = lambda *_: 80
    c.ink = lambda _: 1.0
    c._node = lambda ch, box: [C.Placed(rect(900, 900), (0, 0, 900, 900), box, origin=ch)]
    return c


@pytest.mark.parametrize("style", C.SWEEP_ROOM)
def test_knee_and_hook(style):
    c = _fixture(style)
    outer, held = c._crossed_layout("⿵", ["乃", "又"], (0, 0, 1000, 1000))
    assert 100 < held.target[1] < held.target[3] < 560
    assert outer.target == (0, 0, 1000, 1000)


def test_counter_below_the_bar():
    c = _fixture("sans")
    lid, sweep, day, foot = c._crossed_layout("⿻", ["丆", ("⿱", "日", "乀")], (0, 0, 1000, 1000))
    assert foot.origin == "glyph ㇏"
    assert foot.target[3] < day.target[1] < day.target[3] < lid.target[1] < sweep.target[3]
    assert day.target[2] - day.target[0] == 700
