"""The gaps of an enclosing part, in the order a numbered enclosure (⿴[k], ⿵[k], ⿶[k], ⿷[k], ⿼[k])
counts them. The counterpart of `indexedEnclosureRooms` in js/src/parameterized.js."""

import re
from dataclasses import dataclass

import numpy as np

_INDEX = re.compile(r"[0-9]+")
#: A gap under this share of the largest one is the space between two strokes, and no gap to fill.
_LEAST_SHARE = 0.16
_MOST_TRIES = 24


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
        if a.c1 <= b.c0 or b.c1 <= a.c0:
            return inked(min(a.r0, b.r0), max(a.r1, b.r1), min(a.c1, b.c1), max(a.c0, b.c0))
        if a.r1 <= b.r0 or b.r1 <= a.r0:
            return inked(min(a.r1, b.r1), max(a.r0, b.r0), min(a.c0, b.c0), max(a.c1, b.c1))
        return False

    blocked = grown.astype(bool)
    gaps: list[Gap] = []
    for _ in range(_MOST_TRIES):
        gap = largest(blocked)
        if gap is None or gaps and (gap.area < gaps[0].area * _LEAST_SHARE or gap.area < 4):
            break
        blocked[gap.r0:gap.r1, gap.c0:gap.c1] = True
        if all(parted(gap, other) for other in gaps):
            gaps.append(gap)
    return _in_order(gaps, op)


def _in_order(gaps: list[Gap], op: str) -> list[Gap]:
    """Left to right for ⿵ and ⿶, top to bottom for ⿷ and ⿼. For ⿴ by columns, each from the top:
    of three or more columns the middle one comes first."""
    if op in "⿵⿶":
        return sorted(gaps, key=lambda g: (g.across, g.down))
    if op in "⿷⿼":
        return sorted(gaps, key=lambda g: (g.down, g.across))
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
