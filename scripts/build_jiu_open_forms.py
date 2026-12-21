"""Extract native open-bottom `𦥑` (U+26951) outlines for the four non-Noto faces.

- `regular`: native `𦥑` from `TW-Kai-Ext-B.ttf` (absent from base `TW-Kai.ttf`).
- `pen-writing`: native `𦥑` from `KureedoFull-Regular.ttf` (prevents closed-bottom `裒` host reuse).
- `fangsong`: split open along the bottom bar of native `臼` in `ZhuqueFangsong-v0.212-Regular.ttf`
  (absent from `ZhuqueFangsong`, which otherwise falls back to a foreign Mingti glyph).
- `woodblock`: split open along the bottom bar of native `鼠` top `臼` in `NomNaTong-Regular-5.20.ttf`
  (replaces the thin Songti-style fallback glyph at U+26951 with genuine woodblock brush weight).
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
OUT = ROOT / "js/src/jiu-open-forms.json"


def _fonts_dir() -> Path:
    local = ROOT / "cache/fonts"
    if local.exists():
        return local
    common = subprocess.check_output(
        ["git", "-C", str(ROOT), "rev-parse", "--git-common-dir"], text=True
    ).strip()
    return (ROOT / common).resolve().parent / "cache/fonts"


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


def _split_woodblock_shu_top(fonts_dir: Path) -> list[list[Any]]:
    tt = TTFont(fonts_dir / "NomNaTong-Regular-5.20.ttf")
    upm = float(tt["head"].unitsPerEm)
    rp = RecordingPen()
    tt.getGlyphSet()[tt.getBestCmap()[ord("鼠")]].draw(rp)
    c = _split_contours(rp.value)[5]
    # [0] moveTo (718,452) -> [1..18] right half ending at (718,475)
    # [19] lineTo (242,475) -> [20..33] left half ending at (240,450) -> closePath to (718,452)
    right = [
        ("moveTo", ((535.0, 451.0),)),
        ("lineTo", ((718.0, 452.0),)),
        *c[1:19],
        ("lineTo", ((535.0, 475.0),)),
        ("closePath", ()),
    ]
    left = [
        ("moveTo", ((435.0, 475.0),)),
        *c[19:34],
        ("lineTo", ((435.0, 451.0),)),
        ("closePath", ()),
    ]
    return _contours_to_compact([left, right], "woodblock", upm)


def _split_fangsong_jiu(fonts_dir: Path) -> list[list[Any]]:
    tt = TTFont(fonts_dir / "ZhuqueFangsong-v0.212-Regular.ttf")
    upm = float(tt["head"].unitsPerEm)
    rp = RecordingPen()
    tt.getGlyphSet()[tt.getBestCmap()[ord("臼")]].draw(rp)
    c = _split_contours(rp.value)[0]
    # [0..36] left half ending at (366,88); [37] lineTo (487,96); [38] lineTo (570,104)
    # [39..85] right half ending at (656,58); [86] qCurveTo ((422,53),(262,38)); [87..89] left foot
    left = [
        *c[0:37],
        ("lineTo", ((430.0, 92.0),)),
        ("lineTo", ((430.0, 49.0),)),
        ("lineTo", ((262.0, 38.0),)),
        *c[87:],
    ]
    right = [
        ("moveTo", ((535.0, 101.0),)),
        *c[38:86],
        ("lineTo", ((535.0, 54.0),)),
        ("closePath", ()),
    ]
    return _contours_to_compact([left, right], "fangsong", upm)


def _native_glyph(fonts_dir: Path, filename: str, style: str, ch: str) -> list[list[Any]]:
    tt = TTFont(fonts_dir / filename)
    upm = float(tt["head"].unitsPerEm)
    rp = RecordingPen()
    tt.getGlyphSet()[tt.getBestCmap()[ord(ch)]].draw(rp)
    return _contours_to_compact(_split_contours(rp.value), style, upm)


def build() -> dict[str, list[list[list[Any]]]]:
    fonts_dir = _fonts_dir()
    return {
        "woodblock": [_split_woodblock_shu_top(fonts_dir)],
        "fangsong": [_split_fangsong_jiu(fonts_dir)],
        "regular": [_native_glyph(fonts_dir, "TW-Kai-Ext-B.ttf", "regular", "𦥑")],
        "pen-writing": [_native_glyph(fonts_dir, "KureedoFull-Regular.ttf", "pen-writing", "𦥑")],
    }


def main() -> None:
    data = build()
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {OUT} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
