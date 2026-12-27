"""The hook of 冂 keeps clear of what stands below it."""

import numpy as np

from han_compose.compose import _clearing_drop


def grid(*boxes: tuple[int, int, int, int]) -> np.ndarray:
    out = np.zeros((40, 40), np.uint8)
    for x0, y0, x1, y1 in boxes:
        out[y0:y1, x0:x1] = 1
    return out


def test_drop_clears_the_hook_from_below():
    assert _clearing_drop(grid((20, 10, 30, 12)), grid((5, 12, 35, 14)), 3, 8) == 2


def test_drop_measures_sideways():
    # The part stands one cell beside the tip of the hook, never under it.
    assert _clearing_drop(grid((20, 10, 30, 12)), grid((10, 9, 19, 30)), 3, 8) > 0


def test_ink_above_the_foot_is_left_alone():
    assert _clearing_drop(grid((20, 2, 30, 4)), grid((5, 4, 35, 6)), 3, 8) == 0
