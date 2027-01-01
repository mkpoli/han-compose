"""Whether a cut piece has lost a stroke of its operand or taken one of its neighbour's.

A share of all ink misses a lost dot: the foot of 貝 is a few hundredths of 債. A stroke is
measured on its own scale instead: the largest patch of one drawing that the other, widened by
half a stroke, leaves uncovered and that stays at least half a stroke thick, in squared stroke
widths. Both drawings fill a frame of the piece's own proportions, so a part squeezed into a
narrow column keeps the stroke width it is drawn with.

A surround is drawn around what it holds: the head of 虍 is a third of 慮 and half of 虎. Its
reference is compared once more with the hollow it leaves brought to the piece's own.
"""
from __future__ import annotations

import math
from collections.abc import Callable, Sequence

import numpy as np

from ._raster import grown_mask as grown

#: The side of the frame a piece is measured in, in pixels.
SIZE = 64
#: The largest patch, in squared stroke widths, one drawing may hold that the other lacks; a dot is
#: about two.
LIMIT = 1.0
#: The same, against the operand's own glyph when too few other cuts stand beside a piece: the glyph
#: is drawn for no place, and its strokes run longer or shorter than a placed part's (夫 under 艹).
GLYPH_LIMIT = 2.0
#: The most other cuts of a place a piece is compared with.
PEERS = 12

#: Where the part a surround holds lies in the surround's box, as the (column, row) of a cell of the
#: box cut in thirds: 0 at the left or top, 1 in the middle, 2 at the right or bottom.
HOLLOWS = {"⿴0": (1, 1), "⿵0": (1, 2), "⿶0": (1, 0), "⿷0": (2, 1), "⿼0": (0, 1),
           "⿸0": (2, 2), "⿹0": (0, 2), "⿺0": (2, 0), "⿽0": (0, 0)}
#: The least share of the box's side a hollow takes for its edges to be brought to another's.
HOLLOW = 0.15
#: The most one side of an edge is stretched or squeezed for that: 广 without its dot has a head half
#: as high as a whole one, and must not be taken for one.
STRETCH = 1.5
#: `LIMIT` once the hollows are brought together: nothing is left then but a difference in strokes.
FOLDED_LIMIT = 0.5
#: The most of either drawing's ink left uncovered then: a thin bar's loss is too thin for a patch.
FOLDED_SHARE = 0.05


def aspect_key(aspect: float) -> int:
    """An aspect in steps of 5%, so that the cuts of one place share their references' drawings."""
    return round(math.log(aspect) * 20)


def keyed_aspect(key: int) -> float:
    """The aspect `aspect_key` names."""
    return math.exp(key / 20)


def framed(rings: list[np.ndarray], box: tuple[float, float, float, float], aspect: float,
           fill, size: int = SIZE) -> np.ndarray:
    """The ink of `rings` drawn within `box`, stretched to a frame of `aspect` (width over height)
    centred in a size × size square."""
    x0, y0, x1, y1 = box
    w, h = max(x1 - x0, 1e-6), max(y1 - y0, 1e-6)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    # The square's span in the box's units: the frame's long side fills the square.
    if aspect >= 1:
        sx, sy = w, h * aspect
    else:
        sx, sy = w / aspect, h
    return fill(rings, size, (cx - sx / 2, cy - sy / 2, cx + sx / 2, cy + sy / 2)).astype(bool)


