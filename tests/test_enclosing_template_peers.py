"""Tests for regional/simplified enclosing template peers in _enclosing_ink."""
from __future__ import annotations

import numpy as np

from han_compose.compose import (
    ENCLOSING_TEMPLATE_PEERS,
    Composer,
    Contour,
    Host,
    Part,
)


class _FakeKvg:
    def __init__(self, entries: dict[str, Host]):
        self._entries = entries

    def host_node(self, char: str, tree: tuple, path: tuple) -> Host | None:
        return self._entries.get(char)


def _rect_part(x0: float, y0: float, x1: float, y1: float) -> Part:
    pts = np.array([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], dtype=float)
    ops = [("moveTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False)]
    return Part([Contour(ops, pts, pts.copy())])


def test_enclosing_ink_borrows_door_peer_when_own_kvg_absent():
    assert ("⿸", "戶") in ENCLOSING_TEMPLATE_PEERS
    assert "戸" in ENCLOSING_TEMPLATE_PEERS[("⿸", "戶")]
    assert "戸" in ENCLOSING_TEMPLATE_PEERS[("⿸", "户")]

    door_outer = _rect_part(50, 500, 900, 850)
    inner = _rect_part(250, 0, 850, 450)
    kvg_entries = {
        ch: Host(ch, [door_outer, inner], (50, 0, 900, 850), 0.0, whole=True, op="⿸")
        for ch in ("房", "扉", "雇")
    }
    hosts = {
        ("⿸0", "戸"): [(ch, ("⿸", "戸", "方"), (), 0) for ch in ("房", "扉", "雇")],
    }
    c = object.__new__(Composer)
    c.kvg = _FakeKvg(kvg_entries)
    c.exclude = set()
    c._reference_exclude = frozenset()
    c._frames = []
    c._templates = {}
    c.__dict__["_index"] = (hosts, {})

    mask_hu = c._enclosing_ink("⿸", "戶")
    mask_simp = c._enclosing_ink("⿸", "户")
    mask_jp = c._enclosing_ink("⿸", "戸")
    assert mask_jp is not None
    assert mask_hu is not None and np.allclose(mask_hu, mask_jp)
    assert mask_simp is not None and np.allclose(mask_simp, mask_jp)


def test_enclosing_ink_prefers_own_kvg_when_enough_masks_exist():
    own_outer = _rect_part(50, 600, 900, 850)
    peer_outer = _rect_part(50, 400, 900, 850)
    inner = _rect_part(250, 0, 850, 350)
    kvg_entries = {
        ch: Host(ch, [own_outer, inner], (50, 0, 900, 850), 0.0, whole=True, op="⿸")
        for ch in ("戾", "扃", "扆")
    } | {
        ch: Host(ch, [peer_outer, inner], (50, 0, 900, 850), 0.0, whole=True, op="⿸")
        for ch in ("房", "扉", "雇")
    }
    hosts = {
        ("⿸0", "戶"): [(ch, ("⿸", "戶", "犬"), (), 0) for ch in ("戾", "扃", "扆")],
        ("⿸0", "戸"): [(ch, ("⿸", "戸", "方"), (), 0) for ch in ("房", "扉", "雇")],
    }
    c = object.__new__(Composer)
    c.kvg = _FakeKvg(kvg_entries)
    c.exclude = set()
    c._reference_exclude = frozenset()
    c._frames = []
    c._templates = {}
    c.__dict__["_index"] = (hosts, {})

    mask_hu = c._enclosing_ink("⿸", "戶")
    mask_jp = c._enclosing_ink("⿸", "戸")
    assert mask_hu is not None and mask_jp is not None
    assert not np.allclose(mask_hu, mask_jp)
