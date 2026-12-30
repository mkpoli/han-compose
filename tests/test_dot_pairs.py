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
                        ("金肖", ("消", "銷")), ("立肖", ("䇌", "消\U000e0101"))):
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
