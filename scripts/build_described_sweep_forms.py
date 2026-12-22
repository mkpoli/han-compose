"""Build ⿽𬼂丶 from 之's native diagonal, corner and sweep with 辶's radical dot.

Sans and serif retain corresponding wght=400/900 outlines. The other faces keep
之's connected corner at a uniform local scale and fit the diagonal into the left column.
"""

from __future__ import annotations

import json
import math
import re
import subprocess
from pathlib import Path
from typing import Any

from fontTools.misc.bezierTools import (
    cubicPointAtT,
    quadraticPointAtT,
    solveQuadratic,
)
from fontTools.pens.basePen import BasePen
from fontTools.pens.recordingPen import DecomposingRecordingPen, RecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "js/src/described-sweep-forms.json"

FONT_FILES = {
    "sans": "NotoSansCJKjp-VF-2.004.ttf",
    "serif": "NotoSerifCJKjp-VF-2.003.ttf",
    "woodblock": "NomNaTong-Regular-5.20.ttf",
    "fangsong": "ZhuqueFangsong-v0.212-Regular.ttf",
    "regular": "TW-Kai.ttf",
    "pen-writing": "KureedoFull-Regular.ttf",
}

# Target boxes in 1000-upm coordinates for each stroke of ⿽𬼂丶 (x0, y0, x1, y1).
# The foot shares a single transform; the dot retains its radical-sized seat.
STROKE_BOXES: dict[str, dict[str, tuple[float, float, float, float]]] = {
    "sans": {
        "foot":  (45.0, -70.0, 955.0, 412.0),
        "dot":   (58.0, 222.0, 212.0, 360.0),
    },
    "serif": {
        "foot":  (42.0, -74.0, 955.0, 412.0),
        "dot":   (68.0, 225.0, 218.0, 368.0),
    },
    "woodblock": {
        "foot":  (52.0, -82.0, 945.0, 415.0),
        "dot":   (78.0, 215.0, 228.0, 382.0),
    },
    "fangsong": {
        "foot":  (54.0, -88.0, 955.0, 415.0),
        "dot":   (58.0, 220.0, 218.0, 368.0),
    },
    "regular": {
        "foot":  (82.0, -65.0, 955.0, 418.0),
        "dot":   (85.0, 230.0, 232.0, 370.0),
    },
    "pen-writing": {
        "foot":  (45.0, -62.0, 955.0, 418.0),
        "dot":   (78.0, 220.0, 235.0, 368.0),
    },
}

# Native 辶 dot contour index in each face (already radical-sized ~150x150, no 0.4x thinning).
CHUO_DOT_INDEX: dict[str, int] = {
    "sans": 2,
    "serif": 2,
    "woodblock": 1,
    "fangsong": 1,
    "regular": 0,
    "pen-writing": 0,
}


def _fonts_dir() -> Path:
    local = ROOT / "cache/fonts"
    if local.exists():
        return local
    common = subprocess.check_output(
        ["git", "-C", str(ROOT), "rev-parse", "--git-common-dir"], text=True
    ).strip()
    return (ROOT / common).resolve().parent / "cache/fonts"


def _y_offset(style: str, upm: float) -> float:
    if style == "regular":
        return 80.0 * upm / 1000.0
    if style == "woodblock":
        return 30.0 * upm / 1000.0
    return 0.0


def _split_contours(ops: list[tuple[str, tuple[Any, ...]]]) -> list[list[tuple[str, tuple[Any, ...]]]]:
    contours: list[list[tuple[str, tuple[Any, ...]]]] = []
    cur: list[tuple[str, tuple[Any, ...]]] = []
    for item in ops:
        if item[0] == "moveTo":
            if cur:
                contours.append(cur)
            cur = [item]
        else:
            cur.append(item)
    if cur:
        contours.append(cur)
    return contours


