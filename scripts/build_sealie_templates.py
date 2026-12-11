# /// script
# requires-python = ">=3.11"
# dependencies = ["shapely>=2.0"]
# ///
"""Build data/sources/small-seal/templates.json.gz: filled vector outlines for Sealie's reviewed
positional Small Seal component templates (`&SEAL-<template_id>;`), extracted from han-decompose's
sealie@1.4.0 stroke centerlines and sealie_parts.sqlite exemplars.

Each template's highest-similarity exemplar stroke subset is stroked at Sealie 1.4.0 Regular's
exact stroke half-width (15 / 1024 * 1000 = 14.6484375 units in 1000-unit em, round caps/joins),
unioned, oriented for nonzero fill, and simplified with RDP at `eps=2.5`.

Run:
  uv run scripts/build_sealie_templates.py \
    --han-decompose-dir ~/.cache/han-decompose/sealie
"""
from __future__ import annotations

import argparse
import base64
import gzip
import hashlib
import json
import math
import sqlite3
import struct
from pathlib import Path
from typing import Any

from shapely.geometry import LineString, MultiPolygon, Point, Polygon
from shapely.geometry.polygon import orient
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "sources" / "small-seal" / "templates.json.gz"
STROKE_RADIUS = 15.0 / 1024.0 * 1000.0  # 14.6484375 (exact Sealie 1.4.0 wght=400 half-width)
HEAVY_DELTA = (25.0 - 15.0) / 1024.0 * 1000.0  # +9.765625 (exact Sealie 1.4.0 wght=700 - wght=400)


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def packed(values: list[int]) -> str:
    return base64.b64encode(struct.pack("<" + "h" * len(values), *values)).decode("ascii")


def rdp(pts: list[tuple[float, float]], eps: float) -> list[tuple[float, float]]:
    if len(pts) <= 3:
        return pts
    ax, ay = pts[0]
    bx, by = pts[-1]
    dx, dy = bx - ax, by - ay
    denom = math.hypot(dx, dy)
    best_d, best_i = -1.0, 0
    for i in range(1, len(pts) - 1):
        px, py = pts[i]
        d = abs(dy * (px - ax) - dx * (py - ay)) / denom if denom > 1e-9 else math.hypot(px - ax, py - ay)
        if d > best_d:
            best_d, best_i = d, i
    if best_d > eps:
        return rdp(pts[: best_i + 1], eps)[:-1] + rdp(pts[best_i:], eps)
    return [pts[0], pts[-1]]


def decode_centerline(contour: list[Any], q: float) -> list[tuple[float, float]]:
    coords = contour[1]
    return [(coords[i] / q, coords[i + 1] / q) for i in range(0, len(coords), 2)]


def ring_to_contour(coords: list[tuple[float, float]], eps: float) -> list[str] | None:
    pts = list(coords)
    if len(pts) < 4:
        return None
    if pts[0] == pts[-1]:
        pts = pts[:-1]
    if len(pts) < 3:
        return None
    simplified = rdp(pts + [pts[0]], eps)[:-1]
    if len(simplified) < 3:
        return None
    ops = "M" + "L" * (len(simplified) - 1)
    n = len(simplified)
    # Outward unit normal at each vertex (CCW exterior & CW hole both have outward normal (dy, -dx)/len).
    deltas: list[int] = []
    l_flat: list[int] = []
    for i in range(n):
        px, py = simplified[(i - 1) % n]
        cx, cy = simplified[i]
        nx, ny = simplified[(i + 1) % n]
        dx1, dy1 = cx - px, cy - py
        l1 = math.hypot(dx1, dy1) or 1.0
        n1x, n1y = dy1 / l1, -dx1 / l1
        dx2, dy2 = nx - cx, ny - cy
        l2 = math.hypot(dx2, dy2) or 1.0
        n2x, n2y = dy2 / l2, -dx2 / l2
        mx, my = n1x + n2x, n1y + n2y
        ml = math.hypot(mx, my)
        if ml > 1e-6:
            mx /= ml
            my /= ml
            cos_half = max(0.5, mx * n1x + my * n1y)
            scale = HEAVY_DELTA / cos_half
        else:
            mx, my, scale = n1x, n1y, HEAVY_DELTA
        lx, ly = round(cx * 4), round(cy * 4)
        hx, hy = round((cx + mx * scale) * 4), round((cy + my * scale) * 4)
        l_flat.extend((lx, ly))
        deltas.extend((hx - lx, hy - ly))
    return [ops, packed(l_flat), packed(deltas)]


