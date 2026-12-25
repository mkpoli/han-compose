"""Build ⿽𬼂丶 across all six faces directly from native 赱 (U+8D71, ⿱土⿽𬼂丶).

Every font already draws ⿽𬼂丶 natively at the bottom of 赱 with its authentic
lower-left bend (∧ heel in sans/serif/woodblock; rounded 〜 brush turn in
fangsong/regular/pen-writing). We preserve 赱's native bend and horizontal sweep,
shorten only the calligraphic left tail so it fits the left column cleanly, and
seat 赱's native diagonal arm and dot under 日 with matching outer winding and
VF masters in sans and serif.
"""

from __future__ import annotations

import json
import math
import re
import subprocess
from pathlib import Path
from typing import Any

from fontTools.misc.bezierTools import cubicPointAtT, quadraticPointAtT, solveQuadratic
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

# Foot limits (left, right, crown) and independent dot seats, in 1000-upm units.
FOOT_LIMITS = {
    "woodblock": (48., 945., 415.), "fangsong": (56., 955., 415.),
    "regular": (68., 955., 418.), "pen-writing": (52., 955., 418.),
}
DOT_BOXES = {
    "sans": (68., 222., 224., 366.), "serif": (68., 224., 220., 370.),
    "woodblock": (72., 212., 224., 368.), "fangsong": (68., 218., 226., 368.),
    "regular": (62., 234., 195., 374.), "pen-writing": (72., 218., 228., 366.),
}


def _fonts_dir() -> Path:
    local = ROOT / "cache/fonts"
    if all((local / fn).exists() for fn in FONT_FILES.values()):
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


def _signed_area(pts: list[float]) -> float:
    n = len(pts) // 2
    area = 0.0
    for i in range(n):
        j = (i + 1) % n
        area += pts[2 * i] * pts[2 * j + 1] - pts[2 * j] * pts[2 * i + 1]
    return 0.5 * area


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
    return [commands, [round(value, 9) for value in points]]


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


class _CurveMapper:
    """Hermite images of native edges with shared VF subdivision plans.

    Endpoint derivatives are the analytic Jacobian applied to the donor tangent.
    Interior error is checked at fifteen points per span against a 0.002-unit
    budget, leaving room below 0.01 units for nine-decimal serialization.
    """

    def __init__(self, counts):
        self.counts = counts
        self.cursor = 0

    def map(self, edges, mapping, jacobian):
        call = self.cursor
        self.cursor += 1
        commands, points = 'M', list(mapping(edges[0][0]))
        for index, edge in enumerate(edges):
            count = self.counts.get((call, index), 1)
            while True:
                spans = []
                error = 0.
                for i in range(count):
                    a, b = i/count, (i+1)/count
                    p, q = _point(edge, a), _point(edge, b)
                    u, v = mapping(p), mapping(q)
                    du = jacobian(p, _tangent(edge, a))
                    dv = jacobian(q, _tangent(edge, b))
                    first = tuple(u[k]+du[k]/(3*count) for k in range(2))
                    last = tuple(v[k]-dv[k]/(3*count) for k in range(2))
                    for j in range(1, 16):
                        t = j/16
                        error = max(error, math.dist(cubicPointAtT(u, first, last, v, t),
                                                    mapping(_point(edge, a+(b-a)*t))))
                    spans.append((first, last, v))
                if error <= .002:
                    break
                count *= 2
                if count > 1024:
                    raise ValueError('Native edge map failed to converge')
            self.counts[call, index] = count
            for span in spans:
                commands += 'C'
                points.extend(value for point in span for value in point)
        return [commands, [round(v, 9) for v in points]]


# Native 赱 foot and dot contours. Static feet remain closed throughout the map.
STATIC_ZOU = {'woodblock': (1, 0), 'fangsong': (0, 1), 'regular': (2, 1), 'pen-writing': (1, 2)}
VF_ZOU = {'sans': (6, 3, 4, 5), 'serif': (0, 1, 5, 6)}


def _smooth(t):
    t = min(1., max(0., t))
    return t*t*(3-2*t), 6*t*(1-t)


def _lower_map(scale, bend, terminal, right, dy=0., dx=0., yscale=None):
    """Uniform bend, then a C¹ horizontal expansion to the full native sweep."""
    yscale = scale if yscale is None else yscale
    def horizontal(x):
        if x <= bend:
            return scale*x+dx, scale
        span = terminal-bend
        t = (x-bend)/span
        extra = right-(scale*terminal+dx)
        s, ds = _smooth(t)
        return scale*x+dx+extra*s, scale+extra*ds/span
    def mapping(p):
        return horizontal(p[0])[0], yscale*p[1]+dy
    def jacobian(p, tangent):
        return horizontal(p[0])[1]*tangent[0], yscale*tangent[1]
    return mapping, jacobian


