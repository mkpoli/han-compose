"""A ㇏ drawn out under the part its glyph holds, as one brush stroke. The face joins it to the strokes it
crosses in one outline: it is cut out of them from its head to its tip, the strokes it crossed are closed
behind it, and the whole stroke is laid out by one even scaling. `js/src/brush-stroke.js` is the same rule
for the browser composer."""

from __future__ import annotations

import math
from collections.abc import Callable, Sequence
from dataclasses import dataclass

import numpy as np

from .foot_line import NAMES, STEP, against, divided, measured, point_at

#: The turn that makes a corner between two strokes, in degrees, the turn a bend of one stroke stays below,
#: and the longest piece that nicks a corner.
CORNER, GENTLE, NICK = 25, 40, 9
#: Past a crossing: how far the far side's corner may stand, in widths of the crossing, how far off the
#: line of its edge, how far that edge may turn there, and how far from level the two sides may stand.
CROSS, OFF, BENT, LEVEL = 2.6, 0.4, math.cos(math.radians(40)), math.cos(math.radians(22))
#: How much of an edge beside a crossing is its rounding, and how much shows which way it runs.
ROUND, REACH = 0.55, 0.6
#: The share of the glyph's width about the tip whose corners are the ㇏'s own, the widest a ㇏ is, and the
#: least across it a cut runs.
TOE, WIDEST, SQUARE = 0.15, 0.25, 0.5
#: How much longer than a straight line an edge of its head may be.
STRAIGHT = 1.3
#: How far a cut end runs in under the stroke it left, and a stem that stood on it.
UNDER, REST = 0.4, 0.1
#: Where the heel of a drawn-out ㇏ stands, as in the faces' own 处, 翅, 赵 and 是, and the stretch by which it
#: has moved there.
HEEL, MOVED = 0.72, 0.3
#: The columns its edge is read at and smoothed over, and those either side its slope is read over.
COLUMNS, SMOOTH, SLOPE = 160, 3, 16
#: The slopes between which its thickness turns from hanging from that edge to standing square to it.
STEEP = 1.5, 3
#: The share of a stroke of even weight round which it turns so.
EVEN = 0.4
#: How late along its way a face that ends level comes round to that.
SETTLE = 1.3
#: The slope up to which the edge of a head is flat, and from which its side is cut square.
FLAT, SHEER = 0.4, 8
#: The share of it its end is looked for in, and of its thickness the cut there begins below.
END, FULL = 0.2, 0.9
#: The columns its bend is read in, and the degrees it may turn down over them.
LOOK, BULGE = 20, 20

Point = tuple[float, float]
#: A point in the light master, in the heavy one and as drawn.
Trio = tuple[Point, Point, Point]
Stand = Callable[[Point, Point], Point]


@dataclass
class Segment:
    """A closed outline's segment with the points it adds, each as a `Trio`."""

    kind: str
    points: list[Trio]
    #: Whether it ends a stem that stands on the ㇏.
    rests: bool = False


Loop = list[Segment]


@dataclass(eq=False)
class Node:
    """The end of a loop's segment as drawn, the way the outline comes to it and leaves it, and its turn."""

    k: int
    i: int
    at: Point
    into: Point
    out: Point
    turn: float


@dataclass
class End:
    """The end of an edge clear of a crossing, and the way it runs."""

    n: Node
    trio: Trio
    way: Point


@dataclass
class Piece:
    """A stretch of outline between two corners."""

    start_at: Node
    to: Node
    start: End
    stop: End
    segs: Loop


@dataclass
class Cut:
    """The ㇏ as a loop of its own, the loops the other strokes make without it, and whether it was joined to
    nothing but a stroke it crosses, a stem or one it hangs from."""

    stroke: Loop
    rest: list[Loop]
    whole: bool


def _lerp(a, b, t):
    return a + (b - a) * t


def _minus(a: Point, b: Point) -> Point:
    return a[0] - b[0], a[1] - b[1]


def _dot(a: Point, b: Point) -> float:
    return a[0] * b[0] + a[1] * b[1]


