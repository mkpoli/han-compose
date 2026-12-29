"""The woodblock font has no kana: its katakana are the paired outlines the browser composer reads."""

from types import SimpleNamespace

from han_compose import compose
from han_compose.marks import woodblock_katakana


def _font(style: str, drawn: str = "") -> compose.Font:
    font = object.__new__(compose.Font)
    font.style, font.fallbacks, font._parts = SimpleNamespace(name=style, kindred=False), [], {}
    font._name = lambda char: "glyph" if char in drawn else None
    return font


def test_a_flat_katakana_keeps_its_height() -> None:
    glyph = _font("woodblock").glyph("ユ")
    x0, y0, x1, y1 = glyph.box
    assert (y1 - y0) / (x1 - x0) < 0.7
    assert all(contour.width is not None for contour in glyph.contours)


def test_the_lent_katakana_count_as_the_fonts_own() -> None:
    font = _font("woodblock")
    for char in "ユエコニロヨハ":
        assert font.has(char) and font.own(char) and font.kindred(char)


def test_only_the_woodblock_style_and_only_katakana_are_lent() -> None:
    assert not _font("serif").has("ユ")
    assert not _font("woodblock").has("木")
    assert _font("woodblock", "ユ").lent_kana("ユ") is None
    assert woodblock_katakana("木") is None
