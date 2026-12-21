"""Lift gate-jamb forms from each face's native `門` across all six faces:

1. `⿸厂コ`, `⿹𠃌匚`, and `⿰⿸厂コ⿹𠃌匚` (3-bar open-top gate jambs for 𢛀, 𱨷, etc.):
   native `門` with only the top half of each jamb's inner vertical stroke removed
   (between the top horizontal bar and the middle horizontal bar).
2. `⿾尸` (`#(-𠃌丨b一)`) and `⿰尸⿾尸` (`⿰尸#(-𠃌丨b一)`):
   native `門` with the middle horizontal bar removed (2-bar variant of 門).
3. `⿾戸` (`⿱一#(-𠃌丨b一)`, `⿱一⿾尸`) and `⿰戸⿾戸` (`⿰⿱一尸⿱一#(-𠃌丨b一)`, `⿰⿱一尸⿱一⿾尸`,
   `⿰戸⿱一#(-𠃌丨b一)`, `⿰戸⿱一⿾尸`):
   native `門` with both top vertical segments (between top bar and middle bar) removed,
   leaving detached top `一` bars over `尸` and `⿾尸` (𨳇 U+28CC7 variant).

Preserves `wght=400`/`wght=900` VF masters for Noto Sans and Noto Serif.
"""

from __future__ import annotations

import json
import subprocess
from pathlib import Path
from typing import Any

import pathops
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
OUT = ROOT / "js/src/gate-jamb-forms.json"

# Noto Sans & Serif already separate the middle bars into their own contours.
SEPARATE_2BAR: dict[str, dict[str, list[int]]] = {
    "sans": {"left": [5, 3], "right": [2, 4]},
    "serif": {"left": [0, 3, 5], "right": [1, 2, 7]},
}

# Cut boxes for removing only the top half of each jamb's inner vertical stroke in the 4 static fonts.
STATIC_TOP_INNER_CUTS: dict[str, tuple[tuple[float, float, float, float], tuple[float, float, float, float]]] = {
    "woodblock": ((386, 666, 490, 771), (530, 666, 620, 771)),
    "regular": ((390, 518, 490, 625), (550, 554, 636, 645)),
    "fangsong": ((386, 592, 480, 684), (535, 590, 632, 678)),
    "pen-writing": ((375, 593, 445, 687), (530, 596, 599, 685)),
}

# Cut polygons/boxes for opening the full horizontal gap between the top bar and the middle bar (⿰戸⿾戸).
STATIC_DETACHED_TOP_CUTS: dict[str, tuple[tuple[float, float, float, float], tuple[float, float, float, float]]] = {
    "woodblock": ((70, 666, 490, 771), (530, 666, 940, 771)),
    "regular": ((140, 518, 490, 606), (550, 554, 890, 645)),
    "fangsong": ((125, 592, 480, 664), (535, 590, 890, 672)),
    "pen-writing": ((120, 580, 445, 670), (530, 596, 875, 685)),
}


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


def _poly(pts: list[tuple[float, float]]) -> list[tuple[str, tuple[Any, ...]]]:
    ops: list[tuple[str, tuple[Any, ...]]] = [("moveTo", (pts[0],))]
    for p in pts[1:]:
        ops.append(("lineTo", (p,)))
    ops.append(("closePath", ()))
    return ops


def _splice_contour(
    contour: list[tuple[str, tuple[Any, ...]]],
    start_idx: int,
    end_idx: int,
) -> list[tuple[str, tuple[Any, ...]]]:
    return contour[: start_idx + 1] + contour[end_idx:]


def _subtract_poly(
    contours: list[list[tuple[str, tuple[Any, ...]]]],
    pts: list[tuple[float, float]],
) -> list[list[tuple[str, tuple[Any, ...]]]]:
    src = pathops.Path()
    pen = src.getPen()
    for c in contours:
        for op, args in c:
            getattr(pen, op)(*args)
    cutter = pathops.Path()
    cpen = cutter.getPen()
    cpen.moveTo(pts[0])
    for p in pts[1:]:
        cpen.lineTo(p)
    cpen.closePath()
    diff = pathops.Path()
    pathops.difference([src], [cutter], diff.getPen())
    rp = RecordingPen()
    diff.draw(rp)
    return _split_contours(rp.value)