def _contours_to_compact(
    contours: list[list[tuple[str, tuple[Any, ...]]]],
    style: str,
    upm: float,
) -> list[list[Any]]:
    scale = 1000.0 / upm
    dy = _y_offset(style, upm) * scale
    rec = DecomposingRecordingPen(None)
    tpen = TransformPen(rec, (scale, 0, 0, scale, 0, dy))
    for contour in contours:
        for op, args in contour:
            getattr(tpen, op)(*args)
    result: list[list[Any]] = []
    ops: list[str] = []
    pts: list[float] = []
    for op, args in rec.value:
        if op == "moveTo":
            if ops:
                result.append(["".join(ops), pts])
            ops = ["M"]
            pts = [round(args[0][0], 2), round(args[0][1], 2)]
        elif op == "lineTo":
            ops.append("L")
            pts.extend([round(args[0][0], 2), round(args[0][1], 2)])
        elif op == "qCurveTo":
            if args[-1] is None:
                continue
            ops.append(f"Q{len(args)}")
            for x, y in args:
                pts.extend([round(x, 2), round(y, 2)])
        elif op == "curveTo":
            ops.append("C")
            for x, y in args:
                pts.extend([round(x, 2), round(y, 2)])
        elif op in ("closePath", "endPath"):
            if ops:
                result.append(["".join(ops), pts])
            ops = []
            pts = []
    if ops:
        result.append(["".join(ops), pts])
    return result


def _compact_bbox(group: list[list[Any]]) -> tuple[float, float, float, float]:
    xs = [pts[i] for _, pts, *_ in group for i in range(0, len(pts), 2)]
    ys = [pts[i + 1] for _, pts, *_ in group for i in range(0, len(pts), 2)]
    return (min(xs), min(ys), max(xs), max(ys))


def _fit_compact(
    group: list[list[Any]],
    src_box: tuple[float, float, float, float],
    dst_box: tuple[float, float, float, float],
) -> list[list[Any]]:
    x0, y0, x1, y1 = src_box
    sx = (dst_box[2] - dst_box[0]) / max(1.0, x1 - x0)
    sy = (dst_box[3] - dst_box[1]) / max(1.0, y1 - y0)
    out: list[list[Any]] = []
    for item in group:
        ops = item[0]
        mapped = [
            [
                round(
                    dst_box[0] + (pts[i] - x0) * sx if i % 2 == 0 else dst_box[1] + (pts[i] - y0) * sy,
                    2,
                )
                for i in range(len(pts))
            ]
            for pts in item[1:]
        ]
        out.append([ops, *mapped])
    return out


def _merge_vf_compact(light: list[list[Any]], heavy: list[list[Any]]) -> list[list[Any]]:
    if len(light) != len(heavy):
        raise ValueError(f"VF contour count mismatch: {len(light)} vs {len(heavy)}")
    merged: list[list[Any]] = []
    for (ops_l, pts_l), (ops_h, pts_h) in zip(light, heavy):
        if ops_l != ops_h or len(pts_l) != len(pts_h):
            raise ValueError(f"VF contour topology mismatch: {ops_l} ({len(pts_l)}) vs {ops_h} ({len(pts_h)})")
        merged.append([ops_l, pts_l, pts_h])
    return merged


class _SegmentPen(BasePen):
    """Expand implied TrueType on-curves without changing the native quadratics."""

    def __init__(self) -> None:
        super().__init__(None)
        self.segments: list[tuple[tuple[float, float], ...]] = []

    def _moveTo(self, point):
        self.start = point

    def _lineTo(self, point):
        if point != self._getCurrentPoint():
            self.segments.append((self._getCurrentPoint(), point))

    def _qCurveToOne(self, control, point):
        self.segments.append((self._getCurrentPoint(), control, point))

    def _closePath(self):
        self._lineTo(self.start)


