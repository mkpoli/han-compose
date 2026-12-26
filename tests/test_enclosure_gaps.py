import numpy as np
import pytest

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
