"""Lift gate-jamb forms `⿸厂コ` (left jamb of 𨳇), `⿹𠃌匚` (right jamb of 𨳇), and
`⿰⿸厂コ⿹𠃌匚` (full 𨳇 = [left, right]) from each face's native `門` across all six faces.

Each face removes only the middle horizontal bar of each jamb from its native `門`,
keeping outer outlines untouched and preserving `wght=400`/`wght=900` VF masters for
Noto Sans and Noto Serif.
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
OUT = ROOT / "js/src/gate-jamb-forms.json"

# Noto Sans & Serif already separate the middle bars into their own contours.
SEPARATE_CONTOURS: dict[str, dict[str, list[int]]] = {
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


def _extract_static_jambs(
    style: str,
    contours: list[list[tuple[str, tuple[Any, ...]]]],
) -> tuple[list[list[tuple[str, tuple[Any, ...]]]], list[list[tuple[str, tuple[Any, ...]]]]]:
    if style == "woodblock":
        # Merge lower+upper counters (c0+c1 for left, c2+c3 for right) while keeping outer c4/c5 untouched.
        left_hole = _poly([(160, 771), (386, 771), (386, 539), (142, 539), (142, 748)])
        right_hole = _poly([(615, 771), (837, 771), (837, 539), (601, 539), (601, 752)])
        return [contours[4], left_hole], [contours[5], right_hole]
    if style == "regular":
        # Merge lower+upper counters preserving every curve of the outer walls:
        # Left: c1[0..6] (bottom edge up right wall) + c2[7..13] (upper right wall around top to left wall)
        left_hole = contours[1][:7] + contours[2][7:14] + [("closePath", ())]
        # Right: c4[0..8] + c5[8..13]
        right_hole = contours[4][:9] + contours[5][8:14] + [("closePath", ())]
        return [contours[0], left_hole], [contours[3], right_hole]
    if style == "fangsong":
        # Splice out the inward middle-bar tooth from each counter (c2 for left, c3 for right).
        left_hole = _splice_contour(contours[2], 9, 17)
        right_hole = _splice_contour(contours[3], 6, 12)
        return [contours[1], left_hole], [contours[0], right_hole]
    if style == "pen-writing":
        # Merge lower+upper quad counters (c3+c5 for left, c2+c4 for right).
        left_hole = _poly([(380, 687), (368, 452), (189, 440), (189, 670)])
        right_hole = _poly([(807, 703), (805, 475), (603, 463), (597, 685)])
        return [contours[1], left_hole], [contours[0], right_hole]
    raise ValueError(f"Unsupported static style: {style}")


def build() -> dict[str, dict[str, list[list[list[Any]]]]]:
    fonts_dir = _fonts_dir()
    out: dict[str, dict[str, list[list[list[Any]]]]] = {
        "⿸厂コ": {},
        "⿹𠃌匚": {},
        "⿰⿸厂コ⿹𠃌匚": {},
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

        if style in SEPARATE_CONTOURS:
            left_l = _contours_to_compact([contours[i] for i in SEPARATE_CONTOURS[style]["left"]], style, upm)
            right_l = _contours_to_compact([contours[i] for i in SEPARATE_CONTOURS[style]["right"]], style, upm)
            if is_vf:
                gs_heavy = tt.getGlyphSet(location={"wght": 900})
                rp_h = RecordingPen()
                gs_heavy[gn].draw(rp_h)
                contours_h = _split_contours(rp_h.value)
                left = _merge_vf_compact(left_l, _contours_to_compact([contours_h[i] for i in SEPARATE_CONTOURS[style]["left"]], style, upm))
                right = _merge_vf_compact(right_l, _contours_to_compact([contours_h[i] for i in SEPARATE_CONTOURS[style]["right"]], style, upm))
            else:
                left, right = left_l, right_l
        else:
            left_c, right_c = _extract_static_jambs(style, contours)
            left = _contours_to_compact(left_c, style, upm)
            right = _contours_to_compact(right_c, style, upm)

        out["⿸厂コ"][style] = [left]
        out["⿹𠃌匚"][style] = [right]
        out["⿰⿸厂コ⿹𠃌匚"][style] = [left, right]
    return out


def main() -> None:
    data = build()
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {OUT} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
