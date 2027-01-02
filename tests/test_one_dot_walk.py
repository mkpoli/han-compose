import sys
from dataclasses import replace
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import compose_ids

from han_compose import compose
from han_compose.one_dot_walk import (
    one_dot_walk,
    seat_one_dot,
    seat_two_dots,
    two_dot_walk,
    walk_dots,
    whole_glyph,
)

OPS = [("moveTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False), ("closePath", 0, False)]


def rect(x0, y0, x1, y1):
    points = np.array([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], dtype=float)
    return compose.Contour(OPS, points, points)


SWEEP, UPPER, LOWER, HELD = rect(0, 0, 1000, 400), rect(40, 800, 200, 900), rect(0, 600, 160, 700), rect(400, 200, 900, 950)


def test_the_two_dots_of_a_walk_are_found_the_upper_one_first():
    assert walk_dots([c.box for c in (SWEEP, LOWER, HELD, UPPER)]) == (3, 1, [])
    assert walk_dots([(0, 0, 100, 900), (900, 0, 1000, 900)]) is None


def test_one_dot_is_left_halfway_between_the_two():
    part = one_dot_walk(compose.Part([SWEEP, UPPER, LOWER]))
    assert len(part.contours) == 2
    assert tuple(part.contours[1].light[0]) == tuple(part.contours[1].heavy[0]) == (20, 700)
    assert tuple(UPPER.light[0]) == (40, 800)
    assert one_dot_walk(compose.Part([SWEEP, UPPER, HELD])) is None


def test_a_scrap_beside_the_dots_is_no_dot_and_goes_with_them():
    scrap = rect(200, 890, 210, 897)
    assert walk_dots([c.box for c in (SWEEP, UPPER, LOWER, scrap)]) == (1, 2, [3])
    assert len(one_dot_walk(compose.Part([SWEEP, UPPER, LOWER, scrap])).contours) == 2
    assert one_dot_walk(compose.Part([SWEEP, UPPER, scrap])) is None


def test_the_strokes_of_the_held_part_are_never_taken_for_the_dots_of_the_walk():
    box = (0, 0, 1000, 950)
    water = compose.Placed(compose.Part([SWEEP, UPPER, LOWER]), box, box)
    single = [compose.Placed(compose.Part([SWEEP, UPPER]), box, box), water]
    seat_one_dot(single)
    assert single[1] is water
    double = [water, water]
    seat_one_dot(double)
    assert [len(p.part.contours) for p in double] == [2, 3]


def test_one_dot_is_set_twice_clear_of_the_body_and_of_each_other():
    dot = replace(UPPER, width=(80.0, 60.0), heavy=UPPER.light + 10)
    part = two_dot_walk(compose.Part([dot, SWEEP, HELD]))
    # A part is weighted by its first contour, which has to be one of full size.
    assert len(part.contours) == 4 and part.contours[0] is SWEEP and part.contours[1] is HELD
    first, second = part.contours[2].box, part.contours[3].box
    assert first[0] > second[0] and first[1] > second[3] and second[1] > 400
    scale = (first[2] - first[0]) / 160
    for c in part.contours[2:]:
        assert c.scaled == pytest.approx((scale, scale)) and c.width == pytest.approx((80 * scale, 60 * scale))
        assert c.heavy - c.light == pytest.approx(10 * scale)


def test_only_a_single_own_glyph_counts_as_a_whole_character():
    box, part = (0, 0, 1000, 950), compose.Part([SWEEP, UPPER])
    assert whole_glyph([compose.Placed(part, box, box, origin="glyph 近")]) == "近"
    assert whole_glyph([compose.Placed(part, box, box, origin="learned 道")]) is None
    assert whole_glyph([compose.Placed(part, box, box, origin="glyph ⻍")] * 2) is None


def test_a_walk_with_two_dots_dots_without_a_walk_and_a_dot_without_room_stay_as_they_are():
    assert two_dot_walk(compose.Part([SWEEP, UPPER, LOWER])) is None
    assert two_dot_walk(compose.Part([UPPER, LOWER])) is None
    assert two_dot_walk(compose.Part([rect(0, 0, 1000, 810), UPPER])) is None
    box = (0, 0, 1000, 950)
    parts = [compose.Placed(compose.Part([SWEEP, UPPER]), box, box)]
    seat_two_dots(parts)
    assert len(parts[0].part.contours) == 3


def test_a_glyph_that_joins_the_walk_to_what_it_holds_is_drawn_from_its_parts():
    try:
        composer = compose_ids._composer("fangsong")
    except (FileNotFoundError, OSError) as missing:
        pytest.skip(str(missing))
    assert [p.origin for p in composer.compose("⿺辶斤")] == ["glyph 近"]
    parts = composer.compose("⿺⻍斤")
    assert len(parts) == 2 and walk_dots([c.box for c in parts[0].part.contours]) is not None


def test_woodblock_plain_walk_uses_one_dot_while_2ecd_keeps_two():
    try:
        composer = compose_ids._composer("woodblock")
    except (FileNotFoundError, OSError) as missing:
        pytest.skip(str(missing))
    for plain, one, two in (
        ("⿺辶首", "⿺⻌首", "⿺⻍首"),
        ("⿺辶米", "⿺⻌米", "⿺⻍米"),
        ("⿺辶斤", "⿺⻌斤", "⿺⻍斤"),
        ("⿺辶⿳日儿夊", "⿺⻌⿳日儿夊", "⿺⻍⿳日儿夊"),
    ):
        p_plain = composer.compose(plain)
        p_one = composer.compose(one)
        p_two = composer.compose(two)
        assert walk_dots([c.box for c in p_plain[0].part.contours]) is None
        assert walk_dots([c.box for c in p_one[0].part.contours]) is None
        assert walk_dots([c.box for c in p_two[0].part.contours]) is not None
    assert walk_dots([c.box for c in composer.compose("辶")[0].part.contours]) is None


def test_all_faces_standalone_and_composed_8fb6_have_one_dot():
    for style in ("sans", "pen-writing"):
        try:
            composer = compose_ids._composer(style)
        except (FileNotFoundError, OSError) as missing:
            pytest.skip(str(missing))
        for seq in ("辶", "⿺辶⿳日儿夊"):
            parts = composer.compose(seq)
            assert walk_dots([c.box for c in parts[0].part.contours]) is None, (style, seq)
