# /// script
# requires-python = ">=3.12"
# dependencies = ["fonttools>=4.55", "numpy>=2", "pillow>=10", "resvg-py>=0.2"]
# ///
"""Lift high-precision disjoint contour cuts from non-Sans fonts into `data/custom-forms.json.gz`.

For every custom form in `forms.sans` cut from a single host character `H`, this script checks
each non-Sans face (`serif`, `woodblock`, `regular`, `fangsong`, `pen-writing`) that does not
yet have that form and contains `H`. It aligns the candidate face's `H` bounding box to Noto Sans's
`H` bounding box to match disjoint contours against the verified Sans cut mask, accepts only
high-precision / high-recall disjoint contour groups (never partial cuts of merged strokes), and
writes the native face outlines into `data/custom-forms.json.gz`.

Run from the repository root:
    uv run scripts/build_non_sans_disjoint_cuts.py --fonts cache/fonts
"""

from __future__ import annotations

import argparse
import base64
import gzip
import json
import math
import re
import struct
from io import BytesIO
from pathlib import Path
from typing import Any

import numpy as np
import resvg_py
from fontTools.pens.areaPen import AreaPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
CUSTOM_OUT = ROOT / "data" / "custom-forms.json.gz"

SANS_FONT = "NotoSansCJKjp-VF-2.004.ttf"
# Host glyphs where the target font draws a structurally different component variant
# or loses inner strokes (e.g. 多 vs 夛, 夹/小 vs 火, 吏 vs 央, リ vs 夕, 巨 vs E,
# 埶 vs 𣏾, 弓+冫 vs 弓, or partial 厂 cut) compared to the Serif reference.
SKIP_LIFTS: set[tuple[str, str]] = {
    ("sans", "&AJ1-21253;"),
    ("sans", "&CDP-857C;"),
    ("sans", "&CDP-85E0;"),
    ("sans", "&CDP-8670;"),
    ("sans", "&CDP-88B8;"),
    ("sans", "&CDP-8CD5;"),
    ("sans", "&MJ009496;"),
    ("sans", "&MJ014391;"),
    ("serif", "#(𠃍乀)"),
    ("serif", "&AJ1-01755;"),
    ("serif", "&AJ1-02413;"),
    ("serif", "&AJ1-14417;"),
    ("serif", "&AJ1-14542;"),
    ("serif", "&C1-5059;"),
    ("serif", "&C1-6B43;"),
    ("serif", "&CDP-8574;"),
    ("serif", "&CDP-85AE;"),
    ("serif", "&CDP-85CB;"),
    ("serif", "&CDP-85EF;"),
    ("serif", "&CDP-867A;"),
    ("serif", "&CDP-88C0;"),
    ("serif", "&CDP-8DB6;"),
    ("serif", "&GT-K02400;"),
    ("serif", "&MJ008880;"),
    ("serif", "&MJ008934;"),
    ("serif", "&MJ016747;"),
    ("serif", "&MJ022061;"),
    ("serif", "&MJ029807;"),
    ("serif", "&U-i002+9B32;"),
    ("serif", "&U-i013+864E;"),
    ("serif", "&U-v001+9B32;"),
    ("serif", "&U-v003+5A41;"),
    ("woodblock", "#(-丨㇅-丨𠃌)"),
    ("woodblock", "&AJ1-03790;"),
    ("woodblock", "&CDP-8D50;"),
    ("woodblock", "&CDP-8DB4;"),
    ("woodblock", "&CDP-8DD8;"),
    ("woodblock", "&X-00043;"),
    ("woodblock", "&X-00079;"),
    ("regular", "&A-IWDSU+777F;"),
    ("regular", "&C1-5059;"),
    ("regular", "&C1-6B43;"),
    ("regular", "&CDP-8574;"),
    ("regular", "&CDP-85CB;"),
    ("regular", "&CDP-86B9;"),
    ("regular", "&CDP-8841;"),
    ("regular", "&CDP-88B8;"),
    ("regular", "&CDP-88C0;"),
    ("regular", "&CDP-88D7;"),
    ("regular", "&CDP-88E1;"),
    ("regular", "&CDP-8958;"),
    ("regular", "&CDP-8961;"),
    ("regular", "&CDP-8A84;"),
    ("regular", "&CDP-8AB9;"),
    ("regular", "&CDP-8B7C;"),
    ("regular", "&CDP-8BB8;"),
    ("regular", "&CDP-8BBE;"),
    ("regular", "&CDP-8BF8;"),
    ("regular", "&CDP-8CA9;"),
    ("regular", "&CDP-8CC4;"),
    ("regular", "&CDP-8D56;"),
    ("regular", "&GT-00154;"),
    ("regular", "&GT-K02241;"),
    ("regular", "&U-000244EF;"),
    ("regular", "&U-i001+9B32;"),
    ("regular", "&U-i002+9B32;"),
    ("regular", "&U-v001+5C75;"),
    ("regular", "&U-v003+5A41;"),
    ("regular", "&X-00043;"),
    ("regular", "&X-00079;"),
    ("fangsong", "&CDP-8CDE;"),
    ("pen-writing", "#(-丨㇅-丨𠃌)"),
    ("pen-writing", "#(𠃍乀)"),
    ("pen-writing", "&AJ1-04216;"),
    ("pen-writing", "&CDP-89F4;"),
    ("pen-writing", "&X-00043;"),
    ("pen-writing", "&X-00079;"),
}
FACE_STACKS: dict[str, list[tuple[str, str]]] = {
    "sans": [
        ("NotoSansCJKjp-VF-2.004.ttf", "Noto Sans CJK JP"),
        ("PlangothicP1-Regular.ttf", "Plangothic P1"),
        ("PlangothicP2-Regular.ttf", "Plangothic P2"),
    ],
    "serif": [
        ("NotoSerifCJKjp-VF-2.003.ttf", "Noto Serif CJK JP"),
        ("Jigmo-20250912-Jigmo.ttf", "Jigmo Regular"),
        ("Jigmo-20250912-Jigmo2.ttf", "Jigmo2 Regular"),
        ("Jigmo-20250912-Jigmo3.ttf", "Jigmo3 Regular"),
    ],
    "woodblock": [
        ("NomNaTong-Regular-5.20.ttf", "Nôm Na Tống"),
    ],
    "regular": [
        ("TW-Kai.ttf", "TW-Kai"),
        ("TW-Kai-Ext-B.ttf", "TW-Kai-Ext-B"),
        ("TW-Kai-Ext-G.ttf", "TW-Kai-Ext-G"),
        ("TW-Kai-Plus.ttf", "TW-Kai-Plus"),
    ],
    "fangsong": [
        ("ZhuqueFangsong-v0.212-Regular.ttf", "Zhuque Fangsong"),
    ],
    "pen-writing": [
        ("KureedoFull-Regular.ttf", "Kureedo"),
    ],
}
FACES: dict[str, tuple[str, str]] = {k: v[0] for k, v in FACE_STACKS.items() if k != "sans"}


