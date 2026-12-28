import numpy as np

from han_compose import compose
from han_compose.one_dot_walk import (
    one_dot_walk,
    seat_one_dot,
    seat_two_dots,
    two_dot_walk,
    walk_dots,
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
    part = two_dot_walk(compose.Part([SWEEP, UPPER, HELD]))
    first, second = part.contours[1].box, part.contours[2].box
    assert len(part.contours) == 4 and part.contours[3] is HELD
    assert first[0] > second[0] and first[1] > second[3] and second[1] > 400


def test_a_walk_with_two_dots_dots_without_a_walk_and_a_dot_without_room_stay_as_they_are():
    assert two_dot_walk(compose.Part([SWEEP, UPPER, LOWER])) is None
    assert two_dot_walk(compose.Part([UPPER, LOWER])) is None
    assert two_dot_walk(compose.Part([rect(0, 0, 1000, 810), UPPER])) is None
    box = (0, 0, 1000, 950)
    parts = [compose.Placed(compose.Part([SWEEP, UPPER]), box, box)]
    seat_two_dots(parts)
    assert len(parts[0].part.contours) == 3
