"""Tests for the export-time variant witness guard (`variant_witness.py`)."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from han_compose.variant_witness import variant_witness_ok


@dataclass
class _FakePart:
    contours: list[int]
    mask: np.ndarray


def _connected_grass_mask() -> np.ndarray:
    """Single horizontal crossbar + two uprights (connected 艹)."""
    m = np.zeros((16, 16), dtype=bool)
    m[6:9, 1:15] = True  # continuous horizontal bar
    m[2:14, 4:6] = True
    m[2:14, 10:12] = True
    return m


def _split_guan_mask() -> np.ndarray:
    """Two disconnected L/inverted-L halves with a center gap (four-stroke 卝/⻀)."""
    m = np.zeros((16, 16), dtype=bool)
    m[6:9, 1:6] = True   # left bar
    m[6:9, 10:15] = True # right bar (gap at cols 6..9)
    m[2:14, 5:7] = True  # left upright
    m[2:14, 9:11] = True # right upright
    return m


def test_rejects_single_contour_grass_cut_for_guan() -> None:
    refs = {
        "卝": _FakePart([0, 1, 2, 3], _split_guan_mask()),
        "艹": _FakePart([0], _connected_grass_mask()),
    }
    # Host 𬵴 cut: 1-contour connected 艹
    wrong_cut = _FakePart([0], _connected_grass_mask())
    assert not variant_witness_ok(wrong_cut, "卝", refs.get, lambda p: p.mask)


def test_accepts_four_contour_split_cut_for_guan() -> None:
    refs = {
        "卝": _FakePart([0, 1, 2, 3], _split_guan_mask()),
        "艹": _FakePart([0], _connected_grass_mask()),
    }
    good_cut = _FakePart([0, 1, 2, 3], _split_guan_mask())
    assert variant_witness_ok(good_cut, "卝", refs.get, lambda p: p.mask)


def test_rejects_multi_contour_cut_whose_mask_matches_sibling_better() -> None:
    refs = {
        "卝": _FakePart([0, 1, 2, 3], _split_guan_mask()),
        "艹": _FakePart([0, 1, 2], _connected_grass_mask()),
    }
    # Even with 3 contours, a cut whose ink mask matches connected 艹 is rejected for 卝
    connected_3 = _FakePart([0, 1, 2], _connected_grass_mask())
    assert not variant_witness_ok(connected_3, "卝", refs.get, lambda p: p.mask)


def test_unrelated_operand_passes_through() -> None:
    refs = {"木": _FakePart([0], _connected_grass_mask())}
    assert variant_witness_ok(refs["木"], "木", refs.get, lambda p: p.mask)


def test_rejects_wrong_sibling_in_walk_and_small_families() -> None:
    # Two distinct masks representing 1-dot 辶 vs 2-dot ⻎ (or 小 vs ⺌)
    mask_a = _connected_grass_mask()
    mask_b = _split_guan_mask()
    refs = {
        "辶": _FakePart([0, 1], mask_a),
        "⻎": _FakePart([0, 1, 2], mask_b),
        "小": _FakePart([0, 1, 2], mask_a),
        "⺌": _FakePart([0, 1, 2], mask_b),
    }
    assert not variant_witness_ok(_FakePart([0, 1], mask_a), "⻎", refs.get, lambda p: p.mask)
    assert variant_witness_ok(_FakePart([0, 1, 2], mask_b), "⻎", refs.get, lambda p: p.mask)
    assert not variant_witness_ok(_FakePart([0, 1, 2], mask_a), "⺌", refs.get, lambda p: p.mask)
    assert variant_witness_ok(_FakePart([0, 1, 2], mask_b), "⺌", refs.get, lambda p: p.mask)
