"""Tests for the export-time variant witness guard (`variant_witness.py`)."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from han_compose import compose as C
from han_compose.variant_witness import cut_completeness_ok, variant_witness_ok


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


def test_cut_completeness_rejects_outer_and_interior_truncations_without_peers() -> None:
    full = np.zeros((64, 64), dtype=bool)
    full[2:12, 6:58] = True
    full[24:36, 14:20] = True
    full[24:36, 44:50] = True
    full[40:46, 4:60] = True
    full[12:60, 29:35] = True

    outer_trunc = np.zeros((64, 64), dtype=bool)
    outer_trunc[4:22, 14:20] = True
    outer_trunc[4:22, 44:50] = True
    outer_trunc[26:34, 4:60] = True
    outer_trunc[4:60, 29:35] = True

    interior_trunc = full.copy()
    interior_trunc[24:36, 14:20] = False
    interior_trunc[24:36, 44:50] = False
    interior_trunc[40:46, 4:60] = False

    refs = {"乎": _FakePart([0, 1, 2, 3, 4], full)}
    peer_calls = 0

    def empty_peers():
        nonlocal peer_calls
        peer_calls += 1
        return []

    # Intact cut passes without even evaluating peer_masks_of
    assert cut_completeness_ok(_FakePart([0, 1, 2, 3, 4], full), "乎", "B", refs.get, lambda p: p.mask, C._grown_mask, empty_peers)
    assert peer_calls == 0

    # Outer truncation and interior truncation are both rejected when no peer agrees
    assert not cut_completeness_ok(_FakePart([0, 1, 2, 3], outer_trunc), "乎", "B", refs.get, lambda p: p.mask, C._grown_mask, empty_peers)
    assert not cut_completeness_ok(_FakePart([0, 1], interior_trunc), "乎", "B", refs.get, lambda p: p.mask, C._grown_mask, empty_peers)
    assert peer_calls == 2

    # Consensus peer supporting the variant shape keeps the cut
    assert cut_completeness_ok(
        _FakePart([0, 1, 2, 3], outer_trunc), "乎", "B", refs.get, lambda p: p.mask, C._grown_mask, lambda: [outer_trunc]
    )

    # Enclosing/overlay places are skipped
    assert cut_completeness_ok(
        _FakePart([0, 1, 2, 3], outer_trunc), "乎", "⿺0", refs.get, lambda p: p.mask, C._grown_mask, empty_peers,
        skip_places=C.COMBINING_PLACES | C.ENCLOSING_PLACES,
    )


def test_native_peer_masks_dedups_after_success_bounds_attempts_and_caches(monkeypatch) -> None:
    from types import SimpleNamespace
    from han_compose import web_export as W

    calls = []
    entries = [
        ("甲", ("⿱", "乎", "乎"), (0,), 0),
        ("甲", ("⿱", "乎", "乎"), (1,), 0),
    ]

    def cut(ch, tree, path, strict=True):
        calls.append((ch, path))
        return None if path == (0,) else SimpleNamespace(pieces=[object()])

    c = SimpleNamespace(_index=({("B", "乎"): entries}, {}), font=SimpleNamespace(own=lambda ch: True), _host_node=cut)
    monkeypatch.setattr(W.C, "_square", lambda part, size=32: np.ones((64, 64), dtype=bool))
    masks = W._native_peer_masks_64(c, "B", "乎", "乙")
    assert len(masks) == 1
    assert calls == [("甲", (0,)), ("甲", (1,))]
    # Second call reuses bucket cache without re-cutting
    masks2 = W._native_peer_masks_64(c, "B", "乎", "乙")
    assert len(masks2) == 1
    assert len(calls) == 2

    # Sparse bucket stops at PEER_MASK_ATTEMPT_LIMIT
    sparse_calls = []
    sparse_entries = [(str(i), (), (), 0) for i in range(W.PEER_MASK_ATTEMPT_LIMIT + 100)]
    c2 = SimpleNamespace(
        _index=({("B", "乎"): sparse_entries}, {}),
        font=SimpleNamespace(own=lambda ch: True),
        _host_node=lambda ch, tree, path, strict=True: sparse_calls.append(ch) or None,
    )
    assert W._native_peer_masks_64(c2, "B", "乎", "excluded") == []
    assert len(sparse_calls) == W.PEER_MASK_ATTEMPT_LIMIT
