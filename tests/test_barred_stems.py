"""Fitting paired stems to synthetic outlines in the body's own coordinates."""

from types import SimpleNamespace

import numpy as np
import pytest

from han_compose.compose import Composer, Contour, Part, Placed


def strip(left, right, bottom, top, rise=0):
    points = np.array([(left, bottom), (right, bottom + rise), (right, top + rise), (left, top)], float)
    return Contour([("moveTo", 1, False)] + [("lineTo", 1, False)] * 3, points, points)


def stems(name, contours):
    stem = Part([strip(0, 4, 0, 128)])
    composer = Composer(SimpleNamespace(glyph={"丨": stem}.get), {}, hosted=False)
    composer.ink = lambda char: 1
    composer.__dict__["face"] = (0, 0, 128, 128)
    fitted = (30, 40, 286, 168)
    composer._node = lambda char, box: [Placed(Part(contours), (0, 0, 128, 128), fitted)]
    _, *pair = composer._stems_between([name, "〢"], (0, 0, 320, 220))
    for p in pair:
        left, foot, right, top = p.target
        yield ((left + right) / 2 - 30) / 256, foot, top


BARS = [strip(0, 128, 4, 12, 16), strip(0, 128, 100, 108, 16)]


@pytest.mark.parametrize("name,shares", [
    ("𫜹", (.36, .67)), ("彐", (.36, .67)), ("⺕", (.31, .60)),
    ("口", (.35, .65)), ("𠮛", (.36, .64)), ("吕", (.36, .64)),
])
def test_stems_follow_the_inset_wall_and_meet_sloping_bars(name, shares):
    wall = strip(88, 96, 0, 128)
    wall.light[2:, 0] += 16
    body = [*BARS, wall, strip(0, 128, 60, 68), strip(70, 74, 44, 48)]
    for (x, foot, top), share in zip(stems(name, body), shares, strict=True):
        assert x == pytest.approx(share * .75 / .9, abs=.005)
        assert foot == pytest.approx(48 + 16 * x, abs=.6)
        assert top == pytest.approx(144 + 16 * x if name == "口" else 220, abs=.6)


@pytest.mark.parametrize("name", "二三𠄠")
def test_open_bars_keep_both_overshoots(name):
    assert list(stems(name, BARS)) == pytest.approx([(.32, 0, 220), (.68, 0, 220)])


def test_missing_bars_and_sparse_wall_keep_design():
    for (x, foot, top), share in zip(stems("口", [strip(80, 88, 62, 66)]), (.35, .65), strict=True):
        assert (x, foot, top) == pytest.approx((share, 8.8, 220))


@pytest.mark.parametrize("wall,scale", [(120, 1), (68, .8)])
def test_wall_correction_is_bounded(wall, scale):
    pair = stems("彐", [strip(wall, wall + 8, 0, 128)])
    assert [x for x, _, _ in pair] == pytest.approx([.36 * scale, .67 * scale])


def test_first_horizontal_run_skips_a_spur_and_falls_back_per_end():
    pair = stems("口", [strip(43, 47, 0, 4), strip(0, 60, 8, 16), strip(0, 60, 20, 28),
                       strip(60, 96, 0, 48), strip(72, 96, 112, 124)])
    left, right = pair
    assert left == pytest.approx((.35, 52, 220))
    assert right == pytest.approx((.65, 8.8, 158))


def test_slanted_hairlines_reach_both_stems():
    for x, foot, top in stems("口", [strip(0, 128, 4, 6, 32), strip(0, 128, 88, 90, 32)]):
        assert foot == pytest.approx(45 + 32 * x, abs=.6)
        assert top == pytest.approx(129 + 32 * x, abs=.6)


def test_stems_share_the_narrower_opening_of_stacked_boxes():
    body = [*BARS, strip(8, 16, 0, 64), strip(112, 120, 0, 64),
            strip(36, 44, 64, 128), strip(104, 112, 64, 128)]
    left, right = [x for x, _, _ in stems("吕", body)]
    assert (left + right) / 2 == pytest.approx(74 / 128, abs=0.005)
    assert 44 / 128 < left < right < 104 / 128
