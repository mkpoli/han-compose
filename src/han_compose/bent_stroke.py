"""One stroke with several bends, sharp (`#(PDPD)`, `#(DTDT)`, `#(HSHSH)`) or round (the lying wave
`#(-◟-◞◜◝-◟-◞◜◝)` over 平 in Tây Sơn edicts), drawn with one pen. A chain joins its strokes from the
face's own, which no face has drawn to follow one another this often: each arrives with its own head
and tail. The pen keeps the width of every leg to its direction, as the face's strokes do.
`js/src/bent-stroke.js` is the same pen for the browser composer, reading the same table."""

from __future__ import annotations

import json
import math
from dataclasses import dataclass
from functools import cache
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
Point = tuple[float, float]

#: The 3 of 布依 characters: two legs, then a bowl.
THREE = "#(㇇◝◞)"
#: Two arcs that together make one half of a wave, and the end the half lies on.
HALVES = {"-◜-◟": ("up", 0), "◝◞": ("up", 1), "-◟-◞": ("lie", 0), "◜◝": ("lie", 1)}
#: Two directions a sharp stroke turns between, and the end it starts from.
TURNS = {"PN": ("up", 0), "NP": ("up", 1), "NT": ("lie", 0), "TN": ("lie", 1), "HS": ("step", 0), "SH": ("step", 1)}
#: 乀 and the hooked strokes keep their own shapes; only these are drawn as legs.
PLAIN = frozenset("丿丶㇀一丨𠃍𠃊㇅㇎𠃑")
#: The legs from which a stroke has no code of its own.
LEAST = {"up": 2, "lie": 2, "step": 4}
STEPS = 24
#: The 3: a bar, a leg to the waist, and a bowl little wider than they are.
THREE_HEAD = ((0.07, 0.0), (0.84, 0.0), (0.34, 0.41), (0.55, 0.402))
THREE_BOWL = ((0.5, 0.404), (0.86, 0.39), (1.0, 0.52), (0.97, 0.68), (0.93, 0.92), (0.6, 1.02), (0.0, 0.95))


@dataclass(frozen=True)
class Bent:
    kind: str
    wave: bool
    first: int
    bends: int

    @property
    def lying_wave(self) -> bool:
        return self.kind == "lie" and self.wave

    @property
    def ends_low(self) -> bool:
        """Whether a lying stroke's last leg falls."""
        return self.kind == "lie" and (self.bends + 1 + self.first) % 2 == 1


@cache
def _pens() -> dict[str, dict]:
    return json.loads((ROOT / "js" / "src" / "bent-stroke.json").read_text(encoding="utf-8"))["styles"]


@cache
def bent_stroke(text) -> Bent | None:
    """What a chain bends like, or None where it is no such stroke or a character already is one
    (㇅ ㇎)."""
    if not isinstance(text, str) or not text.startswith("#("):
        return None
    if text == THREE:
        return Bent("three", True, 0, 3)
    from .compose import drawing_chain
    from .stroke_chain import SEGMENTS, historical_chain_graph, parse_chain

    # A historical spelling states how its strokes join, which need not be end to end.
    chain = None if historical_chain_graph(drawing_chain(text)) else parse_chain(text)
    if chain is None or chain[1] or len(chain[0]) < 2 or any(s.cross is not None for s in chain[0]):
        return None
    written = [("-" if s.reversed else "") + s.char for s in chain[0]]
    if all(s.lstrip("-") in "◜◝◞◟" for s in written):
        halves = [HALVES.get("".join(written[i:i + 2])) for i in range(0, len(written), 2)]
        if halves[0] is None:
            return None
        kind, first = halves[0]
        if any(half != (kind, (first + i) % 2) for i, half in enumerate(halves)):
            return None
        return Bent(kind, True, first, len(halves))
    if not all(s in PLAIN for s in written):
        return None
    legs = "".join(SEGMENTS[s] for s in written)
    turn = TURNS.get(legs[:2])
    if (turn is None or any(leg != legs[i % 2] for i, leg in enumerate(legs))
            or len(legs) < LEAST[turn[0]]):
        return None
    return Bent(turn[0], False, turn[1], len(legs) - 1)


def _stations(bent: Bent, lands: bool = False) -> list[Point]:
    """The ends and bends in a unit square, y down."""
    legs = bent.bends + 1
    if bent.kind != "step":
        out = []
        for i in range(legs + 1):
            side, along = (i + bent.first) % 2, i / legs
            # Open ends lie half a turn from the first and last extrema.
            if bent.lying_wave and bent.bends == 3:
                out.append((along, 0.5) if i in (0, legs) else ((i - 0.5) / (bent.bends + (0.5 if lands else 0)), side))
                continue
            out.append((1 - side, along) if bent.kind == "up" else (along, side))
        return out
    x = y = 0
    points = [(0, 0)]
    for i in range(legs):
        if (i + bent.first) % 2:
            y += 1
        else:
            x += 1
        points.append((x, y))
    return [(a / x, b / y) for a, b in points]


