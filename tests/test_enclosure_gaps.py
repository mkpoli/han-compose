import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import compose_ids
from han_compose._raster import grown_mask
from han_compose.enclosure_gaps import enclosure_gaps, gap_index

SIZE = 48


def drawn(*bars: tuple[int, int, int, int]) -> np.ndarray:
    ink = np.zeros((SIZE, SIZE), dtype=bool)
    for r0, r1, c0, c1 in bars:
        ink[r0:r1, c0:c1] = True
    return ink


LEFT, RIGHT, TOP, FOOT = (4, 44, 4, 7), (4, 44, 41, 44), (4, 7, 4, 44), (41, 44, 4, 44)
ACROSS, DOWN = (22, 25, 4, 44), (4, 44, 22, 25)


def centres(ink: np.ndarray, op: str, sides: str) -> list[tuple[str, str]]:
    """Each gap by where it lies: top, middle or foot, and left, middle or right."""
    def third(total: int, names: tuple[str, str, str]) -> str:
        return names[0] if total < SIZE - 8 else names[2] if total > SIZE + 8 else names[1]

    return [(third(g.down, ("top", "middle", "foot")), third(g.across, ("left", "middle", "right")))
            for g in enclosure_gaps(ink, grown_mask(ink, 1), op, sides)]


@pytest.mark.parametrize(("bars", "op", "sides", "expected"), [
    ((LEFT, RIGHT, TOP, FOOT), "⿴", "LRBT", [("middle", "middle")]),
    ((LEFT, RIGHT, TOP, FOOT, ACROSS), "⿴", "LRBT", [("top", "middle"), ("foot", "middle")]),
    ((LEFT, RIGHT, TOP, FOOT, ACROSS, DOWN), "⿴", "LRBT",
     [("top", "left"), ("foot", "left"), ("top", "right"), ("foot", "right")]),
    # Of three columns the middle one comes first.
    ((LEFT, RIGHT, TOP, FOOT, (4, 44, 15, 18), (4, 44, 30, 33)), "⿴", "LRBT",
     [("middle", "middle"), ("middle", "left"), ("middle", "right")]),
    ((LEFT, RIGHT, TOP, DOWN), "⿵", "LRT", [("middle", "left"), ("middle", "right")]),
    ((LEFT, RIGHT, FOOT, DOWN), "⿶", "LRB", [("middle", "left"), ("middle", "right")]),
    # Two gaps of one column, the lower a little to the left, as in 戌.
    ((LEFT, RIGHT, TOP, (4, 44, 28, 31), (22, 25, 4, 25), (22, 44, 22, 25)), "⿵", "LRT",
     [("top", "left"), ("foot", "left"), ("middle", "right")]),
    # Two gaps corner to corner, parted only by the bar between their rows.
    ((LEFT, RIGHT, TOP, ACROSS, (7, 22, 25, 41), (25, 44, 7, 23)), "⿵", "LRT", [("top", "left"), ("foot", "right")]),
    ((LEFT, TOP, FOOT, ACROSS), "⿷", "LBT", [("top", "middle"), ("foot", "middle")]),
])
def test_the_gaps_are_counted_in_order(bars, op, sides, expected):
    assert centres(drawn(*bars), op, sides) == expected


def test_a_frame_open_on_a_closed_side_has_no_gap():
    assert centres(drawn(LEFT, TOP), "⿴", "LRBT") == []
    assert enclosure_gaps(drawn(), drawn(), "⿴", "LRBT") == []


@pytest.mark.parametrize(("note", "index"), [("0", 0), ("12", 12), ("-1", None), ("x", None), ("1:", None), ("", None), ("１", None)])
def test_only_a_plain_number_names_a_gap(note, index):
    assert gap_index(note) == index


def lies(seq: str, style: str) -> list[tuple[float, float]]:
    """The middle of each held part, as shares of the frame's box, y up."""
    frame, *held = compose_ids._composer(style).compose(seq)
    x0, y0, x1, y1 = frame.target
    return [(((p.target[0] + p.target[2]) / 2 - x0) / (x1 - x0), ((p.target[1] + p.target[3]) / 2 - y0) / (y1 - y0)) for p in held]


@pytest.mark.parametrize("style", ["sans", "woodblock", "fangsong"])
def test_a_part_goes_in_the_gap_its_number_names(style):
    (_, upper), = lies("⿴[0]日丶", style)
    (_, lower), = lies("⿴[1]日丶", style)
    assert upper > 0.55 > 0.5 > lower
    (left, _), (middle, _), (right, _) = (lies(f"⿵[{k}]⺵丶", style)[0] for k in range(3))
    assert left < 0.35 < middle < 0.65 < right


@pytest.mark.parametrize("style", ["sans", "serif", "woodblock", "fangsong", "regular", "pen-writing"])
def test_the_gaps_of_xu_are_counted_from_the_top(style):
    c = compose_ids._composer(style)
    above, below = c._gaps("⿵", c._node("戌", (0, -120, 1000, 880)), (0, -120, 1000, 880))[:2]
    assert above[1] > below[3] and max(above[2], below[2]) < 600


@pytest.mark.parametrize("style", ["sans", "woodblock", "fangsong"])
def test_nested_numbers_are_counted_on_the_bare_frame(style):
    (_, mouth), (_, bar) = lies("⿴[1]⿴[0]日口一", style)
    assert mouth > 0.55 and bar < 0.45
