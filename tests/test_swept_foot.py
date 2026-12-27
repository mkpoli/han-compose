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


def test_a_known_flat_foot_still_needs_a_stem_or_crossing():
    flat = (C >= 60) & (R >= 140) & (R < 150)
    joined = flat | (C >= 60) & (C < 80) & (R >= 20) & (R < 150)
    assert foot_of(joined) is None
    foot = foot_of(joined, flat=True)
    assert foot is not None and foot.start >= 80
    assert foot_of(flat, flat=True) is None