@cache
def _cubics(bowl: tuple[Point, ...]) -> tuple[Point, ...]:
    """The points of a row of joined cubics."""
    out = [bowl[0]]
    for part in range(0, len(bowl) - 3, 3):
        a, b, c, d = bowl[part:part + 4]
        for k in range(1, 25):
            t = k / 24
            u = 1 - t
            out.append(tuple(u * u * u * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i]
                             for i in (0, 1)))
    return tuple(out)


def _eased(t: float, opens: bool, ends: bool) -> float:
    """How far a leg of a wave has swung at `t`: flat where it meets another, on its way at an open end."""
    if opens and ends:
        return t
    if opens:
        return math.sin(math.pi * t / 2)
    return 1 - math.cos(math.pi * t / 2) if ends else (1 - math.cos(math.pi * t)) / 2


def _wave_line(points: list[Point], lying: bool) -> list[Point]:
    """A wave through its bends, a cosine between each two."""
    swing = 1 if lying else 0
    out = []
    for i, (a, b) in enumerate(zip(points, points[1:])):
        for k in range(STEPS):
            t = k / STEPS
            turned = _eased(t, not i, i + 2 == len(points))
            out.append(tuple(a[d] + (b[d] - a[d]) * (turned if d == swing else t) for d in (0, 1)))
    return [*out, points[-1]]


def _towards(a: Point, b: Point) -> Point:
    length = math.hypot(b[0] - a[0], b[1] - a[1]) or 1
    return (b[0] - a[0]) / length, (b[1] - a[1]) / length


def _leg_of(v: Point) -> str:
    """Which stroke a leg running along `v` is, y down: 捺, 提 or 撇, or a bar or stem."""
    if abs(v[0] * v[1]) < 0.05:
        return "H" if abs(v[0]) > abs(v[1]) else "S"
    return "T" if v[1] < 0 else "N" if v[0] > 0 else "P"


def _profile(at, values, t: float) -> float:
    """A value between `values` set at `at`, eased from each to the next."""
    k = 0
    while k < len(at) - 2 and t > at[k + 1]:
        k += 1
    u = max(0.0, min(1.0, (t - at[k]) / (at[k + 1] - at[k])))
    return values[k] + (values[k + 1] - values[k]) * u * u * (3 - 2 * u)


def _pressed(points: list[Point], pen: dict) -> list[list[float]]:
    """The width of each leg at its start, middle and end, in stems: as the pen presses falling strokes
    and lifts on rising ones, the first set down with a head and the last run out."""
    kinds = [_leg_of(_towards(a, b)) for a, b in zip(points, points[1:])]
    legs = [list(pen[k]) if isinstance(pen[k], list) else [pen[k]] * 3 for k in kinds]
    for i, (leg, after) in enumerate(zip(legs, legs[1:])):
        if isinstance(pen[kinds[i]], list):
            leg[2] = after[0] = (leg[2] + after[0]) / 2
    if kinds[0] == "N":
        legs[0][0] = pen["head"]
    if kinds[0] == "T":
        legs[0][0] = pen["N"][2]
    if kinds[-1] in "TP":
        legs[-1][2] *= pen["tail"]
    return legs


def _beside(p: Point, v: Point, by: float) -> Point:
    return p[0] - v[1] * by, p[1] + v[0] * by


def _tip(at: Point, v: Point, width: float, cap: float) -> list[Point]:
    """The points of a tip, from the left side of a stroke leaving along `v` to its right."""
    out = []
    for step in range(1, 6) if cap else ():
        angle = math.pi * step / 6
        reach = math.sin(angle) * width / 2 * cap
        x, y = _beside(at, v, math.cos(angle) * width / 2)
        out.append((x + v[0] * reach, y + v[1] * reach))
    return out


def _curves(row: list[Point]) -> list[Point]:
    """Curves through a row of points, as control and end points."""
    out = []
    for i, end in enumerate(row[1:]):
        before, start, after = row[max(i - 1, 0)], row[i], row[min(i + 2, len(row) - 1)]
        out += [(start[0] + (end[0] - before[0]) / 6, start[1] + (end[1] - before[1]) / 6),
                (end[0] - (after[0] - start[0]) / 6, end[1] - (after[1] - start[1]) / 6), end]
    return out


def _crossing(s: tuple[Point, Point], t: tuple[Point, Point], at: Point, most: float) -> Point:
    """Where the edges of two legs meet, each given by two points, no farther than `most` from their
    joint `at`."""
    (a, b), (c, d) = s, t
    k = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0])
    if abs(k) < 1e-9:
        return b
    u = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / k
    x, y = a[0] + u * (b[0] - a[0]) - at[0], a[1] + u * (b[1] - a[1]) - at[1]
    pull = min(1, most / (math.hypot(x, y) or 1))
    return at[0] + x * pull, at[1] + y * pull


