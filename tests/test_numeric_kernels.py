"""Numeric kernels preserve the original array arithmetic and room traversal."""

from __future__ import annotations

import numpy as np
import pytest

from han_compose import _raster
from han_compose.compose import ENCLOSE


def _grown_by_arrays(mask: np.ndarray, by: int) -> np.ndarray:
    for _ in range(by):
        grown = mask.copy()
        grown[1:] |= mask[:-1]
        grown[:-1] |= mask[1:]
        grown[:, 1:] |= mask[:, :-1]
        grown[:, :-1] |= mask[:, 1:]
        mask = grown
    return mask


def _room_by_arrays(ink: np.ndarray, margin: int, closed: str, prefer_open: bool):
    free = ~_grown_by_arrays(ink.copy(), margin)
    rows, cols = ink.shape
    best_open, best, heights = None, None, np.zeros(cols, int)
    for row in range(rows):
        heights = np.where(free[row], heights + 1, 0)
        stack: list[int] = []
        for col in range(cols + 1):
            h = heights[col] if col < cols else 0
            while stack and heights[stack[-1]] >= h:
                top = stack.pop()
                height, left = heights[top], (stack[-1] + 1 if stack else 0)
                width = col - left
                if not height or not width:
                    continue
                r0, r1, c0, c1 = row - height + 1, row + 1, left, col
                sides = {"L": ink[r0:r1, :c0], "R": ink[r0:r1, c1:],
                         "T": ink[:r0, c0:c1], "B": ink[r1:, c0:c1]}
                if all(sides[side].any() for side in closed):
                    area = height * width
                    if best is None or area > best[0]:
                        best = (area, r0, r1, c0, c1)
                    if (prefer_open and not sides["T"].any() and not sides["L"].any()
                            and (best_open is None or area > best_open[0])):
                        best_open = (area, r0, r1, c0, c1)
            stack.append(col)
    if best_open is not None:
        best = best_open
    return None if best is None else tuple(int(n) for n in best[1:])


def _gaps_by_arrays(ma: np.ndarray, mb: np.ndarray, axis: int):
    if axis == 0:
        ma, mb = ma.T, mb.T
    gaps = []
    for line in range(ma.shape[1]):
        ra, rb = np.nonzero(ma[:, line])[0], np.nonzero(mb[:, line])[0]
        if len(ra) and len(rb):
            gaps.append(rb.min() - ra.max())
    return np.array(gaps, dtype=float) if len(gaps) >= 5 else None


@pytest.mark.parametrize("shape", [(0, 0), (0, 7), (7, 0), (1, 1), (1, 11), (9, 1), (7, 13), (48, 48)])
def test_dilation_matches_four_neighbour_array_steps(shape):
    random = np.random.default_rng(421)
    for density in (0, 0.05, 0.5, 1):
        base = random.random((shape[0] * 2, shape[1] * 2)) < density
        mask = base[::-2, ::-2]
        original = mask.copy()
        for by in (-3, 0, 1, 2, 7, sum(shape) + 1):
            actual = _raster.grown_mask(mask, by)
            assert actual.dtype == np.bool_
            np.testing.assert_array_equal(actual, _grown_by_arrays(mask, by))
            np.testing.assert_array_equal(mask, original)


def test_dilation_has_no_diagonal_neighbour_in_one_step():
    mask = np.zeros((3, 3), bool)
    mask[1, 1] = True
    np.testing.assert_array_equal(_raster.grown_mask(mask, 1),
                                  [[False, True, False], [True, True, True], [False, True, False]])


@pytest.mark.parametrize("op,closed", list(ENCLOSE.items()) + [("", "")])
def test_rooms_match_histogram_search_for_every_enclosure(op, closed):
    random = np.random.default_rng(823)
    for rows, cols in ((0, 0), (0, 7), (7, 0), (1, 1), (1, 8), (9, 1), (7, 11), (12, 12)):
        for density in (0, 0.05, 0.3, 1):
            base = random.random((2 * rows, 2 * cols)) < density
            ink = base[::-2, ::-2]
            for margin in (0, 1, 2, max(rows, cols) + 1):
                expected = _room_by_arrays(ink, margin, closed, op == "⿽")
                assert _raster.room(ink, margin, closed, op == "⿽") == expected


@pytest.mark.parametrize("closed", ENCLOSE.values())
def test_rooms_inside_each_closed_frame(closed):
    ink = np.zeros((16, 16), bool)
    if "L" in closed:
        ink[:, 0] = True
    if "R" in closed:
        ink[:, -1] = True
    if "T" in closed:
        ink[0, :] = True
    if "B" in closed:
        ink[-1, :] = True
    for margin in (0, 1, 3):
        for prefer_open in (False, True):
            expected = _room_by_arrays(ink, margin, closed, prefer_open)
            assert expected is not None
            assert _raster.room(ink, margin, closed, prefer_open) == expected