def _segments(item: list[Any], master: int) -> list[tuple]:
    pen = _SegmentPen()
    offset = 0
    tokens = re.findall(r"([MLQ])(\d*)", item[0])
    if "".join(op + count for op, count in tokens) != item[0]:
        raise ValueError("Connector surgery requires native TrueType line/quadratic contours")
    for op, count in tokens:
        count = int(count or 1)
        points = tuple(tuple(item[master][i:i + 2]) for i in range(offset, offset + 2 * count, 2))
        getattr(pen, {"M": "moveTo", "L": "lineTo", "Q": "qCurveTo"}[op])(*points)
        offset += 2 * count
    pen.closePath()
    return pen.segments


def _quadratic_span(curve: tuple, start: float, end: float) -> tuple:
    """Exact de Casteljau reparameterization, including continuation past a cut end.

    Continuing the foundry polynomial preserves its tangent and curvature; no new
    control handles are chosen for the connector.
    """
    first = quadraticPointAtT(*curve, start)
    last = quadraticPointAtT(*curve, end)
    control = tuple(first[i] + (end - start) * (
        (1 - start) * (curve[1][i] - curve[0][i]) + start * (curve[2][i] - curve[1][i])
    ) for i in range(2))
    return first, control, last


def _derivative(curve: tuple, t: float) -> tuple[float, float]:
    return tuple(2 * ((1 - t) * (curve[1][i] - curve[0][i])
                     + t * (curve[2][i] - curve[1][i])) for i in range(2))


def _pack_segments(segments: list[tuple]) -> list[Any]:
    commands = "M"
    points = list(segments[0][0])
    for curve in segments:
        commands += {2: "L", 3: "Q2", 4: "C"}[len(curve)]
        points.extend(value for point in curve[1:] for value in point)
    return [commands, [round(value, 6) for value in points]]


def _draw_contours(gs: Any, cmap: dict[int, str], ch: str) -> list[list[tuple[str, tuple[Any, ...]]]]:
    rp = RecordingPen()
    gs[cmap[ord(ch)]].draw(rp)
    return _split_contours(rp.value)


def _ink_length(group: list[list[Any]]) -> float:
    """Control-polygon length for the fitted form, matching JS partInk."""
    total = 0.0
    for _, points, *_ in group:
        pairs = list(zip(points[::2], points[1::2]))
        total += sum(math.dist(a, b) for a, b in zip(pairs, pairs[1:] + pairs[:1]))
    return total


# Native diagonal edges and entry, omitting the upper horizontal and dot.
# Indices refer to expanded TrueType segments in the named 之 contour.
ZHI_SLICE = {
    "woodblock": (0, 34, 18),
    "fangsong": (1, 22, 14),
    "regular": (0, 21, 87),
    "pen-writing": (0, 40, 18),
}


def _point(edge: tuple, t: float) -> tuple:
    if len(edge) == 2:
        return tuple(a + (b - a) * t for a, b in zip(*edge))
    return quadraticPointAtT(*edge, t)


def _tangent(edge: tuple, t: float) -> tuple:
    if len(edge) == 2:
        return tuple(b - a for a, b in zip(*edge))
    return _derivative(edge, t)


def _height_time(edge: tuple, height: float) -> float | None:
    if len(edge) == 2:
        roots = [] if edge[0][1] == edge[1][1] else [(height - edge[0][1]) / (edge[1][1] - edge[0][1])]
    else:
        a, b, c = (p[1] for p in edge)
        roots = solveQuadratic(a - 2 * b + c, 2 * (b - a), a - height)
    return next((t for t in roots if 0 < t < 1), None)


def _clip_edges(edges: list[tuple], height: float, above: bool) -> list[tuple]:
    result = []
    for edge in edges:
        t = _height_time(edge, height)
        pieces = ([(_point(edge, 0), _point(edge, t)), (_point(edge, t), _point(edge, 1))]
                  if len(edge) == 2 else [_quadratic_span(edge, 0, t), _quadratic_span(edge, t, 1)]) if t is not None else [edge]
        result.extend(piece for piece in pieces if (_point(piece, .5)[1] >= height) == above)
    return result


