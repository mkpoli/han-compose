import numpy as np
import pytest

from han_compose import compose
from han_compose.turned_parts import balance_upright, mirrored, turn_angle, turn_parts, turned_room

REGION = (0.0, 0.0, 100.0, 200.0)


def part(points, target):
    light = np.array(points, dtype=float)
    return compose.Placed(compose.Part([compose.Contour([], light, light + 4)]), (0, 0, 200, 100), target,
                          weight=(0.1, 0.3))


def test_angles():
    notes = ["", "90", "-90", "180", "±180", "270", "45", "±45", "45d", "360", "0"]
    assert [turn_angle(n) for n in notes] == [180, 90, 270, 180, 180, 270, 45, 45, 45, 0, 0]


def test_reads_the_angle_and_writes_it_back():
    assert compose.key(compose.parse("⿰木⿿[-90]足")) == "⿰木⿿[-90]足"
    assert compose.parse("⿿[±180]足") == ("⿿", "足")
    for text in ("⿿[400]足", "⿿[x]足", "⿿[1:]足", "⿿[]足"):
        with pytest.raises(ValueError):
            compose.parse(text)


@pytest.mark.parametrize(("angle", "x"), [(90, 100), (270, 0)])
def test_quarter_turn(angle, x):
    p = part([[100, 100], [0, 0]], turned_room(REGION, angle))
    turn_parts([p], REGION, angle)
    assert p.weight == (0.3, 0.1)
    p.weight = (0.0, 0.0)
    assert tuple(p.contours()[0][0]) == (x, 100)
    assert p.target == REGION


def test_other_angles_fit_the_region():
    p = part([[0, 0], [200, 0], [200, 100], [0, 100]], (0, 50, 100, 150))
    turn_parts([p], REGION, 45)
    x0, y0, x1, y1 = p.target
    assert x1 - x0 == pytest.approx(100)
    assert (y0 + y1) / 2 == pytest.approx(100)


def test_turns_in_a_row_add_up():
    texts = ["⿿[90]⿿[90]足", "⿿⿿[180]足", "⿿[45]⿿[90]足", "⿿[90]⿿[-90]足", "⿿[0]足", "⿿[-90]足", "⿿[90]⿾⿿[90]足"]
    assert [compose.key(compose.Composer.__new__(compose.Composer)._cancel_transforms(compose.parse(t))) for t in texts] == [
        "⿿足", "足", "⿿[135]足", "足", "足", "⿿[270]足", "⿿[90]⿾⿿[90]足"]


def test_weighed_upright_through_a_mirror():
    p = part([[0, 0], [200, 0], [200, 100], [0, 100]], turned_room(REGION, 90))
    turn_parts([p], REGION, 90)
    contour = p.part.contours[0]
    light = contour.light * [-1, 1] + [100, 0]
    p.part = compose.Part([compose.replace(contour, light=light, upright=mirrored(contour, light, (50, 100), (0,)))])
    seen = []
    balance_upright([p], lambda views: seen.extend(views))
    assert seen[0].part.contours[0].light is contour.upright.light
    np.testing.assert_allclose(p.part.contours[0].upright.turn.points(contour.upright.light), light)
