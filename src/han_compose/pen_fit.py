"""How Pen Writing seats its parts, after its font's own characters (`js/src/pen-fit.js`)."""

from __future__ import annotations

from collections.abc import Collection
from dataclasses import replace
from math import ceil, hypot
from typing import TYPE_CHECKING, Any

import numpy as np

if TYPE_CHECKING:
    from .compose import Box, Placed

#: The font's own triples (森 晶 轟 焱 毳 姦 犇 磊), as shares of the face: the lower pair spans it, .465
#: of its height, and the top is narrower. A part keeps its own proportions within the stretch.
PAIR, TOP, OVERLAP, STRETCH, SLACK = 0.465, 0.8, 0.01, 1.3, 0.45
#: The ink the font's full characters cover, in the face every drawing starts from.
INK = (57.0, -92.0, 942.0, 806.0)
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


def is_triple(tree: Any) -> bool:
    """Whether `tree` is one part over a pair of the same part."""
    return (isinstance(tree, tuple) and len(tree) == 3 and tree[0] == "⿱"
            and isinstance(tree[2], tuple) and len(tree[2]) == 3 and tree[2][0] == "⿰"
            and tree[1] == tree[2][1] == tree[2][2])


def _union(group: list[Placed]) -> list[float]:
    boxes = [p.target for p in group]
    return [min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes)]


def seat_triple(tree: Any, placed: list[Placed], face: Box, whole: Box, own: Box | None) -> bool:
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
    n = len(placed) // 3
    x0, y0, x1, y1 = mapped(INK, whole, face)
    w, h = (own[2] - own[0], own[3] - own[1]) if own else (1.0, 1.0)
    tall = y1 - y0
    low = PAIR * tall
    high = tall - low + OVERLAP * tall
    middle, cell = (x0 + x1) / 2, (x1 - x0) / 2
    top = min(TOP * (x1 - x0), w * high / h * STRETCH)
    each = min(cell - 4, w * low / h * STRETCH)
    slack = (cell - each) * SLACK
    seats = ((middle - top / 2, y1 - high, middle + top / 2, y1),
             (x0 + slack, y0, x0 + slack + each, y0 + low),
             (x1 - slack - each, y0, x1 - slack, y0 + low))
    for i, seat in enumerate(seats):
        group = placed[i * n:i * n + n]
        source = tuple(_union(group))
        # A flat part such as 一 is not drawn up to fill its seat.
        kept = min(seat[3] - seat[1], h * (seat[2] - seat[0]) / w * STRETCH)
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
        if axis == 0 and gap < TIGHT:
            for group, other, side in ((a, b, 1), (b, a, -1)):
                if not _is_stack(group):
                    continue
                each = [ink_gap([p], other) for p in group]
                near = min(each)
                i = each.index(near)
                rest = min(space for k, space in enumerate(each) if k != i)
                if rest - near < HOLE:
                    continue
                _reach([group[i]], 0, side, -min(rest - near - 8, TIGHT + 4 - near, 1.4 * CHANGE * _extent([group[i]], 0)))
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


def fill_stacks(spaced: list[tuple], placed: list[Placed], framed: Collection[int] = ()) -> None:
    """Widen a part of a stack drawn narrower than its glyph, where the rest of the stack is much wider."""
    drawn, done = {id(p) for p in placed}, set()
    for axis, a, b in spaced:
        if axis != 1 or not all(id(p) in drawn and id(p) not in framed and not p.fixed and not p.cut for p in (*a, *b)):
            continue
        room = _union([*a, *b])
        for group in (a, b):
            p = group[0]
            if len(group) > 1 or id(p) in done or _lone_upright(p):
                continue
            x0, y0, x1, y1 = p.target
            wide, (sx, sy) = x1 - x0, p.scale
            squeezed, left, right = sy / sx, x0 - room[0], room[2] - x1
            if squeezed < 1.15 or wide > 0.85 * (room[2] - room[0]):
                continue
            done.add(id(p))
            by = min(0.2 * wide, wide * (squeezed - 1), 0.6 * (left + right))
            p.target = (x0 - by * left / (left + right), y0, x1 + by * right / (left + right), y1)
