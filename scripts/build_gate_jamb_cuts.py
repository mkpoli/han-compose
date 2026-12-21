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


def _extract_static_open_top(
    style: str,
    contours: list[list[tuple[str, tuple[Any, ...]]]],
    tt: TTFont,
) -> tuple[list[list[tuple[str, tuple[Any, ...]]]], list[list[tuple[str, tuple[Any, ...]]]]]:
    """Build ⿸厂コ and ⿹𠃌匚 with clean plain-厂 / plain-𠃌 top bars (native 言 short `一`
    joined into the outer vertical stems) instead of chopped 門 corner stubs or left finials."""
    left_src, right_src = _static_jamb_sources(style, contours)
    if style == "woodblock":
        # Left: keep outer left leg up to y=795, remove old top bar right of x=142, union clean 言 short-一
        left_body = _subtract_rect(left_src, (142, 666, 495, 860))
        bar_l = _extract_short_yi(tt, style, 110, 470, 795)
        left_res = _union_paths(left_body, [bar_l])
        # Right: remove old left vertical horn + top bar left of x=837, union clean 言 short-一 into right leg
        right_body = _subtract_rect(right_src, (525, 666, 837, 860))
        bar_r = _extract_short_yi(tt, style, 545, 880, 795)
        right_res = _union_paths(right_body, [bar_r])
        return left_res, right_res
    if style == "pen-writing":
        # Left: keep left leg up to y=715, remove old top bar right of x=189 + inner vertical along middle-bar slope
        left_body = _subtract_poly(left_src, [(189, 580), (445, 598), (445, 760), (189, 760)])
        bar_l = _extract_short_yi(tt, style, 150, 440, 700)
        left_res = _union_paths(left_body, [bar_l])
        # Right: remove old left horn + top bar left of x=805, union clean 言 short-一 into right leg
        right_body = _subtract_poly(right_src, [(525, 592), (805, 608), (805, 770), (525, 770)])
        bar_r = _extract_short_yi(tt, style, 540, 845, 712)
        right_res = _union_paths(right_body, [bar_r])
        return left_res, right_res
    if style == "regular":
        # Left: remove old top bar right of x=255 + old middle-bar top, union 同-口 cap and clean 言 short-一
        left_body = _subtract_poly(left_src, [(255, 504), (495, 520), (495, 730), (255, 730)])
        cap = _extract_tong_corner_cap(tt, style)
        left_body = _union_paths(left_body, cap)
        bar_l = _extract_short_yi(tt, style, 195, 480, 640)
        left_res = _union_paths(left_body, [bar_l])
        # Right: remove old left vertical horn + top bar left of x=790, union clean 言 short-一 into right leg
        right_body = _subtract_poly(right_src, [(545, 550), (790, 565), (790, 760), (545, 760)])
        bar_r = _extract_short_yi(tt, style, 560, 845, 672)
        right_res = _union_paths(right_body, [bar_r])
        return left_res, right_res
    if style == "fangsong":
        # Left: keep left leg, remove old top bar right of x=228 + inner vertical, union 同-口 cap + clean 言 short-一
        left_body = _subtract_poly(left_src, [(228, 568), (485, 610), (485, 790), (228, 790)])
        cap = _extract_tong_corner_cap(tt, style)
        left_body = _union_paths(left_body, cap)
        bar_l = _extract_short_yi(tt, style, 170, 470, 705)
        left_res = _union_paths(left_body, [bar_l])
        # Right: remove old left horn + top bar left of x=790, union clean 言 short-一 into right leg
        right_body = _subtract_poly(right_src, [(530, 574), (790, 615), (790, 790), (530, 790)])
        bar_r = _extract_short_yi(tt, style, 545, 845, 708)
        right_res = _union_paths(right_body, [bar_r])
        return left_res, right_res
    raise ValueError(f"Unsupported static style: {style}")


def _extract_static_detached_top(
    style: str,
    contours: list[list[tuple[str, tuple[Any, ...]]]],
    tt: TTFont,
) -> tuple[list[list[tuple[str, tuple[Any, ...]]]], list[list[tuple[str, tuple[Any, ...]]]]]:
    """Build 戸 (left) and ⿾戸 (right) by cleanly trimming 門 above its middle bar
    and placing a native short `一` (lifted from `言`) above each jamb — no sharp
    vertical finials or cut artifacts."""
    left_src, right_src = _static_jamb_sources(style, contours)
    if style == "woodblock":
        left_body = _subtract_rect(left_src, (60, 666, 495, 860))
        right_body = _subtract_rect(right_src, (525, 666, 950, 860))
        bar_l = _extract_short_yi(tt, style, 85, 465, 795)
        bar_r = _extract_short_yi(tt, style, 545, 925, 795)
        return left_body + [bar_l], right_body + [bar_r]
    if style == "pen-writing":
        left_body = _subtract_poly(left_src, [(115, 576), (445, 598), (445, 760), (115, 760)])
        right_body = _subtract_poly(right_src, [(525, 592), (880, 613), (880, 770), (525, 770)])
        bar_l = _extract_short_yi(tt, style, 130, 435, 695)
        bar_r = _extract_short_yi(tt, style, 540, 860, 705)
        return left_body + [bar_l], right_body + [bar_r]
    if style == "regular":
        left_body = _subtract_poly(left_src, [(140, 504), (495, 520), (495, 730), (140, 730)])
        right_body = _subtract_poly(right_src, [(545, 548), (895, 570), (895, 760), (545, 760)])
        cap = _extract_tong_corner_cap(tt, style)
        left_body = _union_paths(left_body, cap)
        bar_l = _extract_short_yi(tt, style, 165, 475, 635)
        bar_r = _extract_short_yi(tt, style, 565, 875, 665)
        return left_body + [bar_l], right_body + [bar_r]
    if style == "fangsong":
        left_body = _subtract_poly(left_src, [(125, 558), (485, 610), (485, 790), (125, 790)])
        right_body = _subtract_poly(right_src, [(530, 574), (895, 622), (895, 790), (530, 790)])
        cap = _extract_tong_corner_cap(tt, style)
        left_body = _union_paths(left_body, cap)
        bar_l = _extract_short_yi(tt, style, 145, 468, 705)
        bar_r = _extract_short_yi(tt, style, 548, 872, 705)
        return left_body + [bar_l], right_body + [bar_r]
    raise ValueError(f"Unsupported static style: {style}")


def build() -> dict[str, dict[str, list[list[list[Any]]]]]:
    fonts_dir = _fonts_dir()
    out: dict[str, dict[str, list[list[list[Any]]]]] = {
        "⿸厂コ": {},
        "⿹𠃌匚": {},
        "⿰⿸厂コ⿹𠃌匚": {},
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