def test_equal_area_rooms_keep_the_first_histogram_candidate():
    ink = np.zeros((5, 9), bool)
    ink[:, (0, 4, 8)] = True
    assert _room_by_arrays(ink, 0, "LR", False) == (0, 5, 1, 4)
    assert _raster.room(ink, 0, "LR", False) == (0, 5, 1, 4)


def test_lower_right_room_prefers_clear_open_sides_over_a_larger_room():
    ink = np.zeros((12, 12), bool)
    ink[:, -1] = True
    ink[-1, :] = True
    ink[3, :] = True
    assert _raster.room(ink, 0, "RB", False) == (4, 11, 0, 11)
    assert _raster.room(ink, 0, "RB", True) == (0, 3, 0, 11)
    # Closed top and left force the same fallback when no fully open candidate exists.
    ink[0, :] = True
    ink[:, 0] = True
    assert _raster.room(ink, 0, "RB", True) == _room_by_arrays(ink, 0, "RB", True)


@pytest.mark.parametrize("axis", [0, 1])
def test_facing_gaps_match_array_scans_in_line_order(axis):
    random = np.random.default_rng(247)
    for shape in ((0, 0), (0, 9), (9, 0), (1, 1), (4, 4), (5, 5), (8, 13), (48, 48)):
        for density in (0, 0.03, 0.3, 1):
            for _ in range(5):
                ma, mb = [(random.random((shape[0] * 2, shape[1] * 2)) < density)[::-2, ::-2]
                          for _ in range(2)]
                expected = _gaps_by_arrays(ma, mb, axis)
                actual = _raster.facing_gaps(ma, mb, axis)
                if expected is None:
                    assert actual is None
                else:
                    assert actual.dtype == np.float64
                    np.testing.assert_array_equal(actual, expected)


@pytest.mark.parametrize("axis", [0, 1])
def test_facing_gaps_require_five_shared_lines_and_keep_overlaps(axis):
    ma, mb = np.zeros((6, 9), bool), np.zeros((6, 9), bool)
    ma[:5, 5] = True
    mb[:5, 3] = True
    a, b = (ma, mb) if axis == 0 else (ma.T, mb.T)
    np.testing.assert_array_equal(_raster.facing_gaps(a, b, axis), np.full(5, -2.0))
    mb[4] = False
    assert _raster.facing_gaps(a, b, axis) is None


def test_nearest_distances_preserve_numpy_values_and_mean_order():
    random = np.random.default_rng(764)
    for count, ink_count in ((0, 1), (1, 1), (7, 9), (67, 121), (171, 93)):
        points = random.uniform(-1000, 1000, (count * 2, 4))[::-2, ::2]
        ink = random.uniform(-1000, 1000, (ink_count * 2, 4))[::-2, ::2]
        expected = np.sqrt(((points[:, None, :] - ink[None, :, :]) ** 2).sum(-1)).min(axis=1)
        actual = _raster.nearest_distances(points, ink)
        assert actual.dtype == np.float64
        np.testing.assert_array_equal(actual.view(np.uint64), expected.view(np.uint64))
        if count:
            assert actual.mean() == expected.mean()


def test_nearest_distances_preserve_overflow_and_nonfinite_values():
    points = np.array([[0.0, -0.0], [np.inf, 0], [1e308, 0], [np.nan, 0]])
    for ink in (np.array([[0.0, 0.0], [1.0, -1.0]]),
                np.array([[0.0, 0.0], [np.nan, 1.0]]), np.array([[np.inf, 0.0]])):
        with np.errstate(over="ignore", invalid="ignore"):
            expected = np.sqrt(((points[:, None, :] - ink[None, :, :]) ** 2).sum(-1)).min(axis=1)
        np.testing.assert_array_equal(_raster.nearest_distances(points, ink), expected)


def test_kernel_arguments_are_validated_without_panics():
    mask = np.zeros((5, 5), bool)
    with pytest.raises(ValueError, match="closed sides"):
        _raster.room(mask, 0, "X", False)
    with pytest.raises(OverflowError):
        _raster.room(mask, -1, "", False)
    for axis in (-1, 2):
        with pytest.raises(ValueError, match="axis"):
            _raster.facing_gaps(mask, mask, axis)
    with pytest.raises(ValueError, match="same shape"):
        _raster.facing_gaps(mask, mask[:4], 0)
    for points, ink in ((np.zeros((3, 1)), np.zeros((2, 2))),
                        (np.zeros((3, 2)), np.zeros((2, 3)))):
        with pytest.raises(ValueError, match="shape"):
            _raster.nearest_distances(points, ink)
    with pytest.raises(ValueError, match="at least one"):
        _raster.nearest_distances(np.zeros((3, 2)), np.zeros((0, 2)))
    with pytest.raises(TypeError):
        _raster.grown_mask(np.zeros(3, bool), 1)
    with pytest.raises(TypeError):
        _raster.grown_mask(np.zeros((3, 3), float), 1)
