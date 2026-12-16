# /// script
# requires-python = ">=3.11"
# dependencies = ["fonttools[woff]==4.63.0", "brotli==1.2.0"]
# ///
"""Add Sealie 1.4.0 variable-font (`wght=400` light + `wght=700` heavy, SIL OFL 1.1) fallback
outline shards for Small Seal code points absent from data/sources/small-seal/outlines.json.gz
into data/unicode/outlines/3d0.json.gz..3fc.json.gz, and update data/unicode/coverage.json and
data/unicode/outlines.json.

Sealie's variable font (`fonts/variable/U*.woff`) shares identical contour/point topology between
`wght=400` and `wght=700`. Contours are simplified in lockstep with RDP (`eps=2.5` on the light
master), keeping the exact same vertex indices from the heavy master so `han-compose`'s `balance()`
can interpolate stroke weight cleanly (`G.v = 1`).

Run:
  uv run scripts/build_sealie_unicode_shards.py ~/projects/Fonts/sealie/fonts/variable
"""
from __future__ import annotations

import argparse
import base64
import gzip
import hashlib
import json
import math
import struct
from pathlib import Path

from fontTools.pens.basePen import BasePen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.perimeterPen import PerimeterPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
OUT = DATA / "unicode" / "outlines"
SEAL_LO = 0x3D000
SEAL_HI = 0x3FC3F


def packed(values: list[int]) -> str:
    return base64.b64encode(struct.pack("<" + "h" * len(values), *values)).decode("ascii")


def rdp_indices(pts: list[tuple[float, float]], eps: float) -> list[int]:
    """Return indices of vertices kept by Ramer-Douglas-Peucker simplification."""
    n = len(pts)
    if n <= 3:
        return list(range(n))

    def rec(lo: int, hi: int) -> list[int]:
        if hi - lo <= 1:
            return [lo, hi]
        ax, ay = pts[lo]
        bx, by = pts[hi]
        dx, dy = bx - ax, by - ay
        denom = math.hypot(dx, dy)
        best_d, best_i = -1.0, lo
        for i in range(lo + 1, hi):
            px, py = pts[i]
            d = abs(dy * (px - ax) - dx * (py - ay)) / denom if denom > 1e-9 else math.hypot(px - ax, py - ay)
            if d > best_d:
                best_d, best_i = d, i
        if best_d > eps:
            return rec(lo, best_i)[:-1] + rec(best_i, hi)
        return [lo, hi]

    return rec(0, n - 1)


class PolyCollectorPen(BasePen):
    """Collect flattened polygon contours with fixed per-curve step counts for lockstep VF sampling."""

    def __init__(self, glyphs, scale: float, eps: float, step_schedule: list[int] | None = None):
        super().__init__(glyphs)
        self.scale = scale
        self.eps = eps
        self.step_schedule = step_schedule
        self.recorded_steps: list[int] = []
        self._step_idx = 0
        self.contours: list[list[tuple[float, float]]] = []
        self.cur: list[tuple[float, float]] = []

    def _moveTo(self, p: tuple[float, float]) -> None:
        self.cur = [(p[0] * self.scale, p[1] * self.scale)]

    def _lineTo(self, p: tuple[float, float]) -> None:
        self.cur.append((p[0] * self.scale, p[1] * self.scale))

    def _qCurveToOne(self, c: tuple[float, float], b: tuple[float, float]) -> None:
        ax, ay = self.cur[-1]
        cx, cy = c[0] * self.scale, c[1] * self.scale
        bx, by = b[0] * self.scale, b[1] * self.scale
        if self.step_schedule is not None:
            steps = self.step_schedule[self._step_idx]
            self._step_idx += 1
        else:
            mx, my = 0.25 * ax + 0.5 * cx + 0.25 * bx, 0.25 * ay + 0.5 * cy + 0.25 * by
            dx, dy = bx - ax, by - ay
            denom = math.hypot(dx, dy)
            dev = abs(dy * (mx - ax) - dx * (my - ay)) / denom if denom > 1e-9 else 0.0
            steps = max(1, min(6, math.ceil(math.sqrt(dev / max(self.eps, 0.5)))))
            self.recorded_steps.append(steps)
        for k in range(1, steps + 1):
            t = k / steps
            mt = 1.0 - t
            self.cur.append((mt * mt * ax + 2 * mt * t * cx + t * t * bx, mt * mt * ay + 2 * mt * t * cy + t * t * by))

    def _closePath(self) -> None:
        if len(self.cur) >= 3:
            self.contours.append(self.cur)
        self.cur = []


