# /// script
# requires-python = ">=3.12"
# dependencies = ["fonttools>=4.55", "skia-pathops>=0.9,<1"]
# ///
"""Lift ⿻口丿 (史 minus 乀), ⿸⿻口丿乚 / &CDP-8BCB; (免 minus ⺈), and &CDP-89B9; (兔 minus ⺈ and 丶)
across all six composer faces.

Writes:
- `js/src/kou-pie-forms.json`: per-face outlines for `⿻口丿` and `⿸⿻口丿乚`, loaded with
  component forms so `⿻口丿`, `⿻丿口`, `⿸⿻口丿乚`, `⿸⿻丿口乚`, and compounds like
  `𤽪` (`⿰白⿱㇒⿸⿻口丿乚`), `𱽔` (`⿱艹⿸⿻口丿乚`), and `莵` draw from each face's native cuts.
- `data/custom-forms.json.gz`: adds `&CDP-8BCB;` for `woodblock`, `fangsong`, and `pen-writing`
  (preserving existing `sans`, `serif`, `regular` lifts) and `&CDP-89B9;` for all six faces.

Run from the repository root:
    uv run scripts/build_kou_pie_cuts.py --fonts cache/fonts
"""

from __future__ import annotations

import argparse
import gzip
import json
import math
from pathlib import Path
from typing import Any

import pathops
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
FORMS_OUT = ROOT / "js" / "src" / "kou-pie-forms.json"
CUSTOM_OUT = ROOT / "data" / "custom-forms.json.gz"

FACES: dict[str, tuple[str, str]] = {
    "sans": ("NotoSansCJKjp-VF-2.004.ttf", "Noto Sans CJK JP"),
    "serif": ("NotoSerifCJKjp-VF-2.003.ttf", "Noto Serif CJK JP"),
    "woodblock": ("NomNaTong-Regular-5.20.ttf", "Nôm Na Tống"),
    "regular": ("TW-Kai.ttf", "TW-Kai"),
    "fangsong": ("ZhuqueFangsong-v0.212-Regular.ttf", "Zhuque Fangsong"),
    "pen-writing": ("KureedoFull-Regular.ttf", "Kureedo"),
}


def _drop_tiny(path: pathops.Path, min_span: float = 25.0) -> pathops.Path:
    """Drop stray sub-contour fragments left behind by boolean difference."""
    out = pathops.Path()
    pen = out.getPen()
    for contour in path.contours:
        b = contour.bounds
        if b is None:
            continue
        if max(b[2] - b[0], b[3] - b[1]) >= min_span:
            contour.draw(pen)
    return out


def _diff(subj: pathops.Path, clips: list[pathops.Path]) -> pathops.Path:
    out = pathops.Path()
    pathops.difference([subj], clips, out.getPen())
    return _drop_tiny(out)


def _poly(pts: list[tuple[float, float]]) -> pathops.Path:
    p = pathops.Path()
    pen = p.getPen()
    pen.moveTo(pts[0])
    for x, y in pts[1:]:
        pen.lineTo((x, y))
    pen.closePath()
    return p


def _rect(x0: float, y0: float, x1: float, y1: float) -> pathops.Path:
    return _poly([(x0, y0), (x1, y0), (x1, y1), (x0, y1)])


def _split_contours(gs: Any, gname: str) -> list[list[tuple[str, tuple[Any, ...]]]]:
    rec = DecomposingRecordingPen(gs)
    gs[gname].draw(rec)
    contours: list[list[tuple[str, tuple[Any, ...]]]] = []
    cur: list[tuple[str, tuple[Any, ...]]] = []
    for op, args in rec.value:
        if op == "moveTo":
            if cur:
                contours.append(cur)
            cur = [(op, args)]
        else:
            cur.append((op, args))
    if cur:
        contours.append(cur)
    return contours


def _contour_bbox(ops: list[tuple[str, tuple[Any, ...]]]) -> tuple[float, float, float, float]:
    bp = BoundsPen(None)
    for op, args in ops:
        getattr(bp, op)(*args)
    assert bp.bounds is not None
    return bp.bounds


def _contours_to_path(contours: list[list[tuple[str, tuple[Any, ...]]]]) -> pathops.Path:
    p = pathops.Path()
    pen = p.getPen()
    for c in contours:
        for op, args in c:
            getattr(pen, op)(*args)
    return p