def geom_to_contours(geom: Polygon | MultiPolygon, eps: float) -> tuple[list[list[str]], float]:
    polys = list(geom.geoms) if isinstance(geom, MultiPolygon) else [geom]
    contours: list[list[str]] = []
    perimeter = 0.0
    for poly in polys:
        if poly.is_empty or poly.area < 1.0:
            continue
        oriented = orient(poly, sign=1.0)
        ext = ring_to_contour(list(oriented.exterior.coords), eps)
        if ext:
            contours.append(ext)
            perimeter += oriented.exterior.length
        for interior in oriented.interiors:
            hole = ring_to_contour(list(interior.coords), eps)
            if hole:
                contours.append(hole)
                perimeter += interior.length
    return contours, perimeter


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--han-decompose-dir",
        type=Path,
        default=Path.home() / ".cache" / "han-decompose" / "sealie",
    )
    parser.add_argument("--eps", type=float, default=2.5, help="RDP simplification tolerance in 1000-unit em")
    parser.add_argument("--out", type=Path, default=OUT)
    args = parser.parse_args()

    db_path = args.han_decompose_dir / "sealie_parts.sqlite"
    outlines_dir = args.han_decompose_dir / "export" / "outlines" / "sealie@1.4.0"

    con = sqlite3.connect(db_path)
    cur = con.cursor()
    rows = cur.execute(
        """
        SELECT template_id, cp, part, slot, strokes_json, proto_sim
        FROM cuts
        WHERE template_id IS NOT NULL AND template_id != ''
        ORDER BY template_id, proto_sim DESC, id ASC
        """
    ).fetchall()
    con.close()

    best_by_template: dict[str, tuple[str, str, str, list[int], float]] = {}
    for tid, cp, part, slot, strokes_json, sim in rows:
        if tid in best_by_template:
            continue
        strokes = json.loads(strokes_json)
        if not strokes:
            continue
        best_by_template[tid] = (cp, part, slot or "", strokes, float(sim or 0.0))

    page_cache: dict[str, dict[str, Any]] = {}

    def get_glyph(cp_hex: str) -> tuple[dict[str, Any] | None, float]:
        page = cp_hex[:3].lower()
        if page not in page_cache:
            page_path = outlines_dir / f"{page}.json"
            page_cache[page] = json.loads(page_path.read_text(encoding="utf-8")) if page_path.exists() else {}
        doc = page_cache[page]
        glyphs = doc.get("glyphs", {})
        return glyphs.get(f"U+{cp_hex.upper()}"), float(doc.get("q", 100))

    records: dict[str, dict[str, Any]] = {}
    for tid, (cp_hex, part, slot, stroke_indices, sim) in sorted(best_by_template.items()):
        glyph, q = get_glyph(cp_hex)
        if not glyph:
            continue
        raw_contours = glyph.get("contours", [])
        buffered = []
        for idx in stroke_indices:
            if not (0 <= idx < len(raw_contours)):
                continue
            pts = decode_centerline(raw_contours[idx], q)
            if len(pts) == 1:
                buffered.append(Point(pts[0]).buffer(STROKE_RADIUS, quad_segs=6))
            elif len(pts) >= 2:
                buffered.append(
                    LineString(pts).buffer(STROKE_RADIUS, cap_style="round", join_style="round", quad_segs=6)
                )
        if not buffered:
            continue
        merged = unary_union(buffered)
        if merged.is_empty:
            continue
        contours, perimeter = geom_to_contours(merged, args.eps)
        if not contours:
            continue
        minx, miny, maxx, maxy = merged.bounds
        key = f"&SEAL-{tid};"
        records[key] = {
            "k": key,
            "G": {
                "v": 1,
                "b": [round(minx, 4), round(miny, 4), round(maxx, 4), round(maxy, 4)],
                "p": contours,
            },
            "ink": round(perimeter, 4),
            "o": len(contours),
            "exemplar": f"U+{cp_hex.upper()}",
            "part": part,
            "slot": slot,
            "sim": round(sim, 3),
        }

    doc = {
        "format": "han-compose/small-seal-templates",
        "version": 1,
        "font": "Sealie 1.4.0 Regular",
        "license": "OFL-1.1 AND MIT",
        "source": {
            "sealie": "https://github.com/iebb/sealie/releases/tag/v1.4.0",
            "hanDecompose": "https://github.com/mkpoli/han-decompose",
            "sqliteSha256": sha256_file(db_path),
            "strokeRadius": round(STROKE_RADIUS, 4),
            "eps": args.eps,
        },
        "records": records,
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    payload = (json.dumps(doc, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")
    args.out.write_bytes(gzip.compress(payload, mtime=0))
    index_path = args.out.parent / "templates-index.json"
    index_path.write_text(json.dumps(sorted(records.keys()), ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Wrote {args.out} ({args.out.stat().st_size:,} bytes) and {index_path.name}: {len(records)} templates")


if __name__ == "__main__":
    main()
