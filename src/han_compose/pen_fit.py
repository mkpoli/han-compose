"""How Pen Writing seats its parts, after its font's own characters (`js/src/pen-fit.js`)."""

from __future__ import annotations

from collections.abc import Callable, Collection, Iterator
from contextlib import contextmanager
from dataclasses import replace
from math import ceil, hypot
from typing import TYPE_CHECKING, Any, NamedTuple

import numpy as np

if TYPE_CHECKING:
    from .compose import Box, Placed

class Triple(NamedTuple):
    """The fonts' own triples (森 晶 轟 焱 毳 姦 犇 磊): the ink they cover, in the face every drawing starts
    from, and as shares of it the height of the lower pair, which spans it, and the most width of the
    narrower top. A part keeps its own proportions within `stretch`, the top within `top_stretch`."""

    ink: tuple[float, float, float, float]
    pair: float
    top: float
    overlap: float
    top_stretch: float
    stretch: float = 1.3
    slack: float = 0.45


TRIPLES = {
    "pen-writing": Triple((57.0, -92.0, 942.0, 806.0), 0.515, 0.84, 0.015, 1.65),
    "regular": Triple((89.0, -56.0, 915.0, 800.0), 0.52, 0.72, 0.02, 1.6),
}
#: The ink distance between neighbours, in font units: the font's own characters stand 7 to 53 apart
#: in nine of ten, 26 in a row and 24 in a stack in the middle.
LEAST, LOOSE, AIM, CHANGE = 12.0, (45.0, 36.0), (32.0, 24.0), 0.12
#: Where a row stands tighter than `TIGHT` and one part of a stack in it reaches `HOLE` nearer the
#: neighbour than the rest, that part alone is drawn in.
TIGHT, HOLE = 14.0, 28.0
#: A lone upright this near what stands over it joins it, running this far into its stroke.
JOIN_REACH, JOIN_INTO = 90.0, 14.0
FARTHEST = 400.0
#: The least a slope is worth restoring, over the part's width.
LEAN = 6.0
#: How many of the font's cuts of a part tell its width in a place, and the fewest that do.
WITNESSES_MOST, WITNESSES_LEAST = 24, 5
#: A row gives a part no more than this share of its width to reach its own.
YIELD = 0.08
#: How far the ink may be from the face's edges and still be brought to them, as a share of the face;
#: and how far apart the heads and the feet of a row's halves stand at most, in font units.
FILL, APART, LINE_CHANGE = 0.09, 15.0, 0.1
#: The share of what stands under a top that the top is centred over.
UNDER = 0.2
AXES = {"⿰": 0, "⿲": 0, "⿱": 1, "⿳": 1}


class Level(NamedTuple):
    """One row or stack and the parts of each of its operands."""

    node: tuple
    axis: int
    groups: list[list[Placed]]


def is_triple(tree: Any) -> bool:
    """Whether `tree` is one part over a pair of the same part."""
    return (isinstance(tree, tuple) and len(tree) == 3 and tree[0] == "⿱"
            and isinstance(tree[2], tuple) and len(tree[2]) == 3 and tree[2][0] == "⿰"
            and tree[1] == tree[2][1] == tree[2][2])


def _union(group: list[Placed]) -> list[float]:
    boxes = [p.target for p in group]
    return [min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes)]


def seat_triple(tree: Any, placed: list[Placed], face: Box, whole: Box, own: Box | None,
                style: str = "pen-writing") -> bool:
    """Seat the three groups of a triple as the font seats its own. `own` is the ink box of the part
    written alone."""
    from .compose import mapped

    if not is_triple(tree) or not placed or len(placed) % 3 or any(p.cut for p in placed):
        return False
    # A bundled form has one weight, too thin at a third of the character: a cut of the same part that
    # takes weight stands in for it.
    cut = next((p for p in placed if not p.fixed), None) if len(placed) == 3 else None
    if cut:
        for p in placed:
            if p.fixed:
                p.part, p.source, p.native, p.origin, p.fixed = cut.part, cut.source, cut.native, cut.origin, False
    n, triple = len(placed) // 3, TRIPLES[style]
    x0, y0, x1, y1 = mapped(triple.ink, whole, face)
    w, h = (own[2] - own[0], own[3] - own[1]) if own else (1.0, 1.0)
    tall = y1 - y0
    low = triple.pair * tall
    high = tall - low + triple.overlap * tall
    middle, cell = (x0 + x1) / 2, (x1 - x0) / 2
    top = min(triple.top * (x1 - x0), w * high / h * triple.top_stretch)
    each = min(cell - 4, w * low / h * triple.stretch)
    slack = (cell - each) * triple.slack
    seats = ((middle - top / 2, y1 - high, middle + top / 2, y1),
             (x0 + slack, y0, x0 + slack + each, y0 + low),
             (x1 - slack - each, y0, x1 - slack, y0 + low))
    for i, seat in enumerate(seats):
        group = placed[i * n:i * n + n]
        source = tuple(_union(group))
        # A flat part such as 一 is not drawn up to fill its seat.
        kept = min(seat[3] - seat[1], h * (seat[2] - seat[0]) / w * triple.stretch)
        at = (seat[1] + seat[3]) / 2
        for p in group:
            p.target = mapped(p.target, source, (seat[0], at - kept / 2, seat[2], at + kept / 2))
    return True


