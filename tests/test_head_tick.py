"""The falling stroke over a frame, drawn as the short tick of 舟 (`han_compose.head_tick`), and paired
stems between the legs they cross."""

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import compose_ids

from han_compose.head_tick import ticked_frame


def _compose(style: str, sequence: str):
    try:
        comp = compose_ids._composer(style)
    except (FileNotFoundError, OSError) as missing:
        pytest.skip(str(missing))
    return comp.compose(sequence)


def test_only_a_falling_stroke_over_a_frame_is_a_tick() -> None:
    def frame(node) -> bool:
        return node == "冂"

    assert ticked_frame(("⿱", "丿", "冂"), frame) == "冂"
    assert ticked_frame(("⿱", "㇒", "冂"), frame) == "冂"
    assert ticked_frame(("⿱", "丿", "木"), frame) is None
    assert ticked_frame(("⿱", "一", "冂"), frame) is None
    assert ticked_frame(("⿰", "丿", "冂"), frame) is None


@pytest.mark.parametrize("style", ["woodblock", "fangsong", "pen-writing"])
def test_the_tick_is_short_and_stands_on_the_bar(style: str) -> None:
    tick, frame = (p.target for p in _compose(style, "⿱丿冊"))
    assert tick[3] - tick[1] < 0.35 * (frame[3] - frame[1])
    assert tick[2] - tick[0] < 0.35 * (frame[2] - frame[0])
    assert frame[1] < tick[1] < frame[3]


@pytest.mark.parametrize("style", ["woodblock", "fangsong", "pen-writing"])
def test_paired_stems_stand_between_the_legs(style: str) -> None:
    frame, _, left, right = (p.target for p in _compose(style, "⿰镸⿻冄〢")[1:])
    assert frame[0] < left[0] < left[2] < right[0] < right[2] < frame[2]
    assert left[3] > frame[3]
    _, last, _, second, third = ((p.target[0] + p.target[2]) / 2 for p in _compose(style, "⿰⿻廾⿰丨丨戈")[:5])
    assert abs((third - second) - (last - third)) < 6


@pytest.mark.parametrize("style", ["woodblock", "fangsong", "pen-writing"])
@pytest.mark.parametrize("seq,skip", [("⿰木⿻𫜹⿰丨丨", 1), ("⿰木⿻⺕⿰丨丨", 1), ("⿰木⿻口⿰丨丨", 1), ("⿰木⿻三⿰丨丨", 1), ("⿳木木⿳木木⿻口⿰丨丨", 4)])
def test_paired_stems_stand_between_the_sides_of_a_body_of_bars(style: str, seq: str, skip: int) -> None:
    *own, left, right = (p.target for p in _compose(style, seq)[skip:])
    x0, x1 = min(b[0] for b in own), max(b[2] for b in own)
    first, second = ((b[0] + b[2]) / 2 for b in (left, right))
    assert x0 + 0.2 * (x1 - x0) < first < second - 0.2 * (x1 - x0)
    assert second < x1 - 0.2 * (x1 - x0)
