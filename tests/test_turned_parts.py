from types import SimpleNamespace

import numpy as np
import pytest

from han_compose import compose
from han_compose.turned_parts import balance_upright, is_weighted, mirrored, turn_angle, turn_parts, turned_room, turned_spacing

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


def test_a_stretch_stays_through_a_second_turn():
    p = part([[0, 0], [200, 0], [200, 100], [0, 100]], (0, 50, 100, 150))
    turn_parts([p], REGION, 45)
    x0, y0, x1, y1 = p.target
    p.target = (x0, y0, x1, y0 + (y1 - y0) * 1.5)
    before = compose.replace(p, weight=(0.0, 0.0)).contours()[0]
    turn_parts([p], REGION, 90)
    upright = p.part.contours[0].upright
    assert upright.light[0][1] == pytest.approx(upright.light[1][1])
    np.testing.assert_allclose(upright.drawn, np.stack([50 + before[:, 1] - 100, 100 - (before[:, 0] - 50)], axis=1))


@pytest.mark.parametrize(("angle", "order"), [(90, (0, 1)), (270, (1, 0))])
@pytest.mark.parametrize("mirror", [False, True])
def test_neighbours_are_kept_apart_where_they_stand(angle, order, mirror):
    left, right = (part([[0, 0], [200, 100]], box) for box in ((0, 0, 40, 200), (60, 0, 100, 200)))
    pair, other = [right, left] if mirror else [left, right], part([[0, 0], [200, 100]], REGION)
    turn_parts(pair, REGION, angle)
    first, second = (pair[k] for k in (order[::-1] if mirror else order))
    spaced = [(0, [pair[0]], [pair[1]]), (0, [pair[0]], [other])]
    turned = turned_spacing(turned_spacing(spaced, pair, 0) if mirror else spaced, pair, angle)
    assert turned[0][0] == 1
    assert turned[0][1][0] is first
    assert turned[0][2][0] is second
    assert turned[1] is spaced[1]
    assert turned_spacing(spaced[:1], pair, 45) == []


@pytest.mark.parametrize(("axis", "angle", "along", "back"), [
    (0, 0, 0, True), (1, 0, 1, False), (0, 180, 0, True), (1, 180, 1, True),
    (0, 90, 1, False), (1, 90, 0, True), (0, 270, 1, True), (1, 270, 0, False)])
def test_every_turn_and_mirror_gives_neighbours_their_new_order(axis, angle, along, back):
    # Parts on one spot: the order does not hang on where their middles lie.
    a, b = (part([[0, 0], [200, 100]], REGION) for _ in range(2))
    assert turned_spacing([(axis, [a], [b])], [a, b], angle) == [(along, [b], [a]) if back else (along, [a], [b])]


def test_a_weight_taken_in_still_counts():
    p = part([[0, 0], [200, 0], [200, 100], [0, 100]], (0, 50, 100, 150))
    turn_parts([p], REGION, 45)
    balance_upright([p], lambda views: setattr(views[0], "weight", (0.5, 0.0)))
    assert p.weight == (0.0, 0.0)
    assert is_weighted(p)


@pytest.mark.parametrize("angle", [45, 90])
def test_a_small_part_is_not_taken_for_one_stroke(angle):
    square = np.array([[0, 0], [800, 0], [800, 800], [0, 800]], dtype=float)
    small = (40.0, 40.0, 140.0, 140.0)
    p = compose.Placed(compose.Part([compose.Contour([], square, square)]), (0, 0, 800, 800), small, native=1000.0)
    turn_parts([p], small, angle)
    before = p.target
    composer = compose.Composer.__new__(compose.Composer)
    composer.font = SimpleNamespace(stem=[[80.0, 160.0], [80.0, 160.0]], width=lambda density, axis: 85.0 - density / 50)
    composer.ink = lambda _, part=None: 100.0
    balance_upright([p], composer._balance)
    drawn = np.concatenate(p.contours())
    assert (*drawn.min(axis=0), *drawn.max(axis=0)) == pytest.approx(before)