def _native_static(foot, style, mapper):
    edges = _segments(foot, 1)
    # The entry zone uses translation only, including its foundry brush head.
    # The lower zone contains the whole compact heel or rounded brush return.
    scale, bend, low, high, dy = {
        'woodblock': (.58, 350., 27., 295., -18.78),
        'fangsong': (.54, 420., 58., 260., 20.),
        'regular': (.72, 380., 172.77, 345., -23.),
        'pen-writing': (.58, 400., 75., 303., -2.),
    }[style]
    terminal = max(p[0] for e in edges for p in e)
    crown = max(p[1] for e in edges for p in e)
    entry_right = max(p[0] for e in edges if max(p[1] for p in e) >= high for p in e if p[1] >= high)
    left_limit, right, top = FOOT_LIMITS[style]
    left = min(p[0] for e in edges for p in e)
    dx = left_limit-scale*left
    tx = 465.+dx-entry_right
    ty = top-crown
    lower, lower_j = _lower_map(scale, bend, terminal, right, dy=dy, dx=dx,
                                yscale=scale if style == 'woodblock' else 1.)
    def mapping(p):
        s, _ = _smooth((p[1]-low)/(high-low))
        a, b = lower(p), (p[0]+tx, p[1]+ty)
        t = min(1., max(0., (p[1]-low)/(high-low)))
        bow = {'woodblock': 38., 'fangsong': 10., 'regular': 0., 'pen-writing': 10.}[style]
        return (a[0]+s*(b[0]-a[0])-bow*16*t*t*(1-t)**2, a[1]+s*(b[1]-a[1]))
    def jacobian(p, tangent):
        s, ds = _smooth((p[1]-low)/(high-low))
        a, b = lower(p), (p[0]+tx, p[1]+ty)
        da = lower_j(p, tangent)
        t = min(1., max(0., (p[1]-low)/(high-low)))
        bow = {'woodblock': 38., 'fangsong': 10., 'regular': 0., 'pen-writing': 10.}[style]
        d = tuple(da[i]+s*(tangent[i]-da[i])+ds*tangent[1]*(b[i]-a[i])/(high-low) for i in range(2))
        return d[0]-bow*32*t*(1-t)*(1-2*t)*tangent[1]/(high-low), d[1]
    arm = {'woodblock': range(7, 14), 'fangsong': range(14, 28),
           'regular': range(13), 'pen-writing': range(7, 17)}[style]
    arcs = []
    for i, edge in enumerate(edges):
        low = ({'woodblock': (27., 39.), 'fangsong': (71., 58.),
                'regular': (177.66, 172.77), 'pen-writing': (75., 87.)}[style]
               [0 if i <= {'woodblock': 10, 'fangsong': 20, 'regular': 6, 'pen-writing': 12}[style] else 1])
        if i in (arm.start, arm.stop-1):
            junction = edge[0] if i == arm.start else edge[-1]
            if math.dist(mapping(junction), lower(junction)) > .00001:
                raise ValueError(f'{style}: displaced native bend junction')
            for tangent in [(1., 0.), (0., 1.)]:
                if math.dist(jacobian(junction, tangent), lower_j(junction, tangent)) > .00001:
                    raise ValueError(f'{style}: discontinuous bend Jacobian')
        arcs.append(mapper.map([edge], mapping if i in arm else lower,
                               jacobian if i in arm else lower_j))
    command, points = arcs[0]
    for ops, pts in arcs[1:]:
        if math.dist(points[-2:], pts[:2]) > .01:
            raise ValueError(f'{style}: discontinuous edge mapping')
        command += ops[1:]
        points.extend(pts[2:])
    return [[command, points]]