def _subtract_rect(
    contours: list[list[tuple[str, tuple[Any, ...]]]],
    box: tuple[float, float, float, float],
) -> list[list[tuple[str, tuple[Any, ...]]]]:
    x0, y0, x1, y1 = box
    return _subtract_poly(contours, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)])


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


def _extract_vf_open_top_jambs(
    style: str,
    contours: list[list[tuple[str, tuple[Any, ...]]]],
) -> tuple[list[list[tuple[str, tuple[Any, ...]]]], list[list[tuple[str, tuple[Any, ...]]]]]:
    """Build ⿸厂コ and ⿹𠃌匚 from Sans/Serif 門 with topology identical across wght=400 and wght=900."""
    if style == "sans":
        c0, c1, c2, c3, c4, c5 = contours
        xL, yTopOut = c3[0][1][0]
        xR = c3[1][1][0][0]
        yBotOut = c3[2][1][0][1]
        yBotIn = c3[4][1][0][1]
        xIn = c3[5][1][0][0]
        yTopIn = c3[6][1][0][1]
        yMidTop = c0[0][1][0][1]
        left_top = _poly([(xL, yTopOut), (xR, yTopOut), (xR, yTopIn), (xL, yTopIn)])
        left_low = _poly([(xIn, yMidTop), (xR, yMidTop), (xR, yBotOut), (xL, yBotOut), (xL, yBotIn), (xIn, yBotIn)])
        left = [c5, left_top, c0, left_low]

        rxR, ryTopOut = c4[0][1][0]
        ryTopIn = c4[1][1][0][1]
        rxIn = c4[2][1][0][0]
        ryBotIn = c4[3][1][0][1]
        ryBotOut = c4[5][1][0][1]
        rxL = c4[6][1][0][0]
        ryMidTop = c1[0][1][0][1]
        right_top = _poly([(rxR, ryTopOut), (rxR, ryTopIn), (rxL, ryTopIn), (rxL, ryTopOut)])
        right_low = _poly([(rxIn, ryMidTop), (rxIn, ryBotIn), (rxR, ryBotIn), (rxR, ryBotOut), (rxL, ryBotOut), (rxL, ryMidTop)])
        right = [c2, right_top, c1, right_low]
        return left, right

    if style == "serif":
        c0, c1, c2, c3, c4, c5, c6, c7 = contours
        # Left: keep c0's left leg + top bar, add plain-厂 right-end Mincho serif triangle (same topology at 400 & 900)
        y_c3_bar = c3[0][1][0][1]
        y_c4_top = c4[0][1][0][1]
        dy_l = y_c4_top - y_c3_bar
        c3_short = [
            (op, tuple((x, y + dy_l) for x, y in pts)) if idx <= 4 else (op, pts)
            for idx, (op, pts) in enumerate(c3)
        ]
        # Plain-厂 right-end Mincho serif triangle (clockwise winding matching Noto Serif c0)
        y_top_hi = c0[4][1][0][1]
        y_top_lo = c0[5][1][0][1]
        x0_l = c0[0][1][0][0]
        x_bar_r = c3[3][1][0][0]
        left_top = _poly([
            (x0_l, y_top_hi), (c3[1][1][0][0], y_top_hi),
            (c3[2][1][0][0], c3[2][1][0][1] - 12.0),
            (x_bar_r, y_top_lo), (x0_l, y_top_lo),
        ])
        left = [c0, left_top, c4, c5, c3_short]

        # Right: plain-𠃌 flat left entry on top bar (clockwise winding matching Noto Serif c2)
        y_c6_top = c6[0][1][0][1]
        xL = c1[0][1][0][0]
        xIn = c1[6][1][0][0]
        ry_hi = c1[4][1][0][1]
        ry_lo = c1[5][1][0][1]
        rx_r = c1[4][1][0][0]
        c1_top = _poly([(xL, ry_hi), (rx_r, ry_hi), (rx_r, ry_lo), (xL, ry_lo)])
        c1_low = [("moveTo", ((xL, y_c6_top),)), ("lineTo", ((xIn, y_c6_top),))] + c1[7:]
        right = [c2, c1_top, c6, c7, c1_low]
        return left, right

    raise ValueError(f"Unsupported VF style: {style}")


