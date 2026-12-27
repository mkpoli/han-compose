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


def test_a_hairline_missing_near_the_tip_restarts_at_the_next_ink_column():
    sweep = falling(4 + 12 * np.minimum(1, U / 0.4))
    for gap in (1, 2):
        broken = BAR | (sweep & ((C == 159) | (C < 159 - gap)))
        foot = foot_of(broken)
        assert foot is not None and foot.start == 60
        assert foot.tip == 158 - gap
        assert foot.cells[134, 150]


def test_the_restart_cannot_cross_a_wide_gap_or_a_break_farther_from_the_tip():
    sweep = falling(4 + 12 * np.minimum(1, U / 0.4))
    for left, right in ((156, 158), (140, 140), (140, 158)):
        assert foot_of(BAR | (sweep & ((C < left) | (C > right)))) is None


def test_a_level_foot_must_be_long_low_and_joined_to_a_stem():
    def flat(start, top, stem):
        return ((C >= start) & (R >= top) & (R < top + 8)
                | (stem & (C >= start) & (C < start + 10) & (R >= 20) & (R < top + 8)))

    assert foot_of(flat(60, 145, True)) is not None
    assert foot_of(flat(60, 145, False)) is None
    assert foot_of(flat(60, 110, True)) is None
    assert foot_of(flat(120, 145, True)) is None
