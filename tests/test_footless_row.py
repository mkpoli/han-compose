"""The substitute row of a lower-left enclosure keeps the original outside edges."""

from types import SimpleNamespace

import numpy as np

from han_compose import compose as C


def test_balances_the_outer_glyph_and_opens_the_seam():
    square = np.array([(0, 0), (1000, 0), (1000, 1000), (0, 1000)], float)
    part = C.Part([C.Contour([("moveTo", 1, False)] + [("lineTo", 1, False)] * 3, square, square)])
    left = C.Placed(part, part.box, (50, 200, 500, 620), origin="glyph 両")
    right = C.Placed(part, part.box, (500, 0, 950, 800), origin="glyph 林")

    def row(node, region):
        assert node == ("⿰", "両", "林")
        c._columns.append([[left], [right]])
        c._spaced.append((0, [left], [right]))
        return [left, right]

    c = SimpleNamespace(_columns=[], _spaced=[], _node=row, ink=lambda _: 8000)
    C.Composer._footless_row(c, ["両", "林"], (0, 0, 1000, 800))
    assert not c._columns
    assert left.target[3] - left.target[1] == 0.84 * 800
    assert left.target[2] < right.target[0]
    assert (left.target[0], right.target[2]) == (50, 950)
    left.fixed = True
    left.target = (50, 200, 500, 620)
    C.Composer._footless_row(c, ["両", "林"], (0, 0, 1000, 800))
    assert left.target == (50, 200, 500, 620)


def test_component_ink_includes_two_stroke_bu_and_excludes_single_dot():
    assert 2553 >= C.COMPONENT_INK > 1995
