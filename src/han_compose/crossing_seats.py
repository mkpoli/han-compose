"""Places of the parts of a crossing (⿻木䀠), and the warp that moves a part's strokes to them.

`js/src/crossing-seats.json`, which the JavaScript composer reads too (`js/src/crossing-seats.js`),
gives every part the heights and widths its strokes take in the finished character. A part is moved
along the middle of its strokes, so a bar carried higher or a leg drawn longer keeps its thickness."""

from __future__ import annotations

import json
from collections.abc import Callable
from dataclasses import dataclass, replace
from functools import cache
from itertools import pairwise
from pathlib import Path

import numpy as np

from . import compose as C

Knots = tuple[list[float], list[float]]
Seat = tuple[str, Knots, Knots]

#: Half a stroke in font units: how far a part's outline reaches past the middle of its outer strokes.
HALF = 30.0
#: The longest run across a stroke; a longer one runs along it.
ACROSS = 150.0
#: The greatest slope, against its length, of an edge that counts as level or upright.
EVEN = 0.12
#: Share of the square a region takes, both ways, to count as the whole of it.
WHOLE = 0.9
#: How far stroke thickness follows the size of a part: 0 keeps it, 1 scales it with the part.
THIN = 0.4


@cache
def _table() -> dict[str, dict]:
    path = Path(__file__).resolve().parents[2] / "js" / "src" / "crossing-seats.json"
    return json.loads(path.read_text(encoding="utf-8"))["seats"]


def crossing_seat(one: str, two: str) -> dict | None:
    """The table's entry for a crossing, its parts written either way round."""
    return _table().get(f"⿻{one}{two}") or _table().get(f"⿻{two}{one}")


def through_knots(z: float, xs: list[float], ys: list[float]) -> float:
    """`z` through the knots `xs` to `ys`, by a monotone cubic (Fritsch and Carlson), straight beyond."""
    last = len(xs) - 1
    step = [b - a for a, b in pairwise(xs)]
    slope = [(b - a) / h for a, b, h in zip(ys, ys[1:], step)]
    tangent = [slope[0]]
    for i in range(1, last):
        if slope[i - 1] * slope[i] <= 0:
            tangent.append(0.0)
            continue
        before, after = step[i - 1], step[i]
        tangent.append(3 * (before + after) / ((2 * after + before) / slope[i - 1] + (after + 2 * before) / slope[i]))
    tangent.append(slope[-1])
    if z <= xs[0]:
        return ys[0] + (z - xs[0]) * tangent[0]
    if z >= xs[last]:
        return ys[last] + (z - xs[last]) * tangent[last]
    i = 0
    while z > xs[i + 1]:
        i += 1
    u = (z - xs[i]) / step[i]
    w = 1 - u
    return (ys[i] * (1 + 2 * u) * w * w + tangent[i] * step[i] * u * w * w
            + ys[i + 1] * (1 + 2 * w) * u * u - tangent[i + 1] * step[i] * w * u * u)


@dataclass
class Frame:
    """The maps from the table's square into a region. Alone in the square, a crossing keeps the
    margins it was measured with; in a smaller region it fills it."""

    seat: dict
    into: C.Box

    @classmethod
    def of(cls, seat: dict, region: C.Box) -> Frame:
        x0, y0, x1, y1 = seat["f"]
        edge = HALF / C.EM
        em = (0.0, C.ASCENT - C.EM, C.EM, C.ASCENT)
        alone = all(region[k + 2] - region[k] >= WHOLE * C.EM for k in (0, 1))
        return cls(seat, C.mapped((x0 - edge, 1 - y1 - edge, x1 + edge, 1 - y0 + edge), (0, 0, 1, 1), em) if alone else region)

    def x(self, v: float) -> float:
        x0, _, x1, _ = self.seat["f"]
        return self.into[0] + (v - x0) / (x1 - x0) * (self.into[2] - self.into[0])

    def y(self, v: float) -> float:
        _, y0, _, y1 = self.seat["f"]
        return self.into[3] - (v - y0) / (y1 - y0) * (self.into[3] - self.into[1])

    def box(self, part: Seat) -> C.Box:
        """The box a part takes, for a part drawn from pieces of its own."""
        across, down = part[1][1], part[2][1]
        return self.x(across[0]) - HALF, self.y(down[-1]) - HALF, self.x(across[-1]) + HALF, self.y(down[0]) + HALF


def seated_part(glyph: C.Part, frame: Frame, part: Seat) -> C.Part:
    """`glyph` with its strokes moved to their places in the crossing."""
    (across, to_across), (down, to_down) = part[1], part[2]
    x0, y0, x1, y1 = glyph.box

    def share(v: float, start: float, end: float) -> float:
        # From the middle of the first outer stroke to that of the last, as the table's knots run.
        return (v - start - HALF) / max(end - start - 2 * HALF, 1)

    def x(v: float) -> float:
        if len(across) < 2:
            return frame.x(to_across[0]) + v - (x0 + x1) / 2
        return frame.x(through_knots(across[0] + share(v, x0, x1) * (across[-1] - across[0]), across, to_across))

    def y(v: float) -> float:
        if len(down) < 2:
            return frame.y(to_down[0]) + v - (y0 + y1) / 2
        return frame.y(through_knots(down[0] + (1 - share(v, y0, y1)) * (down[-1] - down[0]), down, to_down))

    scale = abs((x(x1) - x(x0)) * (y(y1) - y(y0)) / max((x1 - x0) * (y1 - y0), 1)) ** 0.5
    keep = min(1.0, scale) ** THIN
    out = []
    for contour, middle in zip(glyph.contours, _middles(glyph)):
        base = np.array([(x(a), y(b)) for a, b in middle])
        light = base + (contour.light - middle) * keep
        heavy = base + (contour.heavy - middle) * keep
        out.append(replace(contour, light=light, heavy=heavy, width=contour.width, weigh=None))
    return C.Part(out)


