"""Extract native Fangsong `𦈢` (U+26222) from `卸` (U+5378) contour 0 in ZhuqueFangsong.

ZhuqueFangsong lacks U+26222 (`𦈢`), causing `𦈢` and compounds such as `⿱爫𦈢` (issue #872)
to decompose into scattered `午`, `一`, and `𠃊` pieces. Native `卸` (`⿰𦈢卩`) carries `𦈢`
as a clean, standalone contour (`c0`).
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
OUT = ROOT / "js/src/u26222-fangsong.json"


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
    tpen = TransformPen(rec, (scale, 0, 0, scale, 0, 0))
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


def build() -> dict[str, list[list[list[Any]]]]:
    tt = TTFont(_fonts_dir() / "ZhuqueFangsong-v0.212-Regular.ttf")
    upm = float(tt["head"].unitsPerEm)
    rp = RecordingPen()
    tt.getGlyphSet()[tt.getBestCmap()[ord("卸")]].draw(rp)
    contours = _split_contours(rp.value)
    return {"fangsong": [_contours_to_compact([contours[0]], upm)]}


def main() -> None:
    data = build()
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {OUT.relative_to(ROOT)} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
