"""The door check looks at the part asked for, in the spelling it is asked in."""

from pathlib import Path

import pytest

from han_compose import compose

FONT = Path(__file__).resolve().parents[1] / "cache" / "fonts" / "NotoSansCJKjp-VF-2.004.ttf"
BOX = (0, -80, 330, 850)


@pytest.fixture(scope="module")
def font():
    if not FONT.exists():
        pytest.skip("Noto Sans CJK JP is not cached")
    return compose.Font(FONT, style="sans")


def test_a_cut_beside_another_door_is_still_lent(font):
    composer = compose.Composer(font, {"掮": "⿰扌肩"}, weighted=False)
    assert [host.char for _, host, _ in composer._ranked("⿰", 0, "扌", ["肩"], BOX)] == ["掮"]
    assert composer._ranked("⿰", 1, "肩", ["扌"], BOX) == []


def test_a_spelled_out_part_is_checked_as_spelled(font):
    composer = compose.Composer(font, {"掮": "⿰扌肩", "𢵐": "⿰掮犬"}, weighted=False)
    assert composer._ranked("⿰", 0, ("⿰", "扌", "肩"), ["犬"], BOX) == []