def _y_offset(style: str, upm: float) -> float:
    # Align TW-Kai (regular) and NomNaTong (woodblock) vertical metrics to the 1000-em / 880-ascent grid.
    if style == "regular":
        return 80.0 * upm / 1000.0
    if style == "woodblock":
        return 30.0 * upm / 1000.0
    return 0.0


def _normalize(path: pathops.Path, style: str, upm: float) -> pathops.Path:
    scale = 1000.0 / upm
    dy = _y_offset(style, upm) * scale
    out = pathops.Path()
    tpen = TransformPen(out.getPen(), (scale, 0, 0, scale, 0, dy))
    path.draw(tpen)
    return out


def _path_to_contours(path: pathops.Path) -> list[list[Any]]:
    rec = DecomposingRecordingPen(None)
    path.draw(rec)
    contours: list[list[Any]] = []
    ops: list[str] = []
    pts: list[float] = []
    for op, args in rec.value:
        if op == "moveTo":
            if ops:
                contours.append(["".join(ops), pts])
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
                contours.append(["".join(ops), pts])
                ops, pts = [], []
    if ops:
        contours.append(["".join(ops), pts])
    return contours


def _record_for(contours: list[list[Any]]) -> dict[str, Any]:
    xs = [pts[i] for _, pts in contours for i in range(0, len(pts), 2)]
    ys = [pts[i + 1] for _, pts in contours for i in range(0, len(pts), 2)]
    box = [min(xs), min(ys), max(xs), max(ys)]
    ink = 0.0
    for _, pts in contours:
        n = len(pts) // 2
        for i in range(n):
            x0, y0 = pts[2 * i], pts[2 * i + 1]
            x1, y1 = pts[2 * ((i + 1) % n)], pts[2 * ((i + 1) % n) + 1]
            ink += math.hypot(x1 - x0, y1 - y0)
    w = max(box[2] - box[0], 1.0)
    h = max(box[3] - box[1], 1.0)
    grid = [0.0] * 64
    for _, pts in contours:
        for i in range(0, len(pts), 2):
            ci = min(7, max(0, int((pts[i] - box[0]) / w * 8)))
            ri = min(7, max(0, int((box[3] - pts[i + 1]) / h * 8)))
            grid[ri * 8 + ci] = min(1.0, grid[ri * 8 + ci] + 0.25)
    feats = [
        1.0,
        box[0] / 1000.0,
        box[1] / 1000.0,
        box[2] / 1000.0,
        box[3] / 1000.0,
        math.log(max(ink, 1.0)) / 10.0,
        math.log(w / h),
        *grid,
    ]
    return {
        "ink": round(ink, 1),
        "o": len(contours),
        "f": [round(v, 4) for v in feats],
        "u": {},
        "P": [],
    }