def _extract_vf_detached_top_jambs(
    style: str,
    contours: list[list[tuple[str, tuple[Any, ...]]]],
) -> tuple[list[list[tuple[str, tuple[Any, ...]]]], list[list[tuple[str, tuple[Any, ...]]]]]:
    """Build 戸-left (⿱一尸) and ⿾戸-right (⿱一⿾尸) from Sans/Serif 門 with topology identical across VF weights."""
    if style == "sans":
        c0, c1, c2, c3, c4, c5 = contours
        # Left: detach top bar (full width from c5 left to c3 right), shorten c5 top to yMidTop
        lx0 = c5[0][1][0][0]
        lx1 = c5[1][1][0][0]
        lyBot = c5[2][1][0][1]
        yTopOut = c3[0][1][0][1]
        xR = c3[1][1][0][0]
        yBotOut = c3[2][1][0][1]
        xL = c3[3][1][0][0]
        yBotIn = c3[4][1][0][1]
        xIn = c3[5][1][0][0]
        yTopIn = c3[6][1][0][1]
        yMidTop = c0[0][1][0][1]
        left_top = _poly([(lx0, yTopOut), (xR, yTopOut), (xR, yTopIn), (lx0, yTopIn)])
        left_leg = _poly([(lx0, yMidTop), (lx1, yMidTop), (lx1, lyBot), (lx0, lyBot)])
        left_low = _poly([(xIn, yMidTop), (xR, yMidTop), (xR, yBotOut), (xL, yBotOut), (xL, yBotIn), (xIn, yBotIn)])
        left = [left_top, left_leg, c0, left_low]

        # Right: detach top bar (from c4 left to c2 right), shorten c2 top to yMidTop
        rxL = c4[6][1][0][0]
        rxR = c2[1][1][0][0]
        ryTopOut = c4[0][1][0][1]
        ryTopIn = c4[1][1][0][1]
        rxIn = c4[2][1][0][0]
        ryBotIn = c4[3][1][0][1]
        ryBotOut = c4[5][1][0][1]
        ryMidTop = c1[0][1][0][1]
        right_top = _poly([(rxR, ryTopOut), (rxR, ryTopIn), (rxL, ryTopIn), (rxL, ryTopOut)])
        # Shorten c2's top two vertices (ops 0, 1) down to ryMidTop
        c2_short = [
            (op, tuple((x, ryMidTop) for x, _ in pts)) if idx <= 1 else (op, pts)
            for idx, (op, pts) in enumerate(c2)
        ]
        right_low = _poly([(rxIn, ryMidTop), (rxIn, ryBotIn), (rxR, ryBotIn), (rxR, ryBotOut), (rxL, ryBotOut), (rxL, ryMidTop)])
        right = [right_top, c2_short, c1, right_low]
        return left, right

    if style == "serif":
        c0, c1, c2, c3, c4, c5, c6, c7 = contours
        # Left: top bar (c0's top horizontal bar + c3's top-right serif cap), lower leg (c0's vertical from y_c4_top),
        # plus c4, c5, and c3_short (already shifted to y_c4_top)
        y_c4_top = c4[0][1][0][1]
        y_top_hi = c0[4][1][0][1]
        y_top_lo = c0[5][1][0][1]
        x0_l = c0[0][1][0][0]
        x1_l = c0[6][1][0][0]
        x_bar_r = c3[3][1][0][0]
        # Detached top bar with Mincho right-end serif triangle (clockwise winding matching Noto Serif)
        left_top = _poly([
            (x0_l, y_top_hi), (c3[1][1][0][0], y_top_hi),
            (c3[2][1][0][0], c3[2][1][0][1] - 12.0),
            (x_bar_r, y_top_lo), (x0_l, y_top_lo),
        ])
        # Lower left leg: keep c0's vertical stem + bottom foot (ops 7..9), cap at y_c4_top
        left_leg = [("moveTo", ((x0_l, y_c4_top),)), ("lineTo", ((x1_l, y_c4_top),))] + c0[7:]
        dy_l = y_c4_top - c3[0][1][0][1]
        c3_short = [
            (op, tuple((x, y + dy_l) for x, y in pts)) if idx <= 4 else (op, pts)
            for idx, (op, pts) in enumerate(c3)
        ]
        left = [left_top, left_leg, c4, c5, c3_short]

        # Right: detached top bar (from c1 left to c2 right with Mincho right-end serif),
        # c2 shifted top down to y_c6_top, c1_low, c6, c7
        y_c6_top = c6[0][1][0][1]
        xL = c1[0][1][0][0]
        xIn = c1[6][1][0][0]
        ry_hi = c1[4][1][0][1]
        ry_lo = c1[5][1][0][1]
        right_top = _poly([
            (xL, ry_hi), (c2[1][1][0][0], ry_hi),
            (c2[2][1][0][0], c2[2][1][0][1] - 12.0),
            (c2[3][1][0][0], ry_lo), (xL, ry_lo),
        ])
        dy_r = y_c6_top - c2[0][1][0][1]
        c2_short = [
            (op, tuple((x, y + dy_r) for x, y in pts)) if idx <= 4 else (op, pts)
            for idx, (op, pts) in enumerate(c2)
        ]
        c1_low = [("moveTo", ((xL, y_c6_top),)), ("lineTo", ((xIn, y_c6_top),))] + c1[7:]
        right = [right_top, c2_short, c6, c7, c1_low]
        return left, right

    raise ValueError(f"Unsupported VF style: {style}")


