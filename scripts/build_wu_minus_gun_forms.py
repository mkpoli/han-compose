"""Build the `㇯巫丨` (`巫` without its central vertical) form across all six faces.

Each face outputs a single group containing all contours of `巫` with its central vertical
stroke removed (upper bar, lower bar, and both `人` strokes).

Sans and Serif include both `wght=400` and `wght=900` VF masters.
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
OUT = ROOT / "js/src/wu-minus-gun-forms.json"

FONT_FILES = {
    "sans": "NotoSansCJKjp-VF-2.004.ttf",
    "serif": "NotoSerifCJKjp-VF-2.003.ttf",
    "woodblock": "NomNaTong-Regular-5.20.ttf",
    "fangsong": "ZhuqueFangsong-v0.212-Regular.ttf",
    "regular": "TW-Kai.ttf",
    "pen-writing": "KureedoFull-Regular.ttf",
}

# Contour indices kept after dropping the standalone central vertical in the two VFs.
VF_KEEP: dict[str, list[int]] = {
    "sans": [0, 1, 3, 4, 5, 6],
    "serif": [3, 0, 2, 4, 5, 6],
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


def _subcontour(
    contour: list[tuple[str, tuple[Any, ...]]],
    start_idx: int,
    end_idx: int,
    extra: list[tuple[str, tuple[Any, ...]]] | None = None,
) -> list[tuple[str, tuple[Any, ...]]]:
    start_pt = contour[start_idx][1][-1]
    sub: list[tuple[str, tuple[Any, ...]]] = [("moveTo", (start_pt,))]
    sub.extend(contour[start_idx + 1 : end_idx + 1])
    if extra:
        sub.extend(extra)
    sub.append(("closePath", ()))
    return sub


def _bridged_contour(
    contour: list[tuple[str, tuple[Any, ...]]],
    first_end: int,
    second_start: int,
    second_end: int,
    bridge_to_end_of_second_start: bool = False,
) -> list[tuple[str, tuple[Any, ...]]]:
    sub: list[tuple[str, tuple[Any, ...]]] = list(contour[: first_end + 1])
    if bridge_to_end_of_second_start:
        sub.append(("lineTo", (contour[second_start][1][-1],)))
        sub.extend(contour[second_start + 1 : second_end + 1])
    else:
        sub.extend(contour[second_start : second_end + 1])
    sub.append(("closePath", ()))
    return sub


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


def _extract_static_contours(
    style: str,
    cs: list[list[tuple[str, tuple[Any, ...]]]],
) -> list[list[tuple[str, tuple[Any, ...]]]]:
    if style == "woodblock":
        # c0 = left 人; c1 = 工 + right 人 merged.
        c0, c1 = cs[0], cs[1]
        top_bar = _subcontour(c1, 17, 25)
        bottom_bar = _bridged_contour(c1, 3, 27, 31)
        right_ren = _subcontour(c1, 4, 16)
        return [top_bar, bottom_bar, c0, right_ren]
    if style == "regular":
        # c0 = 工; c1 = left 人; c2 = right 人.
        c0, c1, c2 = cs[0], cs[1], cs[2]
        top_bar = _subcontour(c0, 44, 68, extra=[("lineTo", (c0[0][1][0],))])
        bottom_bar = _subcontour(c0, 7, 39)
        return [top_bar, bottom_bar, c1, c2]
    if style == "fangsong":
        # c0 = 工 + right 人 merged; c1 = left 人.
        c0, c1 = cs[0], cs[1]
        top_bar = _subcontour(c0, 14, 37)
        bottom_bar = _bridged_contour(c0, 9, 70, 87, bridge_to_end_of_second_start=True)
        right_ren = _subcontour(c0, 42, 69)
        return [top_bar, bottom_bar, c1, right_ren]
    if style == "pen-writing":
        # c0 = 工; c1 = right 人; c2 = left 人.
        c0, c1, c2 = cs[0], cs[1], cs[2]
        top_bar = _subcontour(c0, 7, 21)
        bottom_bar = _bridged_contour(c0, 6, 22, 28, bridge_to_end_of_second_start=True)
        return [top_bar, bottom_bar, c2, c1]
    raise ValueError(f"Unsupported static style: {style}")


def build() -> dict[str, list[list[list[Any]]]]:
    fonts_dir = _fonts_dir()
    out: dict[str, list[list[list[Any]]]] = {}
    for style, filename in FONT_FILES.items():
        tt = TTFont(fonts_dir / filename)
        upm = float(tt["head"].unitsPerEm)
        cmap = tt.getBestCmap()
        gname = cmap[ord("巫")]
        if style in VF_KEEP:
            keep = VF_KEEP[style]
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
            kept = _extract_static_contours(style, cs)
            out[style] = [_contours_to_compact(kept, upm)]
    return out


def main() -> None:
    data = build()
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {OUT.relative_to(ROOT)} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