def _wedge(a: Point, b: Point) -> float:
    return a[0] * b[1] - a[1] * b[0]


def _size(v: Point) -> float:
    return math.hypot(*v)


def _apart(a: Point, b: Point) -> float:
    return math.hypot(a[0] - b[0], a[1] - b[1])


def _unit(v: Point) -> Point:
    by = _size(v) or 1
    return v[0] / by, v[1] / by


def _cosine(a: Point, b: Point) -> float:
    return _dot(a, b) / (_size(a) * _size(b) or 1)


def _pair(q) -> Point:
    return float(q[0]), float(q[1])


def _loop_of(light, heavy, stand: Stand) -> Loop:
    """A contour's segments in both masters as a closed loop."""
    loop: Loop = []
    last = None
    for (kind, a), (_, b) in zip(light, heavy):
        points = [(l, h, stand(l, h)) for l, h in zip(map(_pair, a), map(_pair, b))]
        # A segment that goes nowhere has no direction to turn from.
        if kind == "M" or not (kind == "L" and last and max(_apart(points[0][m], last[m]) for m in (0, 1)) < 1e-6):
            last = points[-1]
            if kind != "M":
                loop.append(Segment(kind, points))
    if light[0][0] == "M":
        l, h = _pair(light[0][1][0]), _pair(heavy[0][1][0])
        if max(_apart(l, last[0]), _apart(h, last[1])) > 1e-6:
            loop.append(Segment("L", [(l, h, stand(l, h))]))
    # A corner between two strokes can be nicked by a short piece: it is the point their edges meet in.
    i = 0
    while i < len(loop) and len(loop) > 4:
        seg, before, after = loop[i], loop[i - 1], loop[(i + 1) % len(loop)]
        i += 1
        if _apart(seg.points[-1][2], before.points[-1][2]) > NICK:
            continue
        ends = (before.points[-2] if len(before.points) > 1 else loop[i - 3].points[-1],
                before.points[-1], seg.points[-1], after.points[0])
        p0, p1, p2, p3 = (trio[2] for trio in ends)
        into, out, nick = _minus(p1, p0), _minus(p3, p2), _minus(p2, p1)
        if _wedge(into, nick) * _wedge(nick, out) <= 0 or _cosine(into, out) > math.cos(math.radians(CORNER)):
            continue
        meet = []
        for m in range(3):
            a, b, c, e = (trio[m] for trio in ends)
            u, v = _minus(b, a), _minus(e, c)
            cross = _wedge(u, v)
            t = 0.0 if abs(cross) < 1e-9 else _wedge(_minus(c, b), v) / cross
            meet.append((b[0] + t * u[0], b[1] + t * u[1]) if abs(t * _size(u)) < 3 * NICK
                        else ((b[0] + c[0]) / 2, (b[1] + c[1]) / 2))
        before.points[-1] = tuple(meet)
        i -= 1
        del loop[i]
    return loop


