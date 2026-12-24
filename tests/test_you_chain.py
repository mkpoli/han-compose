"""The Korean entry on a cut of 又, over plain outlines (the cases of `js/tests/you-chain.test.js`)."""

import numpy as np
import pytest

from han_compose.compose import Contour, Part, _signed_area
from han_compose.you_chain import KEY, hook_piece, is_you_chain


def contour(points):
    ops = [("moveTo", 1, False), *[("lineTo", 1, False)] * (len(points) - 1)]
    outline = np.array(points, dtype=float)
    return Contour(ops, outline, outline.copy(), (60.0, 60.0))


def you_cut(top, start=110):
    """A bar, ㇇'s fall to the left and 乀 starting at `top`."""
    return Part([contour([[60, 690], [60, 750], [440, 750], [440, 690]]),
                 contour([[380, 700], [440, 700], [100, 80], [40, 80]]),
                 contour([[start, top], [start + 60, top], [430, 80], [370, 80]])])


STROKE = Part([contour([[0, 0], [20, -20], [120, 100], [100, 120]])])


def test_joined_entry_meets_the_bar():
    hooked = hook_piece(you_cut(690), STROKE, "sans")
    left, _, _, top = hooked.contours[3].box
    assert 690 < top < 750
    assert 60 - 0.12 * 380 < left < 60


def test_detached_entry_turns_at_the_head_of_the_dot():
    hooked = hook_piece(you_cut(560), STROKE, "sans")
    assert len(hooked.contours) == 4
    assert hooked.contours[3].box[3] < 600


def test_a_stroke_just_short_of_the_bar_takes_no_entry():
    assert hook_piece(you_cut(660), STROKE, "sans") is None


@pytest.mark.parametrize("top", [690, 560])
def test_entry_winds_with_the_body(top):
    signs = {np.sign(_signed_area(c.light)) for c in hook_piece(you_cut(top), STROKE, "sans").contours}
    assert len(signs) == 1


def test_head_moves_in_and_the_foot_stays():
    cut = you_cut(690, start=75)
    hooked = hook_piece(cut, STROKE, "sans")
    assert hooked.contours[2].light[0, 0] > cut.contours[2].light[0, 0]
    np.testing.assert_array_equal(hooked.contours[2].light[2:], cut.contours[2].light[2:])


def test_spellings():
    assert is_you_chain(KEY) and is_you_chain("#(㇝㇇^,0x1)") and not is_you_chain("又")


def test_a_detached_entry_is_for_the_left_side_alone():
    assert hook_piece(you_cut(560), STROKE, "sans", short=False) is None


def test_the_heavy_corner_is_read_from_the_heavy_master():
    cut = you_cut(560)
    for c in cut.contours:
        c.heavy = c.light + 10 * np.sign(c.light - c.light.mean(axis=0))
    cut.contours[2].heavy[:2, 1] = 630
    assert hook_piece(cut, STROKE, "sans").contours[3].heavy[0, 1] == pytest.approx(628.5625)


def test_a_bar_with_no_free_end_takes_no_entry():
    assert hook_piece(you_cut(690, start=45), STROKE, "sans") is None


def test_an_entry_within_an_enclosure_stays_under_the_bar():
    outside, within = (hook_piece(you_cut(690), STROKE, "sans", within=w).contours[3].box[0] for w in (False, True))
    assert outside < 60 <= within + 1