def _middles(part: C.Part) -> list[np.ndarray]:
    """For every point of every contour, the nearest point on the middle line of the stroke it bounds.
    A point no stroke crosses, as on a long end, is its own middle."""
    outer = C._winding(part)
    rings = [C._rings([c], [c.light]) for c in part.contours]
    hole = [np.sign(C._signed_area(c.light)) != outer for c in part.contours]
    holes = [r for rs, h in zip(rings, hole) if h for r in rs]
    solids = [r for rs, h in zip(rings, hole) if not h for r in rs]
    out = []
    for contour, own, is_hole in zip(part.contours, rings, hole):
        # An outline is cut by the holes inside it alone: 回 holds a second outline within its first hole.
        inside = [r for c, rs, h in zip(part.contours, rings, hole) if h and _within(c.box, contour.box) for r in rs]
        bounds = [*solids, *holes] if is_hole else [*own, *inside]
        points = contour.light
        runs = [[_run_across(bounds, axis, p[axis], p[1 - axis]) for p in points] for axis in (0, 1)]
        for axis in (0, 1):
            _spread_along_edges(points, runs[axis], axis)
        middle = np.array(points, float)
        for i, (x, y) in enumerate(points):
            dx, dy = (run[i][0] - v if run[i] else 0.0 for run, v in zip(runs, (x, y)))
            square = dx * dx + dy * dy
            if not runs[0][i] or not runs[1][i] or _square_corner(points, i):
                middle[i] = x + dx, y + dy
            elif square >= 1:
                # Across a slanted stroke both runs reach its middle line: drop the perpendicular onto it.
                middle[i] = x + dx * dy * dy / square, y + dy * dx * dx / square
        out.append(middle)
    return out


def _within(inner: C.Box, outer: C.Box) -> bool:
    return inner[0] >= outer[0] and inner[1] >= outer[1] and inner[2] <= outer[2] and inner[3] <= outer[3]


def _square_corner(points: np.ndarray, i: int) -> bool:
    """Whether an upright edge and a level one meet at point `i`: each stroke's middle holds one way."""
    level = []
    for j in ((i + 1) % len(points), i - 1):
        across, up = np.abs(points[j] - points[i])
        level.append(1 if up <= EVEN * across else -1 if across <= EVEN * up else 0)
    return level[0] * level[1] == -1


def _run_across(bounds: list[np.ndarray], axis: int, v: float, at: float) -> tuple[float, float] | None:
    """The shortest run of ink along `axis` that `v` bounds or lies in, at `at` on the other axis, as
    its middle and its length."""
    best = None
    for beside in (-1.7, 1.7):
        cuts = _crossings_at(bounds, 1 - axis, at + beside)
        for a, b in zip(cuts[::2], cuts[1::2]):
            if a - 9 <= v <= b + 9 and b - a <= ACROSS and (best is None or b - a < best[1]):
                best = (a + b) / 2, b - a
    return best


def _crossings_at(bounds: list[np.ndarray], axis: int, at: float) -> list[float]:
    """Where the line at `at` on `axis` meets the rings, in order along the other axis."""
    cuts: list[float] = []
    for ring in bounds:
        nxt = np.roll(ring, -1, axis=0)
        met = (ring[:, axis] <= at) != (nxt[:, axis] <= at)
        a, b = ring[met], nxt[met]
        cuts.extend(a[:, 1 - axis] + (at - a[:, axis]) * (b[:, 1 - axis] - a[:, 1 - axis]) / (b[:, axis] - a[:, axis]))
    return sorted(cuts)


def _spread_along_edges(points: np.ndarray, runs: list, axis: int) -> None:
    """A corner where one stroke runs into another moves with the edge it ends."""
    count = len(runs)
    for _ in range(2):
        before = list(runs)
        for i in range(count):
            for j in ((i + 1) % count, (i - 1) % count):
                along, aside = abs(points[i][1 - axis] - points[j][1 - axis]), abs(points[i][axis] - points[j][axis])
                if before[j] and aside <= EVEN * along and (not runs[i] or before[j][1] < runs[i][1]):
                    runs[i] = before[j]


def place(composer: C.Composer, children: list[C.Node], region: C.Box,
          node: Callable[[C.Node, C.Box], list[C.Placed]]) -> list[C.Placed] | None:
    """The parts of a crossing in their places, or None where the table holds no such crossing or the
    style cannot draw one of its parts."""
    seat = crossing_seat(C.key(children[0]), C.key(children[1])) if len(children) == 2 else None
    if seat is None:
        return None
    frame = Frame.of(seat, region)
    out: list[C.Placed] = []
    try:
        for part in seat["p"]:
            char = part[0]
            glyph = None if char in composer.exclude else composer._leaf_glyph(char)
            if glyph is None:
                out.extend(node(char, frame.box(part)))
                continue
            moved = seated_part(glyph, frame, part)
            out.append(C.Placed(moved, moved.box, moved.box, native=composer.ink(char), origin=f"seat {char}"))
    except LookupError:
        return None
    return out
