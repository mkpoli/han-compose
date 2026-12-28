"""The Korean hooked `又` (`#(-㇝x1㇇)`): the Python side of `js/src/you-chain.js`, with the same results.

The form joins a short rising entry to the top bar of 又 (GlyphWiki u53c8-k,
<https://glyphwiki.org/wiki/u53c8-k>). `hook_piece` attaches it to a cut of 又 a face draws in the same
place of another character, at the head of the cut's own 乀; `whole_glyph` attaches it to the face's 又,
at the point measured on that outline (`js/src/you-chain-faces.json`)."""

from __future__ import annotations

import json
import math
from functools import cache

import numpy as np

from .compose import Contour, Part, _rings, _signed_area, drawing_chain
from .marks import _reversed
from .stroke_donors import _digest
from .vocab import ROOT

KEY = "#(-㇝x1㇇)"
#: What the drawing is made of: excluding any of these excludes it.
PARTS = (KEY, "又", "㇀", "㇝", "㇇")
#: The entry's run and rise on GlyphWiki's u53c8-k, as shares of the glyph's width and height.
RUN, RISE = 24 / 163, 34 / 152
#: The rows a cut is read on.
STEPS = 160
#: The gaps between the bar and 乀, as shares of the cut's height: up to the first the stroke is carried
#: into the bar, and from the second on it is the short 丶 of 欢, which stands apart from the bar.
TOUCHING, APART = 0.02, 0.075
#: The rows the hanging tip of a woodblock bar may take beside 乀, as a share of all: more is an entry.
TIP = 0.02
#: The least bar left of 乀, as a share of the cut's width: a neighbour's stroke cut a shorter one off (友).
#: The written faces start 乀 this close themselves.
FREE = 0.06


@cache
def faces() -> dict:
    """Per style: the digest of its 又, the join measured on it, the entry's size where it differs from
    GlyphWiki's, the lift of an open 乀, and the `room` a cut leaves the entry, as a share of its width."""
    return json.loads((ROOT / "js" / "src" / "you-chain-faces.json").read_text(encoding="utf-8"))


def is_you_chain(node) -> bool:
    return isinstance(node, str) and node.startswith("#(") and (node == KEY or drawing_chain(node) == KEY)


def _like(contour: Contour, light: np.ndarray, heavy: np.ndarray, ops: list | None = None) -> Contour:
    return Contour(list(contour.ops) if ops is None else ops, light, heavy, contour.width,
                   foreign=contour.foreign, scaled=contour.scaled, kindred=contour.kindred)


def _raised_cap(body: Part, lift: dict) -> Part:
    (first, last), (dx, dy) = lift["range"], lift["offset"]
    contour = body.contours[0]
    share = np.clip((contour.light[:, 1] - lift["bottom"]) / (lift["top"] - lift["bottom"]), 0, 1)
    share[:first] = 0
    share[last + 1:] = 0
    offset = share[:, None] * np.array([dx, dy], dtype=float)
    return Part([_like(contour, contour.light + offset, contour.heavy + offset), *body.contours[1:]])


def _rising_entry(stroke: Part, join, dx: float, dy: float, normal: float) -> Part | None:
    """㇀ carried onto the line that rises by (`dx`, `dy`) to `join`, its thickness scaled by `normal`."""
    left, bottom, right, top = stroke.box
    w, h = right - left, top - bottom
    source, length = math.hypot(w, h), math.hypot(dx, dy)
    if not (w > 0 and h > 0 and length > 0):
        return None

    def fit(points: np.ndarray) -> np.ndarray:
        x, y = points[:, 0] - right, points[:, 1] - top
        along = (x * w + y * h) / (source * source)
        across = (y * w - x * h) / source * normal / length
        return np.column_stack([join[0] + dx * along - dy * across, join[1] + dy * along + dx * across])

    return Part([_like(c, fit(c.light), fit(c.heavy)) for c in stroke.contours])


def _edges(part: Part) -> tuple[np.ndarray, np.ndarray]:
    rings = _rings(part.contours, [c.light for c in part.contours])
    return np.concatenate(rings), np.concatenate([np.roll(ring, -1, axis=0) for ring in rings])


