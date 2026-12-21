"""A zi.tools stroke chain (`#(-𠃌㇉)`, 白式 IDS §5) drawn from the face's own strokes: the Python side of
`js/src/stroke-chain.js`, with the same results. The chain says which stroke ends meet; `solve_chain`
finds a drawing of it on a grid, and `chain_form` carries each stroke's glyph onto that grid, its bars
moved rigidly and the room between them stretched.
Notation: NightFurySL2001, （白式）IDS 延展语法导论, <https://nightfurySl2001.github.io/bai-ids/>, §5."""

from __future__ import annotations

import json
import math
import re
from dataclasses import dataclass, field, replace
from functools import cache

import numpy as np

from ._raster import fill
from .compose import (
    STROKE_CHAINS,
    Contour,
    Part,
    _chain_catalogues,
    _rings,
    drawing_chain,
)
from .vocab import ROOT

#: The segments each stroke is written with: H rightward, S downward, P down-left, N down-right, T
#: up-right, and the clockwise quarter arcs a–d. A hook ends a stroke without moving its end.
SEGMENTS = {
    "一": "H", "丨": "S", "丿": "P", "乀": "N", "丶": "N", "㇀": "T", "㇂": "N", "㇄": "SH", "㇅": "HSH", "㇇": "HP",
    "㇈": "HSH", "㇉": "SHS", "㇊": "HST", "㇌": "HPN", "㇘": "SL", "㇢": "P", "㇁": "N", "㇋": "HPHP", "㇍": "HSH",
    "㇎": "HSHS", "㇝": "N", "乁": "HN", "乙": "HPH", "乚": "SH",
    "乛": "H", "亅": "S", "𠃊": "SH", "𠃋": "PH", "𠃌": "HS", "𠃍": "HS", "𠃑": "SHS", "𠄌": "ST", "𠄎": "HSHS", "⺄": "HN",
    "◝": "a", "◞": "b", "◟": "c", "◜": "d",
}
#: CJK Strokes block (U+31C0–U+31E5) aliases for the canonical Han strokes the exports carry.
STROKE_ALIASES = {
    "㇆": "𠃌", "㇏": "乀", "㇐": "一", "㇑": "丨", "㇒": "丿", "㇓": "丿", "㇔": "丶",
    "㇕": "𠃍", "㇖": "乛", "㇗": "𠃊", "㇙": "𠄌", "㇚": "亅", "㇛": "𡿨", "㇜": "𠃋", "㇞": "𠃑",
    "㇟": "乚", "㇠": "乙", "㇡": "𠄎",
}
#: A segment's direction, x then y, y up.
STEP = {"L": (-1, 0), "H": (1, 0), "S": (0, -1), "P": (-1, -1), "N": (1, -1), "T": (1, 1),
        "a": (1, -1), "b": (-1, -1), "c": (-1, 1), "d": (1, 1)}
#: How many orderings of one axis are tried, and how many chains' drawings are kept.
MOST_ORDERS = 400
MOST_SOLVED = 500
#: The room between two grid lines: full where strokes stand across it, less where they only pass.
OPEN, PASS, OFFSET = 1, 0.45, 0.28
#: The em box a chain's strokes fill, in font units.
BOX = (100, -20, 900, 790)
#: The grid `linesOf` reads a glyph on, and the cell count of the join fitting.
RASTER = 240
SIZE = 144
#: Where the guide font draws the loop of `#(丨x4◞◟◜◝◞◝◞◝)`: the end of each of its nine strokes.
GUIDE_LOOP = "#(丨x4◞◟◜◝◞◝◞◝)"
GUIDE_LOOP_TURNS = [
    (600, 803), (600, 715), (278, 411), (174, 492), (402, 602), (745, 439), (418, 315),
    (772, 217), (255, 85), (873, -18),
]


@cache
def _landmarks() -> dict[str, list[float]]:
    """Directed vertex measurements from independent zi.tools drawings, keyed by the raw chain."""
    return json.loads((ROOT / "js" / "src" / "chain-landmarks.json").read_text(encoding="utf-8"))


def historical_chain_graph(text: str) -> dict | None:
    """The attested topology of a chain without a verified modern equivalent. Endpoint 0 is the
    beginning of a stroke and 1 is its end."""
    return _chain_catalogues()[1]["graphs"].get(text)


@dataclass
class ChainStroke:
    char: str
    reversed: bool
    cross: int | None
    at: list[int] = field(default_factory=list)


@dataclass
class Segment:
    stroke: int
    start: int
    end: int
    kind: str


class _Classes:
    """Vertices grouped by what must coincide."""

    def __init__(self, n: int):
        self.up = list(range(n))

    def find(self, i: int) -> int:
        if self.up[i] != i:
            self.up[i] = self.find(self.up[i])
        return self.up[i]

    def join(self, a: int, b: int) -> None:
        self.up[self.find(a)] = self.find(b)


@dataclass
class Solved:
    """A drawing of a chain: each vertex's x and y line and each line's place, 0 to 1."""

    strokes: list[ChainStroke]
    segments: list[Segment]
    xs: _Classes
    ys: _Classes
    points: _Classes
    x: dict[int, float]
    y: dict[int, float]
    broken: int


def _chain_body(text: str) -> list[str] | None:
    """The characters inside `#(` `)` where the text is exactly one chain, else None."""
    chars = list(text)
    if chars[:2] != ["#", "("] or ")" not in chars[2:]:
        return None
    end = chars.index(")", 2)
    if end > 128 or end + 1 != len(chars) or not re.fullmatch(r"[^\s()\[\]{}#&;]+", "".join(chars[2:end])):
        return None
    return chars[2:end]