def cut_stroke(contours: Sequence[tuple], stand: Stand) -> Cut | None:
    """The ㇏ of a glyph cut out of the strokes it crosses. `contours` are each one's segments in the light
    and the heavy master, and `stand` places a point of the two where it is drawn. None where the ㇏'s edges
    are not found on both sides of a stroke it crosses."""
    # An outline of a single point draws nothing.
    loops = [loop for loop in [_loop_of(light, heavy, stand) for light, heavy in contours] if loop]
    if not loops:
        return None
    nodes: list[list[Node]] = []
    for k, loop in enumerate(loops):
        ring = []
        for i, seg in enumerate(loop):
            at = seg.points[-1][2]
            before = seg.points[-2][2] if len(seg.points) > 1 else loop[i - 1].points[-1][2]
            into, out = _minus(at, before), _minus(loop[(i + 1) % len(loop)].points[0][2], at)
            ring.append(Node(k, i, at, into, out, math.degrees(math.atan2(_wedge(into, out), _dot(into, out)))))
        nodes.append(ring)
    # The ink lies on one side of every outline, which the largest one tells.
    areas = [sum(_wedge(ring[i - 1].at, n.at) for i, n in enumerate(ring)) for ring in nodes]
    largest = max(areas, key=abs)
    if abs(largest) < 1:
        return None
    side = math.copysign(1, largest)

    def joint(n: Node) -> bool:
        return n.turn * side < -CORNER

    def step(n: Node, by: int) -> Node:
        return nodes[n.k][(n.i + by) % len(nodes[n.k])]

    def corner(start: Node, by: int) -> Node | None:
        """The next corner between two strokes along the outline, either way."""
        at = step(start, by)
        while at is not start and not joint(at):
            at = step(at, by)
        return None if at is start else at

    every = [n for ring in nodes for n in ring]
    xs, ys = [n.at[0] for n in every], [n.at[1] for n in every]
    across = max(xs) - min(xs)
    tip = max((n for n in every if n.at[1] < _lerp(min(ys), max(ys), 0.4)), key=lambda n: n.at[0])

    def leaves(by: int) -> Node | None:
        n = step(tip, by)
        while n is not tip and not (joint(n) and _apart(n.at, tip.at) >= TOE * across):
            n = step(n, by)
        return None if n is tip else n

    # The outline comes down to the tip from `a` and goes back up to `b`.
    a, b = leaves(-1), leaves(1)
    if not a and not b:
        return Cut(loops[tip.k], [loop for k, loop in enumerate(loops) if k != tip.k], True)
    if not a or not b:
        return None

    def sharper(n: Node, by: int, other: Node) -> Node:
        """At some widths the bend of its own underside passes for a corner (麥): where the two stand too
        far apart to be one crossing, a gentle one gives way to the next."""
        at = n
        while at is not tip and (not joint(at) or abs(at.turn) < GENTLE):
            at = step(at, by)
        return at if at is not tip and _apart(at.at, other.at) < _apart(n.at, other.at) else n

    if _apart(a.at, b.at) > WIDEST * across:
        b = sharper(b, 1, a)
        a = sharper(a, -1, b)
    if a is b:
        return None
    wide = _apart(a.at, b.at)

    def beyond(start: Node, way: Point, along: Callable[[Node], Point]) -> Node | None:
        """The corner on the far side of the crossing, on the same edge of the ㇏."""
        best, near = None, math.inf
        for n in every:
            v = _minus(n.at, start.at)
            s = -_dot(v, way)
            if (n is not a and n is not b and joint(n) and 0 < s <= CROSS * wide and s < near
                    and abs(_wedge(v, way)) <= OFF * s and _cosine(along(n), way) >= BENT):
                best, near = n, s
        return best

    c = beyond(a, _unit(a.out), lambda n: n.into)
    d = beyond(b, _unit((-b.into[0], -b.into[1])), lambda n: (-n.out[0], -n.out[1]))
    # The sections of outline that are the ㇏'s, each from a corner to the next; the corners the other
    # strokes go on from where their outline runs into one; and the cut ends that run in under a stroke.
    own, leaps, under = [(a, b)], {a: b}, {}
    thick = wide * math.sin(math.acos(max(-1.0, min(1.0, _cosine(_minus(a.at, b.at), a.out)))))
    up, down = d and corner(d, 1), c and corner(c, -1)

    def near(m: Node | None, n: Node | None) -> bool:
        return bool(m and n and m is not n and _apart(m.at, n.at) <= CROSS * thick)

    def along(start: Node | None, to: Node | None) -> bool:
        """An edge of its head is one line, on the way the ㇏ runs."""
        if not start or not to:
            return False
        long, at = 0.0, start
        while True:
            after = step(at, 1)
            long += _apart(after.at, at.at)
            at = after
            if at is to or at is start:
                break
        return at is to and long <= STRAIGHT * _apart(to.at, start.at) and abs(_cosine(_minus(to.at, start.at), a.out)) >= BENT

    def headed(start: Node, to: Node) -> bool:
        """A whole head keeps to the line of the ㇏; a stem and a bar above the crossing (大) do not."""
        way, mid = _unit(a.out), ((a.at[0] + b.at[0]) / 2, (a.at[1] + b.at[1]) / 2)
        at = step(start, 1)
        while at is not to:
            v = _minus(at.at, mid)
            if abs(_wedge(v, way)) > thick + OFF * max(0.0, -_dot(v, way)):
                return False
            at = step(at, 1)
        return True

    def through(n: Node, m: Node) -> bool:
        """The stroke it crosses has its two edges on one way; a bar over a stem (大, 木) turns into the ㇒ there."""
        return _cosine(n.out, (-m.into[0], -m.into[1])) >= BENT

    stem, whole = None, True
    crossed = (near(c, d) and through(b, d) and through(c, a) and _cosine(_minus(c.at, a.at), _minus(d.at, b.at)) >= LEVEL
               and all(n is not up and n is not down for n in (a, b))
               and (headed(d, c) if up is c else near(up, down) and along(d, up) and along(down, c)))
    if crossed:
        leaps[d] = c
        if up is c:
            own.append((d, c))
        else:
            # The head stands in another stroke: its edges run up to that one.
            own += [(d, up), (down, c)]
            leaps[down], under[up] = up, down
    elif c and near(down, b) and along(down, c):
        # A stem that stands on the ㇏ (足, 是) parts its upper edge alone.
        own.append((down, c))
        leaps[a], leaps[down] = c, b
        under[b], under[a], stem = down, c, a
    elif d and near(up, a) and along(d, up):
        # The same where the outline runs the other way round.
        own.append((d, up))
        leaps[d], leaps[a] = b, up
        under[up], under[d], stem = a, b, d
    else:
        if wide > WIDEST * across or thick < SQUARE * wide:
            # One edge leaves the next stroke without a corner (之, 馱): the ㇏ is cut straight across there.
            def nearest(start: Node, to: Node, by: int) -> Node | None:
                best, n = None, step(start, by)
                while n is not tip and n is not start:
                    if best is None or _apart(n.at, to.at) < _apart(best.at, to.at):
                        best = n
                    n = step(n, by)
                return best

            def far(m: Node | None, n: Node | None) -> float:
                return _apart(m.at, n.at) if m and n else math.inf

            one, two = nearest(a, b, 1), nearest(b, a, -1)
            if far(one, b) < far(two, a):
                a = one
            else:
                b = two
            thick = far(a, b)
            if thick > WIDEST * across:
                return None
            own, leaps = [(a, b)], {a: b}
        under[b] = a
        # It hangs from one stroke whose edge goes on past it (长, 人).
        whole = _cosine(a.into, b.out) >= BENT

    def clear(n: Node, by: int) -> Node:
        """Where the edge that leaves a corner (1) or runs into it (-1) stands clear of the crossing's
        rounding, which takes no more than a third of it."""
        whole, at = 0.0, n
        while True:
            after = step(at, by)
            whole += _apart(after.at, at.at)
            at = after
            if at is n or joint(at):
                break
        most, long, at = min(ROUND * thick, whole / 3), 0.0, n
        while True:
            after = step(at, by)
            long += _apart(after.at, at.at)
            if long > most:
                return at
            at = after

    def end(at: Node, by: int) -> End:
        """The end of an edge there and the way it runs. A crossing's corner grows into both its strokes:
        cut free, it grows straight out of the one edge."""
        n = clear(at, by)
        l, h, _ = loops[n.k][n.i].points[-1]
        far = step(n, by)
        while not joint(far) and _apart(far.at, n.at) <= REACH * thick:
            far = step(far, by)
        to = loops[far.k][far.i].points[-1][0]
        way = _unit(_minus(to, l) if by > 0 else _minus(l, to))
        grows = _wedge(way, _minus(h, l))
        heavy = l[0] - grows * way[1], l[1] + grows * way[0]
        return End(n, (l, heavy, stand(l, heavy)), way)

    def section(start_at: Node, to: Node) -> Piece:
        start, stop = end(start_at, 1), end(to, -1)
        segs, n = [], start.n
        while True:
            n = step(n, 1)
            segs.append(loops[n.k][n.i])
            if n is stop.n:
                break
        segs[-1] = Segment(segs[-1].kind, [*segs[-1].points[:-1], stop.trio])
        return Piece(start_at, to, start, stop, segs)

    def bridge(one: End, two: End) -> Loop:
        """One edge goes on into the next over a crossing: a curve whose control point stands where they
        meet."""
        cross, gap = _wedge(one.way, two.way), _minus(two.trio[0], one.trio[0])
        long = _size(gap)
        if abs(cross) > 0.02:
            t, u = _wedge(gap, two.way) / cross, _wedge(gap, one.way) / cross
            if t > 0.1 * long and -u > 0.1 * long:
                l = one.trio[0][0] + t * one.way[0], one.trio[0][1] + t * one.way[1]
                h = tuple(l[i] + (one.trio[1][i] - one.trio[0][i] + two.trio[1][i] - two.trio[0][i]) / 2 for i in (0, 1))
                return [Segment("Q", [(l, h, stand(l, h)), two.trio])]
        return [Segment("L", [two.trio])]

    def tuck(one: End, two: End, rests: bool) -> Loop:
        """A cut end runs in under the stroke it left; a stem's ends within the ㇏ wherever that is drawn."""
        over = _minus(two.trio[0], one.trio[0])
        # A stroke that stood on its side (之) opened the side, and no end.
        if not rests and max(_cosine(one.way, over), _cosine(two.way, over)) > BENT:
            return [Segment("L", [two.trio])]
        by = (REST if rests else UNDER) * _size(over)

        def run(at: End, by: float) -> Segment:
            l, h = ((q[0] + by * at.way[0], q[1] + by * at.way[1]) for q in at.trio[:2])
            return Segment("L", [(l, h, stand(l, h))], rests)

        return [run(one, by), run(two, -by), Segment("L", [two.trio])]

    def chain(pieces: list[Piece]) -> Loop:
        out: Loop = []
        for i, piece in enumerate(pieces):
            after = pieces[(i + 1) % len(pieces)]
            out += piece.segs
            if piece.to in under and under[piece.to] is after.start_at:
                out += tuck(piece.stop, after.start, piece.to is stem)
            else:
                out += bridge(piece.stop, after.start)
        return out

    stroke = chain([section(*ends) for ends in own])
    cuts = list(dict.fromkeys(n for ends in own for n in ends))

    def follows(n: Node) -> Node:
        at = step(n, 1)
        while at not in cuts:
            at = step(at, 1)
        return at

    mine = {start for start, _ in own}
    rest = [loop for k, loop in enumerate(loops) if all(n.k != k for n in cuts)]
    left = [n for n in cuts if n not in mine]
    while left:
        pieces, start = [], left[0]
        while start in left:
            left.remove(start)
            to = follows(start)
            pieces.append(section(start, to))
            start = leaps.get(to)
            if start is None:
                return None
        rest.append(chain(pieces))
    return Cut(stroke, rest, whole)


