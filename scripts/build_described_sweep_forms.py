"""Build ⿽𬼂丶 from native 赱/分 diagonals, 赱 dots, and 赱/題 sweeps.

The printed faces have compact heels; calligraphic diagonals end at the low turn.
Only the donor's rightward sweep remains, with its cap buried inside the diagonal.
Separate, equally wound contours weld under nonzero fill at both VF masters.
"""

from __future__ import annotations

import json
import math
import subprocess
from pathlib import Path
from typing import Any

from fontTools.misc.bezierTools import splitQuadraticAtT
from fontTools.pens.basePen import decomposeQuadraticSegment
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

# Target control bounds in 1000-upm coordinates (x0, y0, x1, y1).
# The sweep joins near the terminal, above a short heel in the printed faces.
# Calligraphic terminals sit above the baseline, at the sweep's left bend.
STROKE_BOXES: dict[str, dict[str, tuple[float, float, float, float]]] = {
    "sans": {
        "base": (138.0, -72.0, 955.0, 40.0),
        "diag": (42.0, -72.0, 430.0, 350.0),
        "dot": (68.0, 222.0, 224.0, 366.0),
    },
    "serif": {
        "base": (150.0, -74.0, 955.0, 40.0),
        "diag": (42.0, -74.0, 430.0, 350.0),
        "dot": (68.0, 224.0, 220.0, 370.0),
    },
    "woodblock": {
        "base": (134.0, -82.0, 945.0, 40.0),
        "diag": (48.0, -82.0, 430.0, 350.0),
        "dot": (72.0, 212.0, 224.0, 368.0),
    },
    "fangsong": {
        "base": (65.0, -88.0, 955.0, 55.0),
        "diag": (48.0, 10.0, 388.0, 380.0),
        "dot": (68.0, 218.0, 226.0, 368.0),
    },
    "regular": {
        "base": (90.0, -68.0, 955.0, 65.0),
        "diag": (62.0, 35.0, 408.0, 380.0),
        "dot": (78.0, 224.0, 224.0, 368.0),
    },
    "pen-writing": {
        "base": (78.0, -64.0, 955.0, 60.0),
        "diag": (45.0, 10.0, 390.0, 380.0),
        "dot": (72.0, 218.0, 228.0, 366.0),
    },
}

# Preserve the enclosure's seat as the diagonal head moves down toward the dot.
# Re-fitting the shorter ink bounds to the whole seat would steepen the diagonal.
FRAME_TOP = {"sans": 412, "serif": 412, "woodblock": 415,
             "fangsong": 415, "regular": 418, "pen-writing": 418}

