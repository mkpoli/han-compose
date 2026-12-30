"""Frames whose own strokes fill the room under their bar: 両 holds 山, 兩 a pair of 入. A part set
into one with ⿵ needs that room, so the frame's own inside is raised and flattened under the bar,
its hook made small, and the part stands between them (⿵両林). `filled-frames.js` is the same in JavaScript."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass

import numpy as np

Box = tuple[float, float, float, float]

#: The frames, and whether the lowest stroke of the inside is a bar that keeps its thickness.
FILLED_FRAMES = {"両": True, "兩": False, "两": False, "㒼": False, "雨": False}

#: Shares of the height under the bar: the held part's, the hook's at most, and the least that the
#: frame's own inside keeps of what they and the space round them leave.
HELD, HOOK, INSIDE = 0.44, 0.16, 0.34
#: The stroke width of the held part, as a share of what a part of its size is drawn with, and how far
#: it may be widened to fill the room.
HELD_STROKE, WIDEN = 0.84, 1.52
#: The space round the held part, in widths of the frame's leg, and its least share of the frame's width.
CLEAR, LEAST_CLEAR = 0.45, 0.025
#: How far from a leg's ink a point still belongs to the leg, as a share of the frame's width.
LEG = 0.012


@dataclass
class Raised:
    """How the inside of a filled frame is raised."""

    #: How far a point of the frame's outlines moves right and up; the last argument says the point's
    #: outline is all inside.
    move: Callable[[float, float, bool], tuple[float, float]]
    #: Whether an outline is all inside.
    within: Callable[[np.ndarray], bool]
    #: The box left for the held part, between the legs and above the hook.
    room: Box


def held_box(box: Box, room: Box) -> Box:
    """The held part's `box` widened about its middle towards the width of `room`; a part much taller
    than wide keeps its width."""
    w, h = box[2] - box[0], box[3] - box[1]
    if w < 0.5 * h:
        return box
    half, middle = max(w, min(WIDEN * w, room[2] - room[0])) / 2, (room[0] + room[2]) / 2
    return middle - half, box[1], middle + half, box[3]


def _runs(rings: list[np.ndarray], axis: int, at: float) -> list[tuple[float, float]]:
    """The stretches of ink on the line at `at` across the rings: along x for axis 0, along y for axis 1."""
    met = []
    for ring in rings:
        a, b = ring[:, 1 - axis], np.roll(ring[:, 1 - axis], -1)
        p, q = ring[:, axis], np.roll(ring[:, axis], -1)
        for i in np.nonzero((a <= at) != (b <= at))[0]:
            met.append((float(p[i] + (at - a[i]) * (q[i] - p[i]) / (b[i] - a[i])), 1 if a[i] <= at else -1))
    out, wind, start = [], 0, 0.0
    for x, way in sorted(met):
        if not wind:
            start = x
        wind += way
        if not wind and x > start:
            out.append((start, x))
    return out


def raised_inside(rings: list[np.ndarray], barred: bool) -> Raised | None:
    """How the inside of a filled frame is raised, read from its ink (`rings`: its outlines flattened,
    y up). `barred` says that the inside ends in a bar that keeps its thickness. None where the ink
    shows no two legs under a bar with something between them."""
    points = np.concatenate(rings)
    (x0, y0), (x1, y1) = points.min(axis=0), points.max(axis=0)
    w, h = float(x1 - x0), float(y1 - y0)
    if not (w > 0 and h > 0):
        return None
    y0 = float(y0)
    middle = _runs(rings, 0, y0 + 0.3 * h)
    if len(middle) < 3:
        return None
    left, right = middle[0], middle[-1]
    leg = min(left[1] - left[0], right[1] - right[0])
    seen: dict[float, tuple[float, float]] = {}

    def edges(y: float) -> tuple[float, float]:
        # A line whose first or last ink is no leg (under a short leg) keeps the leg of the middle.
        if y not in seen:
            row = _runs(rings, 0, y)
            seen[y] = (row[0][1] if row and row[0][0] < left[1] + 0.05 * w else left[1],
                       row[-1][0] if row and row[-1][1] > right[0] - 0.05 * w else right[0])
        return seen[y]

    def under(side: tuple[float, float], x: float) -> float | None:
        # The bar's underside beside a leg: the ink there that reaches nearest to the leg's top.
        stem = next((run for run in _runs(rings, 1, (side[0] + side[1]) / 2) if run[0] <= y0 + 0.3 * h <= run[1]), None)
        bars = [run for run in _runs(rings, 1, x) if run[1] > y0 + 0.4 * h]
        if stem is None or not bars:
            return None
        return min(bars, key=lambda run: abs(run[1] - stem[1]))[0]

    xl, xr = left[1] + 0.03 * w, right[0] - 0.03 * w
    bar_l, bar_r = under(left, xl), under(right, xr)
    if bar_l is None or bar_r is None:
        return None

    def bar(x: float) -> float:
        return bar_l + (bar_r - bar_l) * (x - xl) / (xr - xl)

    floor, high = y0, (bar_l + bar_r) / 2 - y0

    def line(side: int) -> Callable[[float], float]:
        # The inner edge of each leg as a line through its narrowest place in the lower and the upper
        # half: a stroke of the inside that touches a leg does not count as part of it.
        low, up = (
            (max if side else min)(((edges(y)[side], y) for y in (floor + high * (start + 0.025 * k) for k in range(13))),
                                   key=lambda at: at[0])
            for start in (0.28, 0.6))
        return lambda y: low[0] + (up[0] - low[0]) * (y - low[1]) / (up[1] - low[1])

    leg_l, leg_r = line(0), line(1)
    # The hook: the ink joined to the right leg's foot, followed up line by line until only the leg is left.
    step, hook, reach = high / 160, [], [right]
    for k in range(64):
        y = floor + step * (k + 0.5)
        met = [run for run in _runs(rings, 0, y)
               if run[1] > right[0] - 0.3 * w and any(run[0] <= r[1] and run[1] >= r[0] for r in reach)]
        start = met[0][0] if met else right[0]
        if k > 12 and start > leg_r(y) - 0.02 * w:
            break
        hook.append(start)
        reach = met or reach
    hook_left, hook_top = min(hook) - LEG * w, floor + step * (len(hook) + 1)

    def inside(x: float, y: float) -> bool:
        if bar(x) - y <= 0.004 * h or (x >= hook_left and y <= hook_top):
            return False
        # A joint on the leg's edge moves with the stroke that meets the leg there: on one side of it
        # the line crosses the leg alone, on the other the leg and the stroke.
        if y > hook_top + 0.03 * h:
            for near in (0.005, 0.01, 0.02):
                (a, b), (c, d) = edges(y - near * h), edges(y + near * h)
                if (abs(a - c) > LEG * w and abs(x - leg_l(y)) < LEG * w) or (abs(b - d) > LEG * w and abs(x - leg_r(y)) < LEG * w):
                    return True
        (a, b), (c, d), loose = edges(y - 0.002 * h), edges(y + 0.002 * h), 0.02 * w
        return min(max(a, c) + LEG * w, leg_l(y) + loose) < x < max(min(b, d) - LEG * w, leg_r(y) - loose)

    def within(outline: np.ndarray) -> bool:
        # An outline that hangs under the bar and never reaches the middle of a leg is all inside,
        # though its foot may touch the leg.
        if any(y >= bar(x) or x <= leg_l(y) - 0.5 * leg or x >= leg_r(y) + 0.5 * leg for x, y in outline):
            return False
        return float(outline[:, 1].max()) > floor + 0.4 * high

    deep = max((bar(x) - y for x, y in points.tolist() if inside(x, y)), default=0.0)
    clear, small = max(CLEAR * leg, LEAST_CLEAR * w), min(hook_top - floor, HOOK * high)
    # A slanted bar takes a quarter of its slant from the room, matching the midpoint of the raised inside.
    kept = max(high * (1 - HELD) - small - 2 * clear - abs(bar_l - bar_r) / 4, INSIDE * high)
    if deep <= kept:
        return None
    foot = 0.0
    if barred:
        # The bar is met midway between the frame's middle stroke and the stroke beside it.
        for x in (left[1] + at * (right[0] - left[1]) for at in (0.4, 0.6)):
            low = [run for run in _runs(rings, 1, x) if run[1] < bar(x) - 0.02 * h and bar(x) - run[1] < deep]
            if low:
                foot = max(foot, deep - (bar(x) - low[0][1]))
        foot = min(foot, 0.6 * kept)
    share = (kept - foot) / (deep - foot)

    # The hook shrinks towards the leg's foot, and the leg is drawn out over it.
    above, slim = max(hook_top, floor + 0.6 * high), max(small / (hook_top - floor), 0.75)

    def lowered(y: float) -> float:
        if y <= hook_top:
            return floor + (y - floor) * small / (hook_top - floor)
        return above - (above - y) * (above - floor - small) / (above - hook_top)

    def move(x: float, y: float, whole: bool = False) -> tuple[float, float]:
        if whole or inside(x, y):
            down = max(0.0, bar(x) - y)
            return 0.0, deep - kept if down > deep - foot else down * (1 - share)
        if small >= hook_top - floor or x < hook_left or y >= above:
            return 0.0, 0.0
        to = y if y < floor else lowered(y)
        past = x - leg_r(y)
        return leg_r(to) + (past * slim if past < 0 and y <= hook_top else past) - x, to - y

    ceiling = (bar_l + bar_r) / 2 - kept
    for ring in rings:
        whole = within(ring)
        for x, y in ring.tolist():
            if whole or inside(x, y):
                ceiling = min(ceiling, y + move(x, y, whole)[1])
    top, low = ceiling - clear, floor + small + clear
    room = (max(leg_l(low), leg_l(top)) + clear, low, min(leg_r(low), leg_r(top)) - clear, top)
    return Raised(move, within, room) if room[2] > room[0] and top > low else None