def _cubic_map(edges: list[tuple], mapping, jacobian) -> list[Any]:
    """Map native edges with Hermite cubics; retain endpoint positions and tangents.

    Interior samples must stay within 0.01 font units of the mapped native edge.
    Shared endpoints are evaluated identically.
    """
    commands, points = "M", list(mapping(edges[0][0]))
    for edge in edges:
        for i in range(16):
            a, b = i / 16, (i + 1) / 16
            p, q = _point(edge, a), _point(edge, b)
            u, v = mapping(p), mapping(q)
            du, dv = jacobian(p, _tangent(edge, a)), jacobian(q, _tangent(edge, b))
            first = (u[0] + du[0] / 48, u[1] + du[1] / 48)
            last = (v[0] - dv[0] / 48, v[1] - dv[1] / 48)
            for t in (.25, .5, .75):
                if math.dist(cubicPointAtT(u, first, last, v, t), mapping(_point(edge, a + (b-a)*t))) > .01:
                    raise ValueError("Mapped native curve exceeds the subdivision tolerance")
            commands += "C"
            points.extend([*first, *last, *v])
    return [commands, [round(v, 6) for v in points]]


def _graft_diagonal(zhi: list, style: str) -> list:
    """Join both native diagonal edges to the native corner at equal height.

    The entry remains an affine image of contour 2. A cubic displacement at the
    lower end matches each corner edge's position and tangent exactly, while
    vanishing with its derivative before the native entry.
    """
    height = 185.0 if style == "sans" else 160.0
    corner_index = 4 if style == "sans" else 3
    corner = _segments(zhi[corner_index], 1)
    lower = _clip_edges(corner, height, False)
    # Rotate the retained arc so it runs from the right cut round the heel to left.
    gap = next(i for i in range(len(lower)) if math.dist(lower[i - 1][-1], lower[i][0]) > .001)
    lower = lower[gap:] + lower[:gap]
    if lower[0][0][0] < lower[-1][-1][0]:
        lower = [tuple(reversed(edge)) for edge in reversed(lower)]
    left, right = lower[-1][-1], lower[0][0]
    left_slope = _tangent(lower[-1], 1)
    right_slope = _tangent(lower[0], 0)
    diagonal = _clip_edges(_segments(zhi[2], 1), 260, True)
    gap = next(i for i in range(len(diagonal)) if math.dist(diagonal[i - 1][-1], diagonal[i][0]) > .001)
    diagonal = diagonal[gap:] + diagonal[:gap]
    if diagonal[0][0][0] > diagonal[-1][-1][0]:
        diagonal = [tuple(reversed(edge)) for edge in reversed(diagonal)]
    start, end = diagonal[0][0], diagonal[-1][-1]
    crown = max(p[1] for edge in diagonal for p in edge)
    sy = (415 - height) / (crown - 260)
    sx = .58
    tx = (385 if style == "sans" else 405) - max(p[0] for edge in diagonal for p in edge) * sx
    corrections = []
    for src, dst, slope, edge, t in [(start, left, left_slope, diagonal[0], 0),
                                      (end, right, right_slope, diagonal[-1], 1)]:
        tangent = _tangent(edge, t)
        delta = dst[0] - (src[0] * sx + tx)
        derivative = slope[0] / slope[1] * sy - sx * tangent[0] / tangent[1]
        corrections.append((delta, derivative))
    result = []
    # Each edge belongs to one side until the short entry cap above the bend.
    for edge in diagonal:
        side = 0 if _tangent(edge, .5)[1] > 0 else 1
        delta, derivative = corrections[side]
        span = 260.0
        def displacement(y, delta=delta, derivative=derivative, span=span):
            t = min(1., max(0., (y - 260) / span))
            return (delta * (1 - 3*t*t + 2*t*t*t) + derivative * span * t*(1-t)**2,
                    (delta * (-6*t + 6*t*t) / span + derivative * (1-4*t+3*t*t)) if t < 1 else 0.)
        def mapping(p):
            return (p[0]*sx + tx + displacement(p[1])[0], height + (p[1]-260)*sy)
        def jacobian(p, tangent):
            return (tangent[0]*sx + tangent[1]*displacement(p[1])[1], tangent[1]*sy)
        result.append(_cubic_map([edge], mapping, jacobian))
    # Close with the unmodified native heel. Both arcs follow the same winding.
    commands = result[0][0]
    points = result[0][1]
    for item in result[1:]:
        commands += item[0][1:]
        points.extend(item[1][2:])
    heel = _pack_segments(lower)
    commands += heel[0][1:]
    points.extend(heel[1][2:])
    return [commands, points]