def _extract_static_2bar(
    style: str,
    contours: list[list[tuple[str, tuple[Any, ...]]]],
) -> tuple[list[list[tuple[str, tuple[Any, ...]]]], list[list[tuple[str, tuple[Any, ...]]]]]:
    if style == "woodblock":
        left_hole = _poly([(160, 771), (386, 771), (386, 539), (142, 539), (142, 748)])
        right_hole = _poly([(615, 771), (837, 771), (837, 539), (601, 539), (601, 752)])
        return [contours[4], left_hole], [contours[5], right_hole]
    if style == "regular":
        left_hole = contours[1][:7] + contours[2][7:14] + [("closePath", ())]
        right_hole = contours[4][:9] + contours[5][8:14] + [("closePath", ())]
        return [contours[0], left_hole], [contours[3], right_hole]
    if style == "fangsong":
        left_hole = _splice_contour(contours[2], 9, 17)
        right_hole = _splice_contour(contours[3], 6, 12)
        return [contours[1], left_hole], [contours[0], right_hole]
    if style == "pen-writing":
        left_hole = _poly([(380, 687), (368, 452), (189, 440), (189, 670)])
        right_hole = _poly([(807, 703), (805, 475), (603, 463), (597, 685)])
        return [contours[1], left_hole], [contours[0], right_hole]
    raise ValueError(f"Unsupported static style: {style}")


def _union_paths(
    a_contours: list[list[tuple[str, tuple[Any, ...]]]],
    b_contours: list[list[tuple[str, tuple[Any, ...]]]],
) -> list[list[tuple[str, tuple[Any, ...]]]]:
    pa, pb = pathops.Path(), pathops.Path()
    pen_a, pen_b = pa.getPen(), pb.getPen()
    for c in a_contours:
        for op, args in c:
            getattr(pen_a, op)(*args)
    for c in b_contours:
        for op, args in c:
            getattr(pen_b, op)(*args)
    pa.simplify(fix_winding=True)
    pb.simplify(fix_winding=True)
    out = pathops.Path()
    pathops.union([pa, pb], out.getPen())
    rp = RecordingPen()
    out.draw(rp)
    return _split_contours(rp.value)


