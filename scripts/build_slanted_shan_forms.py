"""Build the slanted 山 (斜山) component variant across all six faces.

Each face outputs a single group containing the native left-side slanted 山 (rising bottom stroke,
提) contours:
- sans / serif: from native `屿` (Noto Sans/Serif CJK JP draw `屿` with a rising-base 山, whereas
  `岐` uses a flat base), with both `wght=400` and `wght=900` VF masters.
- woodblock / fangsong / regular / pen-writing: from native `岐`, whose left 山 is drawn as a
  single rising-base contour in each face's own design.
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
OUT = ROOT / "js/src/slanted-shan-forms.json"

FONT_FILES = {
    "sans": "NotoSansCJKjp-VF-2.004.ttf",
    "serif": "NotoSerifCJKjp-VF-2.003.ttf",
    "woodblock": "NomNaTong-Regular-5.20.ttf",
    "fangsong": "ZhuqueFangsong-v0.212-Regular.ttf",
    "regular": "TW-Kai.ttf",
    "pen-writing": "KureedoFull-Regular.ttf",
}

# (donor char, contour indices) per face.
SPECS: dict[str, tuple[str, list[int], bool]] = {
    "sans": ("屿", [4, 5, 6, 7], True),
    "serif": ("屿", [0, 1, 2, 3, 4], True),
    "woodblock": ("岐", [0], False),
    "fangsong": ("岐", [1], False),
    "regular": ("岐", [2], False),
    "pen-writing": ("岐", [1], False),
}


def _fonts_dir() -> Path:
    local = ROOT / "cache/fonts"
    if local.exists():
        return local
    common = subprocess.check_output(
        ["git", "-C", str(ROOT), "rev-parse", "--git-common-dir"], text=True
    ).strip()
    return (ROOT / common).resolve().parent / "cache/fonts"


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
    upm: float,
) -> list[list[Any]]:
    scale = 1000.0 / upm
    rec = DecomposingRecordingPen(None)
    tpen = TransformPen(rec, (scale, 0, 0, scale, 0.0, 0.0))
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


def _merge_vf_compact(light: list[list[Any]], heavy: list[list[Any]]) -> list[list[Any]]:
    if len(light) != len(heavy):
        raise ValueError(f"VF contour count mismatch: {len(light)} vs {len(heavy)}")
    merged: list[list[Any]] = []
    for (ops_l, pts_l), (ops_h, pts_h) in zip(light, heavy):
        if ops_l != ops_h or len(pts_l) != len(pts_h):
            raise ValueError(
                f"VF contour topology mismatch: {ops_l} ({len(pts_l)}) vs {ops_h} ({len(pts_h)})"
            )
        merged.append([ops_l, pts_l, pts_h])
    return merged


def build() -> dict[str, list[list[list[Any]]]]:
    fonts_dir = _fonts_dir()
    out: dict[str, list[list[list[Any]]]] = {}
    for style, filename in FONT_FILES.items():
        donor, keep, is_vf = SPECS[style]
        tt = TTFont(fonts_dir / filename)
        upm = float(tt["head"].unitsPerEm)
        cmap = tt.getBestCmap()
        gname = cmap[ord(donor)]
        if is_vf:
            gs_l = tt.getGlyphSet(location={"wght": 400})
            gs_h = tt.getGlyphSet(location={"wght": 900})
            rp_l, rp_h = RecordingPen(), RecordingPen()
            gs_l[gname].draw(rp_l)
            gs_h[gname].draw(rp_h)
            cs_l = _split_contours(rp_l.value)
            cs_h = _split_contours(rp_h.value)
            body = _merge_vf_compact(
                _contours_to_compact([cs_l[i] for i in keep], upm),
                _contours_to_compact([cs_h[i] for i in keep], upm),
            )
            out[style] = [body]
        else:
            gs = tt.getGlyphSet()
            rp = RecordingPen()
            gs[gname].draw(rp)
            cs = _split_contours(rp.value)
            out[style] = [_contours_to_compact([cs[i] for i in keep], upm)]
    return out


def main() -> None:
    data = build()
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {OUT.relative_to(ROOT)} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
