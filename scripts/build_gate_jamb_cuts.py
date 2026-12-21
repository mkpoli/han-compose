"""Build gate jambs from native 門 contours in six faces.

Open jambs use the native gate stems and boxes, 言 bars, and complete 司 hooks.
Detached tops translate whole brush turns above the native lower bodies.
Sans and Serif use corresponding contour operations at wght=400 and wght=900.
"""

from __future__ import annotations

import json
import subprocess
from pathlib import Path
from typing import Any

import pathops
from fontTools.pens.boundsPen import BoundsPen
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
        c1_low = _move_spans(c1, [(0, 7)], y_c6_top - c1[0][1][0][1])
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
        left_leg = _move_spans(c0, [(0, 7)], y_c4_top - c0[0][1][0][1])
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
        c1_low = _move_spans(c1, [(0, 7)], y_c6_top - c1[0][1][0][1])
        right = [right_top, c2_short, c6, c7, c1_low]
        return left, right

    raise ValueError(f"Unsupported VF style: {style}")


def _extract_static_2bar(
    style: str,
    contours: list[list[tuple[str, tuple[Any, ...]]]],
) -> tuple[list[list[tuple[str, tuple[Any, ...]]]], list[list[tuple[str, tuple[Any, ...]]]]]:
    if style == "woodblock":
        left_hole = _poly([(142, 771), (386, 771), (386, 539), (142, 539)])
        right_hole = _poly([(601, 771), (837, 771), (837, 539), (601, 539)])
        return [contours[4], left_hole], [contours[5], right_hole]
    if style == "regular":
        left_hole = contours[1][:6] + contours[2][7:14] + [("closePath", ())]
        right_hole = contours[4][:8] + contours[5][8:14] + [("closePath", ())]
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


MEN_SLOPES: dict[str, tuple[float, float]] = {
    "woodblock": (0.0, 0.0),
    "pen-writing": (0.079, 0.074),
    "regular": (0.150, 0.148),
    "fangsong": (0.112, 0.112),
}
SI_TOP_SLOPES: dict[str, float] = {
    "woodblock": 0.0,
    "pen-writing": 0.063,
    "regular": 0.112,
    "fangsong": 0.075,
}


def _bar_slope(pts: list[tuple[float, float]]) -> float:
    xs = [p[0] for p in pts]
    x0, x1 = min(xs), max(xs)
    w = x1 - x0
    if w < 1.0:
        return 0.0
    left = [p for p in pts if p[0] <= x0 + 0.25 * w]
    right = [p for p in pts if p[0] >= x1 - 0.25 * w]
    lx = sum(p[0] for p in left) / len(left)
    ly = (min(p[1] for p in left) + max(p[1] for p in left)) / 2.0
    rx = sum(p[0] for p in right) / len(right)
    ry = (min(p[1] for p in right) + max(p[1] for p in right)) / 2.0
    return (ry - ly) / max(1.0, rx - lx)


def _extract_short_yi(
    tt: TTFont,
    style: str,
    target_x0: float,
    target_x1: float,
    target_y_mid: float,
    target_slope: float,
    donor: tuple[str, int] | None = None,
) -> list[tuple[str, tuple[Any, ...]]]:
    """Fit a native horizontal bar horizontally, retaining its vertical stroke thickness and
    shearing cleanly to match the target 門 jamb's exact bar slope (preserving parallelity)."""
    gs = tt.getGlyphSet()
    ch, idx = donor if donor is not None else {
        "regular": ("言", 4),
        "woodblock": ("言", 2),
        "fangsong": ("言", 2),
        "pen-writing": ("言", 2),
    }[style]
    rp = RecordingPen()
    gs[tt.getBestCmap()[ord(ch)]].draw(rp)
    contours = _split_contours(rp.value)
    src = contours[idx]
    all_pts = [p for _, pts in src for p in pts]
    xs = [p[0] for p in all_pts]
    ys = [p[1] for p in all_pts]
    sx0, sx1 = min(xs), max(xs)
    sy0, sy1 = min(ys), max(ys)
    smid_x = (sx0 + sx1) / 2.0
    smid_y = (sy0 + sy1) / 2.0
    src_w = sx1 - sx0
    src_slope = 0.0 if style == "woodblock" else _bar_slope(all_pts)
    tgt_w = target_x1 - target_x0
    sx = min(1.0, tgt_w / max(1.0, src_w))
    tmid_x = (target_x0 + target_x1) / 2.0
    dy = target_y_mid - smid_y

    def move_pt(pt: tuple[float, float]) -> tuple[float, float]:
        x, y = pt
        nx = tmid_x + (x - smid_x) * sx
        ny = (y - src_slope * (x - smid_x)) + target_slope * (nx - tmid_x) + dy
        return (nx, ny)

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


