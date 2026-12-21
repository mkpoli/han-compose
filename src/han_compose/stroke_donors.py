"""A stroke the face lacks, drawn from what a font does hold: the Python side of `js/src/stroke-donors.js`,
with the same results.

A stroke comes from one of four places. A bundled record is a glyph of a pinned font that the JS export
leaves out (`js/src/stroke-native-records.json`, filed under the key the style asks for, which `aliases`
may map to the font's own character). The quarters ◝◞◟◜ are cut from the style's 〇. A cut
(`js/src/stroke-donor-cuts.json`) takes whole contours, or runs of segments joined across the omitted
ink, from a host glyph whose outline digest it names. Reconstruction draws a stroke from a stroke chain
or reflects another stroke."""

from __future__ import annotations

import json
import math
from dataclasses import dataclass
from functools import cache

import numpy as np

from .compose import Contour, Part, _rings, reconnected
from .stroke_chain import chain_form
from .vocab import ROOT
from .web_export import QUANT, _b64, _ops, outline_digest

#: The corners of 〇 each quarter keeps, as the sign on x and on y.
QUADRANTS = {"◝": (1, 1), "◞": (1, -1), "◟": (-1, -1), "◜": (-1, 1)}
#: Loops of a contour no wider than `KINK` units are slips of the outline; one whose heavy points stand
#: further than `KINK_SPREAD` apart draws as a spur at any weight but the light master's.
KINK, KINK_SPREAD = 4, 12
#: Strokes drawn from a stroke chain, by style.
RECONSTRUCTIONS = {
    "fangsong": {"乁": "#(一乀)", "𠃋": "#(丿一)"},
    "regular": {"𠄎": "#(一㇉)"},
}
#: Strokes that are the mirror image of another, with the slant the mirror adds (the 撇 in ㇢ slopes to
#: the left on its way down).
REFLECTIONS = {"fangsong": {"㇘": "㇄", "㇢": "㇁"}, "woodblock": {"㇘": "㇄"}}
SLANTS = {"㇢": 0.5}
COMMANDS = {"M": "moveTo", "L": "lineTo", "Q": "qCurveTo", "C": "curveTo"}


@dataclass
class Stroke:
    """A stroke's outline. `reverse` is JS's `reverse` flag: the contours run against the winding every
    part is drawn in (clockwise, y up), which `winds_back` finds from a whole glyph and a cut keeps
    from its host. `source` names where the outline came from."""

    part: Part
    reverse: bool
    source: str


@cache
def _records() -> dict:
    return json.loads((ROOT / "js" / "src" / "stroke-native-records.json").read_text(encoding="utf-8"))


@cache
def stroke_cuts() -> dict:
    """`js/`'s stroke cuts: per style, per stroke, its host, the digest of the host's outline, the
    contours to take and the runs of segments to join (`ranges`)."""
    return json.loads((ROOT / "js" / "src" / "stroke-donor-cuts.json").read_text(encoding="utf-8"))["styles"]


def _signed_area(points: np.ndarray) -> float:
    nxt = np.roll(points, -1, axis=0)
    return float(np.sum(points[:, 0] * nxt[:, 1] - nxt[:, 0] * points[:, 1]) / 2)


def winds_back(part: Part) -> bool:
    """Whether the contour of `part` that encloses the most ink runs against the winding every part is
    drawn in, clockwise with y up (`wound` in `js/src/geometry.js`)."""
    best, sign = 0.0, 0
    for contour in part.contours:
        area = _signed_area(contour.light)
        if abs(area) > best:
            best, sign = abs(area), (area > 0) - (area < 0)
    return sign > 0


def _digest(part: Part) -> str:
    """`outline_digest` of the part as `part_record` writes it, without weighing the heavy master."""
    return outline_digest([[_ops(c.ops), _b64(np.round(c.light * QUANT).astype("<i2").ravel())] for c in part.contours])