def _closed(runs: list[tuple[str, list[Point]]]) -> tuple[list[tuple[str, int, bool]], list[Point]]:
    """Runs of points, each starting where the last ended, as one outline."""
    ops, points = [("moveTo", 1, False)], [runs[0][1][0]]
    for kind, row in runs:
        if kind == "C" or (kind == "T" and len(row) > 2):
            points += _curves(row)
            ops += [("curveTo", 3, False)] * (len(row) - 1)
        else:
            points += row[1:]
            ops += [("lineTo", 1, False)] * (len(row) - 1)
    return ops, points


def _round(line: list[Point], widths: list[float], cap: float, horizontal=False):
    """The outline of a round stroke along `line`, `widths` across at each point."""
    last = len(line) - 1
    at = [(p, _towards(line[max(i - 1, 0)], line[min(i + 1, last)]), widths[i]) for i, p in enumerate(line)]
    kept = [a for i, a in enumerate(at) if i % 3 == 0 or i == last]

    def edge(j, p, v, own, sign):
        # Keep the inner edge on its side of the turn when the pen is wider than the bend.
        r = sign * own / 2
        dx = -v[1] * r
        if horizontal and dx and 0 < j < len(kept) - 1:
            turn = (math.ceil if dx > 0 else math.floor)(j * 3 / STEPS) * STEPS
            if 0 < turn < last:
                gap = line[turn][0] - p[0]
                # Ease the offset from 40% to at most 70% of the gap, preserving the pen radius.
                if dx * gap >= 0 and abs(dx) > 0.4 * abs(gap):
                    reach = gap * (0.7 - 0.3 * math.exp((0.4 - dx / gap) / 0.3)) if gap else 0
                    return p[0] + reach, p[1] + sign * math.sqrt(r * r - reach * reach)
        return _beside(p, v, r)

    left = [edge(j, *a, 1) for j, a in enumerate(kept)]
    right = [edge(j, *a, -1) for j, a in enumerate(kept)]
    (p, v, own), (q, w, end) = at[0], at[last]
    return _closed([("C", left), ("T", [left[-1], *_tip(q, w, end, cap), right[-1]]),
                    ("C", right[::-1]), ("T", [right[0], *_tip(p, (-v[0], -v[1]), own, cap), left[0]])])


def _sharp(points: list[Point], widths: list[list[float]], cap: float, most: float = 2):
    """The outline of a sharp stroke through `points`, its corners no longer than `most` widths."""
    legs = []
    for a, b, (start, _, end) in zip(points, points[1:], widths):
        v = _towards(a, b)
        legs.append((v, a, b, start, end, {s: (_beside(a, v, s * start / 2), _beside(b, v, s * end / 2)) for s in (1, -1)}))

    def side(s: int) -> list[Point]:
        rows = [leg[5][s] for leg in legs]
        return [rows[0][0], *(_crossing(p, q, b[1], most * max(a[4], b[3])) for a, b, p, q in zip(legs, legs[1:], rows, rows[1:])),
                rows[-1][1]]

    left, right = side(1), side(-1)
    first, last = legs[0], legs[-1]
    return _closed([("L", left), ("T", [left[-1], *_tip(last[2], last[0], last[4], cap), right[-1]]),
                    ("L", right[::-1]),
                    ("T", [right[0], *_tip(first[1], (-first[0][0], -first[0][1]), first[3], cap), left[0]])])


def _shoulder(at: Point, size: float):
    """The shoulder a brush leaves where the bar of the 3 turns."""
    corners = ((-0.95, 0), (0.1, 0.9), (1.25, 0.1), (0.35, -0.72), (-0.95, 0))
    return _closed([("L", [(at[0] + x * size, at[1] + y * size) for x, y in corners])])


