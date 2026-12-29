"""A registered form named as a part is drawn from its description where the face has no outline of it."""

from types import SimpleNamespace

import numpy as np
import pytest

from han_compose import compose

XUE, BI, BA, SUI = "穴\U000e0101", "鼻\U000e0101", "八\U000e0100", "㒸\U000e0100"


def _composer(*chars: str, **options) -> compose.Composer:
    points = np.array([[0, 0], [100, 0], [100, 100], [0, 100]], float)
    glyphs = {ch: compose.Part([compose.Contour(ops=[], light=points, heavy=points)]) for ch in chars}
    font = SimpleNamespace(glyph=glyphs.get, has=glyphs.__contains__, own=glyphs.__contains__, style=None)
    return compose.Composer(font, {}, hosted=False, weighted=False, **options)


def _origins(composer: compose.Composer, sequence: str) -> list[str]:
    return [p.origin for p in composer.compose(sequence)]


def test_a_form_without_an_outline_is_drawn_from_its_description() -> None:
    assert _origins(_composer(*"宀八"), XUE) == ["glyph 宀", "glyph 八"]
    assert _origins(_composer(*"宀八工"), f"⿱{XUE}工") == ["glyph 宀", "glyph 八", "glyph 工"]


def test_the_outline_of_the_face_comes_first() -> None:
    assert _origins(_composer(BI, *"自畀"), BI) == [f"glyph {BI}"]


def test_a_face_without_the_falling_stroke_takes_its_own_flat_headed_ba() -> None:
    assert _origins(_composer(*"丿乁八豕"), SUI) == ["glyph 丿", "glyph 乁", "glyph 豕"]
    assert _origins(_composer(*"丿八豕"), SUI) == [f"glyph {BA}", "glyph 豕"]


def test_an_excluded_form_and_one_whose_parts_are_missing_raise() -> None:
    with pytest.raises(LookupError):
        _composer(*"宀八", exclude={XUE}).compose(XUE)
    with pytest.raises(LookupError):
        _composer("宀").compose(XUE)
    with pytest.raises(LookupError):
        _composer(*"宀八", exclude={"八"}).compose(XUE)
    with pytest.raises(LookupError):
        _composer(*"丿八", exclude={"八"}).compose(BA)


def test_excluding_plain_ba_leaves_the_registered_one() -> None:
    assert _origins(_composer(BA, *"八豕", exclude={"八"}), SUI) == [f"glyph {BA}", "glyph 豕"]