def _move_spans(contour, spans, dy):
    """Translate whole native turns; stretch only the intervening straight edges."""
    return [(op, tuple((x, y + dy) for x, y in pts)
             if any(lo <= i < hi for lo, hi in spans) else pts)
            for i, (op, pts) in enumerate(contour)]


def _lower_bodies(style, contours):
    left, right = _extract_static_2bar(style, contours)
    # Each span ends on a native stem edge. No control-point threshold cuts
    # through a brush turn or changes the curvature of a horizontal stroke.
    cfg = {
        "regular": (-112, [(19, 44)], [(6, 13)], [(14, 41)], [(8, 14)]),
        "pen-writing": (-128, [(8, 17)], [(0, 1), (3, 4)], [(8, 17)], [(0, 1), (3, 4)]),
        "fangsong": (-120, [(7, 21)], [(5, 10)], [(20, 36)], [(0, 7)]),
        "woodblock": (-127, [(2, 8)], [(0, 2), (4, 5)], [(0, 7)], [(0, 2), (4, 5)]),
    }[style]
    dy, lo, li, ro, ri = cfg
    left = [_move_spans(left[0], lo, dy), _move_spans(left[1], li, dy)]
    right = [_move_spans(right[0], ro, dy), _move_spans(right[1], ri, dy)]
    if style == "regular":
        del right[0][12:14]  # redundant intermediate vertices on the shortened stem
        # Regular 門's right-of-コ vertical leans left as y drops (dx/dy ≈ 0.215); shift the
        # lowered top-right turn left along that slope so c0[43]->c0[44] stays collinear (no kink).
        left[0] = [
            (op, tuple((x - 22.0, y) for x, y in pts)) if 36 <= i < 44
            else (op, tuple((x - 11.0, y) for x, y in pts)) if 32 <= i < 36
            else (op, pts)
            for i, (op, pts) in enumerate(left[0])
        ]
        left[1] = [
            (op, tuple((x - 16.0, y) for x, y in pts)) if 6 <= i < 12
            else (op, pts)
            for i, (op, pts) in enumerate(left[1])
        ]
    if style == "fangsong":
        del left[0][6]  # intermediate vertex above the translated curve endpoint
        del right[0][35:37]  # the shortened straight outer stem
    return left, right


def _extract_static_detached_top(style, contours, tt):
    left, right = _lower_bodies(style, contours)
    slope_l, slope_r = MEN_SLOPES[style]
    bars = {
        "woodblock": ((85, 476, 795), (545, 929, 795)),
        "pen-writing": ((127, 433, 708), (537, 862, 723)),
        "regular": ((183, 480, 643), (562, 877, 689)),
        "fangsong": ((138, 471, 725), (543, 876, 731)),
    }[style]
    return (
        left + [_extract_short_yi(tt, style, *bars[0], slope_l)],
        right + [_extract_short_yi(tt, style, *bars[1], slope_r)],
    )