def _ink_runs(edges: tuple[np.ndarray, np.ndarray], at: float, axis: int) -> list[tuple[float, float]]:
    """The ink runs a line crosses, joined where outlines overlap: along x at height `at` for axis 0,
    along y at abscissa `at` for axis 1."""
    a, b = edges
    u, v = a[:, 1 - axis], b[:, 1 - axis]
    on = (u <= at) != (v <= at)
    a, b, u, v = a[on], b[on], u[on], v[on]
    hits = a[:, axis] + (b[:, axis] - a[:, axis]) * (at - u) / (v - u)
    runs, depth, start = [], 0, 0.0
    for k in np.argsort(hits, kind="stable"):
        x = float(hits[k])
        if not depth:
            start = x
        depth += 1 if v[k] > u[k] else -1
        if not depth and x > start:
            runs.append((start, x))
    return runs


def _carried(track: list, y0: float, step: float, y: float) -> list:
    """The outline that carries a tracked stroke's head on to height `y`, each edge the way it runs there."""
    # The cap itself is cut aslant: read the edges from the rows below it, where the stroke has its full width.
    near, under = track[max(0, len(track) - 9)], track[max(0, len(track) - 21)]
    at = y0 + (near[0] + 0.5) * step
    on = (y - at) / max(1, (near[0] - under[0]) * step)
    left, right = (near[edge] + (near[edge] - under[edge]) * on for edge in (1, 2))
    return [(near[1], at), (near[2], at), (right, y), (left, y)]


def _descending_head(piece: Part, box=None) -> dict | None:
    """Where the descending stroke of a cut of 又 starts: followed upward from the crossing until it meets
    the bar or ends below it, on the rows of `box` (the cut's own unless given). None where the outline has
    no such crossing."""
    edges = _edges(piece)
    x0, y0, x1, y1 = map(float, piece.box if box is None else box)
    w, h = x1 - x0, y1 - y0
    step = h / STEPS
    rows = [_ink_runs(edges, y0 + (i + 0.5) * step, 0) for i in range(STEPS)]
    # Above the crossing a row meets two strokes, below it one; above a short 丶 it meets one again.
    at, parted = -1, False
    for i in range(round(0.85 * STEPS), int(0.1 * STEPS), -1):
        if len(rows[i]) > 1:
            parted = True
        elif parted and len(rows[i]) == 1 and rows[i][0][1] - rows[i][0][0] < 0.4 * w:
            at = i
            break
    if at < 0:
        return None
    while at < STEPS and len(rows[at]) == 1:
        at += 1
    if at >= STEPS or not rows[at]:
        return None
    run = rows[at][0]
    track = [(at, *run)]
    # Ink left of the stroke that runs into it is the face's own entry while ㇇ still stands apart; the
    # bar's end, hanging as a wedge, meets both strokes at once.
    beside, entered = 0, False
    for row in range(at + 1, STEPS):
        after = next(((l, r) for l, r in rows[row] if l < run[1] and r > run[0]), None)
        if after is None:
            break
        # The run widens at once where the stroke enters the bar.
        recent = track[max(0, len(track) - 6)]
        if after[1] - after[0] > 1.8 * (recent[2] - recent[1]) + 0.02 * w:
            entered = beside > TIP * STEPS and any(l > after[1] for l, _ in rows[row])
            break
        if any(r < after[0] for _, r in rows[row]):
            beside += 1
        run = after
        track.append((row, *run))
    if len(track) < 8:
        return None
    last, low, high = track[-1], track[int(0.45 * len(track))], track[int(0.85 * (len(track) - 1))]
    mid = lambda t: (t[1] + t[2]) / 2
    slope = (mid(high) - mid(low)) / max(1, (high[0] - low[0]) * step)
    head_y, high_y = y0 + (last[0] + 1) * step, y0 + (high[0] + 0.5) * step
    above = next((run for run in _ink_runs(edges, mid(last), 1) if run[1] > head_y + step), None)
    gap = max(0.0, above[0] - head_y) if above else math.inf
    if TOUCHING * h < gap < APART * h:
        return None
    joined = above is not None and gap <= TOUCHING * h
    # A stroke running into the bar reaches it at `head_y`; one ending below meets the bar's own underside.
    under = max(head_y, above[0]) if joined else head_y
    y = (under + above[1]) / 2 if joined else head_y - step
    x = mid(high) + slope * (y - high_y) if joined else last[1] + 0.25 * (last[2] - last[1])
    bar = next((run for run in _ink_runs(edges, y, 0) if run[0] <= x + 0.05 * w and run[1] > x), None) if joined else None
    return {"x": x, "y": y, "head_y": under, "track": [(y0 + (row + 0.5) * step, l, r) for row, l, r in track],
            "hooked": entered or beside >= 0.05 * STEPS, "left": bar[0] if bar else None,
            "thick": above[1] - under if joined else None, "neck": _carried(track, y0, step, y) if joined else None}


