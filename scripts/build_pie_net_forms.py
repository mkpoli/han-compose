"""Build the 2-part grouped `⿱丿罒` / `⿱㇒罒` crown form across all six faces.

- `net` (`罒`): native upper `罒` contours from `眾` (U+773E) in each face (with
  `wght=400` and `wght=900` VF masters for Sans and Serif).
- `pie` (`丿`/`㇒`): native short crest `丿` from `衆` (Sans/Serif, VF) or
  curve-preserving sub-contours from `白` (Woodblock, Fangsong, Regular, Pen),
  translated onto the horizontal center of `罒`'s top bar with native overlap.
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
OUT = ROOT / "js/src/pie-net-forms.json"

FONT_FILES = {
    "sans": "NotoSansCJKjp-VF-2.004.ttf",
    "serif": "NotoSerifCJKjp-VF-2.003.ttf",
    "woodblock": "NomNaTong-Regular-5.20.ttf",
    "fangsong": "ZhuqueFangsong-v0.212-Regular.ttf",
    "regular": "TW-Kai.ttf",
    "pen-writing": "KureedoFull-Regular.ttf",
}

NET_CONTOURS: dict[str, list[int]] = {
    "sans": [4, 5, 6, 7],
    "serif": [4, 5, 6, 7, 8],
    "woodblock": [0, 1, 2, 3],
    "fangsong": [1, 3, 4, 5],
    "regular": [1, 2, 3, 4],
    "pen-writing": [2, 3, 4, 5],
}

VF_PIE_CONTOURS: dict[str, list[int]] = {
    "sans": [4],
    "serif": [5],
}

BAI_PIE_RANGE: dict[str, tuple[int, int]] = {
    "woodblock": (8, 12),
    "fangsong": (17, 33),
    "regular": (51, 69),
    "pen-writing": (8, 13),
}

# Overlap of crest 丿 into 罒's top bar (in 1000-upm space): enough to weld cleanly without burying 丿.
PIE_OVERLAP: dict[str, float] = {
    "sans": 14.0,
    "serif": 16.0,
    "woodblock": 14.0,
    "fangsong": 18.0,
    "regular": 16.0,
    "pen-writing": 14.0,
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


def _extract_subcontour(
    contour: list[tuple[str, tuple[Any, ...]]],
    start_idx: int,
    end_idx: int,
) -> list[tuple[str, tuple[Any, ...]]]:
    start_pt = contour[start_idx][1][-1]
    sub: list[tuple[str, tuple[Any, ...]]] = [("moveTo", (start_pt,))]
    sub.extend(contour[start_idx + 1 : end_idx + 1])
    sub.append(("closePath", ()))
    return sub


def _contours_to_compact(
    contours: list[list[tuple[str, tuple[Any, ...]]]],
    style: str,
    upm: float,
    dx: float = 0.0,
    dy_extra: float = 0.0,
) -> list[list[Any]]:
    scale = 1000.0 / upm
    dy = _y_offset(style, upm) * scale + dy_extra
    rec = DecomposingRecordingPen(None)
    tpen = TransformPen(rec, (scale, 0, 0, scale, dx, dy))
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


def _net_top_at_x(group: list[list[Any]], cx: float, half_band: float = 120.0) -> float:
    """Measure the actual top-bar y of 罒 near `cx` (accounts for sloped brush bars in Fangsong/Regular)."""
    _, ny0, _, ny1 = _compact_bbox(group)
    mid_y = (ny0 + ny1) / 2.0
    ys = [
        pts[i + 1]
        for _, pts in group
        for i in range(0, len(pts), 2)
        if abs(pts[i] - cx) <= half_band and pts[i + 1] > mid_y
    ]
    return max(ys) if ys else ny1


def _translate_compact(group: list[list[Any]], dx: float, dy: float) -> list[list[Any]]:
    out: list[list[Any]] = []
    for item in group:
        ops = item[0]
        moved = [
            [round(pts[i] + (dx if i % 2 == 0 else dy), 2) for i in range(len(pts))]
            for pts in item[1:]
        ]
        out.append([ops, *moved])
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


def build() -> dict[str, list[list[list[Any]]]]:
    fonts_dir = _fonts_dir()
    out: dict[str, list[list[list[Any]]]] = {}
    for style, filename in FONT_FILES.items():
        tt = TTFont(fonts_dir / filename)
        upm = float(tt["head"].unitsPerEm)
        cmap = tt.getBestCmap()
        is_vf = "fvar" in tt
        gs_l = tt.getGlyphSet(location={"wght": 400}) if is_vf else tt.getGlyphSet()

        rp_net = RecordingPen()
        gs_l[cmap[ord("眾")]].draw(rp_net)
        net_cs = _split_contours(rp_net.value)
        net_l = _contours_to_compact([net_cs[i] for i in NET_CONTOURS[style]], style, upm)

        if style in VF_PIE_CONTOURS:
            rp_pie = RecordingPen()
            gs_l[cmap[ord("自")]].draw(rp_pie)
            pie_cs = _split_contours(rp_pie.value)
            pie_src = [pie_cs[i] for i in VF_PIE_CONTOURS[style]]
        else:
            rp_bai = RecordingPen()
            gs_l[cmap[ord("白")]].draw(rp_bai)
            bai_c0 = _split_contours(rp_bai.value)[0]
            pie_src = [_extract_subcontour(bai_c0, *BAI_PIE_RANGE[style])]

        pie_l = _contours_to_compact(pie_src, style, upm)
        # Ensure pie shares the exact outer winding direction of net so overlapping ink merges
        # cleanly instead of cancelling out (反白) under nonzero fill.
        net_outer = max(net_l, key=lambda c: abs(_signed_area(c[1])))
        flip_pie = (_signed_area(pie_l[0][1]) > 0) != (_signed_area(net_outer[1]) > 0)
        if flip_pie:
            pie_l = _contours_to_compact(_reverse_contours(pie_src), style, upm)

        nx0, ny0, nx1, ny1 = _compact_bbox(net_l)
        px0, py0, px1, py1 = _compact_bbox(pie_l)
        # Center pie horizontally over 罒 and seat its foot into 罒's actual top bar at that x.
        net_cx = (nx0 + nx1) / 2.0
        top_at_cx = _net_top_at_x(net_l, net_cx)
        dx_pie = net_cx - (px0 + px1) / 2.0
        dy_pie = (top_at_cx - PIE_OVERLAP[style]) - py0
        # Shift the combined crown so its top sits cleanly around y=840.
        combined_top = py1 + dy_pie
        dy_all = 840.0 - combined_top

        if is_vf:
            gs_h = tt.getGlyphSet(location={"wght": 900})
            rp_net_h = RecordingPen()
            gs_h[cmap[ord("眾")]].draw(rp_net_h)
            net_cs_h = _split_contours(rp_net_h.value)
            net_h = _contours_to_compact([net_cs_h[i] for i in NET_CONTOURS[style]], style, upm)

            rp_pie_h = RecordingPen()
            gs_h[cmap[ord("自")]].draw(rp_pie_h)
            pie_cs_h = _split_contours(rp_pie_h.value)
            pie_src_h = [pie_cs_h[i] for i in VF_PIE_CONTOURS[style]]
            if flip_pie:
                pie_src_h = _reverse_contours(pie_src_h)
            pie_h = _contours_to_compact(pie_src_h, style, upm)

            net = _translate_compact(_merge_vf_compact(net_l, net_h), 0.0, dy_all)
            pie = _translate_compact(_merge_vf_compact(pie_l, pie_h), dx_pie, dy_pie + dy_all)
        else:
            net = _translate_compact(net_l, 0.0, dy_all)
            pie = _translate_compact(pie_l, dx_pie, dy_pie + dy_all)

        out[style] = [pie, net]
    return out


def main() -> None:
    data = build()
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {OUT} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
