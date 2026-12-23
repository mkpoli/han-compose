"""Tests for 巳/己/已/㔾 sibling-host frame and slot replacement (`_si_sibling`)."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT / "src") not in sys.path:
    sys.path.insert(0, str(ROOT / "src"))
if str(ROOT / "scripts") not in sys.path:
    sys.path.insert(0, str(ROOT / "scripts"))

import compose_ids
from han_compose import compose as C


@pytest.fixture(scope="module")
def sans_composer() -> C.Composer:
    return compose_ids._composer("sans")


@pytest.mark.parametrize(
    ("seq", "expected_hosts", "expected_leaf"),
    [
        ("⿻[l,l,.]勹已", {"包"}, "已"),
        ("⿻[l,l,.]勹㔾", {"包"}, "㔾"),
        ("⿱共已", {"巷"}, "已"),
        ("⿱共㔾", {"巷"}, "㔾"),
        ("⿰已攵", {"改", "攺"}, "已"),
        ("⿰㔾攵", {"改", "攺"}, "㔾"),
        ("⿱龹巳", {"巻"}, "巳"),
        ("⿱龹已", {"巻"}, "已"),
    ],
)
def test_si_sibling_depth1_borrows_host_frame_and_slot(
    sans_composer: C.Composer, seq: str, expected_hosts: set[str], expected_leaf: str
) -> None:
    parts = sans_composer.compose(seq)
    origins = [p.origin for p in parts]
    assert any(f"host {h}" in origins for h in expected_hosts)
    assert f"glyph {expected_leaf}" in origins


def test_si_sibling_depth2_xun_matches_top_heights(sans_composer: C.Composer) -> None:
    parts = sans_composer.compose("⿱⿰㔾巳共")
    origins = [p.origin for p in parts]
    assert "host 巽" in origins
    assert "glyph 㔾" in origins
    assert "glyph 巳" in origins
    jie = next(p for p in parts if p.origin == "glyph 㔾")
    si = next(p for p in parts if p.origin == "glyph 巳")
    # Both top components share 巽's exact top-left / top-right vertical span.
    assert abs(jie.target[1] - si.target[1]) < 1.0
    assert abs(jie.target[3] - si.target[3]) < 1.0


def test_si_sibling_respects_excluded_host() -> None:
    comp = compose_ids._composer("sans", exclude={"改", "攺"})
    parts = comp.compose("⿰已攵")
    assert all(p.origin not in {"host 改", "host 攺"} for p in parts)