def _extract_static_open_top(style, contours, tt):
    left, right = _lower_bodies(style, contours)
    slope_l, slope_r = MEN_SLOPES[style]
    # Extend the outer jamb to the original height. The lower box keeps its
    # complete native turn; overlap lies inside the stem, never at an exposed cut.
    src_l, src_r = _static_jamb_sources(style, contours)
    if style == "regular":
        stem = src_l[0][:31] + [("lineTo", ((261, 606),)),
                               ("lineTo", ((251, 356),)), ("closePath", ())]
        bar = _extract_short_yi(tt, style, 200, 466, 643, slope_l, donor=("三", 2))
    elif style == "pen-writing":
        stem = src_l[0][:5] + [("lineTo", ((189, 670),))] + src_l[0][12:]
        bar = _extract_short_yi(tt, style, 155, 433, 708, slope_l)
    elif style == "fangsong":
        stem = src_l[0][:13] + [("lineTo", ((229, 664),)),
                               ("lineTo", ((213, -86),))] + src_l[0][30:]
        bar = _extract_short_yi(tt, style, 190, 471, 725, slope_l)
    else:
        stem = [("moveTo", ((85, 832),)), ("lineTo", ((85, -153),)),
                contours[4][9], ("lineTo", ((142, 771),)),
                ("lineTo", ((158, 794),)), ("closePath", ())]
        bar = _extract_short_yi(tt, style, 85, 476, 795, slope_l)
    overlap_x = {"regular": 240, "pen-writing": 170,
                 "fangsong": 215, "woodblock": 120}[style]
    left = _subtract_rect(left, (-200, -300, overlap_x, 1000))
    left = _subtract_rect(left, (-200, -300, 1200, 300))
    if style == "woodblock":
        # Remove the lowered c4[7] diagonal triangle sticking up at コ's top-left corner.
        left = _subtract_rect(left, (115, 667, 175, 725))
    left = _union_paths(_union_paths(left, [stem]), [bar])

    # The complete native 司 hook supplies a continuous top turn and stem.
    # Shorten its horizontal shaft while preserving its terminal, hook width, and exact 門 bar slope.
    rp = RecordingPen()
    tt.getGlyphSet()[tt.getBestCmap()[ord("司")]].draw(rp)
    idx = {"regular": 3, "pen-writing": 0, "fangsong": 0, "woodblock": 2}[style]
    hook = _split_contours(rp.value)[idx]
    def bounds(cs):
        pen = BoundsPen(None)
        for c in cs:
            for op, args in c:
                getattr(pen, op)(*args)
        return pen.bounds
    sx0, sy0, sx1, sy1 = bounds([hook])
    tx0, ty0, tx1, ty1 = bounds(src_r)
    # Preserve the outer 130 units, including the full hook and brush turn.
    anchor = sx1 - 130
    target_anchor = tx1 - 130
    y_scale = (ty1 - ty0) / (sy1 - sy0)
    si_slope = SI_TOP_SLOPES[style]
    top_lift = {"woodblock": 4.0, "fangsong": 12.0}.get(style, 0.0)
    def move(x, y):
        if x < anchor and y > 300:
            nx = tx0 + (x - sx0) * (target_anchor - tx0) / (anchor - sx0)
            y = y - si_slope * (x - anchor) + (slope_r / y_scale) * (nx - target_anchor)
        else:
            nx = x + tx1 - sx1
        ny = ty0 + (y - sy0) * y_scale
        if top_lift and y > 600:
            ny += top_lift
        return nx, ny
    hook = [(op, tuple(move(x, y) for x, y in pts)) for op, pts in hook]
    # Keep the lower 匚 and discard the duplicate right stem inside the overlap.
    inner_x = {"regular": 795, "pen-writing": 805, "fangsong": 793, "woodblock": 870}[style]
    lower = _subtract_rect(right, (inner_x, -300, 1200, 1000))
    lower = _subtract_rect(lower, (-200, -300, 1200, 300))
    if style == "woodblock":
        # Remove the lowered c5[6] top-left horn and c5[3] top-right fillet so 匚 meets the stem cleanly like Serif.
        lower = _subtract_rect(lower, (540, 667, 635, 725))
        lower = _subtract_rect(lower, (815, 667, 880, 725))
    right = _union_paths(lower, [hook])
    return left, right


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
    print(f"Wrote {OUT.relative_to(ROOT)} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
