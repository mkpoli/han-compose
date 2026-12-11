# /// script
# requires-python = ">=3.11"
# dependencies = ["fonttools[woff]==4.63.0", "brotli==1.2.0"]
# ///
"""Rebuild data/sources/small-seal/outlines.json.gz using Sealie 1.4.0 Regular (SIL OFL 1.1)
for every code point in the bundled small-seal coverage ranges, replacing the rough woodblock
Kaiyuan traces so all 11,328 Unicode 18.0 Small Seal characters and all 172 positional templates
share one uniform Sealie style.

Run:
  uv run scripts/build_sealie_small_seal.py ~/projects/Fonts/sealie/fonts/Sealie-Regular.woff
"""
from __future__ import annotations

import argparse
import gzip
import hashlib
import json
from pathlib import Path

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.perimeterPen import PerimeterPen
from fontTools.ttLib import TTFont

from build_sealie_unicode_shards import SimplifiedPolyPen

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
OUT = DATA / "sources" / "small-seal" / "outlines.json.gz"
COVERAGE = DATA / "palette" / "bundled-coverage.json"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("font", type=Path, help="Path to Sealie Regular WOFF/TTF")
    parser.add_argument("--eps", type=float, default=2.5, help="RDP simplification tolerance in 1000-unit em")
    parser.add_argument(
        "--url",
        default="https://github.com/iebb/sealie/releases/tag/v1.4.0",
        help="Upstream release URL recorded in provenance",
    )
    args = parser.parse_args()

    coverage = json.loads(COVERAGE.read_text(encoding="utf-8"))
    target_cps: list[int] = []
    for lo, hi in coverage["small-seal"]:
        target_cps.extend(range(lo, hi + 1))

    font_bytes = args.font.read_bytes()
    font_sha = hashlib.sha256(font_bytes).hexdigest()

    records: dict[str, dict] = {}
    with TTFont(args.font) as font:
        cmap = font.getBestCmap()
        scale = 1000.0 / font["head"].unitsPerEm
        glyphs = font.getGlyphSet(location={"wght": 400}) if "fvar" in font else font.getGlyphSet()
        copyright_text = font["name"].getDebugName(0) or "Sealie (SIL OFL 1.1)"
        for cp in target_cps:
            if cp not in cmap:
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
            records[ch] = {
                "k": ch,
                "G": {"v": 0, "b": [round(v * scale, 4) for v in bounds.bounds], "p": pen.contours},
                "ink": round(perimeter.value * scale, 4),
                "o": len(pen.contours),
            }

    doc = {
        "font": "Sealie 1.4.0 Regular",
        "license": "OFL-1.1",
        "source": {
            "url": args.url,
            "file": args.font.name,
            "sha256": font_sha,
            "copyright": copyright_text,
            "eps": args.eps,
        },
        "records": records,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    payload = (json.dumps(doc, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")
    OUT.write_bytes(gzip.compress(payload, mtime=0))
    print(f"Wrote {OUT} ({OUT.stat().st_size:,} bytes): {len(records)} Sealie glyphs")


if __name__ == "__main__":
    main()
