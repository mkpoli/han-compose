"""Tests for distinguishing hooked 小 (U+5C0F) from hookless 𡭔 (U+21B54)."""

from __future__ import annotations

import pytest

from han_compose import compose


@pytest.mark.parametrize("style", ["sans", "serif", "woodblock", "fangsong", "regular", "pen-writing"])
def test_xiao_hook_separates_hooked_xiao_from_hookless_top_of_shang(style: str) -> None:
    font = compose.Font.of(style)
    xiao = font.glyph("小")
    shang = font.glyph("尙")
    assert xiao is not None and shang is not None
    hooked = compose._xiao_hook(xiao, xiao.box)
    assert hooked is not None and hooked >= compose.XIAO_GAP

    x0, y0, x1, y1 = shang.box
    shang_top = compose._xiao_hook(shang, (x0, (y0 + y1) / 2, x1, y1))
    assert shang_top is not None and shang_top < hooked / 2

    straight = font.glyph("𡭔")
    if straight is not None:
        hookless = compose._xiao_hook(straight, straight.box)
        assert hookless is not None and hooked - hookless >= compose.XIAO_GAP


@pytest.mark.parametrize("style", ["sans", "serif"])
def test_xiao_agrees_rejects_shang_for_hooked_xiao_and_accepts_for_hookless(style: str) -> None:
    composer = compose.Composer(compose.Font.of(style), compose.drawn_sequences(style))
    shang = composer.font.glyph("尙")
    assert shang is not None
    assert composer._xiao_agrees(shang, compose.parse("⿱𡭔冋"))
    assert not composer._xiao_agrees(shang, compose.parse("⿱小冋"))
    assert composer.by_sequence.get("⿱𡭔冋") == "尙"
    assert composer.by_sequence.get("⿱小冋") != "尙"

    # Bottom position: 糸 has hookless bottom in sans/serif, 京/示/尒 have hooked bottom.
    silk = composer.font.glyph("糸")
    jing = composer.font.glyph("京")
    assert silk is not None and jing is not None
    assert composer._xiao_agrees(silk, compose.parse("⿱幺𡭔"))
    assert not composer._xiao_agrees(silk, compose.parse("⿱幺小"))
    assert composer._xiao_agrees(jing, compose.parse("⿳亠口小"))
    assert not composer._xiao_agrees(jing, compose.parse("⿳亠口𡭔"))
