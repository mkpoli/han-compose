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

# Target boxes in 1000-upm coordinates for each part of 赱's ⿽𬼂丶 (x0, y0, x1, y1).
STROKE_BOXES: dict[str, dict[str, tuple[float, float, float, float]]] = {
    "sans": {
        "base": (42.0, -72.0, 955.0, 140.0),
        "diag": (212.0, 26.0, 408.0, 412.0),
        "dot":  (68.0, 222.0, 224.0, 366.0),
    },
    "serif": {
        "base": (42.0, -74.0, 955.0, 138.0),
        "diag": (208.0, 24.0, 412.0, 412.0),
        "dot":  (68.0, 224.0, 220.0, 370.0),
    },
    "woodblock": {
        "base": (48.0, -82.0, 945.0, 126.0),
        "diag": (240.0, 62.0, 410.0, 415.0),
        "dot":  (72.0, 212.0, 224.0, 368.0),
    },
    "fangsong": {
        "base": (56.0, -88.0, 955.0, 98.0),
        "diag": (146.0, 48.0, 398.0, 415.0),
        "dot":  (68.0, 218.0, 226.0, 368.0),
    },
    "regular": {
        "base": (68.0, -68.0, 955.0, 128.0),
        "diag": (136.0, 94.0, 402.0, 418.0),
        "dot":  (78.0, 224.0, 224.0, 368.0),
    },
    "pen-writing": {
        "base": (52.0, -64.0, 955.0, 98.0),
        "diag": (142.0, 52.0, 396.0, 418.0),
        "dot":  (72.0, 218.0, 228.0, 366.0),
    },
}

# For calligraphic faces, shorten only the left tail (x < x_bend in 1000-upm 赱 coords)
# so the rounded 〜 brush turn sits neatly beneath the diagonal.
LEFT_TAIL_COMPRESS: dict[str, tuple[float, float]] = {
    "fangsong": (385.0, 0.38),
    "regular": (305.0, 0.42),
    "pen-writing": (345.0, 0.36),
}

# Separate contour indices in VF 赱: (base_indices [heel, sweep], diag_idx, dot_idx)
VF_ZOU: dict[str, tuple[list[int], int, int]] = {
    "sans": ([6, 3], 4, 5),
    "serif": ([0, 1], 5, 6),
}

# Contour specs in static 赱: (foot_contour_idx, dot_contour_idx, base_op_ranges, diag_op_ranges)
STATIC_ZOU: dict[str, tuple[int, int, list[tuple[int, int]], list[tuple[int, int]]]] = {
    "woodblock":   (1, 0, [(8, 15), (0, 4)], [(4, 8)]),
    "fangsong":    (0, 1, [(26, 40), (0, 13)], [(13, 26)]),
    "regular":     (2, 1, [(13, 33)], [(0, 13)]),
    "pen-writing": (1, 2, [(10, 20), (0, 4)], [(4, 10)]),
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


def _compress_left_tail(group: list[list[Any]], x_bend: float, left_scale: float) -> list[list[Any]]:
    out: list[list[Any]] = []
    for item in group:
        ops = item[0]
        mapped = []
        for pts in item[1:]:
            new_pts = []
            for i in range(0, len(pts), 2):
                x, y = pts[i], pts[i + 1]
                if x < x_bend:
                    x = x_bend - (x_bend - x) * left_scale
                new_pts.extend([round(x, 2), round(y, 2)])
            mapped.append(new_pts)
        out.append([ops, *mapped])
    return out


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
    if style in VF_ZOU:
        base_idxs, diag_idx, dot_idx = VF_ZOU[style]
        return [zou[i] for i in base_idxs], [zou[diag_idx]], [zou[dot_idx]]
    foot_idx, dot_idx, base_ranges, diag_ranges = STATIC_ZOU[style]
    foot = zou[foot_idx]
    return [_slice_contour(foot, base_ranges)], [_slice_contour(foot, diag_ranges)], [zou[dot_idx]]


def _ink_length(group: list[list[Any]]) -> float:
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

            target_sign = _signed_area(base_l[0][1]) > 0
            flip_base = [(_signed_area(c[1]) > 0) != target_sign for c in base_l]
            flip_diag = (_signed_area(diag_l[0][1]) > 0) != target_sign
            if any(flip_base):
                base_src_l = [_reverse_contours([c])[0] if f else c for c, f in zip(base_src_l, flip_base)]
                base_l = _contours_to_compact(base_src_l, style, upm)
            if flip_diag:
                diag_src_l = _reverse_contours(diag_src_l)
                diag_l = _contours_to_compact(diag_src_l, style, upm)

            if style in LEFT_TAIL_COMPRESS:
                x_bend, left_scale = LEFT_TAIL_COMPRESS[style]
                base_l = _compress_left_tail(base_l, x_bend, left_scale)

            base_src_box = _compact_bbox(base_l)
            diag_src_box = _compact_bbox(diag_l)
            dot_src_box = _compact_bbox(dot_l)
            boxes = STROKE_BOXES[style]

            if is_vf:
                gs_h = tt.getGlyphSet(location={"wght": 900})
                base_src_h, diag_src_h, dot_src_h = _extract_raw_strokes(style, gs_h, cmap)
                if any(flip_base):
                    base_src_h = [_reverse_contours([c])[0] if f else c for c, f in zip(base_src_h, flip_base)]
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
                "groups": [foot, dot],
                "inkLengths": [_ink_length(foot), _ink_length(dot)],
                "donors": ["赱"],
            }
    return out


def main() -> None:
    data = build()
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {OUT.relative_to(ROOT)} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
