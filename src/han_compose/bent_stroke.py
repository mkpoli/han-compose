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
#: The body the foot of the 3 keeps.
FOOT = 0.62


@dataclass(frozen=True)
class Bent:
    kind: str
    wave: bool
    first: int
    bends: int

    @property
    def ends_low(self) -> bool:
        """Whether a lying stroke's last leg falls."""
        return self.kind == "lie" and (self.bends + 1 + self.first) % 2 == 1


@cache
def _pens() -> dict[str, dict[str, float]]:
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


def _stations(bent: Bent) -> list[Point]:
    """The ends and bends in a unit square, y down."""
    legs = bent.bends + 1
    if bent.kind != "step":
        out = []
        for i in range(legs + 1):
            side, along = (i + bent.first) % 2, i / legs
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
def _three_line() -> tuple[Point, ...]:
    """The line of the 3, its two legs meeting in a turned corner."""
    out: list[Point] = []
    legs = [(0.07, 0.03), (0.86, 0.0), (0.36, 0.42)]
    for (ax, ay), (bx, by) in zip(legs, legs[1:]):
        out += [(ax + (bx - ax) * k / 20, ay + (by - ay) * k / 20) for k in range(20)]
    a, b, c, d = (0.36, 0.42), (1.06, 0.4), (1.16, 1.04), (0.0, 0.97)
    for k in range(41):
        t = k / 40
        u = 1 - t
        out.append(tuple(u * u * u * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i]
                         for i in (0, 1)))
    for _ in range(3):
        out = [out[0], *(tuple((p[i] + 2 * q[i] + r[i]) / 4 for i in (0, 1))
                         for p, q, r in zip(out, out[1:], out[2:])), out[-1]]
    wide = max(p[0] for p in out)
    return tuple((x / wide, y) for x, y in out)


def _wave_line(points: list[Point], lying: bool) -> list[Point]:
    """A wave through its bends, a cosine between each two."""
    swing = 1 if lying else 0
    out = []
    for a, b in zip(points, points[1:]):
        for k in range(STEPS):
            t = k / STEPS
            turned = (1 - math.cos(math.pi * t)) / 2
            out.append(tuple(a[d] + (b[d] - a[d]) * (turned if d == swing else t) for d in (0, 1)))
    return [*out, points[-1]]


def _towards(a: Point, b: Point) -> Point:
    length = math.hypot(b[0] - a[0], b[1] - a[1]) or 1
    return (b[0] - a[0]) / length, (b[1] - a[1]) / length


def _width_of(pen: dict[str, float], v: Point) -> float:
    """The share of a stem a leg running along `v` has, y down."""
    at = math.degrees(math.atan2(-v[1], v[0]))
    named = [(-180, pen["H"]), (-135, pen["P"]), (-90, pen["S"]), (-45, pen["N"]), (0, pen["H"]),
             (45, pen["T"]), (90, pen["T"]), (180, pen["H"])]
    k = 0
    while k < len(named) - 2 and at > named[k + 1][0]:
        k += 1
    t = (at - named[k][0]) / (named[k + 1][0] - named[k][0])
    return named[k][1] + (named[k + 1][1] - named[k][1]) * t * t * (3 - 2 * t)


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


def _crossing(s: tuple[Point, Point], t: tuple[Point, Point]) -> Point:
    """Where two lines meet, each given by two points."""
    (a, b), (c, d) = s, t
    k = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0])
    if abs(k) < 1e-9:
        return b
    u = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / k
    return a[0] + u * (b[0] - a[0]), a[1] + u * (b[1] - a[1])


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


def _round(line: list[Point], pen: dict[str, float], width: float, foot: float = 0.0):
    """The outline of a round stroke along `line`, no thinner at its end than `foot` of its weight."""
    last = len(line) - 1
    at = []
    for i, p in enumerate(line):
        v = _towards(line[max(i - 1, 0)], line[min(i + 1, last)])
        own = width * _width_of(pen, v)
        # The brush leaves the paper on a last leg that rises or runs back; a falling one it sets down.
        left = (last - i) / STEPS
        if left < 0.8 and not (v[1] > 0 and v[0] > 0):
            own *= 1 - pen["taper"] * (1 - left / 0.8)
        if left < 1:
            own = max(own, width * foot * (1 - left / 2))
        at.append((p, v, own))
    kept = [a for i, a in enumerate(at) if i % 3 == 0 or i == last]
    left = [_beside(p, v, own / 2) for p, v, own in kept]
    right = [_beside(p, v, -own / 2) for p, v, own in kept]
    (p, v, own), (q, w, end) = at[0], at[last]
    return _closed([("C", left), ("T", [left[-1], *_tip(q, w, end, pen["cap"]), right[-1]]),
                    ("C", right[::-1]), ("T", [right[0], *_tip(p, (-v[0], -v[1]), own, pen["cap"]), left[0]])])