def _close_kinks(ops: list, light: np.ndarray, heavy: np.ndarray) -> None:
    """Gathers each tiny loop a contour makes at a corner onto the corner, in both weight masters
    (`closeKinks` in `js/src/geometry.js`). The points stay in place in the list, as cuts name them by
    number."""
    ends, at = [], 0
    for op, n, _ in ops:
        at += n
        if n:
            ends.append((op, at - 1))
    size = len(light)
    apart = lambda p, q: math.hypot(p[0] - q[0], p[1] - q[1])
    a = 0
    while a < len(ends) - 2:
        first = ends[a][1]
        corner = light[first].copy()
        e = a
        while e + 1 < len(ends) and ends[e + 1][0] == "lineTo" and apart(corner, light[ends[e + 1][1]]) < KINK:
            e += 1
        while e > a + 1 and apart(corner, light[ends[e][1]]) > 1:
            e -= 1
        if e < a + 2:
            a += 1
            continue
        last = ends[e][1]
        loop = list(range(first, last + 1))
        # A loop is taken whole or left whole, so the search goes on after it either way.
        a = e + 1
        if not any(apart(heavy[i], heavy[k]) > KINK_SPREAD for i in loop for k in loop):
            continue

        def off(start: int, step: int, loop: list[int] = loop) -> int:
            i = (start + step + size) % size
            while i != start and i not in loop and apart(light[i], light[start]) < 1e-6:
                loop.append(i)
                i = (i + step + size) % size
            return i

        before, after = off(first, -1), off(last, 1)
        if before in loop or after in loop:
            continue
        if (before > first and apart(light[before], corner) < KINK) or (after < last and apart(light[after], corner) < KINK):
            continue
        met = _crossing(heavy[before], light[first] - light[before], heavy[after], light[after] - light[last])
        reach = 2 * max(apart(light[before], heavy[before]), apart(light[after], heavy[after]))
        if met is None or apart(met, corner) > reach:
            continue
        for i in loop:
            light[i] = corner
            heavy[i] = met


def _crossing(p, u, q, v):
    """Where the line through `p` along `u` meets the line through `q` along `v`, None where they run
    within about 10° of each other."""
    det = u[0] * v[1] - u[1] * v[0]
    if abs(det) < 0.17 * math.hypot(*u) * math.hypot(*v):
        return None
    t = ((q[0] - p[0]) * v[1] - (q[1] - p[1]) * v[0]) / det
    return np.array([p[0] + t * u[0], p[1] + t * u[1]])


def decode_record(record: dict) -> Part:
    """A bundled record (`b`, `p`, `w`) read as a part: the inverse of `part_record`, with the closing
    of tiny loops and of contours the heavy master tears open that `partOf` in `js/src/geometry.js`
    applies. Its box is the record's."""
    import base64
    import re

    width = tuple(record["w"]) if record.get("w") is not None else None
    contours = []
    for text, light_text, delta_text in record["p"]:
        ops = [(COMMANDS[op], 3 if op == "C" else (int(n or 1) if op == "Q" else 1), star == "*")
               for op, n, star in re.findall(r"([MLQC])(\d*)(\*?)", text)]
        lo = np.frombuffer(base64.b64decode(light_text), dtype="<i2").astype(float).reshape(-1, 2)
        delta = np.frombuffer(base64.b64decode(delta_text), dtype="<i2").astype(float).reshape(-1, 2)
        light, heavy = lo / QUANT, (lo + delta) / QUANT
        # A contour whose light master repeats its first point as its last closes there; the heavy master
        # of the serif and Kaisho exports does not, so interpolating toward it tears the contour open.
        # One closing on an implied point starts on a control point instead, so it is left alone.
        if len(light) >= 2 and not ops[-1][2] and np.array_equal(light[0], light[-1]):
            heavy[0] = heavy[-1]
        _close_kinks(ops, light, heavy)
        contours.append(Contour(ops, light, heavy, width, foreign=record.get("f") == 1, kindred=record.get("k") == 1))
    part = Part(contours)
    part.__dict__["box"] = tuple(float(v) for v in record["b"])
    return part


@cache
def _bundled(style: str, char: str) -> Part | None:
    record = _records()["records"].get(style, {}).get(char)
    return decode_record(record) if record else None


def stroke_donor(char: str, style: str, cuts: dict | None = None) -> str | None:
    """The character whose glyph `native_stroke` draws `char` from: 〇 for a quarter, a cut's host, or
    the font's own character a bundled record is filed under another key for."""
    cuts = stroke_cuts() if cuts is None else cuts
    if _bundled(style, "〇") is not None and char in QUADRANTS:
        return "〇"
    cut = cuts.get(style, {}).get(char)
    return cut["host"] if cut else _records()["aliases"].get(style, {}).get(char)


def _clip(vertices: list[list[float]], axis: int, sign: int, centres: list[float]) -> list[list[float]]:
    """The polygon of `[light x, light y, heavy x, heavy y]` vertices kept on one side of the axis
    through the centres of the light and the heavy master."""
    out, before = [], vertices[-1]
    for after in vertices:
        a = sign * (before[axis] - centres[0])
        b = sign * (after[axis] - centres[0])
        if (a >= 0) != (b >= 0):
            ah, bh = before[2 + axis] - centres[1], after[2 + axis] - centres[1]
            light_at = a / (a - b)
            heavy_at = ah / (ah - bh) if ah * bh < 0 else light_at
            vertex = [v + (after[i] - v) * (light_at if i < 2 else heavy_at) for i, v in enumerate(before)]
            vertex[axis], vertex[2 + axis] = centres[0], centres[1]
            out.append(vertex)
        if b >= 0:
            out.append(after)
        before = after
    return out


