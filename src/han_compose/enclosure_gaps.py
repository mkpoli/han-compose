"""The gaps of an enclosing part, in the order a numbered enclosure (⿴[k], ⿵[k], ⿶[k], ⿷[k], ⿼[k])
counts them. The counterpart of `indexedEnclosureRooms` in js/src/parameterized.js."""

import re
from collections.abc import Callable
from dataclasses import dataclass

import numpy as np

_INDEX = re.compile(r"[0-9]+")
#: A gap under this share of the largest one is the space between two strokes, and no gap to fill.
_LEAST_SHARE = 0.16
_MOST_TRIES = 24
#: The share of a frame at its open side in which no gap begins: only stroke tips stand round a box there.
_MOUTH = 0.15


@dataclass(frozen=True)
class Gap:
    """An empty box of the raster: rows r0 to r1 from the top, columns c0 to c1."""

    r0: int
    r1: int
    c0: int
    c1: int

    @property
    def area(self) -> int:
        return (self.r1 - self.r0) * (self.c1 - self.c0)

    @property
    def across(self) -> int:
        return self.c0 + self.c1

    @property
    def down(self) -> int:
        return self.r0 + self.r1


def gap_index(note: str) -> int | None:
    """The number a modifier gives, or None where it says something else."""
    return int(note) if _INDEX.fullmatch(note) else None


def enclosure_gaps(ink: np.ndarray, grown: np.ndarray, op: str, sides: str) -> list[Gap]:
    """The gaps `ink` closes on `sides`, parted from each other by ink, in the order of Bai-IDS §6.6.
    `grown` is the ink with the clearance a part keeps from it."""
    size = ink.shape[0]
    if not ink.any():
        return []
    sums = np.pad(ink.astype(np.int64), ((1, 0), (1, 0))).cumsum(0).cumsum(1)

    def inked(r0: int, r1: int, c0: int, c1: int) -> bool:
        return r1 > r0 and c1 > c0 and sums[r1, c1] - sums[r0, c1] - sums[r1, c0] + sums[r0, c0] > 0

    rows, cols = np.flatnonzero(ink.any(1)), np.flatnonzero(ink.any(0))
    row_min, row_max = 0 if "T" in sides else int(rows[0]), size if "B" in sides else int(rows[-1]) + 1
    col_min, col_max = 0 if "L" in sides else int(cols[0]), size if "R" in sides else int(cols[-1]) + 1

    def closed(gap: Gap) -> bool:
        walls = {"L": (gap.r0, gap.r1, 0, gap.c0), "R": (gap.r0, gap.r1, gap.c1, size),
                 "T": (0, gap.r0, gap.c0, gap.c1), "B": (gap.r1, size, gap.c0, gap.c1)}
        return all(inked(*walls[side]) for side in sides)

    top, foot, left_edge, right_edge = int(rows[0]), int(rows[-1]) + 1, int(cols[0]), int(cols[-1]) + 1
    down, across = _MOUTH * (foot - top), _MOUTH * (right_edge - left_edge)

    def at_mouth(gap: Gap) -> bool:
        return (op == "⿵" and gap.r0 > foot - down or op == "⿶" and gap.r1 < top + down
                or op == "⿷" and gap.c0 > right_edge - across or op == "⿼" and gap.c1 < left_edge + across)

    def largest(blocked: np.ndarray) -> Gap | None:
        best: Gap | None = None
        heights = [0] * size
        for row in range(row_min, row_max):
            line = blocked[row]
            heights = [0 if line[c] else heights[c] + 1 for c in range(size)]
            stack: list[int] = []
            for col in range(col_min, col_max + 1):
                here = heights[col] if col < col_max else 0
                while stack and heights[stack[-1]] >= here:
                    height = heights[stack.pop()]
                    left = stack[-1] + 1 if stack else col_min
                    if not height or col == left:
                        continue
                    gap = Gap(row - height + 1, row + 1, left, col)
                    if (best is None or gap.area > best.area) and closed(gap):
                        best = gap
                stack.append(col)
        return best

    def parted(a: Gap, b: Gap) -> bool:
        # Boxes that lie corner to corner can be parted by a stroke either way.
        beside, above = a.c1 <= b.c0 or b.c1 <= a.c0, a.r1 <= b.r0 or b.r1 <= a.r0
        return (beside and inked(min(a.r0, b.r0), max(a.r1, b.r1), min(a.c1, b.c1), max(a.c0, b.c0))
                or above and inked(min(a.r1, b.r1), max(a.r0, b.r0), min(a.c0, b.c0), max(a.c1, b.c1)))

    blocked = grown.astype(bool)
    gaps: list[Gap] = []
    for _ in range(_MOST_TRIES):
        gap = largest(blocked)
        if gap is None or gaps and (gap.area < gaps[0].area * _LEAST_SHARE or gap.area < 4):
            break
        blocked[gap.r0:gap.r1, gap.c0:gap.c1] = True
        if all(parted(gap, other) for other in gaps):
            gaps.append(gap)
    return _in_order([gap for gap in gaps if not at_mouth(gap)], op)


def _in_lines(gaps: list[Gap], over: Callable[[Gap], tuple[int, int]],
              along: Callable[[Gap], tuple[int, int]]) -> list[Gap]:
    """Gaps line by line: those that share at least half of the wider one's extent `over` the lines
    stand in one, ordered `along` it."""
    lines: list[list[Gap]] = []
    for gap in sorted(gaps, key=lambda g: (sum(over(g)), sum(along(g)))):
        a0, a1 = over(gap)
        for line in lines:
            b0, b1 = over(line[0])
            if min(a1, b1) - max(a0, b0) >= 0.5 * max(a1 - a0, b1 - b0):
                line.append(gap)
                break
        else:
            lines.append([gap])
    return [gap for line in lines for gap in sorted(line, key=lambda g: sum(along(g)))]


def _in_order(gaps: list[Gap], op: str) -> list[Gap]:
    """By columns from the left for ⿵ and ⿶, each from the top; by rows from the top for ⿷ and ⿼, each
    from the left. For ⿴ by columns, each from the top: of three or more columns the middle one
    comes first."""
    if op in "⿵⿶":
        return _in_lines(gaps, lambda g: (g.c0, g.c1), lambda g: (g.r0, g.r1))
    if op in "⿷⿼":
        return _in_lines(gaps, lambda g: (g.r0, g.r1), lambda g: (g.c0, g.c1))
    columns: list[list[Gap]] = []
    for gap in sorted(gaps, key=lambda g: g.across):
        for column in columns:
            c0, c1 = min(g.c0 for g in column), max(g.c1 for g in column)
            if min(c1, gap.c1) - max(c0, gap.c0) >= 0.3 * min(c1 - c0, gap.c1 - gap.c0):
                column.append(gap)
                break
        else:
            columns.append([gap])
    if len(columns) >= 3:
        columns.insert(0, columns.pop(len(columns) // 2))
    return [gap for column in columns for gap in sorted(column, key=lambda g: g.down)]
