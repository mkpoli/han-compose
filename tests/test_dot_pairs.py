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


def test_nested_row_keeps_its_leaf_offsets_and_exclusions():
    from han_compose.dot_pairs import prepare_pairs

    tree = C.parse("⿱木⿰氵肖\U000e0103")
    canonical, pairs = prepare_pairs(tree, set())
    assert canonical == C.parse("⿱木⿰氵肖\U000e0101")
    assert pairs == [(1, (("消\U000e0101", 3), 7))]
    assert prepare_pairs(tree, {"肖\U000e0103"}) == (tree, [])
    mirrored = C.parse("⿰氵⿾肖\U000e0101")
    assert prepare_pairs(mirrored, set()) == (mirrored, [])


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
