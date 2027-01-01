"""The woodblock font has no kana: its katakana are the paired outlines the browser composer reads."""

from types import SimpleNamespace

from han_compose import compose, web_export
from han_compose.marks import woodblock_katakana


def _font(style: str, drawn: str = "") -> compose.Font:
    font = object.__new__(compose.Font)
    font.style, font.style_name, font.fallbacks, font._parts = SimpleNamespace(name=style, kindred=False), style, [], {}
    font._name = lambda char: "glyph" if char in drawn else None
    return font


def test_a_flat_katakana_keeps_its_height() -> None:
    glyph = _font("woodblock").glyph("ユ")
    x0, y0, x1, y1 = glyph.box
    assert (y1 - y0) / (x1 - x0) < 0.7
    assert all(contour.width is not None for contour in glyph.contours)


def test_the_lent_katakana_are_of_the_fonts_design_but_no_source_of_pieces() -> None:
    font = _font("woodblock")
    for char in "ユエコニロヨハ":
        assert font.glyph(char) is not None and font.own(char) and font.kindred(char)
        assert not font.has(char)


def test_an_export_holds_none_of_them() -> None:
    font = _font("woodblock")
    assert font.glyph("ユ") is not None
    composer = SimpleNamespace(font=font, _index=({}, {}), kvg=None)
    web_export._load_font_caches(composer)
    assert font.glyph("ユ") is None and not font.own("ユ")


def test_only_the_woodblock_style_and_only_katakana_are_lent() -> None:
    assert _font("serif").glyph("ユ") is None
    assert _font("woodblock").glyph("木") is None
    assert _font("woodblock", "ユ").lent_kana("ユ") is None
    assert woodblock_katakana("木") is None
