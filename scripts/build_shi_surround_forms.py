"""Build prerendered `⿴尸一` (`&X-00094;` / `{95}` / `&CDP-89CE;`) and `⿴尸⿰丨丨` (`⿴尸〢`)
forms across all six faces from each face's own native `尸` and `罒` outlines.

- `sans` / `serif`: lift native `尸` contours (both `wght=400` and `wght=900` VF masters);
  insert a native horizontal bar (copy of `尸`'s own inner horizontal bar) for `⿴尸一`, and
  lift `罒`'s two native inner vertical strokes positioned in thirds inside `尸`'s box for
  `⿴尸⿰丨丨`.
- `woodblock` / `regular` / `fangsong` / `pen-writing`: keep native `尸` contours verbatim
  and insert a positive-winding native-weight horizontal bar (matching the box slant) for
  `⿴尸一`, and two positive-winding vertical bars (matching the face's `罒` vertical stem
  width) in thirds across `尸`'s counter for `⿴尸⿰丨丨`.
"""

from __future__ import annotations

import json
import subprocess
from pathlib import Path
from typing import Any

from fontTools.pens.recordingPen import DecomposingRecordingPen, RecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]


def _fonts_dir() -> Path:
    local = ROOT / "cache/fonts"
    if local.exists():
        return local
    common = subprocess.check_output(
        ["git", "-C", str(ROOT), "rev-parse", "--git-common-dir"], text=True
    ).strip()
    return (ROOT / common).resolve().parent / "cache/fonts"


FONT_FILES = {
    "sans": "NotoSansCJKjp-VF-2.004.ttf",
    "serif": "NotoSerifCJKjp-VF-2.003.ttf",
    "woodblock": "NomNaTong-Regular-5.20.ttf",
    "regular": "TW-Kai.ttf",
    "fangsong": "ZhuqueFangsong-v0.212-Regular.ttf",
    "pen-writing": "KureedoFull-Regular.ttf",
}
OUT = ROOT / "js/src/shi-surround-forms.json"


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


def _pts_box(pts: list[float]) -> tuple[float, float, float, float]:
    xs = pts[0::2]
    ys = pts[1::2]
    return (min(xs), min(ys), max(xs), max(ys))


def _signed_area(pts: list[float]) -> float:
    n = len(pts) // 2
    area = 0.0
    for i in range(n):
        j = (i + 1) % n
        area += pts[2 * i] * pts[2 * j + 1] - pts[2 * j] * pts[2 * i + 1]
    return area / 2.0


def _translate_contour(contour: list[Any], dx: float = 0.0, dy: float = 0.0) -> list[Any]:
    ops, pts = contour[0], contour[1]
    out = [round(pts[i] + (dy if i % 2 else dx), 2) for i in range(len(pts))]
    return [ops, out]


def _scale_contour_to_box(
    contour: list[Any],
    target: tuple[float, float, float, float],
) -> list[Any]:
    ops, pts = contour[0], contour[1]
    sx0, sy0, sx1, sy1 = _pts_box(pts)
    tx0, ty0, tx1, ty1 = target
    sw = max(sx1 - sx0, 1e-6)
    sh = max(sy1 - sy0, 1e-6)
    tw, th = tx1 - tx0, ty1 - ty0
    out: list[float] = []
    for i in range(0, len(pts), 2):
        out.append(round(tx0 + (pts[i] - sx0) / sw * tw, 2))
        out.append(round(ty0 + (pts[i + 1] - sy0) / sh * th, 2))
    return [ops, out]


def _quad_contour(
    corners: list[tuple[float, float]],
    positive_area_sign: float,
) -> list[Any]:
    """Build a 4-vertex closed polygon whose winding matches `positive_area_sign`."""
    pts = [coord for xy in corners for coord in (round(xy[0], 2), round(xy[1], 2))]
    if _signed_area(pts) * positive_area_sign < 0:
        corners = list(reversed(corners))
        pts = [coord for xy in corners for coord in (round(xy[0], 2), round(xy[1], 2))]
    return ["MLLL", pts]


def _merge_vf_compact(
    light: list[list[Any]],
    heavy: list[list[Any]],
) -> list[list[Any]]:
    if len(light) != len(heavy):
        raise ValueError(f"VF contour count mismatch: {len(light)} vs {len(heavy)}")
    merged: list[list[Any]] = []
    for (ops_l, pts_l), (ops_h, pts_h) in zip(light, heavy):
        if ops_l != ops_h or len(pts_l) != len(pts_h):
            raise ValueError(f"VF contour topology mismatch: {ops_l} ({len(pts_l)}) vs {ops_h} ({len(pts_h)})")
        merged.append([ops_l, pts_l, pts_h])
    return merged