def _native_foot(zhi: list, style: str) -> list:
    if style in ("sans", "serif"):
        return [_graft_diagonal(zhi, style), zhi[3 if style == "sans" else 4]]
    contour, start, end = ZHI_SLICE[style]
    edges = _segments(zhi[contour], 1)
    kept = edges[start:end] if start < end else edges[start:] + edges[:end]
    kept.append((kept[-1][-1], kept[0][0]))
    # Keep the native corner and entry. Shorten the two intervening diagonal
    # edges with endpoint-tangent Hermite spans, so the join has no exposed cut.
    body_indices = {
        "woodblock": {*range(9, 14), *range(34, 39)},
        "fangsong": {13, 26, 27},
        "regular": {*range(31, 37), *range(77, 87)},
        "pen-writing": {10, 11, 12, 40, 41},
    }[style]
    body_edges = {edges[i] for i in body_indices}
    cap = {"woodblock": 650., "fangsong": 440., "regular": 480., "pen-writing": 470.}[style]
    crown = max(p[1] for edge in kept for p in edge)
    divided, bodies = [], []
    for edge in kept:
        t = _height_time(edge, cap)
        if t is None:
            pieces = [edge]
        elif len(edge) == 2:
            pieces = [(edge[0], _point(edge, t)), (_point(edge, t), edge[-1])]
        else:
            pieces = [_quadratic_span(edge, 0, t), _quadratic_span(edge, t, 1)]
        divided.extend(pieces)
        bodies.extend(edge in body_edges and _point(piece, .5)[1] < cap for piece in pieces)
    start = next(i for i, edge in enumerate(divided) if not bodies[i] and _point(edge, .5)[1] < cap)
    divided = divided[start:] + divided[:start]
    bodies = bodies[start:] + bodies[:start]
    entry = [edge for edge in divided if _point(edge, .5)[1] > cap]
    scale = .65
    entry_right = {"woodblock": 450., "fangsong": 405., "regular": 425., "pen-writing": 445.}[style]
    shear = .35 if style == "woodblock" else 0.
    tx = entry_right - max(p[0]*scale + shear*(p[1]-crown) for edge in entry for p in edge)
    ty = 415 - crown * scale
    # Scale the corner uniformly into the narrow column. The right-hand sweep
    # reaches its original terminal through a tangent-continuous horizontal fit.
    heel_scale = .65
    bend = 400.
    terminal = max(p[0] for edge in kept for p in edge)
    def lower_x(x):
        if x <= bend:
            return heel_scale*x, heel_scale
        span = terminal-bend
        t = (x-bend)/span
        a, b = heel_scale*bend, terminal
        value = (2*t**3-3*t*t+1)*a + (t**3-2*t*t+t)*span*heel_scale + (-2*t**3+3*t*t)*b + (t**3-t*t)*span
        derivative = ((6*t*t-6*t)*a + (3*t*t-4*t+1)*span*heel_scale + (-6*t*t+6*t)*b + (3*t*t-2*t)*span)/span
        return value, derivative
    def lower_point(p):
        return lower_x(p[0])[0], p[1]*heel_scale
    def lower_tangent(p, tangent):
        return lower_x(p[0])[1]*tangent[0], tangent[1]*heel_scale
    def upper_point(p):
        return p[0]*scale+shear*(p[1]-crown)+tx, p[1]*scale+ty
    def upper_tangent(tangent):
        return scale*tangent[0]+shear*tangent[1], scale*tangent[1]
    def endpoint(p):
        return lower_point(p) if p[1] < cap - .001 else upper_point(p)
    shortened = []
    i = 0
    while i < len(divided):
        edge = divided[i]
        y = _point(edge, .5)[1]
        if bodies[i]:
            run = [edge]
            i += 1
            while i < len(divided) and bodies[i]:
                run.append(divided[i])
                i += 1
            first, last = endpoint(run[0][0]), endpoint(run[-1][-1])
            a, b = _tangent(run[0], 0), _tangent(run[-1], 1)
            if run[0][0][1] < cap-.001:
                a = lower_tangent(run[0][0], a)
            else:
                a = upper_tangent(a)
            if run[-1][-1][1] < cap-.001:
                b = lower_tangent(run[-1][-1], b)
            else:
                b = upper_tangent(b)
            length = math.dist(first, last) / 3
            control_a = tuple(first[k] + a[k]*length/math.hypot(*a) for k in range(2))
            control_b = tuple(last[k] - b[k]*length/math.hypot(*b) for k in range(2))
            shortened.append(_pack_segments([(first, control_a, control_b, last)]))
            continue
        if y >= cap:
            shortened.append(_pack_segments([tuple(upper_point(p) for p in edge)]))
        elif all(p[0] <= bend for p in edge):
            shortened.append(_pack_segments([tuple(lower_point(p) for p in edge)]))
        else:
            t = _height_time(tuple((p[1], p[0]) for p in edge), bend)
            pieces = [edge]
            if t is not None:
                pieces = ([(edge[0], _point(edge, t)), (_point(edge, t), edge[-1])] if len(edge) == 2
                          else [_quadratic_span(edge, 0, t), _quadratic_span(edge, t, 1)])
            shortened.append(_cubic_map(pieces, lower_point, lower_tangent))
        i += 1
    commands, points = shortened[0]
    for command, coords in shortened[1:]:
        commands += command[1:]
        points.extend(coords[2:])
    return [[commands, points]]