def _extract_tong_corner_cap(
    tt: TTFont,
    style: str,
) -> list[list[tuple[str, tuple[Any, ...]]]]:
    """Extract the native top-right 橫折 (右拐彎) corner from 同's 口 and translate it
    to sit cleanly on the cut top-right corner of 門's left-jamb コ."""
    gs = tt.getGlyphSet()
    rp = RecordingPen()
    gs[tt.getBestCmap()[ord("同")]].draw(rp)
    c1 = _split_contours(rp.value)[1]
    if style == "regular":
        # Continuous top bar + rounded 右拐彎 + upper right vertical (ops 1..14),
        # starting at x=234 inside 門's left vertical stem (x=205..256) so left outer wall stays untouched.
        dx, dy = -205.0, 195.0
        start_pt = c1[1][1][-1]
        sub = c1[2:15]
        end_pt = sub[-1][1][-1]
        cap: list[tuple[str, tuple[Any, ...]]] = [("moveTo", ((start_pt[0] + dx, start_pt[1] + dy),))]
        for op, pts in sub:
            cap.append((op, tuple((x + dx, y + dy) for x, y in pts)))
        cap.append(("lineTo", ((end_pt[0] + dx - 30.0, end_pt[1] + dy),)))
        cap.append(("lineTo", ((end_pt[0] + dx - 30.0, start_pt[1] + dy - 16.0),)))
        cap.append(("lineTo", ((start_pt[0] + dx, start_pt[1] + dy - 16.0),)))
        cap.append(("closePath", ()))
        return [cap]
    if style == "fangsong":
        dx, dy = -212.0, 230.0
        sub = c1[8:15]
        start_pt = c1[7][1][-1]
        end_pt = sub[-1][1][-1]
        cap = [("moveTo", ((start_pt[0] + dx, start_pt[1] + dy),))]
        for op, pts in sub:
            cap.append((op, tuple((x + dx, y + dy) for x, y in pts)))
        cap.append(("lineTo", ((end_pt[0] + dx - 34.0, end_pt[1] + dy),)))
        cap.append(("lineTo", ((end_pt[0] + dx - 34.0, start_pt[1] + dy - 22.0),)))
        cap.append(("lineTo", ((start_pt[0] + dx, start_pt[1] + dy - 22.0),)))
        cap.append(("closePath", ()))
        return [cap]
    return []


def _extract_short_yi(
    tt: TTFont,
    style: str,
    target_x0: float,
    target_x1: float,
    target_y_mid: float,
) -> list[tuple[str, tuple[Any, ...]]]:
    """Lift a native short horizontal `一` from `言`, shorten only its central shaft
    (preserving both terminals and exact vertical stroke thickness), and place it at
    [target_x0..target_x1] centered vertically at target_y_mid."""
    gs = tt.getGlyphSet()
    rp = RecordingPen()
    gs[tt.getBestCmap()[ord("言")]].draw(rp)
    contours = _split_contours(rp.value)
    idx = {"regular": 4, "woodblock": 2, "fangsong": 2, "pen-writing": 2}[style]
    src = contours[idx]
    xs = [p[0] for _, pts in src for p in pts]
    ys = [p[1] for _, pts in src for p in pts]
    sx0, sx1 = min(xs), max(xs)
    sy0, sy1 = min(ys), max(ys)
    smid_x = (sx0 + sx1) / 2.0
    smid_y = (sy0 + sy1) / 2.0
    src_w = sx1 - sx0
    tgt_w = target_x1 - target_x0
    sx = min(1.0, tgt_w / max(1.0, src_w))
    tmid_x = (target_x0 + target_x1) / 2.0
    dy = target_y_mid - smid_y

    def move_pt(pt: tuple[float, float]) -> tuple[float, float]:
        x, y = pt
        return (tmid_x + (x - smid_x) * sx, y + dy)

    return [(op, tuple(move_pt(p) for p in pts)) for op, pts in src]


def _static_jamb_sources(
    style: str,
    contours: list[list[tuple[str, tuple[Any, ...]]]],
) -> tuple[list[list[tuple[str, tuple[Any, ...]]]], list[list[tuple[str, tuple[Any, ...]]]]]:
    if style == "woodblock":
        return [contours[4], contours[0], contours[1]], [contours[5], contours[2], contours[3]]
    if style == "regular":
        return [contours[0], contours[1], contours[2]], [contours[3], contours[4], contours[5]]
    if style == "fangsong":
        return [contours[1], contours[2]], [contours[0], contours[3]]
    if style == "pen-writing":
        return [contours[1], contours[3], contours[5]], [contours[0], contours[2], contours[4]]
    raise ValueError(f"Unsupported static style: {style}")