def _extract(tt: TTFont, ch: str, style: str, wght: int | None = None) -> list[list[Any]]:
    upm = float(tt["head"].unitsPerEm)
    gn = tt.getBestCmap()[ord(ch)]
    gs = tt.getGlyphSet(location={"wght": wght}) if wght is not None else tt.getGlyphSet()
    rp = RecordingPen()
    gs[gn].draw(rp)
    return _contours_to_compact(_split_contours(rp.value), style, upm)


def _build_vf_face(tt: TTFont, style: str) -> tuple[list[list[Any]], list[list[Any]]]:
    """Build `⿴尸一` and `⿴尸⿰丨丨` for Noto Sans / Noto Serif VF masters."""
    yi_masters: list[list[list[Any]]] = []
    net_masters: list[list[list[Any]]] = []
    for wght in (400, 900):
        shi = _extract(tt, "尸", style, wght)
        si = _extract(tt, "罒", style, wght)
        if style == "sans":
            # c0: left sweep, c1: top-right corner 𠃍, c2: bottom horizontal bar
            b0 = _pts_box(shi[0][1])
            b1 = _pts_box(shi[1][1])
            b2 = _pts_box(shi[2][1])
            bar_h = b2[3] - b2[1]
            top_bar_center = b1[3] - bar_h / 2.0
            bot_bar_center = (b2[1] + b2[3]) / 2.0
            mid_y = (top_bar_center + bot_bar_center) / 2.0
            inner_bar = _translate_contour(shi[2], dy=mid_y - bot_bar_center)
            yi_masters.append(shi + [inner_bar])

            # 罒 inner verticals: c1 (left), c2 (right)
            v_left, v_right = si[1], si[2]
            vw = _pts_box(v_left[1])[2] - _pts_box(v_left[1])[0]
            # Interior span of 尸's top box: from left stem's inner edge to right stem's inner edge
            box_x0 = b0[2] - vw * 0.15
            box_x1 = b1[2] - vw * 1.15
            box_y0 = b2[1] + bar_h * 0.2
            box_y1 = b1[3] - bar_h * 0.2
            cx1 = box_x0 + (box_x1 - box_x0) / 3.0
            cx2 = box_x0 + 2.0 * (box_x1 - box_x0) / 3.0
            s1 = _scale_contour_to_box(v_left, (cx1 - vw / 2.0, box_y0, cx1 + vw / 2.0, box_y1))
            s2 = _scale_contour_to_box(v_right, (cx2 - vw / 2.0, box_y0, cx2 + vw / 2.0, box_y1))
            net_masters.append(shi + [s1, s2])
        else:
            # serif: c0: top bar, c1: bottom bar, c2: right vertical, c3: left sweep
            b0 = _pts_box(shi[0][1])
            b1 = _pts_box(shi[1][1])
            b2 = _pts_box(shi[2][1])
            b3 = _pts_box(shi[3][1])
            top_center = (b0[1] + b0[3]) / 2.0
            bot_center = (b1[1] + b1[3]) / 2.0
            mid_y = (top_center + bot_center) / 2.0
            inner_bar = _translate_contour(shi[1], dy=mid_y - bot_center)
            yi_masters.append(shi + [inner_bar])

            # 罒 inner verticals: c1 (left), c0 (right)
            v_left, v_right = si[1], si[0]
            vw = _pts_box(v_left[1])[2] - _pts_box(v_left[1])[0]
            box_x0 = b3[2]
            box_x1 = b2[0]
            box_y0 = b1[1] + (b1[3] - b1[1]) * 0.25
            box_y1 = b0[3] - (b0[3] - b0[1]) * 0.25
            cx1 = box_x0 + (box_x1 - box_x0) / 3.0
            cx2 = box_x0 + 2.0 * (box_x1 - box_x0) / 3.0
            s1 = _scale_contour_to_box(v_left, (cx1 - vw / 2.0, box_y0, cx1 + vw / 2.0, box_y1))
            s2 = _scale_contour_to_box(v_right, (cx2 - vw / 2.0, box_y0, cx2 + vw / 2.0, box_y1))
            net_masters.append(shi + [s1, s2])

    return _merge_vf_compact(yi_masters[0], yi_masters[1]), _merge_vf_compact(net_masters[0], net_masters[1])


