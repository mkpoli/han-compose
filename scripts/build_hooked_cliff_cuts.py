"""Lift `{84}` (㇯㇯虍⺊七 / &CDP-88E2; / &X-00083; / #(-乛丿)) and `{13}` (㇯虍七 / &GT-K00880; / &X-00013;) from `虍` across all six faces.

Each face uses its own font glyph `虍` with exact curve-preserving contour
selection or surgical segment splicing along the natural bar/leg junctions.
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
OUT = ROOT / "js/src/hooked-cliff-forms.json"

# Noto Sans & Serif already store ⺊, {84}, and 七 as separate contours in 虍.
SEPARATE_CONTOURS: dict[str, dict[str, list[int]]] = {
    "sans": {"⺊": [0, 2], "{84}": [1, 5, 6], "{13}": [0, 1, 2, 5, 6]},
    "serif": {"⺊": [4, 6], "{84}": [2, 3, 5], "{13}": [2, 3, 4, 5, 6]},
}

# For brush/pen/woodblock fonts, ⺊ (and 七 in woodblock) connect to c0 at exact
# junction vertices; splicing out the inclusive (start_idx, end_idx) sub-runs
# removes them cleanly without resampling any remaining curve.
BU_RANGE: dict[str, tuple[int, int]] = {
    "regular": (0, 32),
    "fangsong": (13, 35),
    "pen-writing": (8, 22),
    "woodblock": (10, 20),
}
SPLICES: dict[str, dict[str, list[tuple[int, int]]]] = {
    "regular": {
        "{13}": [],
        "{84}": [BU_RANGE["regular"]],
    },
    "fangsong": {
        "{13}": [],
        "{84}": [BU_RANGE["fangsong"]],
    },
    "pen-writing": {
        "{13}": [],
        "{84}": [BU_RANGE["pen-writing"]],
    },
    "woodblock": {
        # [30] qCurveTo ... (224, 140) -> [58] lineTo (228, 176)
        "{13}": [(30, 58)],
        "{84}": [BU_RANGE["woodblock"], (30, 58)],
    },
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


def _splice_contour(
    contour: list[tuple[str, tuple[Any, ...]]],
    splices: list[tuple[int, int]],
) -> list[tuple[str, tuple[Any, ...]]]:
    if not splices:
        return contour
    out: list[tuple[str, tuple[Any, ...]]] = []
    skip_ranges = sorted(splices)
    i = 0
    n = len(contour)
    while i < n:
        out.append(contour[i])
        jumped = False
        for start_idx, end_idx in skip_ranges:
            if i == start_idx:
                i = end_idx
                jumped = True
                break
        if not jumped:
            i += 1
    return out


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


def _extract_subcontour(
    contour: list[tuple[str, tuple[Any, ...]]],
    start_idx: int,
    end_idx: int,
) -> list[tuple[str, tuple[Any, ...]]]:
    """Extract the spliced-out sub-run [start_idx..end_idx] as a closed contour."""
    start_pt = contour[start_idx][1][-1]
    sub: list[tuple[str, tuple[Any, ...]]] = [("moveTo", (start_pt,))]
    sub.extend(contour[start_idx + 1 : end_idx + 1])
    sub.append(("closePath", ()))
    return sub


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


def build() -> dict[str, dict[str, list[list[list[Any]]]]]:
    fonts_dir = _fonts_dir()
    out: dict[str, dict[str, list[list[list[Any]]]]] = {"{84}": {}, "{13}": {}, "⿱⺊{84}": {}}
    for style, filename in FONT_FILES.items():
        tt = TTFont(fonts_dir / filename)
        upm = float(tt["head"].unitsPerEm)
        gn = tt.getBestCmap()[ord("虍")]
        is_vf = "fvar" in tt
        gs_light = tt.getGlyphSet(location={"wght": 400}) if is_vf else tt.getGlyphSet()
        rp = RecordingPen()
        gs_light[gn].draw(rp)
        contours = _split_contours(rp.value)

        if style in SEPARATE_CONTOURS:
            bu_l = _contours_to_compact([contours[i] for i in SEPARATE_CONTOURS[style]["⺊"]], style, upm)
            cliff_l = _contours_to_compact([contours[i] for i in SEPARATE_CONTOURS[style]["{84}"]], style, upm)
            hu_l = _contours_to_compact([contours[i] for i in SEPARATE_CONTOURS[style]["{13}"]], style, upm)
            if is_vf:
                gs_heavy = tt.getGlyphSet(location={"wght": 900})
                rp_h = RecordingPen()
                gs_heavy[gn].draw(rp_h)
                contours_h = _split_contours(rp_h.value)
                bu = _merge_vf_compact(bu_l, _contours_to_compact([contours_h[i] for i in SEPARATE_CONTOURS[style]["⺊"]], style, upm))
                cliff = _merge_vf_compact(cliff_l, _contours_to_compact([contours_h[i] for i in SEPARATE_CONTOURS[style]["{84}"]], style, upm))
                hu = _merge_vf_compact(hu_l, _contours_to_compact([contours_h[i] for i in SEPARATE_CONTOURS[style]["{13}"]], style, upm))
            else:
                bu, cliff, hu = bu_l, cliff_l, hu_l
            out["{84}"][style] = [cliff]
            out["{13}"][style] = [hu]
            out["⿱⺊{84}"][style] = [bu, cliff]
        else:
            c0 = contours[0]
            cliff = _contours_to_compact([_splice_contour(c0, SPLICES[style]["{84}"])], style, upm)
            hu = _contours_to_compact([_splice_contour(c0, SPLICES[style]["{13}"])], style, upm)
            bu = _contours_to_compact([_extract_subcontour(c0, *BU_RANGE[style])], style, upm)
            out["{84}"][style] = [cliff]
            out["{13}"][style] = [hu]
            out["⿱⺊{84}"][style] = [bu, cliff]
    return out


def main() -> None:
    data = build()
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {OUT} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