def _shift_upper(
    contours: list[list[tuple[str, tuple[Any, ...]]]],
    y_split: float,
    dy: float,
) -> list[list[tuple[str, tuple[Any, ...]]]]:
    """Shift vertices above y_split downward by dy (compressing only straight vertical
    stems while preserving native brush entries and 橫折 corners intact)."""
    out: list[list[tuple[str, tuple[Any, ...]]]] = []
    for c in contours:
        nc: list[tuple[str, tuple[Any, ...]]] = []
        for op, pts in c:
            if op == "closePath":
                nc.append((op, pts))
            else:
                nc.append((op, tuple((x, y + dy if y > y_split else y) for x, y in pts)))
        out.append(nc)
    return out


def _extract_si_left_tip(
    tt: TTFont,
    style: str,
    clip_x_max: float,
    dx: float,
    dy: float,
) -> list[list[tuple[str, tuple[Any, ...]]]]:
    """Extract the native left horizontal entry of `司`'s 𠃌 (橫折鉤) and translate it
    to give 門's right jamb a 100% native 𠃌 left entry without any razor-cut edge."""
    gs = tt.getGlyphSet()
    idx = {"regular": 3, "fangsong": 0, "pen-writing": 0}[style]
    rp = RecordingPen()
    gs[tt.getBestCmap()[ord("司")]].draw(rp)
    src = _split_contours(rp.value)[idx]
    # Clip to left end (x <= clip_x_max) and upper bar (y >= 580)
    clipped = _subtract_rect([src], (clip_x_max, -300, 1200, 1200))
    clipped = _subtract_rect(clipped, (-200, -300, 1200, 580))
    return [[(op, tuple((x + dx, y + dy) for x, y in pts)) if op != "closePath" else (op, pts) for op, pts in c] for c in clipped]