def _unpack_packed_p(packed: list[Any]) -> list[list[Any]]:
    unpacked: list[list[Any]] = []
    for entry in packed:
        ops, light_b64 = entry[0], entry[1]
        raw = base64.b64decode(light_b64)
        coords = [v / 4.0 for v in struct.unpack(f"<{len(raw) // 2}h", raw)]
        unpacked.append([ops, coords])
    return [unpacked]


def _g_to_svg_d(g: list[Any]) -> str:
    cmds: list[str] = []
    for group in g:
        for ops_str, pts in group:
            idx = 0
            for m in re.finditer(r"([MLQC])(\d*)", ops_str):
                op, n = m.group(1), m.group(2)
                if op == "M":
                    cmds.append(f"M{pts[idx]},{880 - pts[idx + 1]}")
                    idx += 2
                elif op == "L":
                    cmds.append(f"L{pts[idx]},{880 - pts[idx + 1]}")
                    idx += 2
                elif op == "Q":
                    cnt = int(n) if n else 2
                    qpts = [(pts[idx + 2 * k], 880 - pts[idx + 2 * k + 1]) for k in range(cnt)]
                    idx += 2 * cnt
                    if cnt == 2:
                        cmds.append(f"Q{qpts[0][0]},{qpts[0][1]} {qpts[1][0]},{qpts[1][1]}")
                    else:
                        for k in range(cnt - 2):
                            cx, cy = qpts[k]
                            nx = (qpts[k][0] + qpts[k + 1][0]) / 2
                            ny = (qpts[k][1] + qpts[k + 1][1]) / 2
                            cmds.append(f"Q{cx},{cy} {nx},{ny}")
                        cmds.append(f"Q{qpts[-2][0]},{qpts[-2][1]} {qpts[-1][0]},{qpts[-1][1]}")
                elif op == "C":
                    cmds.append(
                        f"C{pts[idx]},{880 - pts[idx + 1]} "
                        f"{pts[idx + 2]},{880 - pts[idx + 3]} "
                        f"{pts[idx + 4]},{880 - pts[idx + 5]}"
                    )
                    idx += 6
            cmds.append("Z")
    return " ".join(cmds)


