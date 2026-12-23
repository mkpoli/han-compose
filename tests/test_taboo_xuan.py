"""𥩚 (U+25A5A) draws ⿰立玄 (with final dot 丶) across faces, never the Kangxi taboo form ⿰立𤣥."""

from types import SimpleNamespace

import numpy as np

from han_compose import compose


def _box_part(size: int = 100) -> compose.Part:
    points = np.array([[0, 0], [size, 0], [size, size], [0, size]], float)
    return compose.Part([compose.Contour(ops=[], light=points, heavy=points)])


def _font(chars: list[str]) -> SimpleNamespace:
    glyphs = {ch: _box_part() for ch in chars}
    return SimpleNamespace(
        glyph=lambda ch: glyphs.get(ch),
        has=lambda ch: ch in glyphs,
        own=lambda ch: ch in glyphs,
        style=None,
    )


def test_taboo_xuan_rejects_u25a5a_glyph() -> None:
    font = _font(["立", "玄", "𤣥", "𥩚"])
    composer = compose.Composer(font, {"𥩚": "⿰立𤣥"}, hosted=False, weighted=False)

    taboo = composer.compose("⿰立𤣥")
    assert [p.origin for p in taboo] == ["glyph 立", "glyph 𤣥"]

    # Standalone 𥩚 still draws its own glyph.
    assert [p.origin for p in composer.compose("𥩚")] == ["glyph 𥩚"]


def test_dotted_xuan_keeps_u25a5a_glyph() -> None:
    font = _font(["立", "玄", "𤣥", "𥩚"])
    composer = compose.Composer(font, {"𥩚": "⿰立玄"}, hosted=False, weighted=False)

    assert [p.origin for p in composer.compose("⿰立玄")] == ["glyph 𥩚"]


def test_u25a5a_is_rejected_as_taboo_xuan_host() -> None:
    font = _font(["立", "玄", "𤣥", "𥩚"])
    composer = compose.Composer(font, {"𥩚": "⿰立𤣥"}, hosted=True, weighted=False)

    assert composer._host_node("𥩚", compose.parse("⿰立𤣥"), ()) is None


def test_glyphless_taboo_xuan_falls_back_to_subtraction() -> None:
    font = _font(["玄", "丶"])
    composer = compose.Composer(font, {}, hosted=False, weighted=False)

    drawn = composer.compose("𤣥")
    assert [p.origin for p in drawn] == ["glyph 玄", "glyph 丶"]
    assert drawn[1].cut is True

