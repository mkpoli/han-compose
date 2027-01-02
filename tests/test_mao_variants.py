"""Tests for native 冒 E0101 / E0103 variants across all six faces in Python."""
import pytest

from han_compose import compose as C

ALL_STYLES = ("sans", "serif", "woodblock", "fangsong", "regular", "pen-writing")
JOINED = "冒\U000E0101"
DETACHED = "冒\U000E0103"


@pytest.mark.parametrize("style", ALL_STYLES)
def test_mao_variants_native_across_all_faces(style):
    font = C.Font.of(style)
    assert font.own(JOINED)
    assert font.own(DETACHED)
    assert font.has(JOINED)
    assert font.has(DETACHED)

    g1 = font.glyph(JOINED)
    g3 = font.glyph(DETACHED)
    assert g1 is not None and g3 is not None
    assert all(not c.foreign for c in g1.contours)
    assert all(not c.foreign for c in g3.contours)

    if style in ("sans", "serif"):
        bars1 = [c.box for c in g1.contours if c.box[1] > 450 and c.box[3] - c.box[1] < 140]
        bars3 = [c.box for c in g3.contours if c.box[1] > 450 and c.box[3] - c.box[1] < 140]
        assert len(bars1) == 2 and len(bars3) == 2
        for b1, b3 in zip(bars1, bars3, strict=True):
            assert b3[0] > b1[0] + 50
            assert abs(b3[2] - b1[2]) < 1.0
    else:
        upper1 = [c for c in g1.contours if c.box[1] > 390]
        upper3 = [c for c in g3.contours if c.box[1] > 390]
        assert len(upper1) == 1
        assert len(upper3) == 3

    # Composer honors synthetic donor exclusions (冒, plus 二 in pen-writing).
    donors = ("冒", "二") if style == "pen-writing" else ("冒",)
    for donor in donors:
        composer = C.Composer(font, {}, hosted=False, weighted=False, exclude={donor})
        with pytest.raises(LookupError):
            composer.compose("⿰巾" + DETACHED)

