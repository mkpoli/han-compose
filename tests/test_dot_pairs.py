from pathlib import Path

import pytest

from han_compose import compose as C
from han_compose.vocab import cache_root


@pytest.mark.parametrize("style", ["sans", "serif"])
def test_dot_orientation_and_independent_sides(style):
    path = Path(cache_root()) / "fonts" / C.STYLES[style].font.file
    if not path.is_file():
        pytest.skip("native font is not cached")
    composer = C.Composer(C.Font(path, style=style), {})
    for pair, hosts in (("氵半", ("伴", "泮")), ("氵肖", ("消", "消\U000e0101")),
                        ("金肖", ("消", "銷")), ("立肖", ("䇌", "䇌"))):
        shapes = []
        for i in range(4):
            parts = composer.compose("⿰" + pair + chr(0xE0100 + i))
            assert len(parts) == 2
            assert parts[1].origin == "host " + hosts[i % 2]
            assert not (C.raster(parts[:1], 512) & C.raster(parts[1:], 512)).any()
            shapes.append(C.svg_path(parts))
        assert shapes[:2] == shapes[2:]
        assert shapes[0] != shapes[1]
    composer.exclude.add("泮")
    assert composer.compose("⿰氵半\U000e0101")[1].origin != "host 泮"


def test_nested_row_keeps_its_leaf_offsets_and_exclusions(monkeypatch):
    from han_compose.dot_pairs import prepare_pairs

    path = cache_root() / "fonts" / C.STYLES["sans"].font.file
    if not path.is_file():
        pytest.skip("native font is not cached")
    composer = C.Composer(C.Font(path, style="sans"), {})
    tree = C.parse("⿱木⿰氵肖\U000e0103")
    canonical, pairs = prepare_pairs(tree, composer)
    assert canonical == C.parse("⿱木⿰氵肖\U000e0101")
    assert len(pairs) == 1
    offset, (parts, borrowed) = pairs[0]
    assert offset == 1 and not borrowed
    assert [p.origin for p in parts] == ["host 消\U000e0101"] * 2
    composer.exclude.add("肖\U000e0103")
    assert prepare_pairs(tree, composer) == (tree, [])
    composer.exclude.clear()
    monkeypatch.setitem(composer.font.variants, (ord("肖"), 0xE0103), composer.font._name("肖"))
    original, prepared = prepare_pairs(tree, composer)
    assert original == tree and len(prepared) == 1
    mirrored = C.parse("⿰氵⿾肖\U000e0101")
    assert prepare_pairs(mirrored, composer) == (mirrored, [])


@pytest.mark.parametrize("style", ["sans", "serif"])
def test_both_dot_directions_share_the_narrow_body_of_䇌(style):
    from dataclasses import replace

    path = cache_root() / "fonts" / C.STYLES[style].font.file
    if not path.is_file():
        pytest.skip("native font is not cached")
    composer = C.Composer(C.Font(path, style=style), {})
    base, alternate = [composer.compose("⿰立肖" + chr(0xE0100 + i))[1] for i in (0, 1)]
    assert alternate.source == base.source
    dots, body = [], []
    for a, b in zip(base.part.contours, alternate.part.contours, strict=True):
        if a is b:
            body.append(b)
        else:
            assert min(a.box[1], b.box[1]) > 500
            dots.append(b)
    assert len(dots) == 2 and len(body) == 5
    masks = [C.raster([replace(alternate, part=C.Part(group))], 1024) for group in (dots, body)]
    assert not (masks[0] & masks[1]).any()
    composer.exclude.add("消")
    assert composer.compose("⿰立肖\U000e0101")[1].origin != "host 䇌"


def test_no_selector_rewrite_when_outward_dots_are_unavailable(monkeypatch):
    from han_compose.dot_pairs import prepare_pairs

    path = cache_root() / "fonts" / C.STYLES["sans"].font.file
    if not path.is_file():
        pytest.skip("native font is not cached")
    composer = C.Composer(C.Font(path, style="sans"), {})
    own = composer._own_glyph
    monkeypatch.setattr(composer, "_own_glyph", lambda key: own("消" if key == "消\U000e0101" else key))
    for left in "氵立":
        tree = C.parse("⿰" + left + "肖\U000e0103")
        assert prepare_pairs(tree, composer) == (tree, [])
    composer.hosted = False
    assert composer.compose("⿰立肖\U000e0100")[1].origin != "host 䇌"
