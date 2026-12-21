"""Lift gate-jamb forms from each face's native `門` across all six faces:

1. `⿸厂コ`, `⿹𠃌匚`, and `⿰⿸厂コ⿹𠃌匚` (3-bar gate jambs for 𢛀, 𱨷, etc.):
   native `門` with only the top half of each jamb's inner vertical stroke removed
   (between the top horizontal bar and the middle horizontal bar).
2. `⿾尸` (`#(-𠃌丨b一)`) and `⿰尸⿾尸` (`⿰尸#(-𠃌丨b一)`):
   native `門` with the middle horizontal bar removed (2-bar variant of 門).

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
    "pen-writing": ((375, 580, 445, 687), (530, 596, 599, 685)),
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


def _rect(x0: float, y0: float, x1: float, y1: float) -> list[tuple[str, tuple[Any, ...]]]:
    return _poly([(x0, y0), (x1, y0), (x1, y1), (x0, y1)])


def _splice_contour(
    contour: list[tuple[str, tuple[Any, ...]]],
    start_idx: int,
    end_idx: int,
) -> list[tuple[str, tuple[Any, ...]]]:
    return contour[: start_idx + 1] + contour[end_idx:]


def _subtract_rect(
    contours: list[list[tuple[str, tuple[Any, ...]]]],
    box: tuple[float, float, float, float],
) -> list[list[tuple[str, tuple[Any, ...]]]]:
    src = pathops.Path()
    pen = src.getPen()
    for c in contours:
        for op, args in c:
            getattr(pen, op)(*args)
    cutter = pathops.Path()
    cpen = cutter.getPen()
    x0, y0, x1, y1 = box
    cpen.moveTo((x0, y0))
    cpen.lineTo((x1, y0))
    cpen.lineTo((x1, y1))
    cpen.lineTo((x0, y1))
    cpen.closePath()
    diff = pathops.Path()
    pathops.difference([src], [cutter], diff.getPen())
    rp = RecordingPen()
    diff.draw(rp)
    return _split_contours(rp.value)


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
        # c0: left mid bar, c1: right mid bar, c2: right leg, c3: left 3-sided box, c4: right 3-sided box, c5: left leg
        c0, c1, c2, c3, c4, c5 = contours
        # Left c3 vertices: [0]=(xL, yTopOut), [1]=(xR, yTopOut), [2]=(xR, yBotOut), [3]=(xL, yBotOut),
        # [4]=(xL, yBotIn), [5]=(xIn, yBotIn), [6]=(xIn, yTopIn), [7]=(xL, yTopIn)
        xL, yTopOut = c3[0][1][0]
        xR = c3[1][1][0][0]
        yBotOut = c3[2][1][0][1]
        yBotIn = c3[4][1][0][1]
        xIn = c3[5][1][0][0]
        yTopIn = c3[6][1][0][1]
        yMidTop = c0[0][1][0][1]
        # Top bar (attaches to c5 = 厂) + lower right vertical + bottom bar (joins c0 = コ)
        left_top = _poly([(xL, yTopOut), (xR, yTopOut), (xR, yTopIn), (xL, yTopIn)])
        left_low = _poly([(xIn, yMidTop), (xR, yMidTop), (xR, yBotOut), (xL, yBotOut), (xL, yBotIn), (xIn, yBotIn)])
        left = [c5, left_top, c0, left_low]

        # Right c4 vertices: [0]=(xR, yTopOut), [1]=(xR, yTopIn), [2]=(xIn, yTopIn), [3]=(xIn, yBotIn),
        # [4]=(xR, yBotIn), [5]=(xR, yBotOut), [6]=(xL, yBotOut), [7]=(xL, yTopOut)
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
        # c0: left 厂, c1: right top+left-vertical, c2: right leg+hook, c3: left right-vertical+serif,
        # c4: left mid bar, c5: left bot bar, c6: right mid bar, c7: right bot bar
        c0, c1, c2, c3, c4, c5, c6, c7 = contours
        # Left: shift top corner serif of c3 (ops 0..4) down to sit on c4's top edge!
        y_c3_bar = c3[0][1][0][1]
        y_c4_top = c4[0][1][0][1]
        dy_l = y_c4_top - y_c3_bar
        c3_short = []
        for idx, (op, pts) in enumerate(c3):
            if idx <= 4:
                c3_short.append((op, tuple((x, y + dy_l) for x, y in pts)))
            else:
                c3_short.append((op, pts))
        left = [c0, c4, c5, c3_short]

        # Right: split c1 into top bar (ops 0..6 closed) and lower left vertical (from y_c6_top down to c1's foot ops 7..9)
        y_c6_top = c6[0][1][0][1]
        # c1[0]=(xL, yTop), c1[1..2]=(xL, yCap), c1[3]=(xIn, yTop), c1[4]=(xR, yTop), c1[5]=(xR, yBot), c1[6]=(xIn, yBot)
        xL = c1[0][1][0][0]
        xIn = c1[6][1][0][0]
        c1_top = c1[:7] + [("lineTo", ((xL, c1[6][1][0][1]),)), ("closePath", ())]
        c1_low = [("moveTo", ((xL, y_c6_top),)), ("lineTo", ((xIn, y_c6_top),))] + c1[7:]
        right = [c2, c1_top, c6, c7, c1_low]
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
        # ops 3..14 of 同's 口 outer contour: rising bar -> rounded 右拐彎 -> descending vertical
        dx, dy = -205.0, 195.0
        sub = c1[3:15]
        start_pt = c1[2][1][-1]
        end_pt = sub[-1][1][-1]
        # Close strictly inside the middle bar + right vertical stem (never entering the inner counter)
        cap: list[tuple[str, tuple[Any, ...]]] = [("moveTo", ((start_pt[0] + dx, start_pt[1] + dy),))]
        for op, pts in sub:
            cap.append((op, tuple((x + dx, y + dy) for x, y in pts)))
        cap.append(("lineTo", ((end_pt[0] + dx - 30.0, end_pt[1] + dy),)))
        cap.append(("lineTo", ((end_pt[0] + dx - 30.0, start_pt[1] + dy - 18.0),)))
        cap.append(("lineTo", ((start_pt[0] + dx, start_pt[1] + dy - 18.0),)))
        cap.append(("closePath", ()))
        return [cap]
    if style == "fangsong":
        # ops 8..14 of 同's 口 outer contour: Fangsong 橫折 shoulder press -> descending vertical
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
    if style == "pen-writing":
        # ops 4..8 of 同's 口 (c2) outer contour: rounded Kureedo 橫折 corner
        c2 = _split_contours(rp.value)[2]
        dx, dy = -234.0, 198.0
        sub = c2[4:9]
        start_pt = c2[3][1][-1]
        end_pt = sub[-1][1][-1]
        cap = [("moveTo", ((start_pt[0] + dx, start_pt[1] + dy),))]
        for op, pts in sub:
            cap.append((op, tuple((x + dx, y + dy) for x, y in pts)))
        cap.append(("lineTo", ((end_pt[0] + dx, end_pt[1] + dy - 22.0),)))
        cap.append(("lineTo", ((start_pt[0] + dx - 34.0, end_pt[1] + dy - 22.0),)))
        cap.append(("lineTo", ((start_pt[0] + dx - 34.0, start_pt[1] + dy),)))
        cap.append(("closePath", ()))
        return [cap]
    return []


def _extract_static_open_top(
    style: str,
    contours: list[list[tuple[str, tuple[Any, ...]]]],
    tt: TTFont,
) -> tuple[list[list[tuple[str, tuple[Any, ...]]]], list[list[tuple[str, tuple[Any, ...]]]]]:
    left_cut, right_cut = STATIC_TOP_INNER_CUTS[style]
    if style == "woodblock":
        left_src, right_src = [contours[4], contours[0], contours[1]], [contours[5], contours[2], contours[3]]
    elif style == "regular":
        left_src, right_src = [contours[0], contours[1], contours[2]], [contours[3], contours[4], contours[5]]
    elif style == "fangsong":
        left_src, right_src = [contours[1], contours[2]], [contours[0], contours[3]]
    elif style == "pen-writing":
        left_src, right_src = [contours[1], contours[3], contours[5]], [contours[0], contours[2], contours[4]]
    else:
        raise ValueError(f"Unsupported static style: {style}")
    left_res = _subtract_rect(left_src, left_cut)
    right_res = _subtract_rect(right_src, right_cut)
    if style in ("regular", "fangsong", "pen-writing"):
        cap = _extract_tong_corner_cap(tt, style)
        left_res = _union_paths(left_res, cap)
    return left_res, right_res


def build() -> dict[str, dict[str, list[list[list[Any]]]]]:
    fonts_dir = _fonts_dir()
    out: dict[str, dict[str, list[list[list[Any]]]]] = {
        "⿸厂コ": {},
        "⿹𠃌匚": {},
        "⿰⿸厂コ⿹𠃌匚": {},
        "⿾尸": {},
        "⿰尸⿾尸": {},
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
            # 3-bar open-top (⿸厂コ / ⿹𠃌匚)
            ol_l, or_l = _extract_vf_open_top_jambs(style, contours)
            open_l_c = _contours_to_compact(ol_l, style, upm)
            open_r_c = _contours_to_compact(or_l, style, upm)
            # 2-bar (⿰尸⿾尸)
            two_l_c = _contours_to_compact([contours[i] for i in SEPARATE_2BAR[style]["left"]], style, upm)
            two_r_c = _contours_to_compact([contours[i] for i in SEPARATE_2BAR[style]["right"]], style, upm)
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
            else:
                open_l, open_r, two_l, two_r = open_l_c, open_r_c, two_l_c, two_r_c
        else:
            ol_c, or_c = _extract_static_open_top(style, contours, tt)
            open_l = _contours_to_compact(ol_c, style, upm)
            open_r = _contours_to_compact(or_c, style, upm)
            tl_c, tr_c = _extract_static_2bar(style, contours)
            two_l = _contours_to_compact(tl_c, style, upm)
            two_r = _contours_to_compact(tr_c, style, upm)

        out["⿸厂コ"][style] = [open_l]
        out["⿹𠃌匚"][style] = [open_r]
        out["⿰⿸厂コ⿹𠃌匚"][style] = [open_l + open_r]
        out["⿾尸"][style] = [two_r]
        out["⿰尸⿾尸"][style] = [two_l + two_r]
    return out


def main() -> None:
    data = build()
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {OUT} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
