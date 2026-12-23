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
        assert len(parts) >= 2


def test_sui_sibling_respects_excluded_host() -> None:
    comp = compose_ids._composer("sans", exclude={"政"})
    parts = comp.compose("⿰正攴")
    assert all(p.origin != "host 政" for p in parts)


def test_sui_unhooked_vs_hooked_in_serif_and_crossing_in_dong() -> None:
    serif = compose_ids._composer("serif")
    plain_parts = serif.compose("夊")
    hooked_parts = serif.compose("&VR-5902-02;")
    assert len(plain_parts[0].part.contours) == 4
    assert len(hooked_parts[0].part.contours) == 5

    wen_plain = serif.compose("文")
    wen_hooked = serif.compose("&VR-5902-06;")
    assert len(wen_plain[0].part.contours) == 4
    assert len(wen_hooked[0].part.contours) == 5

    dong_plain = serif.compose("⿱夊⺀")
    assert [p.origin for p in dong_plain] == ["host 冬", "host 冬"]
    assert len(dong_plain[0].part.contours) == 4

    dong_hooked = serif.compose("⿱&VR-5902-02;⺀")
    assert [p.origin for p in dong_hooked] == ["host 冬", "host 冬"]
    assert len(dong_hooked[0].part.contours) == 5


def test_ai_and_fu_collapsed_depth2_sibling_hosts_and_serif_wen(sans_composer: C.Composer) -> None:
    serif = compose_ids._composer("serif")
    for comp in (sans_composer, serif):
        for seq in ("⿳爫冖⿱心夊", "⿳爫冖⿱心&VR-5902-02;", "⿳爫冖⿱心攵", "⿳爫冖⿱心文", "⿳爫冖⿱心攴"):
            parts = comp.compose(seq)
            origins = [p.origin for p in parts]
            assert origins[:3] == ["host 愛", "host 愛", "host 愛"], (seq, origins)
        for seq in ("⿰彳⿱𭥍夊", "⿰彳⿱𭥍文"):
            parts = comp.compose(seq)
            origins = [p.origin for p in parts]
            assert origins[:2] == ["host 復", "host 復"], (seq, origins)

    assert len(serif.compose("⿳爫冖⿱心夊")[-1].part.contours) == 4
    assert len(serif.compose("⿳爫冖⿱心&VR-5902-02;")[-1].part.contours) == 5

    for seq in ("⿱文⺀", "⿱𦣻文", "⿳爫冖⿱心文", "⿰彳⿱𭥍文", "⿱䜌文"):
        origins = [p.origin for p in serif.compose(seq)]
        assert "glyph 文" in origins, (seq, origins)
        assert not any(o in {"host 斐", "host 𭤛", "host 吝"} for o in origins), (seq, origins)

    for comp in (sans_composer, serif):
        origins = [p.origin for p in comp.compose("⿱䜌夂")]
        assert origins == ["host 變", "glyph 夂"], origins
        for seq in ("⿱𦣻夊", "⿳爫冖⿱心夊"):
            sui_part = comp.compose(seq)[-1]
            width = sui_part.target[2] - sui_part.target[0]
            assert width >= 850, (seq, width)
