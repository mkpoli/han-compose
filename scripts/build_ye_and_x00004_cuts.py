# /// script
# requires-python = ">=3.12"
# dependencies = ["fonttools>=4.55", "skia-pathops>=0.9,<1"]
# ///
"""Cut ㇯业一 (业 minus its bottom 一) and &X-00004; across all six composer faces.

Writes:
- `js/src/ye-minus-yi-forms.json`: per-face outlines of `㇯业一`, loaded with component forms so
  `㇯业一` and `⿱㇯业一冖` draw from each face's own `业` glyph instead of composing `⿻⿰丨丨丷`.
- `data/custom-forms.json.gz`: adds `&X-00004;` cuts for `serif`, `woodblock`, `regular`,
  `fangsong`, and `pen-writing` alongside the existing `sans` cut (preserving all other forms,
  hosts, and aliases).

Run from the repository root:
    uv run scripts/build_ye_and_x00004_cuts.py --fonts cache/fonts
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
YE_OUT = ROOT / "js" / "src" / "ye-minus-yi-forms.json"
CUSTOM_OUT = ROOT / "data" / "custom-forms.json.gz"

FACES: dict[str, tuple[str, str]] = {
    "sans": ("NotoSansCJKjp-VF-2.004.ttf", "Noto Sans CJK JP"),
    "serif": ("NotoSerifCJKjp-VF-2.003.ttf", "Noto Serif CJK JP"),
    "woodblock": ("NomNaTong-Regular-5.20.ttf", "Nôm Na Tống"),
    "regular": ("TW-Kai.ttf", "TW-Kai"),
    "fangsong": ("ZhuqueFangsong-v0.212-Regular.ttf", "Zhuque Fangsong"),
    "pen-writing": ("KureedoFull-Regular.ttf", "Kureedo"),
}


def _rect(x0: float, y0: float, x1: float, y1: float) -> pathops.Path:
    p = pathops.Path()
    pen = p.getPen()
    pen.moveTo((x0, y0))
    pen.lineTo((x1, y0))
    pen.lineTo((x1, y1))
    pen.lineTo((x0, y1))
    pen.closePath()
    return p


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


def _cut_ye_minus_yi(gs: Any, gname: str, upm: float) -> pathops.Path:
    cs = _split_contours(gs, gname)
    boxes = [_contour_bbox(c) for c in cs]
    # Sans and Serif draw 业 as 5 separate contours; drop the lowest (bottom 一).
    if len(cs) == 5:
        bar_idx = min(range(len(cs)), key=lambda i: boxes[i][3])
        p = pathops.Path()
        pen = p.getPen()
        for i, c in enumerate(cs):
            if i == bar_idx:
                continue
            for op, args in c:
                getattr(pen, op)(*args)
        return p

    # Brush/woodblock faces merge the two verticals with the bottom 一; clip above the wide bar.
    merged_idx = max(range(len(cs)), key=lambda i: boxes[i][2] - boxes[i][0])
    mp = pathops.Path()
    mpen = mp.getPen()
    for op, args in cs[merged_idx]:
        getattr(mpen, op)(*args)
    assert mp.bounds is not None
    y0, y1 = mp.bounds[1], mp.bounds[3]
    y_cut = y0
    for step in range(1, 150):
        y = y0 + (y1 - y0) * (step / 300.0)
        strip = _rect(-200, y, upm + 400, y + 3)
        inter = pathops.op(mp, strip, pathops.PathOp.INTERSECTION)
        if not inter.bounds:
            continue
        if (inter.bounds[2] - inter.bounds[0]) > 0.42 * upm:
            y_cut = y + 3
        elif y_cut > y0:
            break
    merged_cut = pathops.op(mp, _rect(-200, y_cut, upm + 400, upm + 400), pathops.PathOp.INTERSECTION)
    res = pathops.Path()
    rpen = res.getPen()
    for sub in merged_cut.contours:
        sp = pathops.Path()
        sub.draw(sp.getPen())
        if sp.bounds and (sp.bounds[3] - sp.bounds[1]) > 0.25 * upm:
            sub.draw(rpen)
    for i, c in enumerate(cs):
        if i == merged_idx:
            continue
        for op, args in c:
            getattr(rpen, op)(*args)
    return res


def _cut_meng_top(gs: Any, gname: str, upm: float) -> pathops.Path:
    cs = _split_contours(gs, gname)
    p = pathops.Path()
    pen = p.getPen()
    for c in cs:
        if _contour_bbox(c)[3] > 0.60 * upm:
            for op, args in c:
                getattr(pen, op)(*args)
    return p


def _compose_fangsong_x00004(gs: Any, cmap: dict[int, str], upm: float, _ye_cut: pathops.Path) -> pathops.Path:
    """Join the native 叢 top to 勞's shallow 冖 in Zhuque Fangsong v0.212."""
    # Follow the two stem boundaries in contour 0, excluding 叢's horizontal
    # bar and body. A horizontal clip would retain the bar's raised right end.
    ye_cs = _split_contours(gs, cmap[ord("叢")])
    top = pathops.Path()
    tpen = top.getPen()
    for start, end in ((53, 60), (61, 69)):
        x, y = ye_cs[0][start][1][-1]
        tpen.moveTo((x, y - 20))
        for op, args in ye_cs[0][start + 1:end + 1]:
            getattr(tpen, op)(*args)
        x, y = ye_cs[0][end][1][-1]
        tpen.lineTo((x, y - 20))
        tpen.closePath()
    for i in (2, 4):
        for op, args in ye_cs[i]:
            getattr(tpen, op)(*args)

    # 勞 joins 冖 to both the left 火 and 力 in contour 0. Bridge only their
    # attachment points; retain the cover's curves, slant, and short hooks.
    mi_cs = _split_contours(gs, cmap[ord("勞")])
    mi_p = pathops.Path()
    mpen = mi_p.getPen()
    mpen.moveTo((456, 336))
    for op, args in mi_cs[0][34:51]:
        getattr(mpen, op)(*args)
    mpen.lineTo((200, 364))
    for op, args in mi_cs[0][90:107]:
        getattr(mpen, op)(*args)
    mpen.closePath()
    mb = mi_p.bounds
    tb = top.bounds
    assert mb is not None and tb is not None

    # Preserve the cut's ink box (122, 437.72, 912, 835). The top stays at
    # native scale; scale 冖 uniformly, preserving its stroke proportions.
    # The extra 20 units at each stem's foot overlap the bar before union.
    mi_scale = 790.0 / (mb[2] - mb[0])
    top_dy = 835.0 - tb[3]
    top_s = pathops.Path()
    top.draw(TransformPen(top_s.getPen(), (1, 0, 0, 1, 0, top_dy)))
    mi_s = pathops.Path()
    mi_p.draw(TransformPen(mi_s.getPen(), (
        mi_scale, 0, 0, mi_scale, 122.0 - mb[0] * mi_scale, 437.72 - mb[1] * mi_scale,
    )))
    return pathops.op(top_s, mi_s, pathops.PathOp.UNION)