def _outlines(group: list[Placed]) -> list[np.ndarray]:
    from .compose import _rings

    return [np.asarray(ring) for p in group for ring in _rings(p.part.contours, p.contours(), 4)]


def _samples(group: list[Placed]) -> np.ndarray:
    """Points along the outlines of a group, no more than ten units apart."""
    out = []
    for ring in _outlines(group):
        step = np.roll(ring, -1, axis=0) - ring
        for (x, y), (dx, dy) in zip(ring.tolist(), step.tolist()):
            n = max(1, ceil(hypot(dx, dy) / 10))
            out.extend((x + dx * k / n, y + dy * k / n) for k in range(n))
    return np.array(out).reshape(-1, 2)


def ink_gap(a: list[Placed], b: list[Placed]) -> float:
    """The least distance between the outlines of two groups."""
    first, second = _samples(a), _samples(b)
    if not len(first) or not len(second):
        return FARTHEST
    best = FARTHEST
    for at in range(0, len(first), 256):
        apart = first[at:at + 256, None, :] - second[None, :, :]
        best = min(best, float(np.sqrt((apart ** 2).sum(axis=2).min())))
    return best


def _extent(group: list[Placed], axis: int) -> float:
    box = _union(group)
    return box[axis + 2] - box[axis]


def _reach(group: list[Placed], axis: int, side: int, by: float) -> None:
    """Move the edge of `group` on the `side` given (1 right or upper, -1 left or lower) outwards."""
    from .compose import mapped

    source = tuple(_union(group))
    to = list(source)
    if side > 0:
        to[axis + 2] += by
    else:
        to[axis] -= by
    for p in group:
        p.target = mapped(p.target, source, tuple(to))


def _lone_upright(p: Placed) -> bool:
    return len(p.part.contours) == 1 and p.source[3] - p.source[1] > 5 * (p.source[2] - p.source[0])


def _is_stack(group: list[Placed]) -> bool:
    """Whether the parts of a group stand one over another, none beside or across another."""
    boxes = [p.target for p in group]
    return len(boxes) > 1 and all(
        min(a[3], b[3]) - max(a[1], b[1]) < 0.3 * min(a[3] - a[1], b[3] - b[1])
        for i, a in enumerate(boxes) for b in boxes[i + 1:])


def settle_seams(spaced: list[tuple], placed: list[Placed], framed: Collection[int] = ()) -> None:
    """Bring neighbours to the distance the font keeps: apart where they touch, together where a hole
    shows between them. The outer edges stay, so the character keeps its size.
    `framed` holds the ids of parts seated in a shared frame, which keep their seats."""
    drawn = {id(p): i for i, p in enumerate(placed)}
    seen = set()
    for axis, a, b in spaced:
        if not all(id(p) in drawn and id(p) not in framed and not p.fixed and not p.cut for p in (*a, *b)):
            continue
        key = tuple(tuple(drawn[id(p)] for p in group) for group in (a, b))
        if key in seen:
            continue
        seen.add(key)
        sides = (1, -1) if axis == 0 else (-1, 1)
        gap = ink_gap(a, b)
        if axis == 1 and len(b) == 1 and _lone_upright(b[0]):
            if 0 < gap < JOIN_REACH:
                _reach(b, 1, 1, gap + JOIN_INTO)
            continue
        for _ in range(3):
            if axis != 0 or gap >= TIGHT:
                break
            for group, other, side in ((a, b, 1), (b, a, -1)):
                if not _is_stack(group):
                    continue
                each = [ink_gap([p], other) for p in group]
                near = min(each)
                i = each.index(near)
                rest = min(space for k, space in enumerate(each) if k != i)
                if rest - near < HOLE:
                    continue
                _reach([group[i]], 0, side, -min(rest - near - 8, max(TIGHT + 4 - near, 10), CHANGE * _extent([group[i]], 0)))
                gap = ink_gap(a, b)
        for _ in range(3):
            want = gap - AIM[axis] if gap > LOOSE[axis] else gap - LEAST - 4 if gap < LEAST else 0.0
            if not want:
                break
            sizes = [_extent(group, axis) for group in (a, b)]
            for group, side, size in zip((a, b), sides, sizes):
                most = CHANGE * size
                _reach(group, axis, side, max(-most, min(most, want * size / sum(sizes))))
            gap = ink_gap(a, b)