def contour_of(loop: Loop, fine: bool = False) -> tuple[list[tuple[str, int, bool]], np.ndarray, np.ndarray, np.ndarray, list[int]]:
    """A loop as a contour's ops, its light and its heavy points, each point as drawn, and which ones rest on
    the ㇏; `fine` cuts it into short pieces."""
    last = loop[-1].points[-1]
    ops, points, rests = [(NAMES["M"], 1, False)], [np.array([last])], []
    for seg in loop:
        # Its points by master.
        rest = np.array([last, *seg.points])
        long = np.hypot(*np.diff(rest[:, 2], axis=0).T).sum()
        for k in range(max(1, math.ceil(long / STEP)) if fine else 1, 0, -1):
            piece, rest = divided(rest, 1 / k)
            ops.append((NAMES[seg.kind], len(seg.points), False))
            points.append(piece[1:])
        if seg.rests:
            rests.append(sum(map(len, points)) - 1)
        last = seg.points[-1]
    light, heavy, drawn = np.vstack(points).transpose(1, 0, 2)
    return ops, light, heavy, drawn, rests


def edges_at(points: np.ndarray, x: float) -> tuple[float, float] | None:
    """The top and the bottom of an outline at `x`."""
    a, b = np.roll(points, 1, axis=0), points
    over = ((a[:, 0] <= x) & (x < b[:, 0])) | ((b[:, 0] <= x) & (x < a[:, 0]))
    if not over.any():
        return None
    p, q = a[over], b[over]
    y = p[:, 1] + (x - p[:, 0]) / (q[:, 0] - p[:, 0]) * (q[:, 1] - p[:, 1])
    return y.max(), y.min()


