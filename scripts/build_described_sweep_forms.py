"""Build the 2-part grouped `⿽𬼂丶` lower-left sweep foot across all six faces from native strokes.

- Group 0 (`𬼂`): native diagonal `撇` + native horizontal sweeping `捺` as separate foundry-native
  contours with matching outer winding (so overlapping ink welds cleanly under nonzero fill and
  weight-matching preserves stroke joins):
  - Sans / Serif: `走` lower-left `撇` + `辶` sweep (with both `wght=400` and `wght=900` VF masters).
  - Woodblock / Fangsong / Regular / Pen-writing: native `丿` + hook-trimmed `辶` horizontal sweep.
- Group 1 (`丶`): native `丶` dot (with VF masters for Sans / Serif), seated in the upper-left cavity.
"""

from __future__ import annotations

import json
import math
import re
import subprocess
from itertools import pairwise
from pathlib import Path
from typing import Any

from fontTools.misc.bezierTools import (
    quadraticPointAtT,
    segmentSegmentIntersections,
    solveQuadratic,
)
from fontTools.pens.basePen import BasePen
from fontTools.pens.recordingPen import DecomposingRecordingPen, RecordingPen
from fontTools.pens.reverseContourPen import ReverseContourPen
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
# Initial native-stroke placement; _join_connector aligns the exposed curves and buries
# the diagonal's cut end inside the sweep without changing the full form's ink extent.
STROKE_BOXES: dict[str, dict[str, tuple[float, float, float, float]]] = {
    "sans": {
        "pie":   (150.0, 22.0, 355.0, 412.0),
        "sweep": (45.0, -70.0, 955.0, 118.0),
        "dot":   (78.0, 222.0, 232.0, 360.0),
    },
    "serif": {
        "pie":   (135.0, 25.0, 365.0, 412.0),
        "sweep": (42.0, -74.0, 955.0, 118.0),
        "dot":   (68.0, 225.0, 218.0, 368.0),
    },
    "woodblock": {
        "pie":   (145.0, -10.0, 360.0, 415.0),
        "sweep": (52.0, -82.0, 945.0, 74.0),
        "dot":   (78.0, 215.0, 228.0, 382.0),
    },
    "fangsong": {
        "pie":   (135.0, 18.0, 360.0, 415.0),
        "sweep": (54.0, -88.0, 955.0, 88.0),
        "dot":   (78.0, 220.0, 238.0, 368.0),
    },
    "regular": {
        "pie":   (150.0, 48.0, 370.0, 418.0),
        "sweep": (82.0, -65.0, 955.0, 138.0),
        "dot":   (85.0, 230.0, 232.0, 370.0),
    },
    "pen-writing": {
        "pie":   (145.0, 42.0, 360.0, 418.0),
        "sweep": (45.0, -62.0, 955.0, 86.0),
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

# Cyclic subcontour (contour_idx, start_idx, end_idx) of 辶's full horizontal sweep including its lower-left bend.
CHUO_SWEEP_SLICE: dict[str, tuple[int, int, int]] = {
    "woodblock": (0, 12, 3),
    "fangsong": (0, 43, 11),
    "regular": (1, 27, 49),
    "pen-writing": (2, 27, 6),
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


def _cyclic_subcontour(
    contour: list[tuple[str, tuple[Any, ...]]],
    start_idx: int,
    end_idx: int,
) -> list[tuple[str, tuple[Any, ...]]]:
    n = len(contour)
    first_pt = contour[start_idx][1][-1]
    sub: list[tuple[str, tuple[Any, ...]]] = [("moveTo", (first_pt,))]
    i = start_idx
    while i != end_idx:
        i = (i + 1) % n
        op, args = contour[i]
        if op in ("moveTo", "closePath", "endPath"):
            continue
        sub.append((op, args))
    sub.append(("closePath", ()))
    return sub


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
        x0, y0 = pts[2 * i], pts[2 * i + 1]
        x1, y1 = pts[2 * ((i + 1) % n)], pts[2 * ((i + 1) % n) + 1]
        area += x0 * y1 - x1 * y0
    return area / 2.0


def _reverse_contours(
    contours: list[list[tuple[str, tuple[Any, ...]]]],
) -> list[list[tuple[str, tuple[Any, ...]]]]:
    rec = RecordingPen()
    rpen = ReverseContourPen(rec)
    for contour in contours:
        for op, args in contour:
            getattr(rpen, op)(*args)
    return _split_contours(rec.value)


def _compact_bbox(group: list[list[Any]]) -> tuple[float, float, float, float]:
    xs = [pts[i] for _, pts in group for i in range(0, len(pts), 2)]
    ys = [pts[i + 1] for _, pts in group for i in range(0, len(pts), 2)]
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


def _join_time(curve: tuple, pie: list[tuple], start: float, end: float, right: bool) -> float:
    """Find the selected side's native edge intersection, then refine its precision."""
    extended = _quadratic_span(curve, start, end)
    hits = [(hit, edge) for edge in pie if len(edge) == 3
            for hit in segmentSegmentIntersections(extended, edge)]
    if not hits:
        raise ValueError("Native connector curves do not intersect")
    hit, edge = (max if right else min)(hits, key=lambda pair: pair[0].pt[0])
    t, u = start + (end - start) * hit.t1, hit.t2
    for _ in range(12):
        p, q = quadraticPointAtT(*curve, t), quadraticPointAtT(*edge, u)
        dx, dy = p[0] - q[0], p[1] - q[1]
        if max(abs(dx), abs(dy)) < 1e-9:
            break
        a, b = _derivative(curve, t), _derivative(edge, u)
        det = a[1] * b[0] - a[0] * b[1]
        if abs(det) < 1e-12:
            raise ValueError("Degenerate native connector intersection")
        t += (dx * b[1] - dy * b[0]) / det
        u += (a[1] * dx - a[0] * dy) / det
    error = math.dist(quadraticPointAtT(*curve, t), quadraticPointAtT(*edge, u))
    if not (start <= t <= end and 0 <= u <= 1) or error > 1e-6:
        raise ValueError("Native connector intersection did not converge")
    return t


def _trim_tip(segments: list[tuple], height: float) -> list[tuple]:
    """Clip only the hidden diagonal tip, splitting its native curves exactly."""
    kept = []
    for curve in segments:
        if len(curve) == 3:
            y0, y1, y2 = (p[1] for p in curve)
            roots = solveQuadratic(y0 - 2 * y1 + y2, 2 * (y1 - y0), y0 - height)
            times = [0, *sorted(t for t in roots if 0 < t < 1), 1]
            pieces = [_quadratic_span(curve, a, b) for a, b in pairwise(times)]
            pieces = [piece for piece in pieces if quadraticPointAtT(*piece, .5)[1] >= height]
        else:
            a, b = curve
            if max(a[1], b[1]) < height:
                continue
            if min(a[1], b[1]) < height:
                t = (height - a[1]) / (b[1] - a[1])
                cross = (a[0] + t * (b[0] - a[0]), height)
                a, b = (cross, b) if a[1] < height else (a, cross)
            pieces = [(a, b)]
        for piece in pieces:
            if kept and kept[-1][-1] != piece[0]:
                kept.append((kept[-1][-1], piece[0]))
            kept.append(piece)
    if kept[-1][-1] != kept[0][0]:
        kept.append((kept[-1][-1], kept[0][0]))
    return kept


def _pack_segments(segments: list[tuple]) -> list[Any]:
    commands = "M"
    points = list(segments[0][0])
    for curve in segments:
        commands += "L" if len(curve) == 2 else "Q2"
        points.extend(value for point in curve[1:] for value in point)
    return [commands, [round(value, 6) for value in points]]


def _join_connector(style: str, pie: list[list[Any]], sweep: list[list[Any]]) -> tuple[list, list]:
    # The woodblock's narrow 丿 meets the native bend farther left. Shearing about
    # its fixed crown retains the foundry stroke's horizontal weight.
    if style == "woodblock":
        for points in pie[0][1:]:
            for i in range(0, len(points), 2):
                points[i] -= 25 * (415 - points[i + 1]) / 425
    tip_heights = {"sans": 100, "woodblock": 70, "fangsong": 55, "regular": 115, "pen-writing": 65}
    pies, sweeps = [], []
    for master in range(1, len(pie[0])):
        diagonal = _segments(pie[0], master)
        if style in ("sans", "serif", "woodblock"):
            # The closing chord of the sliced 辶 cap caused the exposed shoulder.
            # Replace it with a chord inside 丿, between exact edge intersections.
            foot = _segments(sweep[0], master)[:-1]
            first = _join_time(foot[0], diagonal, -2, 1, style != "woodblock")
            if style == "serif":
                # The outer edge meets the preceding quadratic, before the right
                # edge's crossing of the last quadratic. Stop at the outer one.
                last = _join_time(foot[-2], diagonal, 0, 1, False)
                foot = foot[:-1]
            else:
                last = _join_time(foot[-1], diagonal, 0, 3, style == "woodblock")
            foot[0] = _quadratic_span(foot[0], first, 1)
            foot[-1] = _quadratic_span(foot[-1], 0, last)
            foot.append((foot[-1][-1], foot[0][0]))
            sweeps.append([_pack_segments(foot)])
        else:
            sweeps.append([[sweep[0][0], sweep[0][master]]])
        pies.append([[pie[0][0], pie[0][master]]] if style == "serif"
                    else [_pack_segments(_trim_tip(diagonal, tip_heights[style]))])
    if len(pies) == 2:
        return _merge_vf_compact(*pies), _merge_vf_compact(*sweeps)
    return pies[0], sweeps[0]


def _draw_contours(gs: Any, cmap: dict[int, str], ch: str) -> list[list[tuple[str, tuple[Any, ...]]]]:
    rp = RecordingPen()
    gs[cmap[ord(ch)]].draw(rp)
    return _split_contours(rp.value)


def _extract_raw_strokes(
    style: str,
    gs: Any,
    cmap: dict[int, str],
) -> tuple[list[list[tuple[str, tuple[Any, ...]]]], list[list[tuple[str, tuple[Any, ...]]]], list[list[tuple[str, tuple[Any, ...]]]]]:
    chuo = _draw_contours(gs, cmap, "辶")
    dot_src = [chuo[CHUO_DOT_INDEX[style]]]
    if style == "sans":
        pie_src = [_draw_contours(gs, cmap, "走")[6]]
        sweep_src = [chuo[1]]
    elif style == "serif":
        pie_src = [_draw_contours(gs, cmap, "走")[4]]
        sweep_src = [chuo[0]]
    else:
        pie_src = _draw_contours(gs, cmap, "丿")
        cidx, s_idx, e_idx = CHUO_SWEEP_SLICE[style]
        sweep_src = [_cyclic_subcontour(chuo[cidx], s_idx, e_idx)]
    return pie_src, sweep_src, dot_src


def _ink_length(group: list[list[Any]]) -> float:
    """Native control-polygon length, matching JS partInk before connector cuts."""
    total = 0.0
    for _, points, *_ in group:
        pairs = list(zip(points[::2], points[1::2]))
        total += sum(math.dist(a, b) for a, b in zip(pairs, pairs[1:] + pairs[:1]))
    return total


def build() -> dict[str, dict[str, Any]]:
    fonts_dir = _fonts_dir()
    out: dict[str, dict[str, Any]] = {}
    for style, filename in FONT_FILES.items():
        tt = TTFont(fonts_dir / filename)
        upm = float(tt["head"].unitsPerEm)
        cmap = tt.getBestCmap()
        is_vf = "fvar" in tt
        gs_l = tt.getGlyphSet(location={"wght": 400}) if is_vf else tt.getGlyphSet()

        pie_src_l, sweep_src_l, dot_src_l = _extract_raw_strokes(style, gs_l, cmap)
        pie_l = _contours_to_compact(pie_src_l, style, upm)
        sweep_l = _contours_to_compact(sweep_src_l, style, upm)
        dot_l = _contours_to_compact(dot_src_l, style, upm)

        # Match pie's winding direction to sweep's so their overlap welds cleanly under nonzero fill.
        flip_pie = (_signed_area(pie_l[0][1]) > 0) != (_signed_area(sweep_l[0][1]) > 0)
        if flip_pie:
            pie_src_l = _reverse_contours(pie_src_l)
            pie_l = _contours_to_compact(pie_src_l, style, upm)

        pie_src_box = _compact_bbox(pie_l)
        sweep_src_box = _compact_bbox(sweep_l)
        dot_src_box = _compact_bbox(dot_l)
        boxes = STROKE_BOXES[style]

        if is_vf:
            gs_h = tt.getGlyphSet(location={"wght": 900})
            pie_src_h, sweep_src_h, dot_src_h = _extract_raw_strokes(style, gs_h, cmap)
            if flip_pie:
                pie_src_h = _reverse_contours(pie_src_h)
            pie_h = _contours_to_compact(pie_src_h, style, upm)
            sweep_h = _contours_to_compact(sweep_src_h, style, upm)
            dot_h = _contours_to_compact(dot_src_h, style, upm)

            pie = _fit_compact(_merge_vf_compact(pie_l, pie_h), pie_src_box, boxes["pie"])
            sweep = _fit_compact(_merge_vf_compact(sweep_l, sweep_h), sweep_src_box, boxes["sweep"])
            dot = _fit_compact(_merge_vf_compact(dot_l, dot_h), dot_src_box, boxes["dot"])
        else:
            pie = _fit_compact(pie_l, pie_src_box, boxes["pie"])
            sweep = _fit_compact(sweep_l, sweep_src_box, boxes["sweep"])
            dot = _fit_compact(dot_l, dot_src_box, boxes["dot"])

        # Hidden contour cuts must not change the density used to weight 日 and 頁.
        ink_lengths = [_ink_length([*pie, *sweep]), _ink_length(dot)]
        pie, sweep = _join_connector(style, pie, sweep)
        out[style] = {"groups": [[*pie, *sweep], dot], "inkLengths": ink_lengths}
    return out


def main() -> None:
    data = build()
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {OUT.relative_to(ROOT)} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
