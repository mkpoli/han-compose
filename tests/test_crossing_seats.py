"""The places of the parts of a crossing, read from the table both composers share."""

import numpy as np
import pytest

from han_compose import compose as C
from han_compose import crossing_seats as S


def bar(x0, y0, x1, y1):
    return C.Contour([("moveTo", 1, False), *[("lineTo", 1, False)] * 3], np.array([(x0, y0), (x0, y1), (x1, y1), (x1, y0)], float),
                     np.array([(x0, y0), (x0, y1), (x1, y1), (x1, y0)], float), None)


def test_a_crossing_is_found_either_way_round():
    assert [part[0] for part in S.crossing_seat("木", "䀠")["p"]] == ["木", "目", "目"]
    assert S.crossing_seat("䀠", "木") is S.crossing_seat("木", "䀠")
    assert S.crossing_seat("木", "𥈸") is None


def test_the_map_passes_through_every_knot_and_never_turns_back():
    xs, ys = [0.1, 0.3, 0.5, 0.9], [0.1, 0.15, 0.6, 0.9]
    assert [S.through_knots(x, xs, ys) for x in xs] == pytest.approx(ys)
    assert (np.diff([S.through_knots(z, xs, ys) for z in np.linspace(0, 1, 101)]) >= 0).all()


def test_a_bar_is_carried_to_its_height_with_its_thickness_kept():
    glyph = C.Part([bar(0, 740, 1000, 800), bar(0, 440, 1000, 500), bar(0, 0, 1000, 60)])
    frame = S.Frame.of({"f": [0, 0, 1, 1]}, (0, 0, 800, 800))
    moved = S.seated_part(glyph, frame, ("三", ([0, 1], [0, 1]), ([0, 0.4, 1], [0, 0.2, 1])))
    boxes = [c.box for c in moved.contours]
    assert (boxes[1][1] + boxes[1][3]) / 2 > 600
    assert np.ptp([b[3] - b[1] for b in boxes]) < 1