def _extract_static_open_top(
    style: str,
    contours: list[list[tuple[str, tuple[Any, ...]]]],
    tt: TTFont,
) -> tuple[list[list[tuple[str, tuple[Any, ...]]]], list[list[tuple[str, tuple[Any, ...]]]]]:
    """Build ⿸厂コ and ⿹𠃌匚 keeping each face's native outer 厂 and 𠃌 (straight 橫折鉤)
    intact, with native stroke terminals on cut ends and zero artifacts."""
    left_src, right_src = _static_jamb_sources(style, contours)
    two_l, _ = _extract_static_2bar(style, contours)
    if style == "woodblock":
        # Left: keep native c4 left leg + top bar + right Mincho serif, cut only inner vertical (386..490, 666..771)
        left_res = _subtract_rect(left_src, (386, 666, 490, 771))
        # Right: keep native c5 𠃌 (top bar + top-right serif + right leg), cut inner vertical + left top horn
        right_res = _subtract_rect(right_src, (530, 666, 615, 771))
        right_res = _subtract_rect(right_res, (535, 795, 629, 835))
        return left_res, right_res
    if style == "pen-writing":
        # Left: keep native c1 left leg + top bar, cut only upper inner vertical along middle/top bar slope
        left_res = _subtract_poly(left_src, [(370, 593), (445, 598), (445, 692), (370, 686)])
        # Right: keep native c0 𠃌 right corner + right leg + untouched 匚, replace cut left end of 𠃌
        # with native `司` 𠃌 rounded pen left entry.
        right_res = _subtract_poly(right_src, [(525, 591), (610, 597), (610, 686), (525, 680)])
        right_res = _subtract_poly(right_res, [(525, 678), (660, 688), (660, 765), (525, 765)])
        si_tip = _extract_si_left_tip(tt, style, 300.0, 412.0, 22.0)
        right_res = _union_paths(right_res, si_tip)
        return left_res, right_res
    if style == "regular":
        # Left: build from clean lowered 2-bar 尸 (100% native コ, zero cap seam) + native 門 left vertical
        # stem + native `言` short-一 top bar (100% native 厂 right finial, zero chopped 橫折).
        shi_l = _shift_upper(two_l, 510.0, -112.0)
        # Trim the lowered 尸 top-left brush ear so 厂's continuous left vertical stem stays smooth.
        shi_l_clean = _subtract_rect(shi_l, (100, 480, 208, 620))
        left_stem = _subtract_rect(left_src, (258, -200, 600, 800))
        left_stem = _subtract_rect(left_stem, (100, 636, 300, 800))
        bar_l = _extract_short_yi(tt, style, 195, 475, 642)
        left_res = _union_paths(_union_paths(shi_l_clean, left_stem), [bar_l])
        # Right: keep native c3 𠃌 (top bar + 橫折 + right leg) and untouched c5 middle bar (rises to y=576);
        # cut strictly x<=635 so 匚's arched top bar is untouched, and trim only the tiny top-left horn.
        right_res = _subtract_poly(right_src, [(545, 556), (635, 554), (635, 645), (545, 632)])
        right_res = _subtract_poly(right_res, [(545, 665), (622, 675), (622, 700), (545, 700)])
        return left_res, right_res
    if style == "fangsong":
        # Left: build from clean lowered 2-bar 尸 (100% native コ, zero cap seam) + native 門 left vertical
        # stem (including top-left brush entry) + native `言` short-一 right shaft/finial.
        shi_l = _shift_upper(two_l, 560.0, -120.0)
        # Trim the lowered 尸 top-left brush ear so 厂's continuous left vertical stem stays smooth.
        shi_l_clean = _subtract_rect(shi_l, (80, 560, 171, 690))
        left_stem = _subtract_rect(left_src, (226, -200, 600, 850))
        bar_l = _extract_short_yi(tt, style, 175, 468, 708)
        bar_l_clipped = _subtract_rect([bar_l], (0, 0, 210, 900))
        left_res = _union_paths(_union_paths(shi_l_clean, left_stem), bar_l_clipped)
        # Right: keep native c0 𠃌 right corner + right leg + untouched c3 middle bar, replace cut left end
        # of 𠃌 with native `司` 𠃌 left entry (zero spike or cut artifact).
        right_res = _subtract_poly(right_src, [(535, 576), (628, 590), (628, 678), (535, 668)])
        right_res = _subtract_poly(right_res, [(535, 666), (670, 678), (670, 780), (535, 780)])
        si_tip = _extract_si_left_tip(tt, style, 300.0, 448.0, 34.0)
        right_res = _union_paths(right_res, si_tip)
        return left_res, right_res
    raise ValueError(f"Unsupported static style: {style}")


def _extract_static_detached_top(
    style: str,
    contours: list[list[tuple[str, tuple[Any, ...]]]],
    tt: TTFont,
) -> tuple[
    list[list[tuple[str, tuple[Any, ...]]]],
    list[list[tuple[str, tuple[Any, ...]]]],
]:
    """Build 戸 (left) and ⿾戸 (right) from each face's clean 2-bar 尸 / ⿾尸 by lowering
    only the upper horizontal bar (preserving 100% native brush entries and 橫折 corners with
    zero cuts) and placing a native `言` short `一` above each jamb."""
    two_l, two_r = _extract_static_2bar(style, contours)
    cfg = {
        "woodblock": (600.0, -127.0, 600.0, -127.0, (85, 465, 795), (545, 925, 795)),
        "pen-writing": (550.0, -128.0, 565.0, -128.0, (130, 435, 700), (540, 860, 710)),
        "regular": (510.0, -112.0, 550.0, -112.0, (165, 475, 642), (565, 875, 676)),
        "fangsong": (560.0, -120.0, 570.0, -120.0, (145, 468, 715), (548, 872, 718)),
    }[style]
    yl_split, dyl, yr_split, dyr, (lx0, lx1, ly_mid), (rx0, rx1, ry_mid) = cfg
    shi_l = _shift_upper(two_l, yl_split, dyl)
    shi_r = _shift_upper(two_r, yr_split, dyr)
    bar_l = _extract_short_yi(tt, style, lx0, lx1, ly_mid)
    bar_r = _extract_short_yi(tt, style, rx0, rx1, ry_mid)
    return shi_l + [bar_l], shi_r + [bar_r]