def is_chain(text) -> bool:
    """Whether a component is a stroke chain no character is read for."""
    if not isinstance(text, str) or not text.startswith("#("):
        return False
    chars = list(text)
    if ")" not in chars[2:]:
        return False
    end = chars.index(")", 2)
    return end <= 128 and bool(re.fullmatch(r"[^\s()\[\]{}#&;]+", "".join(chars[2:end])))


def parse_chain(text: str) -> tuple[list[ChainStroke], bool] | None:
    """The strokes of a chain, or None where it names one this module has no segments for. Letters
    are read as the character they spell, longest first."""
    text = drawing_chain(text)
    historic = historical_chain_graph(text)
    if historic and all(char in SEGMENTS for char in historic["strokes"]):
        return [ChainStroke(char, False, None) for char in historic["strokes"]], False
    body = _chain_body(text)
    if body is None:
        return None
    closed = body[-1] == "z"
    if closed:
        body.pop()
    strokes: list[ChainStroke] = []
    at = 0
    while at < len(body):
        reversed_ = body[at] == "-"
        if reversed_:
            at += 1
        char = body[at] if at < len(body) else None
        end = at + 1
        if char is not None and "A" <= char <= "Z":
            stop = at
            while stop < len(body) and re.fullmatch("[A-Za-z]", body[stop]):
                stop += 1
            while stop > at:
                named = STROKE_CHAINS.get("".join(body[at:stop]))
                if named and named in SEGMENTS:
                    char, end = named, stop
                    break
                stop -= 1
        if char:
            char = STROKE_ALIASES.get(char, char)
        if not char or char not in SEGMENTS:
            return None
        at = end
        cross = None
        if at < len(body) and body[at] == "x":
            digits = ""
            at += 1
            while at < len(body) and "0" <= body[at] <= "9":
                digits += body[at]
                at += 1
            if not digits:
                return None
            cross = int(digits)
        elif at < len(body) and body[at] == "b":
            at += 1
        strokes.append(ChainStroke(char, reversed_, cross))
    return (strokes, closed) if strokes else None


def _orders(ids: list[int], before: list[tuple[int, int]]) -> list[dict[int, int]]:
    """The orderings of `ids` that keep every `before` pair strictly apart, as levels, ties allowed."""
    out: list[dict[int, int]] = []

    def walk(left: list[int], levels: dict[int, int], level: int) -> None:
        if len(out) >= MOST_ORDERS:
            return
        if not left:
            out.append(dict(levels))
            return
        free = [i for i in left if not any(b == i and a in left for a, b in before)]
        if not free:
            return
        # Earlier written lines first, alone before together.
        for bits in range(1, 1 << min(len(free), 5)):
            taken = [i for k, i in enumerate(free) if bits >> k & 1]
            for i in taken:
                levels[i] = level
            walk([i for i in left if i not in taken], levels, level + 1)
            for i in taken:
                del levels[i]

    walk(ids, {}, 0)
    return out


def _sign(v: float) -> int:
    return (v > 0) - (v < 0)


def _meeting(a: list[float], b: list[float]) -> str | None:
    """Whether two straight segments share a point, and whether they cross inside both."""

    ax0, ay0, ax1, ay1 = a
    bx0, by0, bx1, by1 = b
    # Which side of the other segment's line each end lies on, each worked out once.
    a0 = _sign((bx1 - bx0) * (ay0 - by0) - (by1 - by0) * (ax0 - bx0))
    a1 = _sign((bx1 - bx0) * (ay1 - by0) - (by1 - by0) * (ax1 - bx0))
    b0 = _sign((ax1 - ax0) * (by0 - ay0) - (ay1 - ay0) * (bx0 - ax0))
    b1 = _sign((ax1 - ax0) * (by1 - ay0) - (ay1 - ay0) * (bx1 - ax0))
    if a0 * a1 < 0 and b0 * b1 < 0:
        return "cross"

    def within(x0, y0, x1, y1, x, y):
        return min(x0, x1) <= x <= max(x0, x1) and min(y0, y1) <= y <= max(y0, y1)

    touches = ((a0 == 0 and within(bx0, by0, bx1, by1, ax0, ay0)) or (a1 == 0 and within(bx0, by0, bx1, by1, ax1, ay1))
               or (b0 == 0 and within(ax0, ay0, ax1, ay1, bx0, by0)) or (b1 == 0 and within(ax0, ay0, ax1, ay1, bx1, by1)))
    return "touch" if touches else None


_solved: dict[str, Solved | None] = {}


def solve_chain(text: str) -> Solved | None:
    """A drawing of a chain on a grid, or None where the joins contradict each other. Each chain is
    solved once however many composers ask."""
    text = drawing_chain(text)
    if text not in _solved:
        if len(_solved) >= MOST_SOLVED:
            _solved.clear()
        _solved[text] = _solve(text)
    return _solved[text]


