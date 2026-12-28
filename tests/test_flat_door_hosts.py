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


def _block(left, bottom, right, top):
    ops = [("moveTo", 1, False)] + [("lineTo", 1, False)] * 3
    points = compose.np.array([(left, bottom), (left, top), (right, top), (right, bottom)], dtype=float)
    box = (left, bottom, right, top)
    return compose.Placed(compose.Part([compose.Contour(ops, points, points)]), box, box)


@pytest.mark.parametrize(("right", "clear"), [("扇", True), ("扁", False)])
def test_the_bar_of_a_flat_door_clears_a_corner_just_below_its_end(font, right, clear):
    composer = compose.Composer(font, {}, weighted=False)
    left, bar = _block(80, 100, 340, 720), _block(320, 740, 960, 780)
    composer._space(0, [[left], [bar, _block(420, 0, 960, 600)]], ["口", right])
    assert (bar.target[0] > left.target[2]) is clear