def _cut_kou_pie(gs: Any, gname: str, style: str, upm: float) -> pathops.Path:
    """Cut ⿻口丿 from 史 by removing the right-sweeping 乀 stroke."""
    cs = _split_contours(gs, gname)
    boxes = [_contour_bbox(c) for c in cs]
    s = upm / 1000.0
    if style == "sans":
        # Contour 3 is the right-sweeping 乀.
        return _contours_to_path([cs[0], cs[1], cs[2]])
    if style == "serif":
        # Contour 0 is the right-sweeping 乀.
        return _contours_to_path([cs[1], cs[2], cs[3], cs[4]])

    # Non-Sans/Serif faces fuse 史 into 1 outer contour + 2 inner counters of 口.
    # Find the two inner counters of 口 (smaller than the outer contour).
    outer_idx = max(range(len(cs)), key=lambda i: (boxes[i][2] - boxes[i][0]) * (boxes[i][3] - boxes[i][1]))
    counters = sorted([boxes[i] for i in range(len(cs)) if i != outer_idx], key=lambda b: b[0])
    left_c, right_c = counters[0], counters[1]
    mouth_bot = min(left_c[1], right_c[1])
    stem_x = (left_c[2] + right_c[0]) / 2.0
    outer = boxes[outer_idx]

    # Cut off the right-sweeping 乀 below 口 and to the right of the sweeping 丿 leg, plus the
    # small upper-left starting tail of 乀 below 口's left wall.
    full = _contours_to_path(cs)
    dy = _y_offset(style, upm)
    # Build two clean cutting polygons in font coordinates:
    # 1) Lower-right sweep of 乀 to the right of the 丿 arc (from below 口's bottom down to outer bottom).
    # 2) Upper-left starting tail of 乀 protruding to the left of 丿 just below 口.
    if style == "regular":
        cut_r = _poly([
            (stem_x - 10 * s, mouth_bot - 110 * s),
            (outer[2] + 50 * s, mouth_bot - 110 * s),
            (outer[2] + 50 * s, outer[1] - 50 * s),
            (stem_x - 125 * s, outer[1] - 50 * s),
            (stem_x - 50 * s, mouth_bot - 220 * s),
        ])
        cut_l = _poly([
            (outer[0] - 50 * s, mouth_bot - 55 * s),
            (left_c[2] - 10 * s, mouth_bot - 55 * s),
            (left_c[2] - 50 * s, mouth_bot - 210 * s),
            (outer[0] - 50 * s, mouth_bot - 210 * s),
        ])
    elif style == "woodblock":
        cut_r = _poly([
            (stem_x - 5 * s, mouth_bot - 95 * s),
            (outer[2] + 50 * s, mouth_bot - 95 * s),
            (outer[2] + 50 * s, outer[1] - 50 * s),
            (stem_x - 110 * s, outer[1] - 50 * s),
            (stem_x - 35 * s, mouth_bot - 220 * s),
        ])
        cut_l = _poly([
            (outer[0] - 50 * s, mouth_bot - 60 * s),
            (left_c[2] - 12 * s, mouth_bot - 60 * s),
            (left_c[2] - 60 * s, mouth_bot - 220 * s),
            (outer[0] - 50 * s, mouth_bot - 220 * s),
        ])
    elif style == "fangsong":
        cut_r = _poly([
            (stem_x - 15 * s, mouth_bot - 115 * s),
            (outer[2] + 50 * s, mouth_bot - 115 * s),
            (outer[2] + 50 * s, outer[1] - 50 * s),
            (stem_x - 125 * s, outer[1] - 50 * s),
            (stem_x - 55 * s, mouth_bot - 245 * s),
        ])
        cut_l = _poly([
            (outer[0] - 50 * s, mouth_bot - 85 * s),
            (left_c[2] - 12 * s, mouth_bot - 85 * s),
            (left_c[2] - 80 * s, mouth_bot - 240 * s),
            (outer[0] - 50 * s, mouth_bot - 240 * s),
        ])
    else:  # pen-writing
        cut_r = _poly([
            (stem_x - 15 * s, mouth_bot - 110 * s),
            (outer[2] + 50 * s, mouth_bot - 110 * s),
            (outer[2] + 50 * s, outer[1] - 50 * s),
            (stem_x - 120 * s, outer[1] - 50 * s),
            (stem_x - 50 * s, mouth_bot - 230 * s),
        ])
        cut_l = _poly([
            (outer[0] - 50 * s, mouth_bot - 75 * s),
            (left_c[2] - 12 * s, mouth_bot - 75 * s),
            (left_c[2] - 72 * s, mouth_bot - 225 * s),
            (outer[0] - 50 * s, mouth_bot - 225 * s),
        ])
    _ = dy
    return _diff(full, [cut_r, cut_l])