def _native_vf(zou, style, mapper):
    heel_idx, sweep_idx, diag_idx, _ = VF_ZOU[style]
    heel, sweep, diagonal = (_segments(zou[i], 1) for i in [heel_idx, sweep_idx, diag_idx])
    lower, lower_j = _lower_map(.65, 350., 967.02 if style == 'sans' else 963.31,
                                955., dy=-22., dx=22.)
    # Excise an arc from the upper sweep by exact de Casteljau subdivision.
    # The cut parameter is shared by the two VF masters. The diagonal enters
    # on the native heel edge, retaining its tangent and compact lower bend.
    first = sweep[0]
    b = .90
    # Trim the unused heel cap at an exact native-edge intersection. The
    # compact lower bend stays intact; no cap projects beside the diagonal.
    outer = heel[3 if style == 'sans' else 9]
    height = 190.
    time = _height_time(outer, height)
    if time is None:
        raise ValueError('Heel trim must intersect its outer edge')
    junction = _point(outer, time)
    left, right = lower(junction), lower(_point(first, b))
    left_t = lower_j(junction, tuple(v*time for v in _tangent(outer, time)))
    trimmed = _clip_edges(heel, height, False)
    heel = []
    for edge in trimmed:
        if heel and math.dist(heel[-1][-1], edge[0]) > .00001:
            inner = edge[0]
            heel.append((heel[-1][-1], edge[0]))
        heel.append(edge)
    right_t = lower_j(_point(first, b), _tangent(first, b))
    cut = 250. if style == 'sans' else 280.
    upper = _clip_edges(diagonal, cut, True)
    gap = next(i for i in range(len(upper)) if math.dist(upper[i-1][-1], upper[i][0]) > .001)
    upper = upper[gap:]+upper[:gap]
    if upper[0][0][0] > upper[-1][-1][0]:
        upper = [tuple(reversed(e)) for e in reversed(upper)]
    crown = 434.85 if style == 'sans' else 433.97
    sx = .72
    tx = 412.-(791.84 if style == 'sans' else 786.71)*sx
    ty = 412.-crown*sx
    span = 90. if style == 'sans' else 65.
    corrections = []
    for src, dst, tangent, edge, time in [(upper[0][0], left, left_t, upper[0], 0),
                                         (upper[-1][-1], right, right_t, upper[-1], 1)]:
        native_t = _tangent(edge, time)
        # A fixed tangent ratio at both masters also preserves the tangent
        # direction throughout linear VF interpolation; the entry is unchanged.
        speed = .35 if dst == left else .60
        desired = tuple(v*speed/native_t[1] for v in tangent)
        delta = (dst[0]-(src[0]*sx+tx), dst[1]-(src[1]*sx+ty))
        derivative = (desired[0]-sx*native_t[0]/native_t[1], desired[1]-sx)
        corrections.append((delta, derivative))
    mapped = []
    for edge in upper:
        side = 0 if _tangent(edge, .5)[1] > 0 else 1
        delta, derivative = corrections[side]
        def correction(y, delta=delta, derivative=derivative):
            t = min(1., max(0., (y-cut)/span))
            v = tuple(delta[i]*(1-3*t*t+2*t**3)+derivative[i]*span*t*(1-t)**2 for i in range(2))
            d = tuple(delta[i]*(-6*t+6*t*t)/span+derivative[i]*(1-4*t+3*t*t) for i in range(2))
            return v, d
        def mapping(p):
            v, _ = correction(p[1])
            return p[0]*sx+tx+v[0], p[1]*sx+ty+v[1]
        def jacobian(p, tangent):
            _, d = correction(p[1])
            return tangent[0]*sx+d[0]*tangent[1], tangent[1]*(sx+d[1])
        mapped.append(mapper.map([edge], mapping, jacobian))
    buried = (junction[0]+12., junction[1]-50.)
    inside = (inner[0], inner[1]-50.)
    arcs = [mapper.map([(first[0], inside), (inside, buried), (buried, junction)], lower, lower_j), *mapped,
            mapper.map([_quadratic_span(first, b, 1), *sweep[1:]], lower, lower_j)]
    command, points = arcs[0]
    for ops, pts in arcs[1:]:
        if math.dist(points[-2:], pts[:2]) > .00001:
            raise ValueError('Discontinuous native graft')
        command += ops[1:]
        points.extend(pts[2:])
    return [mapper.map(heel, lower, lower_j), [command, points]]


def build() -> dict[str, dict[str, Any]]:
    out = {}
    for style, filename in FONT_FILES.items():
        with TTFont(_fonts_dir()/filename, lazy=True) as tt:
            weights = [400, 900] if style in VF_ZOU else [None]
            counts = {}
            # Discover subdivisions in both masters, then emit identical topology.
            for _ in range(2 if style in VF_ZOU else 1):
                feet, dots = [], []
                for weight in weights:
                    mapper = _CurveMapper(counts)
                    gs = tt.getGlyphSet(location={'wght': weight}) if weight else tt.getGlyphSet()
                    zou = _contours_to_compact(_draw_contours(gs, tt.getBestCmap(), '赱'), style, tt['head'].unitsPerEm)
                    if style in VF_ZOU:
                        foot = _native_vf(zou, style, mapper)
                        dot = [zou[VF_ZOU[style][3]]]
                    else:
                        foot = _native_static(zou[STATIC_ZOU[style][0]], style, mapper)
                        dot = [zou[STATIC_ZOU[style][1]]]
                    for item in foot:
                        if _signed_area(item[1]) > 0:
                            edges = _segments_cubic(item)
                            item[:] = _pack_segments([tuple(reversed(e)) for e in reversed(edges)])
                    feet.append(foot)
                    dots.append(dot)
            foot = _merge_vf_compact(*feet) if len(feet) == 2 else feet[0]
            dot = _merge_vf_compact(*dots) if len(dots) == 2 else dots[0]
            dot = _fit_compact(dot, _compact_bbox(dot), DOT_BOXES[style])
            out[style] = {'groups': [foot, dot], 'inkLengths': [_ink_length(foot), _ink_length(dot)], 'donors': ['赱']}
    return out


def _segments_cubic(item):
    points = item[1]
    start = tuple(points[:2])
    result = []
    for i in range(2, len(points), 6):
        edge = (start, *[tuple(points[j:j+2]) for j in range(i, i+6, 2)])
        result.append(edge)
        start = edge[-1]
    return result


def main() -> None:
    data = build()
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'Wrote {OUT.relative_to(ROOT)} ({OUT.stat().st_size} bytes)')


if __name__ == '__main__':
    main()