def hollow(mask: np.ndarray, cell: tuple[int, int]) -> tuple[float, float, float, float] | None:
    """The largest empty rectangle of a drawing that covers the middle of `cell` and reaches the
    sides of the ink `cell` lies on: (left, top, right, bottom) as shares of the ink's box, or None
    when the drawing leaves no such room."""
    rows, cols = np.flatnonzero(mask.any(1)), np.flatnonzero(mask.any(0))
    if not len(rows):
        return None
    ink = mask[rows[0]:rows[-1] + 1, cols[0]:cols[-1] + 1]
    h, w = ink.shape
    # Every span of rows the rectangle may take: anchored at the box's top or bottom where the cell
    # is, else around the middle row.
    tops, ends = {0: ([0], range(1, h + 1)), 1: (range(h // 2 + 1), range(h // 2 + 1, h + 1)),
                  2: (range(h), [h])}[cell[1]]
    best, found = 0, None
    for top in tops:
        for end in ends:
            taken = np.flatnonzero(ink[top:end].any(0))
            if cell[0] == 0:
                left, right = 0, int(taken[0]) if len(taken) else w
            elif cell[0] == 2:
                left, right = int(taken[-1]) + 1 if len(taken) else 0, w
            else:
                middle = w // 2
                before, after = taken[taken <= middle], taken[taken > middle]
                left = int(before[-1]) + 1 if len(before) else 0
                right = int(after[0]) if len(after) else w
                if left > middle:
                    continue
            if right - left < HOLLOW * w or end - top < HOLLOW * h:
                continue
            area = (right - left) * (end - top)
            if area > best:
                best, found = area, (left / w, top / h, right / w, end / h)
    return found


def folds(mine: tuple[float, float, float, float], theirs: tuple[float, float, float, float],
          ) -> tuple[tuple[list[float], list[float]], tuple[list[float], list[float]]] | None:
    """What brings the edges of the hollow `theirs` to `mine`, across x and down y: the shares of the
    box to move and where each goes. None when a side would be stretched or squeezed too far."""
    out = []
    for a in (0, 1):
        source, target = [0.0], [0.0]
        for k in (a, a + 2):
            if 0 < theirs[k] < 1 and 0 < mine[k] < 1:
                source.append(theirs[k])
                target.append(mine[k])
        source.append(1.0)
        target.append(1.0)
        for i in range(1, len(source)):
            ratio = (target[i] - target[i - 1]) / max(source[i] - source[i - 1], 1e-6)
            if not 1 / STRETCH <= ratio <= STRETCH:
                return None
        out.append((source, target))
    return out[0], out[1]


def folded(rings: list[np.ndarray], box: tuple[float, float, float, float], moves) -> list[np.ndarray]:
    """`rings` (y up) with the edges of their hollow moved as `folds` says; edges crossing an
    interior fold line are split there first so diagonal strokes stay invariant to collinear vertices."""
    x0, y0, x1, y1 = box
    w, h = max(x1 - x0, 1e-6), max(y1 - y0, 1e-6)
    (xs, xt), (ys, yt) = moves
    x_knots, y_knots = xs[1:-1], ys[1:-1]
    out_rings: list[np.ndarray] = []
    for ring in rings:
        n = len(ring)
        if n < 2:
            out_rings.append(ring.copy())
            continue
        us = (ring[:, 0] - x0) / w
        vs = (y1 - ring[:, 1]) / h
        pts: list[tuple[float, float]] = []
        for i in range(n):
            j = (i + 1) % n
            u0, v0, u1, v1 = float(us[i]), float(vs[i]), float(us[j]), float(vs[j])
            ts = [0.0]
            for k in x_knots:
                if (u0 < k < u1) or (u0 > k > u1):
                    ts.append((k - u0) / (u1 - u0))
            for k in y_knots:
                if (v0 < k < v1) or (v0 > k > v1):
                    ts.append((k - v0) / (v1 - v0))
            ts.sort()
            prev = -1.0
            for t in ts:
                if t - prev < 1e-9:
                    continue
                prev = t
                pts.append((u0 + t * (u1 - u0), v0 + t * (v1 - v0)))
        arr = np.array(pts, dtype=float)
        out_rings.append(np.column_stack((x0 + w * np.interp(arr[:, 0], xs, xt),
                                          y1 - h * np.interp(arr[:, 1], ys, yt))))
    return out_rings


def shrunk(mask: np.ndarray, by: int) -> np.ndarray:
    """A mask shrunk by `by` pixels along rows and columns; the border counts as empty."""
    for _ in range(by):
        s = mask.copy()
        s[1:] &= mask[:-1]
        s[:-1] &= mask[1:]
        s[:, 1:] &= mask[:, :-1]
        s[:, :-1] &= mask[:, 1:]
        s[0, :] = s[-1, :] = s[:, 0] = s[:, -1] = False
        mask = s
    return mask


def stroke_width(mask: np.ndarray) -> float:
    """The mean width of a drawing's strokes, in pixels: twice its area over its edge."""
    edge = int((mask & ~shrunk(mask, 1)).sum())
    return 2 * float(mask.sum()) / edge if edge else 0.0


def largest_patch(mask: np.ndarray) -> int:
    """The pixel count of the largest 8-connected patch of a mask."""
    left = {(int(r), int(c)) for r, c in np.argwhere(mask)}
    best = 0
    while left:
        stack = [left.pop()]
        n = 0
        while stack:
            r, c = stack.pop()
            n += 1
            for dr in (-1, 0, 1):
                for dc in (-1, 0, 1):
                    q = (r + dr, c + dc)
                    if q in left:
                        left.remove(q)
                        stack.append(q)
        best = max(best, n)
    return best


def uncovered(a: np.ndarray, b_grown: np.ndarray, width: float, below: float = 0.0) -> float:
    """The largest patch of `a` outside `b_grown` that stays half a stroke thick, in squared stroke
    widths; 0 when all of what lies outside is no more than `below` squared stroke widths."""
    rest = a & ~b_grown
    if width <= 0 or int(rest.sum()) <= below * width * width:
        return 0.0
    by = max(1, int(width / 4))
    thick = grown(shrunk(rest, by), by) & rest
    return largest_patch(thick) / (width * width) if thick.any() else 0.0


class Drawing:
    """A piece or reference drawn in a frame, with its stroke width and its widened ink."""

    __slots__ = ("_by", "_grown", "mask", "width")

    def __init__(self, mask: np.ndarray, width: float | None = None) -> None:
        self.mask = mask
        self.width = stroke_width(mask) if width is None else width
        self._grown: np.ndarray | None = None
        self._by = 0

    def widened(self, by: int) -> np.ndarray:
        if self._grown is None or self._by != by:
            self._grown, self._by = grown(self.mask, by), by
        return self._grown


def pair_width(piece: Drawing, reference: Drawing) -> float:
    """The narrower stroke width of two drawings: a bolder piece cannot hide a patch by its weight."""
    if piece.width and reference.width:
        return min(piece.width, reference.width)
    return piece.width or reference.width


def defects(piece: Drawing, reference: Drawing) -> tuple[float, float]:
    """The largest patch of the reference the piece lacks, and of the piece the reference lacks, in
    squared stroke widths of the narrower drawing."""
    width = pair_width(piece, reference)
    by = max(1, round(width / 2))
    return (uncovered(reference.mask, piece.widened(by), width),
            uncovered(piece.mask, reference.widened(by), width))


def agrees(piece: Drawing, reference: Drawing, limit: float = LIMIT) -> bool:
    """Whether neither drawing holds a stroke the other lacks."""
    width = pair_width(piece, reference)
    by = max(1, round(width / 2))
    return (uncovered(reference.mask, piece.widened(by), width, limit) <= limit
            and uncovered(piece.mask, reference.widened(by), width, limit) <= limit)


def matches(piece: Drawing, reference: Drawing) -> bool:
    """`agrees` for a reference whose hollow was brought to the piece's: held closer, by the largest
    patch and by all the ink either leaves uncovered."""
    by = max(1, round(pair_width(piece, reference) / 2))
    return ((reference.mask & ~piece.widened(by)).sum() <= FOLDED_SHARE * reference.mask.sum()
            and (piece.mask & ~reference.widened(by)).sum() <= FOLDED_SHARE * piece.mask.sum()
            and agrees(piece, reference, FOLDED_LIMIT))


def kept(piece: object, own: object | None, others: Sequence[object], drawing: Callable[[object, int], Drawing],
         aspect: float, few: int, agree: int, share: float, cell: tuple[int, int] | None = None,
         refolded: Callable[[object, int, object], Drawing] | None = None) -> bool:
    """Whether a piece holds the strokes of its operand's own glyph `own`, or those of enough of the
    other cuts of its place (`share` of them and at least `agree`; of fewer than `few`, `agree` or
    all), so that a positional form its hosts share stands. With no glyph of its own and fewer than
    `few` other cuts it stays; a lone cut unlike its glyph does not. A surround, whose held part lies
    in `cell`, also agrees with a reference `refolded` to its own hollow."""
    key = aspect_key(aspect)
    me = drawing(piece, key)
    room = hollow(me.mask, cell) if cell is not None and refolded is not None else None

    def alike(part: object, limit: float) -> bool:
        reference = drawing(part, key)
        if agrees(me, reference, limit):
            return True
        # A lost dot leaves a flat head as well: a piece with fewer outlines than its fellow has lost one.
        whole = len(getattr(piece, "contours", None) or ()) >= len(getattr(part, "contours", None) or ())
        theirs = hollow(reference.mask, cell) if room is not None and whole else None
        moves = folds(room, theirs) if theirs is not None else None
        return moves is not None and matches(me, refolded(part, key, moves))

    if own is not None and alike(own, LIMIT if len(others) >= few else GLYPH_LIMIT):
        return True
    if own is None and len(others) < few:
        return True
    own_contours = getattr(own, "contours", None)
    piece_contours = getattr(piece, "contours", None)
    if (own_contours is not None and piece_contours is not None
            and len(others) < few and len(own_contours) >= 5
            and len(piece_contours) * 2 < len(own_contours)):
        return False
    # Fewer cuts than `few` vouch for a piece when `agree` of them agree, or all if there are fewer.
    need = max(agree, math.ceil(share * len(others))) if len(others) >= few else min(agree, len(others))
    if need == 0:
        return False
    agreeing = 0
    for other in others:
        if agreeing >= need:
            break
        if alike(other, LIMIT):
            agreeing += 1
    return agreeing >= need