def _bar_slope(p: Placed) -> float | None:
    """The slope of a part's level bars in its own glyph, by their length, or None."""
    wide = p.source[2] - p.source[0]
    runs = []
    for ring in _outlines([replace(p, target=p.source, weight=(0.0, 0.0))]):
        for dx, dy in (np.roll(ring, -1, axis=0) - ring).tolist():
            if abs(dx) > 0.2 * wide and abs(dy / dx) < 0.2:
                runs.append((dy / dx, abs(dx)))
    if len(runs) < 2:
        return None
    runs.sort()
    half = sum(length for _, length in runs) / 2
    for slope, length in runs:
        half -= length
        if half <= 0:
            return slope
    return None


def keep_slope(placed: list[Placed], framed: Collection[int] = ()) -> None:
    """Keep the slope of the bars of a part drawn narrower than its glyph: narrowing alone steepens it."""
    from .compose import Part

    for p in placed:
        if p.fixed or p.cut or id(p) in framed or not p.part.contours:
            continue
        sx, sy = p.scale
        if sx <= 0 or sy / sx < 1.2:
            continue
        slope = _bar_slope(p)
        if not slope:
            continue
        lean, middle = slope * (sx / sy - 1), (p.source[0] + p.source[2]) / 2
        if abs(lean) * (p.target[2] - p.target[0]) < LEAN:
            continue

        def level(points: np.ndarray, lean: float = lean, middle: float = middle) -> np.ndarray:
            points = np.array(points, float)
            points[:, 1] += lean * (points[:, 0] - middle)
            return points

        p.part = Part([replace(c, light=level(c.light), heavy=level(c.heavy), width=c.width, weigh=None)
                       for c in p.part.contours])



def movable(tree: Any, placed: list[Placed], framed: Collection[int] = ()) -> bool:
    """Whether the parts may move: none keeps a seat something else gave it, and none is laid across another."""
    return "⿻" not in str(tree) and not any(p.fixed or p.cut or id(p) in framed or not p.part.contours for p in placed)


def levels_of(tree: Any, placed: list[Placed], framed: Collection[int] = ()) -> list[Level]:
    """The rows and stacks of a drawing, inner ones first; none where a leaf is not drawn as one part
    of its own, or the parts are not `movable`."""
    if not movable(tree, placed, framed):
        return []
    levels: list[Level] = []
    leaves = iter(placed)

    def walk(node: Any) -> list[Placed]:
        if not isinstance(node, tuple):
            return [next(leaves)]
        groups = [walk(child) for child in node[1:]]
        if node[0] in AXES:
            levels.append(Level(node, AXES[node[0]], groups))
        return [p for group in groups for p in group]

    try:
        whole = walk(tree)
    except StopIteration:
        return []
    return levels if len(whole) == len(placed) else []


def _widen(p: Placed, room: list[float]) -> None:
    """Widen a part of a stack drawn narrower than its glyph, where the rest of the stack is much wider
    and no character of the font tells its width."""
    if _lone_upright(p):
        return
    x0, y0, x1, y1 = p.target
    wide, (sx, sy) = x1 - x0, p.scale
    squeezed, left, right = sy / sx, x0 - room[0], room[2] - x1
    if squeezed < 1.15 or wide > 0.65 * (room[2] - room[0]):
        return
    by = min(0.2 * wide, wide * (squeezed - 1), 0.6 * (left + right))
    p.target = (x0 - by * left / (left + right), y0, x1 + by * right / (left + right), y1)


@contextmanager
def _clearly(groups: list[list[Placed]], i: int) -> Iterator[None]:
    """Change the one part of a stack's group `i`, unless that brings it up against the part over or
    under it: 朩 narrowed between the legs of 其 stays between them."""
    group = groups[i]
    was, beside = group[0].target, [groups[k] for k in (i - 1, i + 1) if 0 <= k < len(groups)]
    gaps = [ink_gap(group, other) for other in beside]
    yield
    for other, gap in zip(beside, gaps, strict=True):
        if ink_gap(group, other) < min(LEAST, gap):
            group[0].target = was
            return