def build() -> dict[str, dict[str, list[list[list[Any]]]]]:
    fonts_dir = _fonts_dir()
    out: dict[str, dict[str, list[list[list[Any]]]]] = {
        "⿸厂コ": {},
        "⿹𠃌匚": {},
        "⿰⿸厂コ⿹𠃌匚": {},
        "⿰戸⿹𠃌匚": {},
        "⿾尸": {},
        "⿰尸⿾尸": {},
        "⿾戸": {},
        "⿰戸⿾戸": {},
        "⿰戸⿾尸": {},
    }
    for style, filename in FONT_FILES.items():
        tt = TTFont(fonts_dir / filename)
        upm = float(tt["head"].unitsPerEm)
        gn = tt.getBestCmap()[ord("門")]
        is_vf = "fvar" in tt
        gs_light = tt.getGlyphSet(location={"wght": 400}) if is_vf else tt.getGlyphSet()
        rp = RecordingPen()
        gs_light[gn].draw(rp)
        contours = _split_contours(rp.value)

        if style in SEPARATE_2BAR:
            ol_l, or_l = _extract_vf_open_top_jambs(style, contours)
            open_l_c = _contours_to_compact(ol_l, style, upm)
            open_r_c = _contours_to_compact(or_l, style, upm)
            two_l_c = _contours_to_compact([contours[i] for i in SEPARATE_2BAR[style]["left"]], style, upm)
            two_r_c = _contours_to_compact([contours[i] for i in SEPARATE_2BAR[style]["right"]], style, upm)
            dl_l, dr_l = _extract_vf_detached_top_jambs(style, contours)
            det_l_c = _contours_to_compact(dl_l, style, upm)
            det_r_c = _contours_to_compact(dr_l, style, upm)
            if is_vf:
                gs_heavy = tt.getGlyphSet(location={"wght": 900})
                rp_h = RecordingPen()
                gs_heavy[gn].draw(rp_h)
                contours_h = _split_contours(rp_h.value)
                ol_h, or_h = _extract_vf_open_top_jambs(style, contours_h)
                open_l = _merge_vf_compact(open_l_c, _contours_to_compact(ol_h, style, upm))
                open_r = _merge_vf_compact(open_r_c, _contours_to_compact(or_h, style, upm))
                two_l = _merge_vf_compact(two_l_c, _contours_to_compact([contours_h[i] for i in SEPARATE_2BAR[style]["left"]], style, upm))
                two_r = _merge_vf_compact(two_r_c, _contours_to_compact([contours_h[i] for i in SEPARATE_2BAR[style]["right"]], style, upm))
                dl_h, dr_h = _extract_vf_detached_top_jambs(style, contours_h)
                det_l = _merge_vf_compact(det_l_c, _contours_to_compact(dl_h, style, upm))
                det_r = _merge_vf_compact(det_r_c, _contours_to_compact(dr_h, style, upm))
            else:
                open_l, open_r, two_l, two_r, det_l, det_r = open_l_c, open_r_c, two_l_c, two_r_c, det_l_c, det_r_c
        else:
            ol_c, or_c = _extract_static_open_top(style, contours, tt)
            open_l = _contours_to_compact(ol_c, style, upm)
            open_r = _contours_to_compact(or_c, style, upm)
            tl_c, tr_c = _extract_static_2bar(style, contours)
            two_l = _contours_to_compact(tl_c, style, upm)
            two_r = _contours_to_compact(tr_c, style, upm)
            dl_c, dr_c = _extract_static_detached_top(style, contours, tt)
            det_l = _contours_to_compact(dl_c, style, upm)
            det_r = _contours_to_compact(dr_c, style, upm)

        out["⿸厂コ"][style] = [open_l]
        out["⿹𠃌匚"][style] = [open_r]
        out["⿰⿸厂コ⿹𠃌匚"][style] = [open_l + open_r]
        out["⿰戸⿹𠃌匚"][style] = [det_l + open_r]
        out["⿾尸"][style] = [two_r]
        out["⿰尸⿾尸"][style] = [two_l + two_r]
        out["⿾戸"][style] = [det_r]
        out["⿰戸⿾戸"][style] = [det_l + det_r]
        out["⿰戸⿾尸"][style] = [det_l + two_r]
    return out


def main() -> None:
    data = build()
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {OUT} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