def build() -> dict[str, dict[str, Any]]:
    out = {}
    for style, filename in FONT_FILES.items():
        with TTFont(_fonts_dir() / filename, lazy=True) as tt:
            upm = float(tt["head"].unitsPerEm)
            cmap = tt.getBestCmap()
            feet, dots = [], []
            for weight in ([400, 900] if "fvar" in tt else [None]):
                gs = tt.getGlyphSet(location={"wght": weight}) if weight else tt.getGlyphSet()
                zhi = _contours_to_compact(_draw_contours(gs, cmap, "之"), style, upm)
                feet.append(_native_foot(zhi, style))
                chuo = _draw_contours(gs, cmap, "辶")
                dots.append(_contours_to_compact([chuo[CHUO_DOT_INDEX[style]]], style, upm))
            foot = _merge_vf_compact(*feet) if len(feet) == 2 else feet[0]
            dot = _merge_vf_compact(*dots) if len(dots) == 2 else dots[0]
            # Preserve the established form extent; the native lower corner and
            # sweep share one transform, so their proportions and joins survive.
            boxes = STROKE_BOXES[style]
            target = boxes["foot"]
            foot = _fit_compact(foot, _compact_bbox(foot), target)
            dot = _fit_compact(dot, _compact_bbox(dot), boxes["dot"])
            out[style] = {"groups": [foot, dot], "inkLengths": [_ink_length(foot), _ink_length(dot)]}
    return out


def main() -> None:
    data = build()
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {OUT.relative_to(ROOT)} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