def _head_moved(piece: Part, head: dict, by: float) -> Part:
    """`piece` with the head of its descending stroke moved `by` to the right, giving way evenly down to
    the crossing, which stays. Only the stroke's own outline moves, in both masters alike."""
    track, foot = np.array(head["track"]), head["track"][0][0]
    rise, slack = head["head_y"] - foot, 0.03 * (piece.box[2] - piece.box[0])
    top = head["head_y"] + 0.02 * (piece.box[3] - piece.box[1])
    contours = []
    for c in piece.contours:
        x, y = c.light[:, 0], c.light[:, 1]
        row = np.clip(np.floor((y - foot) / (track[1, 0] - foot) + 0.5), 0, len(track) - 1).astype(int)
        on = (y > foot) & (y <= top) & (x > track[row, 1] - slack) & (x < track[row, 2] + slack)
        offset = np.zeros_like(c.light)
        offset[on, 0] = by * np.minimum(1, (y[on] - foot) / rise) ** 1.5
        contours.append(_like(c, c.light + offset, c.heavy + offset))
    return Part(contours)


def _heavy_head(piece: Part) -> dict | None:
    """`_descending_head` of the heavy master, read on the rows of the light one."""
    return _descending_head(Part([_like(c, c.heavy, c.heavy) for c in piece.contours]), piece.box)


def _hooked(piece: Part, added: list[Contour]) -> Part:
    """`piece` with the contours of its entry, each wound the way the body's outer contour is."""
    body = max((_signed_area(c.light) for c in piece.contours), key=abs)
    return Part([*piece.contours, *(_reversed(c) if _signed_area(c.light) * body < 0 else c for c in added)], rigid=True)


def _quad(like: Contour, light: list, heavy: list) -> Contour:
    ops = [("moveTo", 1, False), *[("lineTo", 1, False)] * 3]
    return _like(like, np.array(light, dtype=float), np.array(heavy, dtype=float), ops)


def _flush_entry(track: list, reach: float) -> list:
    """The entry of a short 丶 in a face of even strokes: as thick as the stroke, its upper edge running
    on along the stroke's cap, so that the two turn in one clean corner."""
    low, high = track[int(0.45 * len(track))], track[int(0.8 * len(track))]
    run, fall = (low[1] + low[2] - high[1] - high[2]) / 2, low[0] - high[0]
    long = math.hypot(run, fall)
    ax, ay = run / long, fall / long
    thick = (high[2] - high[1]) * -ay
    # A row is read at its middle: the outline reaches half a row past it.
    row = track[1][0] - track[0][0]
    x, y = track[-1][2], track[-1][0] + row / 2
    # The cap runs from that corner down to the stroke's leftmost point.
    tail = min(track, key=lambda t: t[1])
    side = tail[0] + 1.5 * row
    cap = math.hypot(x - tail[1], y - side)
    cx, cy = ((tail[1] - x) / cap, (side - y) / cap) if cap > 0.6 * thick else (ay, -ax)
    end = (x + cx * reach, y + cy * reach)
    return [(x, y), end, (end[0] + ax * thick, end[1] + ay * thick), (x + ax * thick, y + ay * thick)]


