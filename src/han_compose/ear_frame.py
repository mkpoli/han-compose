"""Upper-right ear enclosure (⿹耳X, as in 聽's left half ⿹耳𤣩 / ⿹耳𡈼, ⿹耳王, ⿹耳一).
Standalone 耳 in some faces (notably sans and serif) sets its rising bottom bar ㇀ near the foot of
its right stem, leaving too little room below ㇀ for a held part; and for a flat part like 一 the
generic layout search can tuck it into a middle counter or outside 耳. Raising 耳's upper body when
needed and seating the held part in the lower-left pocket under ㇀ and left of the descending right
stem keeps every ⿹耳X legible across all six faces. `ear-frame.js` is the same in JavaScript."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass

import numpy as np

from .filled_frames import Box, _runs

#: Minimum share of 耳's height reserved below ㇀'s lowest point for a full held part (cf. native 聽: 0.44–0.47).
POCKET_FLOOR = 0.44
#: Minimum pocket floor for a single flat/rising bar (e.g. 一/㇀), keeping 耳 uncrushed with room for a rising 提.
POCKET_FLOOR_FLAT = 0.25
#: Clearance from the descending right stem and from the underside of ㇀, in stem widths and frame shares.
CLEAR_X, LEAST_CLEAR_X = 0.45, 0.04
CLEAR_Y, LEAST_CLEAR_Y = 0.35, 0.03
#: Left and bottom insets of the pocket from 耳's ink, matching native 聽 (stem extends slightly past the held foot).
LEFT_INSET = 0.02
BOTTOM_INSET = 0.04


@dataclass
class EarPocket:
    """How 耳 is lifted (if needed) and the lower-left pocket left for the held part."""

    #: Displacement (dx, dy) for a point (x, y) of 耳's drawn outline.
    move: Callable[[float, float], tuple[float, float]]
    #: Whether 耳's contours actually need to be lifted.
    lifted: bool
    #: The lower-left room under ㇀ and to the left of 耳's descending right stem.
    room: Box
    #: Upper y bound under the rising right end of 耳's ㇀, for a parallel rising 提 below it.
    rise_top: float


def ear_pocket(rings: list[np.ndarray], floor: float = POCKET_FLOOR, stretch: float = 1.0) -> EarPocket | None:
    """Measure 耳's descending right stem and the underside of its rising ㇀ bar from its flattened
    ink (`rings`, y up), returning the piecewise-linear lift (when ㇀ sits too low) and the pocket
    room for the enclosed part. None if the ink does not show 耳's descending right stem and bar."""
    if not rings:
        return None
    points = np.concatenate(rings)
    (x0, y0), (x1, y1) = points.min(axis=0), points.max(axis=0)
    x0, y0, x1, y1 = float(x0), float(y0), float(x1), float(y1)
    w, h = x1 - x0, y1 - y0
    if not (w > 0 and h > 0):
        return None

    # Locate the descending right vertical stem near the foot of 耳.
    stem_runs = []
    for frac in (0.04, 0.07, 0.10):
        runs = _runs(rings, 0, y0 + frac * h)
        if runs:
            r = runs[-1]
            if r[0] > x0 + 0.45 * w:
                stem_runs.append(r)
    if not stem_runs:
        return None
    stem_l = min(r[0] for r in stem_runs)
    stem_r = max(r[1] for r in stem_runs)
    stem_w = max(stem_r - stem_l, 0.04 * w)

    # Scan vertically across the full left span to the descending right stem to find the underside of ㇀.
    scan_x0 = x0
    scan_x1 = stem_l - 0.05 * w
    if scan_x1 <= scan_x0:
        return None
    lows = []
    right_lows = []
    for k in range(16):
        x = scan_x0 + (scan_x1 - scan_x0) * k / 15
        col = _runs(rings, 1, x)
        # Ignore any stray tiny noise below y0; take the lowest ink run at this x.
        if col:
            lows.append(col[0][0])
            if k >= 10:
                right_lows.append(col[0][0])
    if not lows:
        return None
    ti_min = min(lows)
    # Sanity check: ㇀ must be above y0 and well below the top bar.
    if ti_min <= y0 + 0.02 * h or ti_min >= y0 + 0.70 * h:
        return None
    ti_right = max(right_lows) if right_lows else ti_min

    target_floor = y0 + floor * h
    lifted = ti_min < target_floor
    if lifted:
        # Move the four bars together with their terminals. Spend the lift in the
        # three counters, reserving a fifth of each gap for the final weight pass.
        lift = target_floor - ti_min
        columns = (_runs(rings, 1, x0 + w * f) for f in (0.50, 0.45, 0.55, 0.40, 0.60))
        bars = next((col for col in columns if len(col) == 4), [])
        gaps = [(a[1], b[0]) for a, b in zip(bars, bars[1:])]
        # Protect the high end of 提, including any tip past the stem.
        if not gaps or gaps[0][0] < ti_min:
            return None
        for k in range(1, 17):
            column = _runs(rings, 1, x0 + w * min(1 - 1e-9, 0.5 + k / 32))
            if column and column[0][0] >= ti_min and column[0][1] < gaps[0][1]:
                gaps[0] = (max(gaps[0][0], column[0][1]), gaps[0][1])
        space = sum(b - a for a, b in gaps)
        if lift > 0.80 * space:
            return None

        # In a widened left radical, put the extra width mainly between the walls.
        walls = _runs(rings, 0, sum(gaps[1]) / 2) if gaps and stretch > 1 else []

        def dx(x: float) -> float:
            if len(walls) != 2 or walls[1][0] <= walls[0][1]:
                return 0.0
            a, b = walls[0][1], walls[1][0]
            b = min(b, max(foot, (a + b) / 2))
            return 0.30 * (1 - 1 / stretch) * (x0 + w * max(0.0, min(1.0, (x - a) / (b - a))) - x)

        foot = stem_l
        stem_l += dx(stem_l)

        def move(x: float, y: float) -> tuple[float, float]:
            # Keep the foot close to its original length as the shaft grows.
            if y < ti_min:
                return dx(x), lift * max(0.0, (y - y0) / (ti_min - y0)) ** 3
            above = sum(max(0.0, b - max(a, y)) for a, b in gaps)
            return dx(x), lift * above / space

        pocket_top = target_floor
        pocket_right_top = ti_right + move(0, ti_right)[1]
    else:
        def move(_x: float, _y: float) -> tuple[float, float]:
            return 0.0, 0.0

        pocket_top = ti_min
        pocket_right_top = ti_right

    clear_x = max(CLEAR_X * stem_w, LEAST_CLEAR_X * w)
    clear_y = max(CLEAR_Y * stem_w, LEAST_CLEAR_Y * h)
    rx0 = x0 + LEFT_INSET * w
    rx1 = stem_l - clear_x
    ry0 = y0 + BOTTOM_INSET * h
    ry1 = pocket_top - clear_y
    rise_top = max(ry1, pocket_right_top - clear_y)
    if rx1 <= rx0 + 0.10 * w or ry1 <= ry0 + 0.08 * h:
        return None
    return EarPocket(move=move, lifted=lifted, room=(rx0, ry0, rx1, ry1), rise_top=rise_top)