def _solve(text: str) -> Solved | None:
    chain = parse_chain(text)
    if not chain:
        return None
    strokes, closed = chain
    count = 0
    segments: list[Segment] = []
    for i, stroke in enumerate(strokes):
        kinds = list(SEGMENTS[stroke.char])
        stroke.at = list(range(count, count + len(kinds) + 1))
        count += len(kinds) + 1
        segments.extend(Segment(i, stroke.at[k], stroke.at[k + 1], kind) for k, kind in enumerate(kinds))

    def first(s: ChainStroke) -> int:
        return s.at[-1] if s.reversed else s.at[0]

    def last(s: ChainStroke) -> int:
        return s.at[0] if s.reversed else s.at[-1]

    xs, ys, points = _Classes(count), _Classes(count), _Classes(count)

    def meet(a: int, b: int) -> None:
        xs.join(a, b)
        ys.join(a, b)
        points.join(a, b)

    graph = historical_chain_graph(text)
    if graph:
        # Early editions specify pairs of stroke endpoints. Some paths branch or share two ends, so
        # adjacent strokes need not be joined in their listed order.
        def endpoint(end):
            return last(strokes[end[0]]) if end[1] else first(strokes[end[0]])

        for left, right in graph["joins"]:
            meet(endpoint(left), endpoint(right))
        pairs = graph["crossings"]
    else:
        for i in range(1, len(strokes)):
            meet(last(strokes[i - 1]), first(strokes[i]))
        if closed:
            meet(last(strokes[-1]), first(strokes[0]))
        pairs = [[i, s.cross] for i, s in enumerate(strokes) if s.cross is not None]
    crossings = {f"{a},{b}" if a < b else f"{b},{a}" for a, b in pairs}
    for s in segments:
        if STEP[s.kind][0] == 0:
            xs.join(s.start, s.end)
        if STEP[s.kind][1] == 0:
            ys.join(s.start, s.end)

    def order(axis: _Classes, d: int) -> list[tuple[int, int]]:
        out = []
        for s in segments:
            if not STEP[s.kind][d]:
                continue
            a, b = axis.find(s.start), axis.find(s.end)
            # Down is later, so both axes run the way they are written.
            out.append((a, b) if (STEP[s.kind][0] > 0 if d == 0 else STEP[s.kind][1] < 0) else (b, a))
        return out

    # The guide illustrates the loop beneath 人 and 二 in 𠆭. Its turns have unequal radii and the tail
    # overshoots the loop. Keep those extrema when placing each face's strokes. Coordinates are
    # measured in the guide font. NightFurySL2001, 白式 IDS §5, example.woff2 U+E00B, revision 104501af.
    if text == GUIDE_LOOP:
        x, y = {}, {}
        for i, s in enumerate(strokes):
            for k, v in enumerate(s.at):
                x[xs.find(v)] = (GUIDE_LOOP_TURNS[i + k][0] - 174) / (873 - 174)
                y[ys.find(v)] = (803 - GUIDE_LOOP_TURNS[i + k][1]) / (803 + 18)
        return Solved(strokes, segments, xs, ys, points, x, y, 0)
    bx, by = order(xs, 0), order(ys, 1)
    if any(a == b for a, b in bx + by):
        return None
    # An axis's lines, in the order the strokes reach them. A leading reversed 丿 starts from a loose
    # foot that hangs to the bottom baseline (like 几 and 風), so keep its foot at the end of the y order.
    leading_pie = not closed and not graph and bool(strokes) and strokes[0].reversed and strokes[0].char == "丿"

    def ids_of(axis: _Classes) -> list[int]:
        ids = list(dict.fromkeys(axis.find(i) for i in range(count)))
        if axis is ys and leading_pie:
            foot = ys.find(first(strokes[0]))
            if foot in ids:
                ids.remove(foot)
                ids.append(foot)
        return ids

    ox, oy = _orders(ids_of(xs), bx), _orders(ids_of(ys), by)
    if not ox or not oy:
        return None
    band_x = {xs.find(s.start) for s in segments if s.kind == "S"}
    band_y = {ys.find(s.start) for s in segments if STEP[s.kind][1] == 0}
    pie_top_x = xs.find(last(strokes[0])) if leading_pie else -1
    ids_x, ids_y = ids_of(xs), ids_of(ys)

    # Strokes written one after another are laid out left to right and top to bottom; bars keep lines
    # of their own, while loose ends line up.
    def cost(levels: dict[int, int], bands: set[int], axis: _Classes) -> float:
        total = 0.0
        ids = ids_x if axis is xs else ids_y
        for i in range(len(ids)):
            for j in range(i + 1, len(ids)):
                a, b = levels.get(ids[i], 0), levels.get(ids[j], 0)
                bars = (ids[i] in bands and ids[j] in bands) or (axis is xs and (ids[i] == pie_top_x or ids[j] == pie_top_x))
                total += 3 if a > b else (1 if bars else 0) if a == b else 0 if bars else 0.5
        return total

    cx = [cost(o, band_x, xs) for o in ox]
    cy = [cost(o, band_y, ys) for o in oy]

    def ring_of(s: Segment, lx: dict, ly: dict) -> list[float]:
        return [lx.get(xs.find(s.start), 0), -ly.get(ys.find(s.start), 0), lx.get(xs.find(s.end), 0), -ly.get(ys.find(s.end), 0)]

    def joined(a: Segment, b: Segment) -> bool:
        return any(points.find(p) == points.find(q) for p in (a.start, a.end) for q in (b.start, b.end))

    # What a pair of segments needs to be judged, apart from where they lie.
    pairs_of = []
    for a in range(len(segments)):
        for b in range(a + 1, len(segments)):
            sa, sb = segments[a], segments[b]
            if sa.stroke == sb.stroke and b == a + 1:
                continue
            pairs_of.append((a, b, f"{sa.stroke},{sb.stroke}" in crossings, f"{sa.stroke},{sb.stroke}",
                             joined(sa, sb) and sa.stroke != sb.stroke))

    def breaks(rings: list[list[float]], most: float = math.inf) -> int:
        """How many joins and crossings a drawing breaks, its segments as `[x0, y0, x1, y1]`;
        counting stops past `most`."""
        total = 0
        crossed = set()
        done = -1
        for a, b, declared, key, touching in pairs_of:
            if a != done:
                if total > most:
                    break
                done = a
            how = _meeting(rings[a], rings[b])
            if not how:
                continue
            if how == "cross" and declared:
                crossed.add(key)
                continue
            if touching and how == "touch":
                # Ends that meet may touch there; lying along each other is an overlap.
                ra, rb = rings[a], rings[b]
                along = (ra[0] == ra[2] and rb[0] == rb[2]) or (ra[1] == ra[3] and rb[1] == rb[3])
                if not along:
                    continue
                axis = 1 if ra[0] == ra[2] else 0
                lap = (min(max(ra[axis], ra[axis + 2]), max(rb[axis], rb[axis + 2]))
                       - max(min(ra[axis], ra[axis + 2]), min(rb[axis], rb[axis + 2])))
                if lap <= 0:
                    continue
            total += 1
        for pair in crossings:
            if pair not in crossed:
                total += 1
        return total

    # Each order's ends, along x and along y, worked out once: the search pairs every x order with
    # every y order.
    seg_x = [(xs.find(s.start), xs.find(s.end)) for s in segments]
    seg_y = [(ys.find(s.start), ys.find(s.end)) for s in segments]
    ends_x = [[(lx.get(a, 0), lx.get(b, 0)) for a, b in seg_x] for lx in ox]
    ends_y = [[(-ly.get(a, 0), -ly.get(b, 0)) for a, b in seg_y] for ly in oy]
    best, broken, least = None, math.inf, math.inf
    for i, lx in enumerate(ox):
        for j, ly in enumerate(oy):
            total = cx[i] + cy[j]
            if broken == 0 and total >= least:
                continue
            found = breaks([(x0, y0, x1, y1) for (x0, x1), (y0, y1) in zip(ends_x[i], ends_y[j])], broken)
            if found < broken or (found == broken and total < least):
                broken, least, best = found, total, (lx, ly)
    if best is None:
        return None
    lx, ly = best

    def spread(levels: dict[int, int], d: int, even: bool = False) -> dict[int, float]:
        """Where each line stands, 0 to 1, after the room its neighbours need."""
        most = max(levels.values())
        if even:
            return {id_: level / most if most else 0.5 for id_, level in levels.items()}
        rings = [[v if k % 2 == 0 else -v for k, v in enumerate(ring_of(s, lx, ly))] for s in segments]
        o = 1 - d

        def spans(level):
            return [[min(r[o], r[o + 2]), max(r[o], r[o + 2])] for i, r in enumerate(rings)
                    if STEP[segments[i].kind][d] == 0 and r[d] == level]

        at = [0.0]
        for k in range(most):
            a, b = spans(k), spans(k + 1)
            facing = any(min(p[1], q[1]) > max(p[0], q[0]) for p in a for q in b)
            joins = any(min(r[d], r[d + 2]) == k and max(r[d], r[d + 2]) == k + 1 for r in rings)
            # A leading reversed 丿's leftward sweep is narrower than a full horizontal bar, and a
            # vertical stem between staggered horizontal bars needs real height (𠃍 in #(-丿𠃍乙)).
            pie_sweep = (d == 0 and leading_pie and k == 0 and lx.get(xs.find(first(strokes[0]))) == 0
                         and lx.get(xs.find(last(strokes[0]))) == 1)
            stem_drop = (d == 1 and leading_pie and not facing and bool(a) and bool(b)
                         and any(segments[i].kind == "S" and min(r[1], r[3]) == k and max(r[1], r[3]) == k + 1
                                 for i, r in enumerate(rings)))
            step = (PASS if pie_sweep else 0.65 if stem_drop
                    else OPEN if facing or (joins and not (a and b)) else OFFSET if a and b else PASS)
            at.append(at[k] + step)
        return {id_: at[level] / at[most] if most else 0.5 for id_, level in levels.items()}

    # Retain proportions from the reference only if every endpoint, turn, and crossing still holds
    # after horizontal and vertical bars have been aligned.
    source = _landmarks().get(text)
    if source and len(source) == count * 2:
        def coords(axis: _Classes, d: int) -> dict[int, float]:
            sums: dict[int, float] = {}
            counts: dict[int, int] = {}
            for i in range(count):
                id_ = axis.find(i)
                sums[id_] = sums.get(id_, 0) + source[2 * i + d]
                counts[id_] = counts.get(id_, 0) + 1
            values = [(id_, total / counts[id_]) for id_, total in sums.items()]
            lo, hi = min(v for _, v in values), max(v for _, v in values)
            return {id_: 0.5 if hi == lo else (v - lo) / (hi - lo) for id_, v in values}

        x, y = coords(xs, 0), coords(ys, 1)
        if (all(x.get(a, math.inf) < x.get(b, -math.inf) for a, b in bx)
                and all(y.get(a, math.inf) < y.get(b, -math.inf) for a, b in by)
                and breaks([ring_of(s, x, y) for s in segments]) == 0):
            return Solved(strokes, segments, xs, ys, points, x, y, 0)
    # Uneven steps turn a diagonal, and may carry it over another stroke: such a chain keeps even ones.
    x, y = spread(lx, 0), spread(ly, 1)
    kept = breaks([ring_of(s, x, y) for s in segments]) <= broken
    return Solved(strokes, segments, xs, ys, points, x if kept else spread(lx, 0, True),
                  y if kept else spread(ly, 1, True), broken)