def hook_piece(piece: Part, stroke: Part, style: str, short: bool = True, within: bool = False) -> Part | None:
    """The rising entry `stroke` (㇀) attached to a native cut of 又 (R of 叹, B of 受, L of 欢), at the
    head of its own descending stroke. The entry ends just past the bar's left end, clear of the part
    beside it. A cut its face already draws with the entry is returned as it is; None where the cut's
    strokes cannot be told apart, where 乀 stops below the bar and `short` does not allow it, or where
    the bar has no free end. `within` keeps the entry under the bar where its least length
    allows, beside the enclosing stroke of 反."""
    face = faces().get(style)
    x0, y0, x1, y1 = map(float, piece.box)
    bw, bh = x1 - x0, y1 - y0
    if face is None or not (bw > 0 and bh > 0) or (head := _descending_head(piece)) is None:
        return None
    if head["hooked"]:
        return piece
    # A Gothic such as Malgun starts 乀 well in from the bar's end and hangs the entry in the room between.
    share = face.get("room", 0)
    if not short if head["left"] is None else share and head["x"] - head["left"] < FREE * bw:
        return None
    room = share * min(bw, 0.8 * bh)
    if head["left"] is not None and head["x"] - head["left"] < room:
        piece = _head_moved(piece, head, room - (head["x"] - head["left"]))
        head = _descending_head(piece) or head
    dx_of, dy_of, even = face.get("dx", RUN), face.get("dy", RISE), face.get("normal")
    apart = head["left"] is None
    if apart and even:
        reach = 0.13 * bh + 0.1 * bw
        heavy = _heavy_head(piece) or head
        return _hooked(piece, [_quad(piece.contours[0], _flush_entry(head["track"], reach), _flush_entry(heavy["track"], reach))])
    left, bottom, right, top = stroke.box
    long = math.hypot(right - left, top - bottom)
    if not long > 0:
        return None

    def reaching(dx: float) -> Part | None:
        # The entry rises as steeply as on the standalone glyph, or more to keep the length of a stroke.
        dy = max((0.15 if apart else 0.21) * bh if share else 0, min(0.28 * bh, dx * dy_of / dx_of * 0.89))
        normal = (even * (min(1.05, max(0.7, head["thick"] / 75)) if head["thick"] else 0.95) if even
                  else math.sqrt(math.hypot(dx, dy) / long))
        return _rising_entry(stroke, (head["x"], head["y"]), dx, dy, normal)

    # A narrow cut stands close to its neighbour: the entry keeps to the bar's end.
    past = 0 if within else 0.0625 * min(1, bw / bh) ** 4 * min(bw, bh)
    reach = 1.22 * dx_of * bw if apart else min(0.24 * bw, head["x"] - head["left"] + past)
    entry = reaching(reach)
    # The butt of the entry stands out past its axis: its ink, not its axis, ends at `reach`.
    if entry is not None and not apart:
        entry = reaching(max(0.12 * bw, 2 * reach - (head["x"] - entry.box[0])))
    if entry is None:
        return None
    added = list(entry.contours)
    # Sans cuts the head aslant just under the bar, which leaves a slit beside the entry.
    if head["neck"] and even:
        heavy = _heavy_head(piece)
        added.append(_quad(added[0], head["neck"], heavy["neck"] if heavy and heavy["neck"] else head["neck"]))
    return _hooked(piece, added)


def whole_glyph(glyph: Part, stroke: Part, style: str, stretched: tuple[float, float] | None) -> tuple[Part, Part] | None:
    """The face's 又 and its entry, where the outline is the one the join was measured on. `stretched` is
    the scale the glyph is about to be drawn at inside a description, which the entry makes up for."""
    face = faces().get(style)
    if face is None or _digest(glyph) != face["digest"]:
        return None
    body = _raised_cap(glyph, face["lift"]) if "lift" in face else glyph
    wide = tall = thick = longer = 1.0
    if stretched is not None:
        aspect = stretched[0] / stretched[1] if stretched[1] > 0 else 1.0
        longer = 1.05
        if aspect < 1:
            wide, thick = min(1.85, (1 / aspect) ** 0.9), min(1.45, (1 / aspect) ** 0.45)
        elif aspect > 1:
            tall = min(1.5, aspect ** 0.5)
    x0, y0, x1, y1 = glyph.box
    dx = face.get("dx", RUN) * (x1 - x0) * wide * longer
    dy = face.get("dy", RISE) * (y1 - y0) * tall * longer
    left, bottom, right, top = stroke.box
    long = math.hypot(right - left, top - bottom)
    if not long > 0:
        return None
    normal = face.get("normal") or math.sqrt(math.hypot(dx, dy) / long)
    entry = _rising_entry(stroke, face["join"], dx, dy, normal * thick)
    if entry is None:
        return None
    return body, Part(_hooked(body, entry.contours).contours[len(body.contours):], rigid=True)
