"""龰 and 辵 in Fangsong, whose font draws neither, are put together from its own 從 and 彡."""

from types import SimpleNamespace

import numpy as np

from han_compose.compose import Composer, Contour, Part, _Exclusion

OPS = [("moveTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False)]


def box(x0, y0, x1, y1):
    points = np.array([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], float)
    return Contour(OPS, points, points + (4.0, 2.0), (50.0, 40.0))


def composer(style="fangsong", exclude=(), feet=5):
    glyphs = {"從": Part([box(291, -86, 971, 429), *(box(30 * k, 426, 30 * k + 20, 792) for k in range(1, feet))]),
              "彡": Part([box(163, 500, 793, 785), box(163, 200, 793, 480), box(163, -100, 793, 180)])}
    made = Composer.__new__(Composer)
    made.font = SimpleNamespace(glyph=glyphs.get, own=lambda char: char in glyphs,
                                style=SimpleNamespace(kindred=False, name=style))
    made.exclude, made._walk_forms = _Exclusion(exclude), {}
    return made


def test_the_foot_is_the_outline_of_its_host_and_stands_under_the_hairs():
    made = composer()
    foot, walk = made._walk_form("龰"), made._walk_form("辵")
    assert len(foot.contours) == 1 and foot.box == (291, -86, 971, 429)
    assert len(walk.contours) == 4
    assert walk.contours[3].box[1] < -100 and min(c.box[1] for c in walk.contours[:3]) > 300
    # Its strokes can still be weighted.
    assert np.ptp(walk.contours[0].heavy - walk.contours[0].light) > 0
    assert not made._foreign("辵")


def test_no_form_is_made_without_its_donors_or_in_another_face():
    assert composer(exclude="從")._walk_form("龰") is None
    assert composer(exclude="彡")._walk_form("辵") is None
    assert composer(exclude="彡")._walk_form("龰") is not None
    assert composer(style="regular")._walk_form("辵") is None
    # A 從 drawn in another number of outlines is another drawing.
    assert composer(feet=4)._walk_form("龰") is None


def test_a_measurement_of_the_form_depends_on_its_donors():
    made = composer()
    made.exclude.frames.append(set())
    assert made._walk_form("辵") is not None
    assert made.exclude.frames[-1] == {"辵", "彡", "從"}
    made.exclude.add("從")
    assert made._walk_form("辵") is None