def _raster_mask(svg_d: str, size: int = 64) -> np.ndarray:
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 1000 1000"><path d="{svg_d}" fill="#000"/></svg>'
    im = Image.open(BytesIO(resvg_py.svg_to_bytes(svg_string=svg))).convert("RGBA")
    return np.array(im)[:, :, 3] > 32


def _dilate(mask: np.ndarray, radius: int = 3) -> np.ndarray:
    im = Image.fromarray(mask.astype(np.uint8) * 255)
    im = im.filter(ImageFilter.MaxFilter(2 * radius + 1))
    return np.array(im) > 127


def _split_contours(gs: Any, gname: str) -> list[list[tuple[str, tuple[Any, ...]]]]:
    rec = DecomposingRecordingPen(gs)
    gs[gname].draw(rec)
    cs: list[list[tuple[str, tuple[Any, ...]]]] = []
    cur: list[tuple[str, tuple[Any, ...]]] = []
    for op, args in rec.value:
        if op == "moveTo":
            if cur:
                cs.append(cur)
            cur = [(op, args)]
        else:
            cur.append((op, args))
    if cur:
        cs.append(cur)
    return cs


def _glyph_bbox(gs: Any, gname: str) -> tuple[float, float, float, float] | None:
    bp = BoundsPen(gs)
    gs[gname].draw(bp)
    return bp.bounds


def _ops_to_svg_d(ops: list[tuple[str, tuple[Any, ...]]], matrix: tuple[float, float, float, float, float, float]) -> str:
    pen = SVGPathPen(None)
    tpen = TransformPen(pen, matrix)
    for op, args in ops:
        getattr(tpen, op)(*args)
    return pen.getCommands()


def _contours_to_han_compose(
    contours: list[list[tuple[str, tuple[Any, ...]]]], scale: float, dy: float
) -> list[list[Any]]:
    out: list[list[Any]] = []
    for c in contours:
        ops: list[str] = []
        pts: list[float] = []
        for op, args in c:
            if op == "moveTo":
                ops.append("M")
                pts.extend([round(args[0][0] * scale, 2), round(args[0][1] * scale + dy, 2)])
            elif op == "lineTo":
                ops.append("L")
                pts.extend([round(args[0][0] * scale, 2), round(args[0][1] * scale + dy, 2)])
            elif op == "qCurveTo":
                if args[-1] is None:
                    continue
                ops.append(f"Q{len(args)}")
                for x, y in args:
                    pts.extend([round(x * scale, 2), round(y * scale + dy, 2)])
            elif op == "curveTo":
                ops.append("C")
                for x, y in args:
                    pts.extend([round(x * scale, 2), round(y * scale + dy, 2)])
        if ops:
            out.append(["".join(ops), pts])
    return out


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
    return {"ink": round(ink, 1), "o": len(contours), "f": [round(v, 4) for v in feats], "u": {}, "P": []}