def own_widths(levels: list[Level], own: Callable[[str, str, int], list[tuple[float, float]]]) -> None:
    """Keep the width of each part within what the font's own characters give it in that place.
    `own` gives the (width, centre) of the part's cuts there, as shares of the row or stack they were
    cut from."""
    for node, axis, groups in levels:
        if is_triple(node):
            continue
        frame = _union([p for group in groups for p in group])
        wide = frame[2] - frame[0]
        for i, group in enumerate(groups):
            if isinstance(node[i + 1], tuple) or len(group) != 1:
                continue
            p, cuts = group[0], own(node[i + 1], node[0], i)
            if len(cuts) < WITNESSES_LEAST:
                if axis == 1:
                    with _clearly(groups, i):
                        _widen(p, frame)
                continue
            widths = sorted(width for width, _ in cuts)

            def at(f: float, widths: list[float] = widths) -> float:
                return widths[int(f * (len(widths) - 1) + 0.5)]

            share = _extent(group, 0) / wide
            # The learned width of a stacked part answers to what stands with it: only a clear miss is mended.
            to = max(0.9 * at(0.1), min(at(0.9), share)) if axis else max(at(0.25), min(at(0.75), share))
            if abs(to - share) < 0.02:
                continue
            if axis == 0:
                if len(groups) == 2:
                    by = max(-YIELD, min(YIELD, to - share)) * wide
                    _reach(group, 0, -1 if i else 1, by)
                    _reach(groups[1 - i], 0, 1 if i else -1, -by)
                continue
            # The widest part of a stack is what the others are measured against.
            if not any(k != i and _extent(other, 0) > 0.95 * wide for k, other in enumerate(groups)):
                continue
            centres, half = sorted(centre for _, centre in cuts), to * wide / 2
            x = max(frame[0] + half, min(frame[2] - half, frame[0] + wide * centres[len(centres) // 2]))
            with _clearly(groups, i):
                p.target = (x - half, p.target[1], x + half, p.target[3])


def centre_tops(levels: list[Level]) -> None:
    """Centre the top of a stack over the strokes right under it: 吅 over the bar of 厂, whose foot
    sweeps left."""
    for node, axis, groups in levels:
        if axis != 1 or is_triple(node):
            continue
        top, below = groups[0], groups[1]
        box, frame = _union(top), _union([p for group in groups for p in group])
        if box[2] - box[0] > 0.9 * (frame[2] - frame[0]):
            continue
        _, y0, _, y1 = _union(below)
        points = _samples(below)
        near = points[points[:, 1] > y1 - UNDER * (y1 - y0), 0]
        # Only strokes wider than the top tell where its middle is.
        if not len(near) or near.max() - near.min() < box[2] - box[0]:
            continue
        by = max(frame[0] - box[0], min(frame[2] - box[2], float(near.min() + near.max() - box[0] - box[2]) / 2))
        for p in top:
            p.target = (p.target[0] + by, p.target[1], p.target[2] + by, p.target[3])


def rise_to_cover(levels: list[Level]) -> None:
    """Under a cover each half of a row rises to it by itself."""
    for node, axis, groups in levels:
        if axis != 1 or is_triple(node):
            continue
        for i in range(1, len(groups)):
            row = next((level for level in levels if level.node is node[i + 1]), None)
            if row is None or row.axis != 0:
                continue
            cap = max(_union(groups[i - 1])[1] - AIM[1], *(_union(g)[3] for g in row.groups))
            for half in row.groups:
                gap, room = ink_gap(groups[i - 1], half), max(0.0, cap - _union(half)[3])
                if gap > LOOSE[1] and room > 0:
                    _reach(half, 1, 1, min(gap - AIM[1], CHANGE * _extent(half, 1), room))


def fill_face(tree: Any, placed: list[Placed], face: Box, framed: Collection[int] = ()) -> None:
    """Bring the ink of a row or a stack to the edges of the face, as the font's own characters stand."""
    from .compose import mapped

    if not isinstance(tree, tuple) or tree[0] not in AXES or len(placed) < 2 or not movable(tree, placed, framed):
        return
    box = tuple(_union(placed))
    to = tuple(face[i] if abs(face[i] - v) <= FILL * (face[i % 2 + 2] - face[i % 2]) else v for i, v in enumerate(box))
    for p in placed:
        p.target = mapped(p.target, box, to)


def settle_lines(levels: list[Level]) -> None:
    """Bring the heads and feet of two stacks side by side to common lines."""
    if not levels:
        return
    root = levels[-1]
    if root.axis != 0 or any(len(group) < 2 for group in root.groups):
        return
    for side in (-1, 1):
        ends = [side * _union(group)[1 if side < 0 else 3] for group in root.groups]
        line = max(ends)
        for group, end in zip(root.groups, ends):
            off = line - end - APART
            if 0 < off < LINE_CHANGE * _extent(group, 1):
                _reach(group, 1, side, off)
