# /// script
# requires-python = ">=3.11"
# dependencies = ["fonttools[woff]==4.63.0", "brotli==1.2.0"]
# ///
"""Add Sealie (OFL-1.1) fallback outline shards for Small Seal code points absent from
data/sources/small-seal/outlines.json.gz into data/unicode/outlines/3d0.json.gz..3fc.json.gz,
and update data/unicode/coverage.json and data/unicode/outlines.json.

Sealie's stroked TrueType outlines carry dense polyline vertices (~400+ commands/glyph), so
contours are simplified with Ramer-Douglas-Peucker at `eps=2.5` (0.25% of 1000-unit em),
shrinking the 45 shards from ~58 MB to ~8 MB with visually lossless geometry.

Run:
  uv run scripts/build_sealie_unicode_shards.py ~/projects/Fonts/sealie/fonts/Sealie-Regular.woff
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


class SimplifiedPolyPen(BasePen):
    def __init__(self, glyphs, scale: float, eps: float):
        super().__init__(glyphs)
        self.scale = scale
        self.eps = eps
        self.contours: list[list[str]] = []
        self.cur: list[tuple[float, float]] = []

    def _moveTo(self, p: tuple[float, float]) -> None:
        self.cur = [(p[0] * self.scale, p[1] * self.scale)]

    def _lineTo(self, p: tuple[float, float]) -> None:
        self.cur.append((p[0] * self.scale, p[1] * self.scale))

    def _qCurveToOne(self, c: tuple[float, float], b: tuple[float, float]) -> None:
        ax, ay = self.cur[-1]
        cx, cy = c[0] * self.scale, c[1] * self.scale
        bx, by = b[0] * self.scale, b[1] * self.scale
        mx, my = 0.25 * ax + 0.5 * cx + 0.25 * bx, 0.25 * ay + 0.5 * cy + 0.25 * by
        dx, dy = bx - ax, by - ay
        denom = math.hypot(dx, dy)
        dev = abs(dy * (mx - ax) - dx * (my - ay)) / denom if denom > 1e-9 else 0.0
        steps = max(1, min(6, math.ceil(math.sqrt(dev / max(self.eps, 0.5)))))
        for k in range(1, steps + 1):
            t = k / steps
            mt = 1.0 - t
            self.cur.append((mt * mt * ax + 2 * mt * t * cx + t * t * bx, mt * mt * ay + 2 * mt * t * cy + t * t * by))

    def _closePath(self) -> None:
        if len(self.cur) >= 3:
            pts = rdp(self.cur + [self.cur[0]], self.eps)[:-1]
            if len(pts) >= 3:
                ops = "M" + "L" * (len(pts) - 1)
                flat = [round(v * 4) for p in pts for v in p]
                self.contours.append([ops, packed(flat), packed([0] * len(flat))])
        self.cur = []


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
    parser.add_argument("font", type=Path, help="Path to Sealie Regular WOFF/TTF")
    parser.add_argument("--eps", type=float, default=2.5, help="RDP simplification tolerance in 1000-unit em")
    parser.add_argument(
        "--url",
        default="https://github.com/iebb/sealie/releases/tag/v1.4.0",
        help="Upstream release URL recorded in outlines.json provenance",
    )
    args = parser.parse_args()

    # Code points already covered by the dedicated Kaiyuan Small Seal bundle stay there.
    small_seal = json.loads(gzip.decompress((DATA / "sources/small-seal/outlines.json.gz").read_bytes()))
    already_bundled = {
        ord(key)
        for key, rec in small_seal["records"].items()
        if len(key) == 1 and rec.get("G", {}).get("p")
    }

    font_bytes = args.font.read_bytes()
    font_sha = hashlib.sha256(font_bytes).hexdigest()

    records: dict[int, dict] = {}
    with TTFont(args.font) as font:
        cmap = font.getBestCmap()
        scale = 1000.0 / font["head"].unitsPerEm
        glyphs = font.getGlyphSet(location={"wght": 400}) if "fvar" in font else font.getGlyphSet()
        copyright_text = font["name"].getDebugName(0) or "Sealie (SIL OFL 1.1)"
        for cp in range(SEAL_LO, SEAL_HI + 1):
            if cp in already_bundled or cp not in cmap:
                continue
            glyph = glyphs[cmap[cp]]
            bounds = BoundsPen(glyphs)
            glyph.draw(bounds)
            if not bounds.bounds or bounds.bounds[0] == bounds.bounds[2] or bounds.bounds[1] == bounds.bounds[3]:
                continue
            pen = SimplifiedPolyPen(glyphs, scale, args.eps)
            perimeter = PerimeterPen(glyphs)
            glyph.draw(pen)
            glyph.draw(perimeter)
            if not pen.contours:
                continue
            ch = chr(cp)
            records[cp] = {
                "k": ch,
                "G": {"v": 0, "b": [round(v * scale, 4) for v in bounds.bounds], "p": pen.contours},
                "ink": round(perimeter.value * scale, 4),
                "o": len(pen.contours),
            }

    shards: dict[str, dict[str, dict]] = {}
    for cp, rec in sorted(records.items()):
        shards.setdefault(f"{cp >> 8:03x}", {})[chr(cp)] = rec

    manifest_path = DATA / "unicode/outlines.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    coverage_path = DATA / "unicode/coverage.json"
    existing_ranges: list[list[int]] = json.loads(coverage_path.read_text(encoding="utf-8"))

    existing_points = {
        cp for lo, hi in existing_ranges for cp in range(lo, hi + 1) if not (SEAL_LO <= cp <= SEAL_HI)
    }
    for shard_id in list(manifest["shards"]):
        if len(shard_id) == 3 and 0x3D0 <= int(shard_id, 16) <= 0x3FC:
            manifest["shards"].pop(shard_id, None)
            old = OUT / f"{shard_id}.json.gz"
            if old.exists():
                old.unlink()

    total_bytes = 0
    for shard_id, rows in sorted(shards.items()):
        raw = json.dumps(rows, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        gz = bytearray(gzip.compress(raw, compresslevel=9, mtime=0))
        gz[9] = 255
        data = bytes(gz)
        (OUT / f"{shard_id}.json.gz").write_bytes(data)
        total_bytes += len(data)
        manifest["shards"][shard_id] = {
            "count": len(rows),
            "bytes": len(data),
            "sha256": hashlib.sha256(data).hexdigest(),
        }

    all_points = sorted(existing_points | set(records))
    new_ranges = compact_ranges(all_points)
    manifest["count"] = len(all_points)
    manifest["ranges"] = new_ranges
    manifest["sources"] = [s for s in manifest["sources"] if not s.get("file", "").startswith("Sealie")]
    manifest["sources"].append(
        {
            "file": args.font.name,
            "sha256": font_sha,
            "url": args.url,
            "license": "SIL OFL 1.1",
            "count": len(records),
            "copyright": copyright_text,
        }
    )

    coverage_path.write_text(json.dumps(new_ranges, separators=(",", ":")) + "\n", encoding="utf-8")
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(
        f"Wrote {len(shards)} Sealie shards ({len(records)} glyphs, {total_bytes:,} bytes total); "
        f"unicode total={len(all_points)}"
    )


if __name__ == "__main__":
    main()