def _along(line: list[Point]) -> list[float]:
    """How far along a line each point lies, from 0 to 1."""
    far = [0.0]
    for a, b in zip(line, line[1:]):
        far.append(far[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
    return [v / far[-1] for v in far]


def bent_part(bent: Bent, style: str | None, box, width, fall: Point | None = None, upright=None):
    """A bent stroke filling `box` (y up), `width` a stem at the light and at the heavy weight. `fall`
    draws the last leg out to a point under the box."""
    from .compose import Contour, Part

    pen = _pens().get(style) or _pens()["sans"]
    cap = pen["cap"]
    flat = bent.lying_wave
    if upright is None:
        upright = width
    contrast = flat and style in ("serif", "woodblock")
    edge = min(width[0] * (1 if flat else max(pen["N"][1], 1)) / 2, (box[2] - box[0]) / 4,
               (box[3] - box[1]) * (0.35 if flat else 0.25))

    def seat(points) -> list[Point]:
        return [(box[0] + edge + (box[2] - box[0] - 2 * edge) * x, -(box[3] - edge) + (box[3] - box[1] - 2 * edge) * y)
                for x, y in points]

    def three(w: float) -> list:
        bar, corner, leg, waist, start, right, bottom, foot = (v * w for v in pen["three"])
        head = seat([(THREE_HEAD[0][0], pen["slope"]), *THREE_HEAD[1:]])
        bowl = seat(_cubics(THREE_BOWL))
        across = [_profile((0, 0.42, 0.72, 1), (start, right, bottom, foot), t) for t in _along(bowl)]
        body = [_sharp(head, [[bar, bar, corner], [leg, leg, waist], [start] * 3], cap, 0.75 if pen["shoulder"] else 2),
                _round(bowl, across, cap)]
        return [*body, _shoulder(head[1], w * pen["shoulder"] * 0.95)] if pen["shoulder"] else body

    ends = seat(_stations(bent, fall is not None)) if bent.kind != "three" else []
    if fall is not None and ends:
        # Share a short bar's run among the legs so the tip never doubles back.
        first, last = ends[0][0], ends[-1][0]
        if fall[0] < last and first < last:
            scale = (fall[0] - first) / (last - first)
            ends = [(first + (x - first) * scale, y) for x, y in ends]
        ends[-1] = (fall[0], -fall[1])

    limit = min(0.7 * (box[3] - box[1]), (box[2] - box[0] - 2 * edge) / (bent.bends + 1))

    def row(w: float, stem: float) -> list:
        # Interpolate the face's pressure profile between 一 and 丨 at each master.
        def weight(v):
            if not flat:
                return v * w
            if not contrast:
                return (1 + 0.25 * (v - 1)) * w
            pressure = min(1, max(0, (v - pen["H"]) / (1 - pen["H"])))
            return min(w + pressure * (stem - w), limit)

        legs = [[weight(v) for v in leg] for leg in _pressed(ends, pen)]
        # The short open legs have only half a turn to change pressure.
        if contrast and bent.bends == 3:
            legs[0][0] = legs[-1][2] = w
            legs[0][1] = (w + legs[0][2]) / 2
            legs[-1][1] = (w + legs[-1][0]) / 2
        if not bent.wave:
            return [_sharp(ends, legs, cap)]
        # Give each master room for its own turns. A landing may reach below the band.
        centers = list(ends)
        if flat:
            for i, (x, y) in enumerate(ends):
                if fall is not None and i == len(legs):
                    continue
                radius = (legs[i][0] if i < len(legs) else legs[-1][2]) / 2
                centers[i] = (x, max(radius - box[3], min(-box[1] - radius, y)))
        line = _wave_line(centers, bent.kind == "lie")
        last = len(line) - 1
        return [_round(line, [_profile((0, 0.55, 1), legs[min(i // STEPS, len(legs) - 1)],
                                       1 if i == last else i % STEPS / STEPS) for i in range(last + 1)], cap, flat)]

    light, heavy = (three(w * pen["weight"]) if bent.kind == "three" else
                    row(min(w, limit) if flat else w * pen["weight"], stem)
                    for w, stem in zip(width, upright))
    flip = np.array([1.0, -1.0])
    return Part([Contour(ops, np.array(a) * flip, np.array(b) * flip) for (ops, a), (_, b) in zip(light, heavy)])


def bent_room(bent: Bent, region) -> tuple[float, float, float, float]:
    """The room a bent stroke takes of `region`: it runs the region's length, and swings no wider than
    a written one does."""
    w, h = region[2] - region[0], region[3] - region[1]
    swing = 0.45 if bent.bends == 1 else min(0.4, 0.26 + 0.025 * bent.bends)
    # R+1E38 starts falling. The opposite three bends form two crests, and 平 has four bends.
    if bent.lying_wave and bent.bends == 3:
        swing = 0.24 if bent.first else 1 / 6
    if bent.lying_wave and bent.bends == 4 and not bent.first:
        swing = 0.26
    wide = min(w, h * swing) if bent.kind == "up" else min(w, h * 0.7) if bent.kind == "three" else w
    high = min(h, w * swing) if bent.kind == "lie" else h
    cx, cy = (region[0] + region[2]) / 2, (region[1] + region[3]) / 2
    return cx - wide / 2, cy - high / 2, cx + wide / 2, cy + high / 2


def bent_seat(region) -> tuple[float, float, float, float]:
    """Where a part held by the 3 stands: in its upper bowl, clear of the legs."""
    x0, y0, x1, y1 = bent_room(bent_stroke(THREE), region)
    w, h = x1 - x0, y1 - y0
    return x0 + 0.12 * w, y1 - 0.32 * h, x0 + 0.36 * w, y1 - 0.14 * h