def _normalize(path: pathops.Path, style: str, upm: float) -> pathops.Path:
    scale = 1000.0 / upm
    dy = 60.0 if style == "regular" else 0.0
    if scale == 1.0 and dy == 0.0:
        return path
    out = pathops.Path()
    path.draw(TransformPen(out.getPen(), (scale, 0, 0, scale, 0, dy)))
    return out


def _path_to_contours(path: pathops.Path) -> list[list[Any]]:
    """Serialize a pathops.Path to han-compose `[ops, flat_points]` contour pairs."""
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


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fonts", type=Path, default=ROOT / "cache" / "fonts")
    args = parser.parse_args()

    ye_forms: dict[str, list[list[list[Any]]]] = {}
    x4_entries: dict[str, dict[str, Any]] = {}

    for style, (filename, face_name) in FACES.items():
        font = TTFont(args.fonts / filename)
        cmap = font.getBestCmap()
        gs = font.getGlyphSet(location={"wght": 400}) if "fvar" in font else font.getGlyphSet()
        upm = float(font["head"].unitsPerEm)

        ye_path = _normalize(_cut_ye_minus_yi(gs, cmap[ord("业")], upm), style, upm)
        ye_forms[style] = [_path_to_contours(ye_path)]

        if style == "sans":
            continue
        if ord("䝉") in cmap:
            x4_path = _normalize(_cut_meng_top(gs, cmap[ord("䝉")], upm), style, upm)
            source_char = "䝉"
        else:
            raw_ye = _cut_ye_minus_yi(gs, cmap[ord("业")], upm)
            x4_path = _normalize(_compose_fangsong_x00004(gs, cmap, upm, raw_ye), style, upm)
            source_char = "叢勞"
        contours = _path_to_contours(x4_path)
        x4_entries[style] = {
            "g": [contours],
            "record": _record_for(contours),
            "from": source_char,
            "face": face_name,
        }

    YE_OUT.write_text(json.dumps(ye_forms, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {YE_OUT} ({len(ye_forms)} faces)")

    custom = json.loads(gzip.decompress(CUSTOM_OUT.read_bytes()))
    for style, entry in x4_entries.items():
        custom.setdefault("forms", {}).setdefault(style, {})["&X-00004;"] = entry
    CUSTOM_OUT.write_bytes(gzip.compress(json.dumps(custom, ensure_ascii=False, separators=(",", ":")).encode("utf-8"), mtime=0))
    print(f"Updated {CUSTOM_OUT} with &X-00004; for {list(x4_entries)}")


if __name__ == "__main__":
    main()
