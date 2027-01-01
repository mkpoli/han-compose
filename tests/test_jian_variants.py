"""Tests for native six-face 幵 E0102/E0103 outlines in Python (zero foreign font fallback)."""

import pytest

from han_compose import compose as C

RISING = "幵\U000e0102"
LEVEL = "幵\U000e0103"
ALL_FACES = ("sans", "serif", "woodblock", "fangsong", "regular", "pen-writing")


def _rise(part: C.Part) -> float:
    left = next(c for c in part.contours if c.light[:, 0].max() < 500)
    ys_left = [float(y) for x, y in left.light if 180 < y < 590 and x < 170]
    ys_right = [float(y) for x, y in left.light if 180 < y < 590 and x > 394]
    assert ys_left and ys_right
    return max(ys_right) - max(ys_left)


@pytest.mark.parametrize("style", ALL_FACES)
def test_jian_variants_all_six_faces_are_native_and_distinct(style: str):
    rising = C._jian_variant_part(style, RISING)
    level = C._jian_variant_part(style, LEVEL)
    assert rising is not None and level is not None
    assert all(not c.foreign for c in rising.contours)
    assert all(not c.foreign for c in level.contours)
    assert _rise(rising) - _rise(level) > 50


def test_jian_variants_ignore_unselected_and_unknown_styles():
    for key in ("幵", "幵\U000e0100", "幵\U000e0101", "开"):
        assert C._jian_variant_part("regular", key) is None
    assert C._jian_variant_part("unknown-face", RISING) is None


@pytest.mark.parametrize("style", ALL_FACES)
def test_python_composer_respects_donor_exclusions(style: str):
    font = C.Font.__new__(C.Font)
    font.style_name, font.style = style, C.STYLES[style]
    font.cmap, font.variants, font._parts, font.fallbacks = {}, {}, {}, []
    for key in (RISING, LEVEL):
        rising = key == RISING
        takes_foot = style != "woodblock" or not rising
        assert C.Composer(font, {}, exclude=set(), hosted=False, weighted=False)._leaf_glyph(key) is not None
        assert C.Composer(font, {}, exclude={key}, hosted=False, weighted=False)._leaf_glyph(key) is None
        if style != "fangsong":
            assert C.Composer(font, {}, exclude={"幵"}, hosted=False, weighted=False)._leaf_glyph(key) is None
        if takes_foot:
            assert C.Composer(font, {}, exclude={"开"}, hosted=False, weighted=False)._leaf_glyph(key) is None