def _counter_bounds_by_x(pts: list[float]) -> tuple[float, float, float, float, float]:
    """Return (x0, x1, y_bot_left, y_top_left, slope) of a counter contour."""
    xs = pts[0::2]
    ys = pts[1::2]
    x0, x1 = min(xs), max(xs)
    w = max(x1 - x0, 1.0)
    left_ys = [y for x, y in zip(xs, ys) if x <= x0 + 0.35 * w]
    right_ys = [y for x, y in zip(xs, ys) if x >= x1 - 0.35 * w]
    ly_mid = (min(left_ys) + max(left_ys)) / 2.0
    ry_mid = (min(right_ys) + max(right_ys)) / 2.0
    slope = (ry_mid - ly_mid) / (0.65 * w)
    return x0, x1, min(left_ys), max(left_ys), slope


def _build_static_face(tt: TTFont, style: str) -> tuple[list[list[Any]], list[list[Any]]]:
    """Build `⿴尸一` and `⿴尸⿰丨丨` for non-VF faces (woodblock, regular, fangsong, pen-writing)."""
    shi = _extract(tt, "尸", style)
    # Identify outer contour (largest area) and counter contour (smaller area)
    areas = [abs(_signed_area(c[1])) for c in shi]
    outer_idx = 0 if areas[0] >= areas[1] else 1
    counter_idx = 1 - outer_idx
    pos_sign = 1.0 if _signed_area(shi[outer_idx][1]) >= 0 else -1.0

    cx0, cx1, cy_bot_l, cy_top_l, slope = _counter_bounds_by_x(shi[counter_idx][1])
    cw = cx1 - cx0
    ch = cy_top_l - cy_bot_l

    # Face-specific stroke thicknesses matched to native 尸 and 罒 stems
    h_thick = {"woodblock": 36.0, "regular": 44.0, "fangsong": 40.0, "pen-writing": 32.0}[style]
    v_thick = {"woodblock": 52.0, "regular": 44.0, "fangsong": 40.0, "pen-writing": 36.0}[style]
    # Slight overlap into the outer walls so nonzero fill joins cleanly without hairline seams
    ov_x = 24.0
    ov_y = 24.0

    # 1. ⿴尸一: slanted horizontal bar centered inside 尸's counter
    xl = cx0 - ov_x
    xr = cx1 + ov_x
    yl_mid = (cy_bot_l + cy_top_l) / 2.0
    yr_mid = yl_mid + slope * (xr - xl)
    bar_h = _quad_contour(
        [
            (xl, yl_mid - h_thick / 2.0),
            (xr, yr_mid - h_thick / 2.0),
            (xr, yr_mid + h_thick / 2.0),
            (xl, yl_mid + h_thick / 2.0),
        ],
        pos_sign,
    )
    yi_contours = shi + [bar_h]

    # 2. ⿴尸⿰丨丨: two vertical bars dividing 尸's counter into thirds (like 罒)
    v_bars: list[list[Any]] = []
    for frac in (1.0 / 3.0, 2.0 / 3.0):
        vx = cx0 + cw * frac
        dy_slant = slope * (vx - cx0)
        y_bot = cy_bot_l + dy_slant - ov_y
        y_top = cy_top_l + dy_slant + ov_y
        v_bars.append(
            _quad_contour(
                [
                    (vx - v_thick / 2.0, y_bot),
                    (vx + v_thick / 2.0, y_bot),
                    (vx + v_thick / 2.0, y_top),
                    (vx - v_thick / 2.0, y_top),
                ],
                pos_sign,
            )
        )
    net_contours = shi + v_bars
    return yi_contours, net_contours


def build() -> dict[str, dict[str, list[list[list[Any]]]]]:
    fonts_dir = _fonts_dir()
    out: dict[str, dict[str, list[list[list[Any]]]]] = {"⿴尸一": {}, "⿴尸⿰丨丨": {}}
    for style, filename in FONT_FILES.items():
        tt = TTFont(fonts_dir / filename)
        if "fvar" in tt:
            yi, net = _build_vf_face(tt, style)
        else:
            yi, net = _build_static_face(tt, style)
        out["⿴尸一"][style] = [yi]
        out["⿴尸⿰丨丨"][style] = [net]
    return out


def main() -> None:
    data = build()
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {OUT} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