def extract_vf_record(
    font: TTFont,
    glyph_name: str,
    ch: str,
    scale: float,
    eps: float,
    light_gs,
    heavy_gs,
) -> dict | None:
    light_glyph = light_gs[glyph_name]
    bounds = BoundsPen(light_gs)
    light_glyph.draw(bounds)
    if not bounds.bounds or bounds.bounds[0] == bounds.bounds[2] or bounds.bounds[1] == bounds.bounds[3]:
        return None
    light_pen = PolyCollectorPen(light_gs, scale, eps)
    perimeter = PerimeterPen(light_gs)
    light_glyph.draw(light_pen)
    light_glyph.draw(perimeter)
    if not light_pen.contours:
        return None

    heavy_contours: list[list[tuple[float, float]]] | None = None
    if heavy_gs is not None:
        heavy_pen = PolyCollectorPen(heavy_gs, scale, eps, step_schedule=light_pen.recorded_steps)
        heavy_gs[glyph_name].draw(heavy_pen)
        if len(heavy_pen.contours) == len(light_pen.contours) and all(
            len(hc) == len(lc) for hc, lc in zip(heavy_pen.contours, light_pen.contours)
        ):
            heavy_contours = heavy_pen.contours

    packed_contours: list[list[str]] = []
    has_vf = heavy_contours is not None
    for idx, lc in enumerate(light_pen.contours):
        closed_l = lc + [lc[0]]
        kept = rdp_indices(closed_l, eps)[:-1]
        if len(kept) < 3:
            continue
        l_pts = [closed_l[i] for i in kept]
        ops = "M" + "L" * (len(l_pts) - 1)
        l_flat = [round(v * 4) for p in l_pts for v in p]
        if has_vf:
            closed_h = heavy_contours[idx] + [heavy_contours[idx][0]]
            h_pts = [closed_h[i] for i in kept]
            h_flat = [round(v * 4) for p in h_pts for v in p]
            d_flat = [h - l for h, l in zip(h_flat, l_flat)]
        else:
            d_flat = [0] * len(l_flat)
        packed_contours.append([ops, packed(l_flat), packed(d_flat)])

    if not packed_contours:
        return None
    return {
        "k": ch,
        "G": {"v": 1 if has_vf else 0, "b": [round(v * scale, 4) for v in bounds.bounds], "p": packed_contours},
        "ink": round(perimeter.value * scale, 4),
        "o": len(packed_contours),
    }


def iter_sealie_fonts(font_source: Path) -> list[Path]:
    if font_source.is_dir():
        return sorted(font_source.glob("U*.woff"))
    return [font_source]


def compact_ranges(points: list[int]) -> list[list[int]]:
    ranges: list[list[int]] = []
    for cp in sorted(set(points)):
        if ranges and cp == ranges[-1][1] + 1:
            ranges[-1][1] = cp
        else:
            ranges.append([cp, cp])
    return ranges


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("font", type=Path, help="Path to Sealie variable font directory or Regular WOFF/TTF")
    parser.add_argument("--eps", type=float, default=2.5, help="RDP simplification tolerance in 1000-unit em")
    parser.add_argument(
        "--url",
        default="https://github.com/iebb/sealie/releases/tag/v1.4.0",
        help="Upstream release URL recorded in outlines.json provenance",
    )
    args = parser.parse_args()

    small_seal = json.loads(gzip.decompress((DATA / "sources/small-seal/outlines.json.gz").read_bytes()))
    already_bundled = {
        ord(key)
        for key, rec in small_seal["records"].items()
        if len(key) == 1 and rec.get("G", {}).get("p")
    }

    font_paths = iter_sealie_fonts(args.font)
    hasher = hashlib.sha256()
    records: dict[int, dict] = {}
    copyright_text = "Sealie (SIL OFL 1.1)"

    for fp in font_paths:
        hasher.update(fp.read_bytes())
        with TTFont(fp) as font:
            cmap = font.getBestCmap()
            scale = 1000.0 / font["head"].unitsPerEm
            is_vf = "fvar" in font
            light_gs = font.getGlyphSet(location={"wght": 400}) if is_vf else font.getGlyphSet()
            heavy_gs = font.getGlyphSet(location={"wght": 700}) if is_vf else None
            name0 = font["name"].getDebugName(0)
            if name0:
                copyright_text = name0
            for cp, gname in cmap.items():
                if not (SEAL_LO <= cp <= SEAL_HI) or cp in already_bundled or cp in records:
                    continue
                rec = extract_vf_record(font, gname, chr(cp), scale, args.eps, light_gs, heavy_gs)
                if rec is not None:
                    records[cp] = rec

    font_sha = hasher.hexdigest()
    shards: dict[str, dict[str, dict]] = {}
    for cp, rec in sorted(records.items()):
        shard = f"{cp >> 8:03x}"
        shards.setdefault(shard, {})[chr(cp)] = rec

    total_bytes = 0
    shard_meta: dict[str, dict[str, int | str]] = {}
    for shard, payload in sorted(shards.items()):
        raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        gz = gzip.compress(raw, mtime=0)
        (OUT / f"{shard}.json.gz").write_bytes(gz)
        total_bytes += len(gz)
        shard_meta[shard] = {
            "count": len(payload),
            "bytes": len(gz),
            "sha256": hashlib.sha256(gz).hexdigest(),
        }

    cov_path = DATA / "unicode" / "coverage.json"
    cov = json.loads(cov_path.read_text(encoding="utf-8"))
    existing = set()
    for lo, hi in cov:
        existing.update(range(lo, hi + 1))
    existing.update(records.keys())
    cov_path.write_text(json.dumps(compact_ranges(sorted(existing)), ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")

    manifest_path = DATA / "unicode" / "outlines.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    for shard, info in sorted(shard_meta.items()):
        manifest["shards"][shard] = info
    manifest["shards"] = dict(sorted(manifest["shards"].items()))
    manifest["count"] = sum(info["count"] for info in manifest["shards"].values())
    manifest["sources"] = [s for s in manifest["sources"] if not s.get("file", "").startswith("Sealie")]
    manifest["sources"].append(
        {
            "file": "Sealie-VF (wght 400..700)" if args.font.is_dir() else args.font.name,
            "sha256": font_sha,
            "license": "OFL-1.1",
            "copyright": copyright_text,
            "url": args.url,
            "glyphs": len(records),
            "eps": args.eps,
        }
    )
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print(
        f"Wrote {len(shards)} Sealie VF shards ({len(records)} glyphs, {total_bytes:,} bytes total); "
        f"unicode outlines.json count={manifest['count']}"
    )


if __name__ == "__main__":
    main()
