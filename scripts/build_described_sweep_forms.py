"""Build ⿽𬼂丶 across all six faces from native strokes.

- Group 0 (𬼂): native diagonal 撇 from 分 + native horizontal 平捺 from 題 (or 是 in fangsong),
  with matching outer winding so overlapping ink welds cleanly under nonzero fill and VF
  weight-matching preserves stroke joins in sans and serif.
- Group 1 (丶): native radical-sized 辶 dot seated in the upper-left cavity.
"""

from __future__ import annotations

import json
import math
import subprocess
from pathlib import Path
from typing import Any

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
# Each 平捺 starts cleanly inside the lower-left stroke body of 撇 (zero left protrusion).
STROKE_BOXES: dict[str, dict[str, tuple[float, float, float, float]]] = {
    "sans": {
        "pie":   (42.0, -72.0, 365.0, 412.0),
        "sweep": (132.0, -70.0, 955.0, 98.0),
        "dot":   (68.0, 222.0, 222.0, 362.0),
    },
    "serif": {
        "pie":   (42.0, -74.0, 378.0, 412.0),
        "sweep": (164.0, -74.0, 955.0, 86.0),
        "dot":   (68.0, 225.0, 218.0, 368.0),
    },
    "woodblock": {
        "pie":   (48.0, -82.0, 368.0, 415.0),
        "sweep": (162.0, -82.0, 945.0, 82.0),
        "dot":   (72.0, 212.0, 222.0, 366.0),
    },
    "fangsong": {
        "pie":   (48.0, -86.0, 372.0, 415.0),
        "sweep": (176.0, -88.0, 955.0, 84.0),
        "dot":   (68.0, 220.0, 226.0, 368.0),
    },
    "regular": {
        "pie":   (62.0, -64.0, 378.0, 418.0),
        "sweep": (182.0, -68.0, 955.0, 118.0),
        "dot":   (78.0, 226.0, 226.0, 368.0),
    },
    "pen-writing": {
        "pie":   (45.0, -64.0, 368.0, 418.0),
        "sweep": (172.0, -64.0, 955.0, 92.0),
        "dot":   (72.0, 220.0, 228.0, 366.0),
    },
}

# Standalone diagonal 撇 contour index in 分 for each face.
FEN_PIE_INDEX: dict[str, int] = {
    "sans": 2,
    "serif": 3,
    "woodblock": 1,
    "fangsong": 1,
    "regular": 1,
    "pen-writing": 1,
}

# Native 辶 dot contour index in each face (already radical-sized ~150x150).
CHUO_DOT_INDEX: dict[str, int] = {
    "sans": 2,
    "serif": 2,
    "woodblock": 1,
    "fangsong": 1,
    "regular": 0,
    "pen-writing": 0,
}

# Native 平捺 extraction for non-VF faces: (char, contour_idx, segments_to_keep)
# Each segment is an inclusive (start_op, end_op) range of the contour; gaps bridge
# across the ~50-unit base of 卜's vertical stem with a straight lineTo.
SWEEP_SLICES: dict[str, tuple[str, int, list[tuple[int, int]]]] = {
    "woodblock": ("題", 5, [(0, 7), (22, 23)]),
    "fangsong": ("是", 0, [(9, 10), (33, 40)]),
    "regular": ("題", 0, [(103, 103), (0, 0), (51, 75)]),
    "pen-writing": ("題", 6, [(38, 39), (0, 4), (27, 28)]),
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
    """Extract ordered sub-ranges of a closed contour, bridging gaps with lineTo."""
    sub: list[tuple[str, tuple[Any, ...]]] = []
    started = False
    for r_idx, (start_i, end_i) in enumerate(ranges):
        for i in range(start_i, end_i + 1):
            op, args = contour[i]
            if op in ("closePath", "endPath"):
                continue
            if not started:
                sub.append(("moveTo", (_op_end((op, args)),)))
                started = True
            elif i == start_i and r_idx > 0:
                sub.append(("lineTo", (_op_end((op, args)),)))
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
    pie_src = [_draw_contours(gs, cmap, "分")[FEN_PIE_INDEX[style]]]
    dot_src = [_draw_contours(gs, cmap, "辶")[CHUO_DOT_INDEX[style]]]
    if style == "sans":
        sweep_src = [_draw_contours(gs, cmap, "題")[14]]
    elif style == "serif":
        sweep_src = [_draw_contours(gs, cmap, "題")[7]]
    else:
        ch, cidx, ranges = SWEEP_SLICES[style]
        sweep_src = [_slice_contour(_draw_contours(gs, cmap, ch)[cidx], ranges)]
    return pie_src, sweep_src, dot_src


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

            pie_src_l, sweep_src_l, dot_src_l = _extract_raw_strokes(style, gs_l, cmap)
            pie_l = _contours_to_compact(pie_src_l, style, upm)
            sweep_l = _contours_to_compact(sweep_src_l, style, upm)
            dot_l = _contours_to_compact(dot_src_l, style, upm)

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

            foot = [*pie, *sweep]
            out[style] = {
                "groups": [foot, dot],
                "inkLengths": [_ink_length(foot), _ink_length(dot)],
            }
    return out


def main() -> None:
    data = build()
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {OUT.relative_to(ROOT)} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