def _cut_mian_body(gs: Any, gname: str, style: str, upm: float, drop_dot: bool = False) -> pathops.Path:
    """Cut ⿸⿻口丿乚 from 免 (detached top, &CDP-8BCB;) or 兔 (piercing top, &CDP-89B9;)."""
    cs = _split_contours(gs, gname)
    boxes = [_contour_bbox(c) for c in cs]
    s = upm / 1000.0
    if style == "sans":
        if not drop_dot:  # 免: drop ⺈ contours 3, 6, 7
            return _contours_to_path([cs[0], cs[1], cs[2], cs[4], cs[5]])
        # 兔: drop ⺈ (1, 5, 6) and 丶 (2)
        return _contours_to_path([cs[0], cs[3], cs[4], cs[7]])
    if style == "serif":
        if not drop_dot:  # 免: drop ⺈ contours 2, 3, 6
            return _contours_to_path([cs[0], cs[1], cs[4], cs[5], cs[7], cs[8], cs[9]])
        # 兔: drop ⺈ (4, 5, 6) and 丶 (3)
        return _contours_to_path([cs[0], cs[1], cs[2], cs[7], cs[8], cs[9]])

    # Non-Sans/Serif faces: optionally drop the 丶 contour on 兔, then strip ⺈ above 口.
    keep = list(cs)
    if drop_dot:
        # 丶 sits in the lower-right cavity of 乚 (small contour with x0 > 550*s, y1 < 300*s).
        keep = [c for c, b in zip(cs, boxes) if not (b[0] > 550 * s and b[3] < 300 * s and (b[2] - b[0]) < 260 * s)]
    full = _contours_to_path(keep)
    all_boxes = [_contour_bbox(c) for c in keep]
    x0 = min(b[0] for b in all_boxes)
    y0 = min(b[1] for b in all_boxes)
    x1 = max(b[2] for b in all_boxes)
    y1 = max(b[3] for b in all_boxes)
    # Find the two inner counters of 口 (y0 in 200..400*s, width < 300*s, height < 300*s).
    mouth_cs = [b for b in all_boxes if 150 * s < b[1] < 420 * s and (b[2] - b[0]) < 300 * s and (b[3] - b[1]) < 300 * s]
    mouth_cs.sort(key=lambda b: b[0])
    mouth_left = mouth_cs[0][0] - 75 * s
    mouth_top = max(b[3] for b in mouth_cs[:2]) + (38 * s if style == "regular" else 42 * s if style != "woodblock" else 60 * s)
    if drop_dot:
        # Keep the central piercing stub above 口's top bar (~55 units tall) for &CDP-89B9;.
        cx = (mouth_cs[0][2] + mouth_cs[1][0]) / 2.0
        cut_top = _rect(x0 - 50 * s, mouth_top + 60 * s, x1 + 50 * s, y1 + 50 * s)
        cut_top_l = _rect(x0 - 50 * s, mouth_top, cx - 42 * s, mouth_top + 65 * s)
        cut_top_r = _rect(cx + 42 * s, mouth_top, x1 + 50 * s, mouth_top + 65 * s)
        cut_ul = _rect(x0 - 50 * s, mouth_top - 160 * s, mouth_left, y1 + 50 * s)
        return _diff(full, [cut_top, cut_top_l, cut_top_r, cut_ul])
    cut_top = _rect(x0 - 50 * s, mouth_top, x1 + 50 * s, y1 + 50 * s)
    cut_ul = _rect(x0 - 50 * s, mouth_top - 160 * s, mouth_left, y1 + 50 * s)
    return _diff(full, [cut_top, cut_ul])


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fonts", type=Path, default=ROOT / "cache" / "fonts")
    args = parser.parse_args()

    forms_out: dict[str, dict[str, list[list[list[Any]]]]] = {"⿻口丿": {}, "⿸⿻口丿乚": {}}
    custom = json.loads(gzip.decompress(CUSTOM_OUT.read_bytes()))

    for style, (filename, face_name) in FACES.items():
        font = TTFont(args.fonts / filename)
        cmap = font.getBestCmap()
        gs = font.getGlyphSet(location={"wght": 400}) if "fvar" in font else font.getGlyphSet()
        upm = float(font["head"].unitsPerEm)

        kp = _path_to_contours(_normalize(_cut_kou_pie(gs, cmap[ord("史")], style, upm), style, upm))
        forms_out["⿻口丿"][style] = [kp]

        mian = _path_to_contours(_normalize(_cut_mian_body(gs, cmap[ord("免")], style, upm, drop_dot=False), style, upm))
        forms_out["⿸⿻口丿乚"][style] = [mian]

        if style not in ("sans", "serif", "regular"):
            custom.setdefault("forms", {}).setdefault(style, {})["&CDP-8BCB;"] = {
                "g": [mian],
                "record": _record_for(mian),
                "from": "免",
                "face": face_name,
            }

        tu = _path_to_contours(_normalize(_cut_mian_body(gs, cmap[ord("兔")], style, upm, drop_dot=True), style, upm))
        custom.setdefault("forms", {}).setdefault(style, {})["&CDP-89B9;"] = {
            "g": [tu],
            "record": _record_for(tu),
            "from": "兔",
            "face": face_name,
        }

    FORMS_OUT.write_text(json.dumps(forms_out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {FORMS_OUT} ({list(forms_out)})")

    CUSTOM_OUT.write_bytes(gzip.compress(json.dumps(custom, ensure_ascii=False, separators=(",", ":")).encode("utf-8"), mtime=0))
    print(f"Updated {CUSTOM_OUT} with &CDP-8BCB; (missing faces) and &CDP-89B9; (all 6 faces)")


if __name__ == "__main__":
    main()
