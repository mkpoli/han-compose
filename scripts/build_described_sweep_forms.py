"""Build the 2-part grouped `⿽𬼂丶` lower-left sweep foot across all six faces from native strokes.

- Group 0 (`𬼂`): native diagonal `撇` + native horizontal sweeping `捺` as separate foundry-native
  contours with matching outer winding (so overlapping ink welds cleanly under nonzero fill and
  weight-matching preserves stroke joins):
  - Sans / Serif: `走` lower-left `撇` + `之` flat `捺` (with both `wght=400` and `wght=900` VF masters).
  - Woodblock / Fangsong / Regular / Pen-writing: native `丿` + hook-trimmed `辶` horizontal sweep.
- Group 1 (`丶`): native `丶` dot (with VF masters for Sans / Serif), seated in the upper-left cavity.
"""

from __future__ import annotations

import json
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
# Keep horizontal/vertical scale ratios close to 1:1 (and use 辶's native-sized dot) so pie,
# sweep, and dot match the optical stroke weight of 日 and 頁 across all six faces.
STROKE_BOXES: dict[str, dict[str, tuple[float, float, float, float]]] = {
    "sans": {
        "pie":   (95.0, -75.0, 340.0, 405.0),
        "sweep": (175.0, -68.0, 955.0, 130.0),
        "dot":   (78.0, 215.0, 240.0, 355.0),
    },
    "serif": {
        "pie":   (65.0, -75.0, 360.0, 405.0),
        "sweep": (175.0, -68.0, 955.0, 125.0),
        "dot":   (62.0, 225.0, 210.0, 368.0),
    },
    "woodblock": {
        "pie":   (85.0, -78.0, 345.0, 410.0),
        "sweep": (250.0, -72.0, 950.0, 82.0),
        "dot":   (82.0, 210.0, 232.0, 385.0),
    },
    "fangsong": {
        "pie":   (95.0, -72.0, 350.0, 410.0),
        "sweep": (255.0, -72.0, 955.0, 96.0),
        "dot":   (80.0, 218.0, 245.0, 365.0),
    },
    "regular": {
        "pie":   (105.0, -58.0, 360.0, 415.0),
        "sweep": (268.0, -65.0, 955.0, 128.0),
        "dot":   (88.0, 228.0, 238.0, 368.0),
    },
    "pen-writing": {
        "pie":   (90.0, -68.0, 350.0, 415.0),
        "sweep": (255.0, -65.0, 955.0, 102.0),
        "dot":   (82.0, 218.0, 242.0, 365.0),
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

# Cyclic subcontour (contour_idx, start_idx, end_idx) of 辶's hook-trimmed horizontal sweep.
CHUO_SWEEP_SLICE: dict[str, tuple[int, int, int]] = {
    "woodblock": (0, 15, 3),
    "fangsong": (0, 43, 1),
    "regular": (1, 27, 41),
    "pen-writing": (2, 32, 6),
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


def _draw_contours(gs: Any, cmap: dict[int, str], ch: str) -> list[list[tuple[str, tuple[Any, ...]]]]:
    rp = RecordingPen()
    gs[cmap[ord(ch)]].draw(rp)
    return _split_contours(rp.value)


def _extract_raw_strokes(
    style: str,
    gs: Any,
    cmap: dict[int, str],
) -> tuple[list[list[tuple[str, tuple[Any, ...]]]], list[list[tuple[str, tuple[Any, ...]]]], list[list[tuple[str, tuple[Any, ...]]]]]:
    dot_src = [_draw_contours(gs, cmap, "辶")[CHUO_DOT_INDEX[style]]]
    if style == "sans":
        pie_src = [_draw_contours(gs, cmap, "走")[6]]
        sweep_src = [_draw_contours(gs, cmap, "之")[3]]
    elif style == "serif":
        pie_src = [_draw_contours(gs, cmap, "走")[4]]
        sweep_src = [_draw_contours(gs, cmap, "之")[4]]
    else:
        pie_src = _draw_contours(gs, cmap, "丿")
        cidx, s_idx, e_idx = CHUO_SWEEP_SLICE[style]
        sweep_src = [_cyclic_subcontour(_draw_contours(gs, cmap, "辶")[cidx], s_idx, e_idx)]
    return pie_src, sweep_src, dot_src


def build() -> dict[str, list[list[list[Any]]]]:
    fonts_dir = _fonts_dir()
    out: dict[str, list[list[list[Any]]]] = {}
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

        out[style] = [[*pie, *sweep], dot]
    return out


def main() -> None:
    data = build()
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {OUT} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