def bulges(points: np.ndarray) -> bool:
    """Whether the upper edge of a stroke turns down on its way, where a ㇏ only ever comes level."""
    x0, wide = points[:, 0].min(), np.ptp(points[:, 0])
    tops, lows = np.array([edges_at(points, x0 + (i + 0.5) / LOOK * wide) for i in range(LOOK)]).T
    # Its cut ends, about as wide as it is thick, are no guide.
    cap = math.ceil(1.2 * (tops - lows)[int(0.75 * LOOK)] / wide * LOOK)
    way = np.degrees(np.arctan(np.diff(tops[cap:-2]) * LOOK / wide))
    return bool((np.maximum.accumulate(way) - way > BULGE).any())


def stroke_map(points: np.ndarray, start: float, right: float,
               level: float | None = None, alone: bool = False) -> Callable[[np.ndarray], tuple[np.ndarray, np.ndarray]]:
    """The map that lays out a ㇏, to where its points go and the turn (its cosine and sine) its strokes make
    there: its upper edge stretched evenly from where its head stands (`start`) to where its tip does
    (`right`), and its own thickness hung from that edge, the heel moved toward the tip as far as the faces
    have it. It comes down as low as it did, and round to the slope `level` where one is given."""
    n, x0, xr, low = COLUMNS, points[:, 0].min(), points[:, 0].max(), points[:, 1].min()
    cell = (xr - x0) / n
    rows = np.empty((n, 2))
    for i in range(n):
        top, bottom = edges_at(points, x0 + (i + 0.5) * cell)
        rows[i] = top, top - bottom
    # The rounded or cut ends are no guide to the edge.
    first, skip = int(np.argmax(rows[:n >> 2, 0])), math.floor(0.02 * n + 0.5)
    # Nor is a flat head cut off square (瓜): the edge begins below its corner, and the head turns with that.
    capped = 0.0
    falls = -np.diff(rows[:, 0]) / cell
    if level is None and falls[first] < FLAT:
        down = [i for i in range(first + 1, n >> 2) if falls[i] > SHEER]
        if down:
            first = down[0] + 1
            capped = (first + 0.5) * cell
    raw = rows[first:n - skip, 0]
    count = len(raw)
    near = [min(SMOOTH, i, count - 1 - i) for i in range(count)]
    drawn = np.array([raw[i - by:i + by + 1].mean() for i, by in enumerate(near)])
    at = x0 + (first + np.arange(count) + 0.5) * cell

    def slope(x, by: int = 4, edge: np.ndarray = drawn):
        i = np.clip(np.floor((x - at[0]) / cell + 0.5), 0, count - 1).astype(int)
        low, high = np.maximum(0, i - by), np.minimum(count - 1, i + by)
        return (edge[high] - edge[low]) / ((high - low) * cell)

    def top(x: np.ndarray, edge: np.ndarray = drawn) -> np.ndarray:
        inside = np.interp(x, at, edge)
        before, after = slope(at[:1], 4, edge)[0], slope(at[-1:], 4, edge)[0]
        return np.where(x <= at[0], edge[0] + (x - at[0]) * before,
                        np.where(x >= at[-1], edge[-1] + (x - at[-1]) * after, inside))

    thick = rows[:, 1] / np.hypot(1, slope(x0 + (np.arange(n) + 0.5) * cell))
    third = math.ceil(n / 3)
    heel = third + int(np.argmax(thick[third:]))
    # A stroke that ends in a cut keeps the cut as wide as it was.
    cut = 0.0
    if level is not None:
        body = thick[-math.floor(END * n + 0.5):].max()
        cut = cell * int(np.argmax(thick[::-1] >= FULL * body))
    right -= cut
    span, wide = right - start, xr - cut - x0
    share = (heel + 0.5) * cell / wide
    stretch = span / wide
    to = max(share, _lerp(share, HEEL, min(1.0, max(0.0, (stretch - 1) / MOVED))))
    late = (1 - to) / (1 - share)

    def across(x: np.ndarray) -> np.ndarray:
        u = (x - x0) / wide
        t = u / share
        body = share * t * (1 - t) * (1 - t) + to * t * t * (3 - 2 * t) - share * late * t * t * (1 - t)
        return np.where(u >= 1, right + x - x0 - wide,
                        np.where(u >= share, right - (1 - u) / (1 - share) * (1 - to) * span,
                                 start + span * np.where(t <= 0, u, body)))

    # A face whose ㇏ ends level comes round to that slope along its way.
    goal = drawn
    if level is not None:
        t = (np.arange(1, count) / (count - 1)) ** SETTLE
        goal = drawn[0] + np.concatenate(([0.0], np.cumsum(_lerp(np.diff(drawn), level * stretch * cell, t))))
    y0, fall = drawn[0], 1.0
    line = measured(np.column_stack([at, drawn]))

    def edge_at(x: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
        """Where the edge at `x` goes, its slope there before and after, and the turn it makes."""
        X = across(x)
        own = x0 + (X - start) / stretch
        was, now = slope(x, SLOPE), slope(own, SLOPE, goal) * fall / stretch
        turned = np.arctan(now) - np.arctan(was)
        return (np.column_stack([X, y0 + (top(own, goal) - y0) * fall]), was, now,
                np.column_stack([np.cos(turned), np.sin(turned)]))

    def eased(t: np.ndarray) -> np.ndarray:
        t = np.clip(t, 0, 1)
        return t * t * (3 - 2 * t)

    def laid(at: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        # A point hangs from the edge above it, or stands square to it where the edge comes down steeply.
        above, was, now, turned = edge_at(at[:, 0])
        above[:, 1] -= (top(at[:, 0]) - at[:, 1]) * np.hypot(1, now) / np.hypot(1, was)
        foot = point_at(line, np.maximum(0.0 if capped else -np.inf, against(line, at)[0]))[0]
        square, steep, _, leant = edge_at(foot[:, 0])
        (dx, dy), (ux, uy) = (at - foot).T, leant.T
        square += np.column_stack([dx * ux - dy * uy, dx * uy + dy * ux])
        w = eased((-steep - STEEP[0]) / (STEEP[1] - STEEP[0]))
        if capped:
            w = np.maximum(w, eased(2 - (at[:, 0] - x0) / capped))
        # A stroke of even weight comes round to standing square, and one no other is joined to does all along.
        if alone:
            w = np.ones_like(w)
        elif level is not None:
            w = np.maximum(w, eased((at[:, 0] - x0) / wide / EVEN - 0.5))
        w = w[:, None]
        turned = _lerp(turned, leant, w)
        return _lerp(above, square, w), turned / np.hypot(turned[:, :1], turned[:, 1:])

    for _ in range(12):
        fall *= (y0 - low) / (y0 - laid(points)[0][:, 1].min())
    if level is None:
        return laid
    # A head that starts within another stroke leans with the edge and still reaches as high.
    short = max(0.0, points[:, 1].max() - laid(points)[0][:, 1].max())

    def lifted(at: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        stood, turned = laid(at)
        stood[:, 1] += short * np.clip(1 - (stood[:, 0] - start) / span, 0, 1) ** 3
        return stood, turned

    return lifted
