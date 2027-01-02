"""Native cuts and the complete spellings reported in #200."""

import pytest

from han_compose import compose as C
from han_compose.vocab import cache_root

STACK = "⿱罒𪜀"
ISSUE = [
    "⿰扌⿸厃⿱儿𢀛",
    "⿱⿱⿴𦥑同冖𤍾",
    "⿱𡥦𡥦",
    "𠮚",
    STACK,
    "⿱苦⿲⿰⿹耳舌鼻⿳⿸⿹平惡意眼⿰淨𭰏⿰⿱女子身",
]


def primary(style):
    source = C.STYLES[style].font
    path = C.ROOT / source.bundled if source.bundled else cache_root() / "fonts" / source.file
    if not path.exists():
        pytest.skip("primary font is not cached")
    return C.Font(path, [], style)


@pytest.mark.parametrize("style", ["regular", "pen-writing", "fangsong", "serif", "sans", "woodblock"])
def test_stacked_and_standalone(style):
    font = primary(style)
    composer = C.Composer(font, {})
    assert font.own("𱺵") and font.own("𪜀")
    parts = composer.compose(STACK)
    if style == "woodblock":
        assert len(parts) == 2 and len(parts[1].part.contours) == 1
        return
    top, bottom = parts
    assert top.target[1] - bottom.target[3] >= 30
    assert len(bottom.part.contours) == len(font.glyph("𪜀").contours) == 1
    for donor in font.extension("𪜀")["donors"]:
        assert font._name(donor)
        excluded = C.Composer(font, {}, exclude={donor})
        assert excluded._leaf_glyph("𪜀") is None
        with pytest.raises(LookupError):
            excluded.compose(STACK)


@pytest.mark.parametrize("style", ["regular", "pen-writing"])
def test_issue_200_without_fallbacks(style):
    font = primary(style)
    composer = C.Composer(font, {})
    for ch in "𪜀𱺵𢀛𤍾𡥦𠮚𭰏":
        assert font.has(ch) and font.own(ch)
        assert font.source_sha256(ch) == font.style.font.sha256
        assert all(font._name(donor) for donor in font.extension(ch)["donors"])
    assert len(composer.compose(ISSUE[1])) == 4
    for key in ISSUE:
        parts = composer.compose(key)
        assert C.svg_path(parts)
        assert all(not c.foreign and not c.kindred for p in parts for c in p.part.contours)
    with pytest.raises(LookupError):
        C.Composer(font, {}, exclude={"丨"}).compose("⿰木𪜀")
    plain = C.Composer(font, {}, weighted=False)
    assert all(p.weight == (0, 0) for p in plain.compose("⿱𡥦𡥦"))
    upper, lower = composer.compose("⿱𡥦𡥦")
    assert upper.target[1] > lower.target[3]
    assert upper.target[::2] == lower.target[::2]
    assert len(composer.compose(ISSUE[-1])) == 13
    with pytest.raises(LookupError):
        C.Composer(font, {}, exclude={"沐"}).compose(ISSUE[-1])


def test_cuts_do_not_apply_to_a_different_primary():
    font = C.Font.__new__(C.Font)
    font.style_name, font.sha256, font.cmap = "regular", "other", {}
    assert not font.extension("𪜀")