def _quarter(part: Part, sides: tuple[int, int]) -> Part:
    """The corner of a round part: both masters sampled densely and clipped on the axes through their
    cardinal extrema. Opposite-winding counter and outer polygons stay paired."""
    light = _rings(part.contours, [c.light for c in part.contours], 12)
    heavy = _rings(part.contours, [c.heavy for c in part.contours], 12)
    boxes = [(np.concatenate(rings).min(axis=0), np.concatenate(rings).max(axis=0)) for rings in (light, heavy)]
    centre = lambda axis: [(lo[axis] + hi[axis]) / 2 for lo, hi in boxes]
    contours = []
    for j, ring in enumerate(light):
        vertices = [[*ring[i], *heavy[j][i]] for i in range(len(ring))]
        kept = _clip(_clip(vertices, 0, sides[0], centre(0)), 1, sides[1], centre(1))
        if len(kept) < 3:
            continue
        points = np.array(kept, dtype=float)
        ops = [("moveTo" if i == 0 else "lineTo", 1, False) for i in range(len(kept))]
        contours.append(Contour(ops, points[:, :2], points[:, 2:], part.contours[0].width))
    return Part(contours)


def _outline(style: str, char: str, glyph_of) -> Part | None:
    """A bundled record, or the font's own glyph where it has the record's outline: the font's glyph
    carries the heavy master the composer weights the font's other glyphs with, where the record's
    may have been thickened the other way round."""
    record = _bundled(style, char)
    if record is None:
        return None
    font = glyph_of(_records()["aliases"].get(style, {}).get(char, char))
    return font if font is not None and _digest(font) == _digest(record) else record


def _quadrant(style: str, char: str, glyph_of) -> Stroke | None:
    whole = _outline(style, "〇", glyph_of)
    if whole is None:
        return None
    return Stroke(_quarter(whole, QUADRANTS[char]), winds_back(whole), "〇")


def native_stroke(char: str, style: str, glyph_of=lambda char: None, cuts: dict | None = None) -> Stroke | None:
    """`char` as the style draws it from outlines it carries or can cut. `glyph_of(key)` gives the style's
    own-font `Part` of a host character, or None; a cut is used only when the host's outline digest is
    the cut's. The caller applies its own exclusions to the key `stroke_donor` names."""
    cuts = stroke_cuts() if cuts is None else cuts
    if (own := _outline(style, char, glyph_of)) is not None:
        return Stroke(own, winds_back(own), _records()["aliases"].get(style, {}).get(char, char))
    if char in QUADRANTS and (stroke := _quadrant(style, char, glyph_of)) is not None:
        return stroke
    cut = cuts.get(style, {}).get(char)
    if not cut:
        return None
    host = glyph_of(cut["host"])
    if host is None or _digest(host) != cut["digest"]:
        return None
    contours = [host.contours[index] for index in cut["contours"]]
    if ranges := cut.get("ranges"):
        # A run is `[first, last]` in the cut's contour, or `[first, last, contour]` in another.
        runs = [[run[2] if len(run) > 2 else ranges["index"], run[0], run[1]] for run in ranges["segments"]]
        contours.append(reconnected(host.contours, runs))
    return Stroke(Part(contours), winds_back(host), cut["host"])


def _reflected(donor: Part, slant: float) -> Part:
    """`donor` turned about its vertical axis, with `slant` of x added per unit above its bottom."""
    box = donor.box

    def reflect(points: np.ndarray) -> np.ndarray:
        out = points.copy()
        out[:, 0] = box[0] + box[2] - points[:, 0] + slant * (points[:, 1] - box[1])
        return out

    return Part([Contour(c.ops, reflect(c.light), reflect(c.heavy), c.width, foreign=c.foreign, scaled=c.scaled,
                         kindred=c.kindred) for c in donor.contours])


def reconstruct_stroke(char: str, style: str, glyph_of) -> Stroke | None:
    """`char` drawn from the style's own strokes: from the chain the style's recipe names, or as the
    mirror image of another stroke. `glyph_of(char)` gives a stroke's `Part`."""
    if (recipe := RECONSTRUCTIONS.get(style, {}).get(char)) is not None:
        form = chain_form(recipe, glyph_of)
        if not form:
            return None
        part = Part([c for piece in form["parts"] for c in piece.contours])
        return Stroke(part, winds_back(part), f"reconstructed {char} from {recipe}")
    reflected = REFLECTIONS.get(style, {}).get(char)
    donor = glyph_of(reflected) if reflected else None
    if donor is None:
        return None
    part = _reflected(donor, SLANTS.get(char, 0.0))
    return Stroke(part, winds_back(part), f"reconstructed {char} from {reflected}")
