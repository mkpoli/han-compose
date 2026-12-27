"""The foot of a glyph found from its mask; `js/tests/swept-foot.test.js` holds the same cases."""

import numpy as np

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


def test_a_stem_over_a_low_hook_ends_the_foot_and_a_closed_box_has_none():
    # 流: a stem no taller than half the glyph, close beside its hook. 口: a bar between two stems.
    low = (R >= 145) & (C >= 125) | (C >= 125) & (C < 137) & (R >= 85) | (C >= 150) & (R >= 115)
    foot = foot_of(low | (R >= 85) & (R < 97) & (C >= 60) & (C < 137))
    assert foot is not None and foot.start >= 137
    box = (C >= 60) & (R >= 97) & ((C < 72) | (C >= 148) | (R < 109) | (R >= 148))
    assert foot_of(box | (R < 97) & (C >= 60) & (C < 72)) is None


def test_a_foot_level_as_far_as_its_stem_is_one_where_the_stroke_rises_past_it_and_a_bar_is_none():
    level = (C >= 60) & (R >= 140) & (R < 150)
    stem = (C >= 80) & (C < 92) & (R >= 20) & (R < 150)
    # 足: the ㇏ climbs to its head left of the stem. 土: the bar goes on level.
    climbs = (C >= 40) & (C < 80) & (R >= 60 + C) & (R < 70 + C)
    foot = foot_of(level & (C >= 80) | stem | climbs)
    assert foot is not None and foot.start >= 92
    assert foot_of(level | stem) is None
    assert foot_of(level & (C >= 80) | stem) is None
    # A stroke that stands apart above the bar is none of it.
    assert foot_of(level | stem | (C >= 20) & (C < 60) & (R >= 120) & (R < 130)) is None
    assert foot_of((C >= 92) & (R >= 140) & (R < 150) | (C >= 80) & (C < 92) & (R >= 140) | (C >= 40) & (C < 80) & (R >= 120) & (R < 130)) is None


def test_a_hairline_that_breaks_off_at_the_tip_is_passed_over_and_a_wider_break_is_not():
    sweep = falling(4 + 12 * np.minimum(1, U / 0.4))

    def broken(first, last):
        return foot_of(BAR | sweep & ((C < first) | (C > last)))

    assert broken(158, 158).tip == 157
    assert broken(157, 158).start == 60
    assert broken(155, 158) is None
    assert broken(140, 140) is None