def _sharp(points: list[Point], pen: dict[str, float], width: float):
    """The outline of a sharp stroke through `points`."""
    legs, t = [], pen["taper"]
    for i, (a, b) in enumerate(zip(points, points[1:])):
        v = _towards(a, b)
        own = width * _width_of(pen, v)
        start = end = own
        if abs(v[0] * v[1]) > 0.05:
            # A falling leg swells towards its foot, the others thin towards theirs.
            if v[0] > 0 and v[1] > 0:
                start, end = own * (1 - t * (0.75 if i else 0.35)), own * (1 + t * 0.12)
            else:
                start, end = own * (1 + t * 0.35), own * (1 - t * 0.6)
        legs.append((v, a, b, start, end, {s: (_beside(a, v, s * start / 2), _beside(b, v, s * end / 2)) for s in (1, -1)}))

    def side(s: int) -> list[Point]:
        rows = [leg[5][s] for leg in legs]
        return [rows[0][0], *(_crossing(p, q) for p, q in zip(rows, rows[1:])), rows[-1][1]]

    left, right = side(1), side(-1)
    first, last = legs[0], legs[-1]
    return _closed([("L", left), ("T", [left[-1], *_tip(last[2], last[0], last[4], pen["cap"]), right[-1]]),
                    ("L", right[::-1]),
                    ("T", [right[0], *_tip(first[1], (-first[0][0], -first[0][1]), first[3], pen["cap"]), left[0]])])


def bent_part(bent: Bent, style: str | None, box, width, fall: Point | None = None):
    """A bent stroke filling `box` (y up), `width` a stem at the light and at the heavy weight. `fall`
    draws the last leg out to a point under the box."""
    from .compose import Contour, Part

    pen = _pens().get(style) or _pens()["sans"]
    edge = min(width[0] * max(pen["N"], 1) / 2, (box[2] - box[0]) / 4, (box[3] - box[1]) / 4)
    own = _three_line() if bent.kind == "three" else _stations(bent)
    ends = [(box[0] + edge + (box[2] - box[0] - 2 * edge) * x, -(box[3] - edge) + (box[3] - box[1] - 2 * edge) * y)
            for x, y in own]
    if fall is not None:
        ends[-1] = (fall[0], -fall[1])
    line = _wave_line(ends, bent.kind == "lie") if bent.wave and bent.kind != "three" else ends
    foot = FOOT if bent.kind == "three" else 0.0
    (ops, light), (_, heavy) = (_round(line, pen, w * pen["weight"], foot) if bent.wave
                                else _sharp(line, pen, w * pen["weight"]) for w in width)
    flip = np.array([1.0, -1.0])
    return Part([Contour(ops, np.array(light) * flip, np.array(heavy) * flip)])


def bent_room(bent: Bent, region) -> tuple[float, float, float, float]:
    """The room a bent stroke takes of `region`: it runs the region's length, and swings no wider than
    a written one does."""
    w, h = region[2] - region[0], region[3] - region[1]
    swing = 0.45 if bent.bends == 1 else min(0.4, 0.2 + 0.03 * bent.bends)
    wide = min(w, h * swing) if bent.kind == "up" else min(w, h * 0.74) if bent.kind == "three" else w
    high = min(h, w * swing) if bent.kind == "lie" else h
    cx, cy = (region[0] + region[2]) / 2, (region[1] + region[3]) / 2
    return cx - wide / 2, cy - high / 2, cx + wide / 2, cy + high / 2


def bent_seat(region) -> tuple[float, float, float, float]:
    """Where a part held by the 3 stands: in its upper bowl, clear of the legs."""
    x0, y0, x1, y1 = bent_room(bent_stroke(THREE), region)
    w, h = x1 - x0, y1 - y0
    return x0 + 0.17 * w, y1 - 0.31 * h, x0 + 0.42 * w, y1 - 0.14 * h
