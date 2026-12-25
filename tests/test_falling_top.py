"""The falling stroke at the head of a stack, drawn short and flat as in 重 (`han_compose.falling_top`)."""

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import compose_ids

from han_compose.falling_top import falling_top


def test_only_a_stroke_heading_a_part_is_renamed() -> None:
    def stroke(node) -> bool:
        return node in ("丿", "㇒", "一", "丶")

    assert falling_top(("⿳", "丿", "车", "一"), stroke) == ("⿳", "㇒", "车", "一")
    assert falling_top(("⿳", "丿", "丿", "丿"), stroke) is None
    assert falling_top(("⿱", "丿", "乀"), stroke) is None
    assert falling_top(("⿱", "丿", ("⿱", "丿", "丿")), stroke) is None
    assert falling_top(("⿰", "丿", "木"), stroke) is None
    assert falling_top(("⿱", "丿", ("⿹", "#(-𠃌㇉)", "一")), stroke) is None


@pytest.mark.parametrize("style", ["serif", "fangsong"])
def test_the_head_is_flat_and_the_middle_stands_on_the_bar(style: str) -> None:
    try:
        comp = compose_ids._composer(style)
    except (FileNotFoundError, OSError) as missing:
        pytest.skip(str(missing))
    fall, che, bar = (p.target for p in comp.compose("⿳丿车一"))
    assert fall[2] - fall[0] > 2.5 * (fall[3] - fall[1])
    assert che[1] < bar[3]