def _load_stack(fonts_dir: Path, style: str) -> list[tuple[str, Any, dict[int, str], float]]:
    loaded: list[tuple[str, Any, dict[int, str], float]] = []
    for fname, face_name in FACE_STACKS[style]:
        path = fonts_dir / fname
        if not path.exists():
            continue
        font = TTFont(path)
        cmap = font.getBestCmap()
        gs = font.getGlyphSet(location={"wght": 400}) if "fvar" in font else font.getGlyphSet()
        scale = 1000.0 / float(font["head"].unitsPerEm)
        loaded.append((face_name, gs, cmap, scale))
    return loaded


def _find_in_stack(
    stack: list[tuple[str, Any, dict[int, str], float]], ch: str, prefer_face: str | None = None
) -> tuple[str, Any, str, float] | None:
    cp = ord(ch)
    if prefer_face:
        for face_name, gs, cmap, scale in stack:
            if face_name == prefer_face and cp in cmap:
                return face_name, gs, cmap[cp], scale
    for face_name, gs, cmap, scale in stack:
        if cp in cmap:
            return face_name, gs, cmap[cp], scale
    return None


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fonts", type=Path, default=ROOT / "cache" / "fonts")
    parser.add_argument("--preview", type=Path, default=None)
    parser.add_argument(
        "--source",
        choices=("sans", "serif-only", "both", "alt-hosts"),
        default="sans",
        help="Which reference forms to lift: sans (default), serif-only, both, or alt-hosts.",
    )
    args = parser.parse_args()

    custom = json.loads(gzip.decompress(CUSTOM_OUT.read_bytes()))
    sans = custom["forms"]["sans"]
    serif = custom["forms"]["serif"]

    stacks: dict[str, list[tuple[str, Any, dict[int, str], float]]] = {}

    def get_stack(style: str) -> list[tuple[str, Any, dict[int, str], float]]:
        if style not in stacks:
            stacks[style] = _load_stack(args.fonts, style)
        return stacks[style]

    passes: list[tuple[str, dict[str, Any], list[str]]] = []
    if args.source in ("sans", "both"):
        passes.append(("sans", dict(sans), ["serif", "woodblock", "regular", "fangsong", "pen-writing"]))
    if args.source in ("serif-only", "both"):
        serif_only = {k: v for k, v in serif.items() if k not in sans}
        passes.append(("serif", serif_only, ["sans", "woodblock", "regular", "fangsong", "pen-writing"]))

    added_samples: list[tuple[str, str, str, str, str]] = []  # (style, key, ch, ref_d, cut_d)
    counts: dict[str, int] = {}

    for ref_style, ref_forms, target_styles in passes:
        ref_stack = get_stack(ref_style)
        ref_masks: dict[str, tuple[np.ndarray, tuple[float, float, float, float] | None]] = {}
        for key, entry in ref_forms.items():
            ch = entry.get("from", "")
            if len(ch) == 1:
                found = _find_in_stack(ref_stack, ch, entry.get("face"))
                raw_sb = _glyph_bbox(found[1], found[2]) if found else None
                sb = (
                    (raw_sb[0] * found[3], raw_sb[1] * found[3], raw_sb[2] * found[3], raw_sb[3] * found[3])
                    if found and raw_sb
                    else None
                )
                ref_masks[key] = (_raster_mask(_g_to_svg_d(entry["g"])), sb)

        for style in target_styles:
            stack = get_stack(style)
            dy = 60.0 if style == "regular" else 0.0
            target_map = custom.setdefault("forms", {}).setdefault(style, {})
            added = 0

            for key, entry in sorted(ref_forms.items()):
                if key in target_map or (style, key) in SKIP_LIFTS:
                    continue
                ch = entry.get("from", "")
                if len(ch) != 1:
                    continue
                hit = _find_in_stack(stack, ch)
                if not hit:
                    continue
                face_name, gs, gname, scale = hit
                m_ref, sb = ref_masks[key]
                if m_ref.sum() < 15:
                    continue
                cs = _split_contours(gs, gname)
                if len(cs) < 2:
                    continue
                hb = _glyph_bbox(gs, gname)
                if not hb or (hb[2] - hb[0]) < 1 or (hb[3] - hb[1]) < 1:
                    continue

                # Align host glyph bbox onto reference host bbox for contour selection only.
                if sb and (sb[2] - sb[0]) > 1 and (sb[3] - sb[1]) > 1:
                    sx = (sb[2] - sb[0]) / (hb[2] - hb[0])
                    sy = (sb[3] - sb[1]) / (hb[3] - hb[1])
                    tx = sb[0] - hb[0] * sx
                    ty_svg = (880.0 - sb[1]) + hb[1] * sy
                    align_mat = (sx, 0.0, 0.0, -sy, tx, ty_svg)
                else:
                    align_mat = (scale, 0.0, 0.0, -scale, 0.0, 880.0 - dy)

                m_ref_dil = _dilate(m_ref, 3)
                # Group inner counter contours with their enclosing outer contour so hollow shapes
                # (like △, 口, 日) never lose their interior holes during mask matching.
                c_boxes: list[tuple[float, float, float, float] | None] = []
                c_areas: list[float] = []
                c_masks: list[np.ndarray] = []
                for c in cs:
                    bp = BoundsPen(None)
                    ap = AreaPen(None)
                    for op, cargs in c:
                        getattr(bp, op)(*cargs)
                        getattr(ap, op)(*cargs)
                    c_boxes.append(bp.bounds)
                    c_areas.append(float(ap.value))
                    c_masks.append(_raster_mask(_ops_to_svg_d(c, align_mat)))

                def _inside(inner: tuple[float, float, float, float], outer: tuple[float, float, float, float]) -> bool:
                    return inner[0] > outer[0] and inner[1] > outer[1] and inner[2] < outer[2] and inner[3] < outer[3]

                kept_idx: set[int] = set()
                m_cut = np.zeros_like(m_ref)
                for idx, mc in enumerate(c_masks):
                    area = int(mc.sum())
                    if area == 0:
                        continue
                    if (mc & m_ref_dil).sum() / area >= 0.80:
                        kept_idx.add(idx)
                        m_cut |= mc
                # Preserve only true interior counter holes: strictly inside a kept contour's
                # bounding box, opposite winding sign, and raster-contained inside that contour.
                for idx, cb in enumerate(c_boxes):
                    if idx in kept_idx or cb is None:
                        continue
                    mc = c_masks[idx]
                    area = int(mc.sum())
                    if area == 0:
                        continue
                    if any(
                        c_boxes[k] is not None
                        and _inside(cb, c_boxes[k])
                        and c_areas[idx] * c_areas[k] < 0
                        and (mc & c_masks[k]).sum() / area >= 0.85
                        for k in list(kept_idx)
                    ):
                        kept_idx.add(idx)
                kept = [cs[i] for i in sorted(kept_idx)]

                if not kept or len(kept) == len(cs):
                    continue
                # Re-rasterize kept contours together so counter holes carve out cleanly.
                kept_svg = " ".join(_ops_to_svg_d(c, align_mat) for c in kept)
                m_cut = _raster_mask(kept_svg)
                m_cut_dil = _dilate(m_cut, 3)
                recall = float((m_ref & m_cut_dil).sum() / m_ref.sum())
                prec_all = float((m_cut & m_ref_dil).sum() / max(int(m_cut.sum()), 1))
                iou = float((m_cut & m_ref_dil).sum() / max(int((m_cut | m_ref).sum()), 1))
                if recall >= 0.80 and prec_all >= 0.88 and iou >= 0.58:
                    contours = _contours_to_han_compose(kept, scale, dy)
                    if not contours:
                        continue
                    target_map[key] = {
                        "g": [contours],
                        "record": _record_for(contours),
                        "from": ch,
                        "face": face_name,
                    }
                    added += 1
                    added_samples.append((style, key, ch, _g_to_svg_d(entry["g"]), _g_to_svg_d([contours])))
            counts[style] = counts.get(style, 0) + added
            print(f"{ref_style} -> {style:12s}: +{added:3d} new cuts (total {len(target_map)})")

    if args.source == "alt-hosts":
        hosts_db = custom.get("hosts", {})
        all_keys = sorted(set().union(*(custom["forms"][s].keys() for s in FACE_STACKS if s in custom["forms"])))
        for style in FACE_STACKS:
            stack = get_stack(style)
            dy = 60.0 if style == "regular" else 0.0
            target_map = custom.setdefault("forms", {}).setdefault(style, {})
            added = 0
            for key in all_keys:
                if key in target_map or (style, key) in SKIP_LIFTS:
                    continue
                best: tuple[float, list[list[Any]], str, str, str] | None = None
                seen_hosts: set[tuple[str, str]] = set()
                for ref_style in ("sans", "serif"):
                    by_place = hosts_db.get(ref_style, {}).get(key, {})
                    if not by_place:
                        continue
                    ref_stack = get_stack(ref_style)
                    for rows in by_place.values():
                        for row in rows:
                            ch = row.get("h", "")
                            packed = (row.get("c") or {}).get("p")
                            if len(ch) != 1 or not packed or (ref_style, ch) in seen_hosts:
                                continue
                            seen_hosts.add((ref_style, ch))
                            hit = _find_in_stack(stack, ch)
                            if not hit:
                                continue
                            face_name, gs, gname, scale = hit
                            ref_g = _unpack_packed_p(packed)
                            ref_d = _g_to_svg_d(ref_g)
                            m_ref = _raster_mask(ref_d)
                            if m_ref.sum() < 15:
                                continue
                            ref_hit = _find_in_stack(ref_stack, ch)
                            raw_sb = _glyph_bbox(ref_hit[1], ref_hit[2]) if ref_hit else None
                            sb = (
                                (raw_sb[0] * ref_hit[3], raw_sb[1] * ref_hit[3], raw_sb[2] * ref_hit[3], raw_sb[3] * ref_hit[3])
                                if ref_hit and raw_sb
                                else None
                            )
                            cs = _split_contours(gs, gname)
                            if len(cs) < 2:
                                continue
                            hb = _glyph_bbox(gs, gname)
                            if not hb or (hb[2] - hb[0]) < 1 or (hb[3] - hb[1]) < 1:
                                continue
                            if sb and (sb[2] - sb[0]) > 1 and (sb[3] - sb[1]) > 1:
                                sx = (sb[2] - sb[0]) / (hb[2] - hb[0])
                                sy = (sb[3] - sb[1]) / (hb[3] - hb[1])
                                tx = sb[0] - hb[0] * sx
                                ty_svg = (880.0 - sb[1]) + hb[1] * sy
                                align_mat = (sx, 0.0, 0.0, -sy, tx, ty_svg)
                            else:
                                align_mat = (scale, 0.0, 0.0, -scale, 0.0, 880.0 - dy)

                            m_ref_dil = _dilate(m_ref, 3)
                            c_boxes_a: list[tuple[float, float, float, float] | None] = []
                            c_areas_a: list[float] = []
                            c_masks_a: list[np.ndarray] = []
                            for c in cs:
                                bp = BoundsPen(None)
                                ap = AreaPen(None)
                                for op, cargs in c:
                                    getattr(bp, op)(*cargs)
                                    getattr(ap, op)(*cargs)
                                c_boxes_a.append(bp.bounds)
                                c_areas_a.append(float(ap.value))
                                c_masks_a.append(_raster_mask(_ops_to_svg_d(c, align_mat)))

                            def _inside_a(inner: tuple[float, float, float, float], outer: tuple[float, float, float, float]) -> bool:
                                return inner[0] > outer[0] and inner[1] > outer[1] and inner[2] < outer[2] and inner[3] < outer[3]

                            kept_idx_a: set[int] = set()
                            for idx, mc in enumerate(c_masks_a):
                                area = int(mc.sum())
                                if area > 0 and (mc & m_ref_dil).sum() / area >= 0.80:
                                    kept_idx_a.add(idx)
                            for idx, cb in enumerate(c_boxes_a):
                                if idx in kept_idx_a or cb is None:
                                    continue
                                mc = c_masks_a[idx]
                                area = int(mc.sum())
                                if area == 0:
                                    continue
                                if any(
                                    c_boxes_a[k] is not None
                                    and _inside_a(cb, c_boxes_a[k])
                                    and c_areas_a[idx] * c_areas_a[k] < 0
                                    and (mc & c_masks_a[k]).sum() / area >= 0.85
                                    for k in list(kept_idx_a)
                                ):
                                    kept_idx_a.add(idx)
                            kept_a = [cs[i] for i in sorted(kept_idx_a)]
                            if not kept_a or len(kept_a) == len(cs):
                                continue
                            kept_svg = " ".join(_ops_to_svg_d(c, align_mat) for c in kept_a)
                            m_cut = _raster_mask(kept_svg)
                            m_cut_dil = _dilate(m_cut, 3)
                            recall = float((m_ref & m_cut_dil).sum() / m_ref.sum())
                            prec_all = float((m_cut & m_ref_dil).sum() / max(int(m_cut.sum()), 1))
                            iou = float((m_cut & m_ref_dil).sum() / max(int((m_cut | m_ref).sum()), 1))
                            if recall >= 0.80 and prec_all >= 0.88 and iou >= 0.58:
                                contours = _contours_to_han_compose(kept_a, scale, dy)
                                if contours and (best is None or iou > best[0]):
                                    best = (iou, contours, ch, face_name, ref_d)
                if best is not None:
                    _, contours, ch, face_name, ref_d = best
                    target_map[key] = {
                        "g": [contours],
                        "record": _record_for(contours),
                        "from": ch,
                        "face": face_name,
                    }
                    added += 1
                    added_samples.append((style, key, ch, ref_d, _g_to_svg_d([contours])))
            counts[style] = counts.get(style, 0) + added
            print(f"alt-hosts -> {style:12s}: +{added:3d} new cuts (total {len(target_map)})")

    CUSTOM_OUT.write_bytes(
        gzip.compress(json.dumps(custom, ensure_ascii=False, separators=(",", ":")).encode("utf-8"), mtime=0)
    )
    print(f"Updated {CUSTOM_OUT} (total added: {sum(counts.values())})")

    if args.preview and added_samples:
        by_style: dict[str, list[tuple[str, str, str, str]]] = {}
        for style, key, ch, ref_d, cut_d in added_samples:
            by_style.setdefault(style, []).append((key, ch, ref_d, cut_d))
        styles = [s for s in FACE_STACKS if s in by_style]
        max_cols = 8
        rows_spec: list[tuple[str, list[tuple[str, str, str, str]]]] = []
        for s in styles:
            items = by_style[s]
            for start in range(0, len(items), max_cols):
                rows_spec.append((s, items[start : start + max_cols]))
        cols = max(len(items) for _, items in rows_spec)
        cell_w, cell_h = 190, 118
        pad_x, pad_y = 12, 16
        canvas = Image.new("RGB", (cols * cell_w + pad_x * 2, len(rows_spec) * cell_h + pad_y * 2), (255, 255, 255))
        draw = ImageDraw.Draw(canvas)

        def _render_glyph(d: str, color: str) -> Image.Image:
            glyph_svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="84" height="84" viewBox="0 0 1000 1000"><path d="{d}" fill="{color}"/></svg>'
            return Image.open(BytesIO(resvg_py.svg_to_bytes(svg_string=glyph_svg))).convert("RGBA")

        for ri, (style_label, items) in enumerate(rows_spec):
            y = pad_y + ri * cell_h
            for ci, (key, _ch, ref_d, cut_d) in enumerate(items):
                x = pad_x + ci * cell_w
                draw.rectangle([x + 2, y + 2, x + 88, y + 88], fill=(244, 244, 244), outline=(214, 214, 214))
                draw.rectangle([x + 92, y + 2, x + 178, y + 88], fill=(250, 250, 250), outline=(184, 184, 184))
                im_ref = _render_glyph(ref_d, "#666")
                im_cut = _render_glyph(cut_d, "#111")
                canvas.paste(im_ref, (x + 3, y + 3), im_ref)
                canvas.paste(im_cut, (x + 93, y + 3), im_cut)
                draw.text((x + 4, y + 92), f"{style_label} {key}", fill=(30, 30, 30))
        canvas.save(args.preview)
        print(f"Wrote preview {args.preview}")


if __name__ == "__main__":
    main()
