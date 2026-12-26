"""The foot of a glyph found from its mask; `js/tests/swept-foot.test.js` holds the same cases."""

import numpy as np

from han_compose import compose
from han_compose.compose import Composer, Contour, Part, Placed, _forms_row, _swept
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


def test_a_foot_flat_right_of_its_stem_climbs_beyond_it_and_a_bar_does_not():
    stem, flat = (C >= 76) & (C < 85) & (R >= 60) & (R < 150), (R >= 140) & (R < 150)
    climbing = (C >= 40) & (C < 76) & (abs(R - (145 - 0.9 * (76 - C))) <= 5)
    foot = foot_of(stem | flat & (C >= 76) | climbing)
    assert foot is not None and foot.start >= 85
    assert foot_of(stem | flat) is None


def outline(*points):
    points = np.array(points, float)
    return Contour([("moveTo", 1, False), *[("lineTo", 1, False)] * (len(points) - 1), ("closePath", 0, False)], points, points.copy(), (80.0, 40.0))


def box(x0, y0, x1, y1):
    return outline((x0, y0), (x1, y0), (x1, y1), (x0, y1))


def glyph(*contours):
    part = Part(list(contours))
    return Placed(part, part.box, part.box, native=1000, origin="glyph X")


def test_a_stroke_that_rises_at_its_right_alone_is_no_foot():
    # 乃: the hook at the foot of its right side points left.
    hook = outline((350, 0), (1000, 0), (1000, 600), (920, 600), (920, 60), (350, 60))
    assert _swept(glyph(box(0, 0, 80, 1000), box(0, 920, 800, 1000), hook), 450) is None


def test_a_stem_drawn_as_a_stroke_of_its_own_keeps_its_width_over_the_foot():
    # 巴 in Noto Serif: the stem overlaps the turn of the foot.
    foot = outline((0, 0), (1000, 0), (1000, 320), (950, 320), (950, 60), (80, 60), (80, 200), (0, 200))
    swept = _swept(glyph(box(0, 100, 80, 1000), box(40, 920, 800, 1000), box(720, 400, 800, 1000), foot), 450)
    assert [len(p.part.contours) for p in swept] == [2, 2]
    assert any((c.light[:, 0].min(), c.light[:, 0].max()) == (0, 80) for c in swept[1].part.contours)


def test_a_stroke_whose_right_end_stands_high_over_the_foot_is_an_arm():
    # 豸: the stroke falls to a hook at the foot, and an arm of it reaches the right edge above.
    body = outline((0, 0), (600, 0), (600, 640), (1000, 640), (1000, 720), (0, 720))
    assert _swept(glyph(body, box(100, 760, 900, 1000)), 450) is None


def test_a_sweep_that_stops_short_of_the_right_edge_is_no_foot():
    foot = outline((0, 0), (900, 0), (900, 320), (850, 320), (850, 60), (80, 60), (80, 200), (0, 200))
    assert _swept(glyph(foot, box(40, 400, 1000, 1000)), 450) is None


def test_a_foot_with_nothing_over_it_but_its_own_stem_has_no_strokes_to_press(monkeypatch):
    foot = outline((0, 0), (1000, 0), (1000, 320), (950, 320), (950, 60), (80, 60), (80, 200), (0, 200))
    monkeypatch.setattr(compose, "STEM_SPAN", 300)
    assert _swept(glyph(box(0, 100, 300, 1000), foot), 260) is None


def test_a_whole_glyph_stands_beside_the_part_it_holds_only_where_the_two_form_a_row():
    def at(*targets):
        return [Placed(Part([box(0, 0, 1, 1)]), (0, 0, 1, 1), t, native=1000, origin="glyph X") for t in targets]

    assert _forms_row(at((49, 32, 447, 727), (483, -120, 948, 879)))
    assert not _forms_row(at((49, 32, 948, 879), (483, 100, 700, 500)))
    assert not _forms_row(at((49, 32, 447, 727)))


def test_a_single_stroke_holds_its_part_without_a_foot(monkeypatch):
    monkeypatch.setattr(Composer, "_node", lambda self, node, region: [glyph(box(0, 0, 80, 1000), box(80, 0, 1000, 80))])
    monkeypatch.setattr(Composer, "_swept_under", lambda self, children, outer, region: None)
    composer = Composer.__new__(Composer)
    assert composer._lacks_foot(["麥", "青"], (0, 0, 1000, 1000))
    assert not composer._lacks_foot(["𠃊", "青"], (0, 0, 1000, 1000))