# (sweep donor, sweep contour, 赱 dot contour, surviving sweep operation ranges).
# Cuts join existing foundry vertices and remain inside the diagonal.
SWEEP_SPECS = {
    "sans": ("赱", 3, 5, None),
    "serif": ("赱", 1, 6, None),
    "woodblock": ("赱", 1, 0, [(13, 15), (0, 4)]),
    "fangsong": ("赱", 0, 1, [(27, 40)]),
    "regular": ("題", 0, 1, [(51, 73)]),
    "pen-writing": ("赱", 1, 2, [(19, 20), (0, 4)]),
}
DIAGONAL_SPECS = {
    "sans": ("赱", 4, None),
    "serif": ("赱", 5, None),
    "woodblock": ("赱", 1, [(4, 8)]),
    "fangsong": ("分", 1, None),
    "regular": ("分", 1, None),
    "pen-writing": ("分", 1, None),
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


def _op_end(item: tuple[str, tuple[Any, ...]]) -> tuple[float, float]:
    return item[1][-1]


def _slice_contour(
    contour: list[tuple[str, tuple[Any, ...]]],
    ranges: list[tuple[int, int]],
) -> list[tuple[str, tuple[Any, ...]]]:
    """Extract native sub-ranges; the closing line must be buried in another stroke."""
    sub: list[tuple[str, tuple[Any, ...]]] = []
    started = False
    for start_i, end_i in ranges:
        for i in range(start_i, end_i + 1):
            op, args = contour[i]
            if op in ("closePath", "endPath"):
                continue
            if not started:
                sub.append(("moveTo", (_op_end((op, args)),)))
                started = True
            elif op == "moveTo":
                sub.append(("lineTo", args))
            else:
                sub.append((op, args))
    sub.append(("closePath", ()))
    return sub


def _reverse_contours(
    contours: list[list[tuple[str, tuple[Any, ...]]]],
) -> list[list[tuple[str, tuple[Any, ...]]]]:
    rec = RecordingPen()
    rpen = ReverseContourPen(rec)
    for contour in contours:
        for op, args in contour:
            getattr(rpen, op)(*args)
    return _split_contours(rec.value)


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


def _draw_contours(gs: Any, cmap: dict[int, str], ch: str) -> list[list[tuple[str, tuple[Any, ...]]]]:
    rp = RecordingPen()
    gs[cmap[ord(ch)]].draw(rp)
    return _split_contours(rp.value)


def _extract_raw_strokes(
    style: str,
    gs: Any,
    cmap: dict[int, str],
) -> tuple[
    list[list[tuple[str, tuple[Any, ...]]]],
    list[list[tuple[str, tuple[Any, ...]]]],
    list[list[tuple[str, tuple[Any, ...]]]],
]:
    zou = _draw_contours(gs, cmap, "赱")
    donor, sweep_idx, dot_idx, ranges = SWEEP_SPECS[style]
    sweep = (zou if donor == "赱" else _draw_contours(gs, cmap, donor))[sweep_idx]
    if ranges is not None:
        sweep = _slice_contour(sweep, ranges)
    if style == "regular":
        # 題 carries TW-Kai's broad 平捺. Its vertical 是 stem and left heel are
        # outside this range; the final line is split within its native segment.
        previous = sweep[-3][1][-1]
        end = sweep[-2][1][-1]
        sweep[-2] = ("lineTo", (tuple(a + (b - a) * 0.75 for a, b in zip(previous, end)),))
    if style in ("sans", "serif"):
        # Retain the low, full-weight part of the native sweep. Splitting both
        # edges removes the high shoulder without flattening the terminal.
        # Corresponding t values preserve the VF masters' contour topology.
        upper = decomposeQuadraticSegment(sweep[1][1])
        _, tail = splitQuadraticAtT(sweep[0][1][0], *upper[0], 0.5)
        lower = decomposeQuadraticSegment(sweep[6][1])
        head, _ = splitQuadraticAtT(lower[-2][-1], *lower[-1], 0.55 if style == "serif" else 0.2)
        sweep = [
            ("moveTo", (tail[0],)),
            ("qCurveTo", tail[1:]),
            *(("qCurveTo", segment) for segment in upper[1:]),
            *sweep[2:6],
            *(("qCurveTo", segment) for segment in lower[:-1]),
            ("qCurveTo", head[1:]),
            ("closePath", ()),
        ]
    if style == "pen-writing":
        # Move the lower closing vertex along the native quadratic, so the cap
        # follows the diagonal's slant and lies entirely inside its ink.
        start = sweep[0][1][0]
        controls = sweep[1][1]
        end = tuple((a + b) / 2 for a, b in zip(controls[0], controls[1]))
        _, tail = splitQuadraticAtT(start, controls[0], end, 0.2)
        sweep = [
            ("moveTo", (tail[0],)),
            ("qCurveTo", tail[1:]),
            ("qCurveTo", controls[1:]),
            *sweep[2:],
        ]
    diag_donor, diag_idx, diag_ranges = DIAGONAL_SPECS[style]
    diagonal = (zou if diag_donor == "赱" else _draw_contours(gs, cmap, diag_donor))[diag_idx]
    if diag_ranges is not None:
        diagonal = _slice_contour(diagonal, diag_ranges)
    if style in ("sans", "woodblock"):
        # Narrow across the diagonal, retaining the native entry and terminal.
        # The shear follows the stroke; the same affine transform serves both masters.
        transform = (0.76, 0, 0.17, 1, 0, 0)
        if style == "woodblock":
            # Rotate the entire native 赱 arm before fitting. Its entry remains
            # broad instead of stretching its original corner into a needle.
            angle = math.radians(10)
            c, s = math.cos(angle), math.sin(angle)
            transform = (c, s, -s, c, 0, 0)
        rec = RecordingPen()
        pen = TransformPen(rec, transform)
        for op, args in diagonal:
            getattr(pen, op)(*args)
        diagonal = rec.value
    return [sweep], [diagonal], [zou[dot_idx]]


def _ink_length(group: list[list[Any]]) -> float:
    """Control-polygon length for the fitted form, matching JS partInk."""
    total = 0.0
    for _, points, *_ in group:
        pairs = list(zip(points[::2], points[1::2]))
        total += sum(math.dist(a, b) for a, b in zip(pairs, pairs[1:] + pairs[:1]))
    return total


def build() -> dict[str, dict[str, Any]]:
    fonts_dir = _fonts_dir()
    out: dict[str, dict[str, Any]] = {}
    for style, filename in FONT_FILES.items():
        with TTFont(fonts_dir / filename, lazy=True) as tt:
            upm = float(tt["head"].unitsPerEm)
            cmap = tt.getBestCmap()
            is_vf = "fvar" in tt
            gs_l = tt.getGlyphSet(location={"wght": 400}) if is_vf else tt.getGlyphSet()

            base_src_l, diag_src_l, dot_src_l = _extract_raw_strokes(style, gs_l, cmap)
            base_l = _contours_to_compact(base_src_l, style, upm)
            diag_l = _contours_to_compact(diag_src_l, style, upm)
            dot_l = _contours_to_compact(dot_src_l, style, upm)

            # Match every foot contour's winding to base[0] so overlapping ink welds cleanly.
            target_sign = _signed_area(base_l[0][1]) > 0
            flip_base = [(_signed_area(c[1]) > 0) != target_sign for c in base_l]
            flip_diag = (_signed_area(diag_l[0][1]) > 0) != target_sign
            if any(flip_base):
                base_src_l = [
                    _reverse_contours([c])[0] if f else c for c, f in zip(base_src_l, flip_base)
                ]
                base_l = _contours_to_compact(base_src_l, style, upm)
            if flip_diag:
                diag_src_l = _reverse_contours(diag_src_l)
                diag_l = _contours_to_compact(diag_src_l, style, upm)

            base_src_box = _compact_bbox(base_l)
            diag_src_box = _compact_bbox(diag_l)
            dot_src_box = _compact_bbox(dot_l)
            boxes = STROKE_BOXES[style]

            if is_vf:
                gs_h = tt.getGlyphSet(location={"wght": 900})
                base_src_h, diag_src_h, dot_src_h = _extract_raw_strokes(style, gs_h, cmap)
                if any(flip_base):
                    base_src_h = [
                        _reverse_contours([c])[0] if f else c for c, f in zip(base_src_h, flip_base)
                    ]
                if flip_diag:
                    diag_src_h = _reverse_contours(diag_src_h)
                base_h = _contours_to_compact(base_src_h, style, upm)
                diag_h = _contours_to_compact(diag_src_h, style, upm)
                dot_h = _contours_to_compact(dot_src_h, style, upm)

                base = _fit_compact(_merge_vf_compact(base_l, base_h), base_src_box, boxes["base"])
                diag = _fit_compact(_merge_vf_compact(diag_l, diag_h), diag_src_box, boxes["diag"])
                dot = _fit_compact(_merge_vf_compact(dot_l, dot_h), dot_src_box, boxes["dot"])
            else:
                base = _fit_compact(base_l, base_src_box, boxes["base"])
                diag = _fit_compact(diag_l, diag_src_box, boxes["diag"])
                dot = _fit_compact(dot_l, dot_src_box, boxes["dot"])

            foot = [*base, *diag]
            out[style] = {
                "donors": list(dict.fromkeys([DIAGONAL_SPECS[style][0], "赱", SWEEP_SPECS[style][0]])),
                "groups": [foot, dot],
                "inkLengths": [_ink_length(foot), _ink_length(dot)],
                "frame": [boxes["diag"][0], boxes["base"][1], boxes["base"][2], FRAME_TOP[style]],
            }
    return out


def main() -> None:
    data = build()
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {OUT.relative_to(ROOT)} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