def _js_round(v: float) -> int:
    """JavaScript's `Math.round`: halves go up."""
    return math.floor(v + 0.5)


def _box(part: Part) -> tuple[float, float, float, float]:
    return tuple(float(v) for v in part.box)


def _union(boxes) -> tuple[float, float, float, float]:
    return (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))


def _longest_runs(lines: np.ndarray) -> list[int]:
    """The longest run of ink along each row of a mask."""
    run = np.zeros(lines.shape[0], dtype=np.int64)
    best = run.copy()
    for i in range(lines.shape[1]):
        run = (run + 1) * lines[:, i]
        best = np.maximum(best, run)
    return best.tolist()


def _lines_of(part: Part, d: int, bars: list[bool]) -> list[list[float]]:
    """The bars of a stroke's glyph along one axis: each line's `[lo, hi]` in font units, in the order
    the axis runs (right, up); a line with no bar is a point (`lo == hi`)."""
    box = _box(part)
    lo, hi = box[d], box[d + 2]
    ink = fill(_rings(part.contours, [c.light for c in part.contours], 4), RASTER, box)
    # The longest run of ink along each row (d = 1) or column, low to high; row 0 is the top.
    runs = _longest_runs(ink[::-1] if d else ink.T)
    unit = (hi - lo) / RASTER

    def bar(start: int, stop: int) -> list[float]:
        """The bar round the longest run within rows `start`..`stop`."""
        peak = start
        for k in range(start, stop):
            if runs[k] > runs[peak]:
                peak = k
        a = b = peak
        while a > start and runs[a - 1] > runs[peak] * 0.55:
            a -= 1
        while b < stop - 1 and runs[b + 1] > runs[peak] * 0.55:
            b += 1
        return [lo + a * unit, lo + (b + 1) * unit]

    n = len(bars)
    lines = []
    for i, is_bar in enumerate(bars):
        at = 0.5 if n == 1 else i / (n - 1)
        if not is_bar:
            lines.append([lo + (hi - lo) * at, lo + (hi - lo) * at])
        elif n == 1:
            lines.append(bar(0, RASTER))
        else:
            near = math.floor(RASTER * 0.3)
            if i == 0:
                lines.append(bar(0, near))
            elif i == n - 1:
                lines.append(bar(RASTER - near, RASTER))
            else:
                mid, reach = _js_round(RASTER * at), _js_round(RASTER / n)
                lines.append(bar(max(0, mid - reach), min(RASTER, mid + reach)))
    if all(not i or line[0] >= lines[i - 1][1] for i, line in enumerate(lines)):
        return lines

    # Overlapping search windows can pick the same strong stem twice. In ㇎ that stretches one edge of
    # the right stem across an entire counter. Partition the projection at the valleys between
    # distinct native stems.
    peaks = []
    i = 0
    while i < RASTER:
        end = i
        while end + 1 < RASTER and runs[end + 1] == runs[i]:
            end += 1
        if runs[i] > (runs[i - 1] if i > 0 else 0) and runs[i] > (runs[end + 1] if end + 1 < RASTER else 0):
            peaks.append((i + end) // 2)
        i = end + 1
    options = []
    for peak in peaks:
        a = b = peak
        while a > 0 and runs[a - 1] > runs[peak] * 0.55:
            a -= 1
        while b < RASTER - 1 and runs[b + 1] > runs[peak] * 0.55:
            b += 1
        options.append(([lo + a * unit, lo + (b + 1) * unit], runs[peak] / RASTER))
    # Keep the best ordered, disjoint assignment. There are normally only two or three bars; the tip of
    # a hook and its serifs can also produce peaks.
    previous = [(-math.inf, 0.0, [])]
    for i in range(n):
        candidates = options if bars[i] else [(lines[i], 0)]
        following = []
        for bounds, strength in candidates:
            best = None
            for state in previous:
                if state[0] > bounds[0] or (best and best[1] >= state[1]):
                    continue
                best = state
            if best:
                relative = ((bounds[0] + bounds[1]) / 2 - lo) / (hi - lo)
                following.append((bounds[1], best[1] + strength - 0.15 * abs(relative - i / (n - 1)), [*best[2], bounds]))
        previous = following
    if previous:
        chosen = previous[0]
        for state in previous[1:]:
            chosen = chosen if chosen[1] >= state[1] else state
        return chosen[2]
    # A fused stroke can lack an independent peak. Disjoint windows still give a monotone map; their
    # edges fall halfway between neighboring stations.
    return [bar(max(0, _js_round((i - 0.5) * RASTER / (n - 1))), min(RASTER, _js_round((i + 0.5) * RASTER / (n - 1))))
            if bars[i] else line for i, line in enumerate(lines)]


def _through(anchors: list[list[float]]):
    """A coordinate carried through matching anchors, straight between them."""

    def carry(v: float) -> float:
        if len(anchors) == 1:
            return v + anchors[0][1] - anchors[0][0]
        k = 0
        while k < len(anchors) - 2 and v > anchors[k + 1][0]:
            k += 1
        a, b = anchors[k], anchors[k + 1]
        # Ink outside the outermost lines (a serif, a hook's tip) keeps its size.
        if v < a[0] and k == 0:
            return v + a[1] - a[0]
        if v > b[0]:
            return v + b[1] - b[0]
        return a[1] + (v - a[0]) * (b[1] - a[1]) / max(b[0] - a[0], 1e-6)

    return carry


def _sweep_map(glyph: Part, maps, slope: int):
    """Map the outline of a swept stroke along its new length while retaining its pen width across the
    sweep (`chain-stroke-width.js`). A dot stretched from the corner to the foot of 又 can travel
    several times its original length. Sampling both sides keeps its changing thickness and the bow
    of the original outline. `slope` is the sign of the stroke's overall slope in font space."""
    left, bottom, right, top = _box(glyph)
    dx, dy = right - left, slope * (top - bottom)
    length = math.hypot(dx, dy)
    if not length or not dx or not dy:
        return None
    ux, uy = dx / length, dy / length
    # u follows the sweep; v is perpendicular to it, both in the native em.
    polygons = [np.column_stack([ux * ring[:, 0] + uy * ring[:, 1], -uy * ring[:, 0] + ux * ring[:, 1]]).tolist()
                for ring in _rings(glyph.contours, [c.light for c in glyph.contours], 12)]
    us = [p[0] for poly in polygons for p in poly]
    lo, hi = min(us), max(us)
    if not hi > lo:
        return None
    samples = 65
    step = (hi - lo) / (samples - 1)
    centers = []
    for j in range(samples):
        u = lo + max(0.001, min(samples - 1.001, j)) * step
        low, high = math.inf, -math.inf
        for poly in polygons:
            for i in range(len(poly)):
                p, q = poly[i], poly[(i + 1) % len(poly)]
                a, b = p[0], q[0]
                if (a <= u < b) or (b <= u < a):
                    v = p[1] + (u - a) / (b - a) * (q[1] - p[1])
                    low, high = min(low, v), max(high, v)
        centers.append((low + high) / 2)
    if not all(math.isfinite(c) for c in centers):
        return None

    def middle(u: float):
        t = max(0, min(samples - 1, (u - lo) / step))
        a = min(samples - 2, math.floor(t))
        v = centers[a] + (t - a) * (centers[a + 1] - centers[a])
        return maps[0](ux * u - uy * v), maps[1](uy * u + ux * v), v

    def sweep(x: float, y: float):
        u, v = ux * x + uy * y, -uy * x + ux * y
        cx, cy, center = middle(u)
        start, end = middle(u - step), middle(u + step)
        ex, ey = end[0] - start[0], end[1] - start[1]
        norm = math.hypot(ex, ey)
        px, py = maps[0](x), maps[1](y)
        if not norm:
            return px, py
        nx, ny = -ey / norm, ex / norm
        offset = (px - cx) * nx + (py - cy) * ny
        limit = abs(v - center)
        excess = _sign(offset) * max(0, abs(offset) - limit)
        return px - nx * excess, py - ny * excess

    return sweep


def _rising_sweep_map(glyph: Part, start: tuple[float, float], end: tuple[float, float]):
    """A rising-entry sweep taken from the side or foot of a character retains its entry and terminal
    shape when used at a steeper angle."""
    lines = [ring.tolist() for ring in _rings(glyph.contours, [c.light for c in glyph.contours], 12)]
    xs = [p[0] for line in lines for p in line]
    lo, hi = min(xs), max(xs)

    def at(x: float) -> float:
        ys = []
        for line in lines:
            for i in range(len(line)):
                p, q = line[i], line[(i + 1) % len(line)]
                a, b = p[0], q[0]
                if (a <= x < b) or (b <= x < a):
                    ys.append(p[1] + (x - a) / (b - a) * (q[1] - p[1]))
        return (min(ys) + max(ys)) / 2 if ys else math.nan

    first, last = lo + (hi - lo) * 0.01, hi - (hi - lo) * 0.01
    y0, y1 = at(first), at(last)
    length = math.hypot(last - first, y1 - y0)
    dx, dy = end[0] - start[0], end[1] - start[1]
    reach = math.hypot(dx, dy)
    if not math.isfinite(length) or not length or not reach:
        return None
    ux, uy = (last - first) / length, (y1 - y0) / length

    def sweep(x: float, y: float):
        t = ((x - first) * ux + (y - y0) * uy) / length
        v = -(x - first) * uy + (y - y0) * ux
        return start[0] + t * dx - v * dy / reach, start[1] + t * dy + v * dx / reach

    return sweep


def _derived(contours: list[Contour]) -> Part:
    return Part(contours)


def _moved(part: Part, move) -> Part:
    """`part` with `move` applied to the light and the heavy points of every contour."""
    return _derived([replace(c, light=move(c.light), heavy=move(c.heavy)) for c in part.contours])


def _place_falling_tip(part: Part, target: float) -> Part:
    """In ㇇ the left end of the top bar and the tip of the falling stroke can exchange horizontal
    order between fonts. Place the bottom tip from its own contour, preserving the axis and thickness
    of the entire top bar."""
    outlines = _rings(part.contours, [c.light for c in part.contours], 12)
    low = min(float(line[:, 1].min()) for line in outlines)
    high = max(float(line[:, 1].max()) for line in outlines)
    if not high > low:
        return part
    left, right = math.inf, -math.inf
    for line in outlines:
        for x, y in line.tolist():
            if y <= low + (high - low) * 0.025:
                left, right = min(left, x), max(right, x)
    dx = target - (left + right) / 2
    if abs(dx) < 8 or not math.isfinite(dx):
        return part

    def move(points: np.ndarray) -> np.ndarray:
        out = points.copy()
        out[:, 0] = points[:, 0] + dx * np.maximum(0, np.minimum(1, (high - points[:, 1]) / (high - low)))
        return out

    return _moved(part, move)


@dataclass
class _End:
    stroke: int
    x: float
    y: float
    dx: float = 0
    dy: float = 0


def _fit_chain_joins(parts: list[Part], solved: Solved, box) -> list[Part]:
    """Restore contact at the chain's declared endpoints where a tapered tip or a slanted cap falls
    short of the nominal bar intersection. A stroke keeps its other endpoint in place. Both masters
    carry the same endpoint displacement, limited to its value at the cap for control points beyond the
    two ends (`stroke-joins.js`)."""
    if len(parts) < 2:
        return parts
    frame = _union([_box(part) for part in parts])
    step = ((frame[2] - frame[0]) / SIZE, (frame[3] - frame[1]) / SIZE)
    if not all(math.isfinite(unit) and unit > 0 for unit in step):
        return parts
    fitted = []
    for i, part in enumerate(parts):
        stroke = solved.strokes[i]
        tip = stroke.at[-1]
        if stroke.char == "㇇":
            part = _place_falling_tip(part, box[0] + (box[2] - box[0]) * solved.x[solved.xs.find(tip)])
        fitted.append(part)
    masks = [fill(_rings(part.contours, [c.light for c in part.contours], 8), SIZE, frame).ravel().tolist()
             for part in fitted]
    groups: dict[int, list[_End]] = {}
    ends: list[list[_End]] = []
    for stroke, _ in enumerate(parts):
        at = solved.strokes[stroke].at
        pair = []
        for vertex in (at[0], at[-1]):
            joint = solved.points.find(vertex)
            x = box[0] + (box[2] - box[0]) * solved.x.get(solved.xs.find(vertex), 0)
            y = box[3] - (box[3] - box[1]) * solved.y.get(solved.ys.find(vertex), 0)
            end = _End(stroke, (x - frame[0]) / step[0] - 0.5, (frame[3] - y) / step[1] - 0.5)
            groups.setdefault(joint, []).append(end)
            pair.append(end)
        ends.append(pair)
    changed = any(part is not parts[i] for i, part in enumerate(fitted))
    for joined in groups.values():
        if len(joined) < 2:
            continue
        x, y = joined[0].x, joined[0].y
        if not math.isfinite(x) or not math.isfinite(y):
            continue
        # Find actual ink close to the intersection; the small inset gives a hairline a firm contact
        # even at text sizes. A thin tip uses its center.
        closest = [math.inf] * len(joined)
        overlap, common = math.inf, -1
        radius = 8
        while True:
            x0, x1 = max(0, math.floor(x - radius)), min(SIZE - 1, math.ceil(x + radius))
            y0, y1 = max(0, math.floor(y - radius)), min(SIZE - 1, math.ceil(y + radius))
            for py in range(y0, y1 + 1):
                for px in range(x0, x1 + 1):
                    p = py * SIZE + px
                    distance = (px - x) ** 2 + (py - y) ** 2
                    together = True
                    for i, end in enumerate(joined):
                        mask = masks[end.stroke]
                        if not mask[p]:
                            together = False
                            continue
                        inner = (0 < px < SIZE - 1 and 0 < py < SIZE - 1 and mask[p - 1] and mask[p + 1]
                                 and mask[p - SIZE] and mask[p + SIZE])
                        if not inner:
                            together = False
                        score = math.sqrt(distance) + (0 if inner else 3)
                        if score < closest[i]:
                            closest[i] = score
                            end.x, end.y = px, py
                    if together and distance < overlap:
                        overlap, common = distance, p
            # A site outside the window cannot beat the chosen contact. Most already-joined bars only
            # need the initial 17 × 17 neighborhood.
            if overlap <= 25 or max(closest) + 5 <= radius or (x0 == 0 and y0 == 0 and x1 == SIZE - 1 and y1 == SIZE - 1):
                break
            radius *= 2
        if not all(math.isfinite(c) for c in closest):
            continue
        reach = max(closest)
        if math.sqrt(overlap) <= reach + 5:
            for end in joined:
                end.x, end.y = common % SIZE, common // SIZE
            continue
        # At a curved entry the closest sites on the two facing contours can lie to one side of the grid
        # vertex. Join there before their tips cross back over one another and enclose a false counter.
        if len(joined) == 2 and all(solved.strokes[end.stroke].char in ("丿", "乀") for end in joined):
            radius = reach + 6
            for _ in range(2):
                for i in range(2):
                    end, other, mask = joined[i], joined[1 - i], masks[joined[i].stroke]
                    best = math.inf
                    py = max(1, math.floor(y - radius))
                    while py <= min(SIZE - 2, y + radius):
                        px = max(1, math.floor(x - radius))
                        while px <= min(SIZE - 2, x + radius):
                            p = py * SIZE + px
                            if mask[p]:
                                inner = mask[p - 1] and mask[p + 1] and mask[p - SIZE] and mask[p + SIZE]
                                score = (math.hypot(px - other.x, py - other.y) + 0.05 * math.hypot(px - x, py - y)
                                         + (0 if inner else 2))
                                if score < best:
                                    best = score
                                    end.x, end.y = px, py
                            px += 1
                        py += 1
        cx = sum(end.x for end in joined) / len(joined)
        cy = sum(end.y for end in joined) / len(joined)
        for end in joined:
            end.dx = (cx - end.x) * step[0]
            end.dy = (end.y - cy) * step[1]
        changed = True
    if not changed:
        return parts
    adjusted = []
    for i, part in enumerate(fitted):
        a, b = ends[i]
        if not (a.dx or a.dy or b.dx or b.dy):
            adjusted.append(part)
            continue
        ax, ay = frame[0] + (a.x + 0.5) * step[0], frame[3] - (a.y + 0.5) * step[1]
        vx, vy = (b.x - a.x) * step[0], (a.y - b.y) * step[1]
        span = vx * vx + vy * vy

        def move(points: np.ndarray, a=a, b=b, ax=ax, ay=ay, vx=vx, vy=vy, span=span) -> np.ndarray:
            x, y = points[:, 0], points[:, 1]
            t = np.clip(((x - ax) * vx + (y - ay) * vy) / span, 0, 1) if span else np.full(len(points), 0.5)
            return np.column_stack([x + a.dx + t * (b.dx - a.dx), y + a.dy + t * (b.dy - a.dy)])

        adjusted.append(_moved(part, move))
    # A join changes the shapes inside the original ink frame. Keep its position and dimensions,
    # including for an input with no recorded standalone metrics.
    actual = _union([_box(part) for part in adjusted])
    if not (actual[2] - actual[0]) or not (actual[3] - actual[1]):
        return parts
    sx, sy = (frame[2] - frame[0]) / (actual[2] - actual[0]), (frame[3] - frame[1]) / (actual[3] - actual[1])
    if not math.isfinite(sx) or not math.isfinite(sy):
        return parts

    def fit(points: np.ndarray) -> np.ndarray:
        return np.column_stack([frame[0] + (points[:, 0] - actual[0]) * sx, frame[1] + (points[:, 1] - actual[1]) * sy])

    return [_moved(part, fit) for part in adjusted]


def chain_form(text: str, glyph_of) -> dict | None:
    """A chain as a component form: its strokes' glyphs joined, or None where the chain has no drawing
    or a stroke no glyph. `glyph_of` gives a stroke character's `Part`."""
    solved = solve_chain(text)
    # A solution that breaks a join or a declared crossing is no drawing of the chain.
    if not solved or solved.broken:
        return None
    glyphs = [glyph_of(s.char) for s in solved.strokes]
    if any(g is None for g in glyphs):
        return None
    # Each stroke's lines along x and y: the axis lines it stands on, low to high, and their bars.
    strokes = []
    for i, stroke in enumerate(solved.strokes):
        own = [s for s in solved.segments if s.stroke == i]
        axes = []
        for d in (0, 1):
            axis, place = (solved.ys, solved.y) if d else (solved.xs, solved.x)

            def at(id_: int, d=d, place=place) -> float:
                return 1 - place.get(id_, 0) if d else place.get(id_, 0)

            ids = sorted(dict.fromkeys(axis.find(v) for v in stroke.at), key=at)
            # Independent grid lines can coincide in the selected solution, e.g. both left turns of 乙.
            # Give them one station in the donor outline.
            stations = [[id_ for id_ in ids if at(id_) == position] for position in dict.fromkeys(at(id_) for id_ in ids)]
            bars = [any(STEP[s.kind][d] == 0 and axis.find(s.start) in station for s in own) for station in stations]
            axes.append((stations, bars, _lines_of(glyphs[i], d, bars), at))
        strokes.append(axes)
    half: list[dict[int, float]] = [{}, {}]
    for axes in strokes:
        for d, (stations, bars, lines, _) in enumerate(axes):
            for k, ids in enumerate(stations):
                if bars[k]:
                    for id_ in ids:
                        half[d][id_] = max(half[d].get(id_, 0), (lines[k][1] - lines[k][0]) / 2)
    placed = []
    for i, axes in enumerate(strokes):
        maps = []
        for d, (stations, bars, lines, at) in enumerate(axes):
            anchors = []
            for k, ids in enumerate(stations):
                centre = BOX[d] + (BOX[d + 2] - BOX[d]) * at(ids[0])
                lo, hi = lines[k]
                if bars[k]:
                    anchors.extend([[lo, centre - (hi - lo) / 2], [hi, centre + (hi - lo) / 2]])
                else:
                    # A loose end meets the far edge of the bar it joins, so the corner is whole.
                    edge = max(half[d].get(id_, 0) for id_ in ids)
                    anchors.append([lo, centre + (0 if len(stations) == 1 else -edge if k == 0 else edge if k == len(stations) - 1 else 0)])
            # Two bars too close to stretch between keep their order.
            for k in range(1, len(anchors)):
                anchors[k][1] = max(anchors[k][1], anchors[k - 1][1] + 1)
            maps.append(_through(anchors))
        char = solved.strokes[i].char

        # ㇝ begins with a short 提 before its main 捺. Keep that entry from the donor, including the
        # shallow sweep cut from FangSong 辶.
        def vertex(v: int):
            return (BOX[0] + (BOX[2] - BOX[0]) * solved.x.get(solved.xs.find(v), 0),
                    BOX[3] - (BOX[3] - BOX[1]) * solved.y.get(solved.ys.find(v), 0))

        ends = solved.strokes[i].at
        sweep = (_rising_sweep_map(glyphs[i], vertex(ends[0]), vertex(ends[-1])) if char == "㇝"
                 else _sweep_map(glyphs[i], maps, -1) if char == "丶" else None)
        contours = []
        for c in glyphs[i].contours:
            light, heavy = np.zeros_like(c.light, dtype=float), np.zeros_like(c.light, dtype=float)
            for k, ((x, y), (hx, hy)) in enumerate(zip(c.light.tolist(), c.heavy.tolist())):
                px, py = sweep(x, y) if sweep else (maps[0](x), maps[1](y))
                light[k] = px, py
                heavy[k] = sweep(hx, hy) if sweep else (px + hx - x, py + hy - y)
            contours.append(replace(c, light=light, heavy=heavy))
        placed.append(_derived(contours))
    parts = _fit_chain_joins(placed, solved, BOX)
    ink = 0.0
    for part in parts:
        ink += sum(c.length for c in part.contours)
    return {"parts": parts, "frame": list(_union([_box(p) for p in parts])), "ink": ink, "solved": solved}
