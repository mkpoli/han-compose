"""Lift `{16}` (`⿲𠄌⺀⿲𠄌⺀㇂` / `&CDP-8D46;` / `&X-00016;` / `㇯鼠臼`) from `鼠` across all six faces.

Each face uses its own native `鼠` glyph, selecting the exact contours of the
lower component without altering any curves. Sans and Serif extract both
wght=400 and wght=900 VF masters for smooth weight matching.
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
OUT = ROOT / "js/src/shu-bottom-forms.json"

# Every face stores the lower component of 鼠 as clean contours separate from 臼.
BOTTOM_CONTOURS: dict[str, list[int]] = {
    "sans": [5, 6, 7, 8, 9, 10, 11, 12, 13],
    "serif": [4, 7, 8, 9, 10, 11, 12, 13, 15],
    "woodblock": [0, 1, 2, 3, 4],
    "regular": [0, 2, 3],
    "fangsong": [1, 2, 3, 4, 5, 6, 7],
    "pen-writing": [1, 2, 3, 4, 5, 6, 7],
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


def build() -> dict[str, list[list[list[Any]]]]:
    fonts_dir = _fonts_dir()
    out: dict[str, list[list[list[Any]]]] = {}
    for style, filename in FONT_FILES.items():
        tt = TTFont(fonts_dir / filename)
        upm = float(tt["head"].unitsPerEm)
        gn = tt.getBestCmap()[ord("鼠")]
        is_vf = "fvar" in tt
        gs_light = tt.getGlyphSet(location={"wght": 400}) if is_vf else tt.getGlyphSet()
        rp = RecordingPen()
        gs_light[gn].draw(rp)
        contours = _split_contours(rp.value)

        indices = BOTTOM_CONTOURS[style]
        light = _contours_to_compact([contours[i] for i in indices], style, upm)
        if is_vf:
            gs_heavy = tt.getGlyphSet(location={"wght": 900})
            rp_h = RecordingPen()
            gs_heavy[gn].draw(rp_h)
            contours_h = _split_contours(rp_h.value)
            heavy = _contours_to_compact([contours_h[i] for i in indices], style, upm)
            out[style] = [_merge_vf_compact(light, heavy)]
        else:
            out[style] = [light]
    return out


def main() -> None:
    data = build()
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {OUT} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
