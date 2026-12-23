"""Tests for 夂/夊/攵/文/攴 sibling-host frame and slot replacement."""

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
    ("seq", "expected_host", "expected_leaf"),
    [
        ("⿱夊⺀", "冬", "夊"),
        ("⿱夂口", None, None),  # native 各
        ("⿱夊口", "各", "夊"),
        ("⿰正攴", "政", "攴"),
        ("⿰正夊", "政", "夊"),
        ("⿰孝攴", "教", "攴"),
        ("⿰糸夊", "紋", "夊"),
        ("⿱䜌夊", "變", "夊"),
    ],
)
def test_sui_sibling_borrows_host_frame_and_slot(
    sans_composer: C.Composer, seq: str, expected_host: str | None, expected_leaf: str | None
) -> None:
    parts = sans_composer.compose(seq)
    origins = [p.origin for p in parts]
    if expected_host is None:
        assert origins == ["glyph 各"]
    else:
        assert f"host {expected_host}" in origins
        assert f"glyph {expected_leaf}" in origins


def test_sui_sibling_respects_excluded_host() -> None:
    comp = compose_ids._composer("sans", exclude={"政"})
    parts = comp.compose("⿰正攴")
    assert all(p.origin != "host 政" for p in parts)
