# /// script
# requires-python = ">=3.11"
# dependencies = ["fonttools[woff]==4.63.0", "brotli==1.2.0"]
# ///
"""Rebuild data/sources/small-seal/outlines.json.gz using Sealie 1.4.0 Variable Font
(`wght=400` light + `wght=700` heavy, SIL OFL 1.1) for every code point in the bundled
small-seal coverage ranges, replacing the rough woodblock Kaiyuan traces and enabling
`han-compose`'s variable-font stroke-weight balancing (`G.v = 1`).

Run:
  PYTHONPATH=scripts uv run scripts/build_sealie_small_seal.py ~/projects/Fonts/sealie/fonts/variable
"""
from __future__ import annotations

import argparse
import gzip
import hashlib
import json
from pathlib import Path

from fontTools.ttLib import TTFont

from build_sealie_unicode_shards import extract_vf_record, iter_sealie_fonts

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
OUT = DATA / "sources" / "small-seal" / "outlines.json.gz"
COVERAGE = DATA / "palette" / "bundled-coverage.json"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("font", type=Path, help="Path to Sealie variable font directory or Regular WOFF/TTF")
    parser.add_argument("--eps", type=float, default=2.5, help="RDP simplification tolerance in 1000-unit em")
    parser.add_argument(
        "--url",
        default="https://github.com/iebb/sealie/releases/tag/v1.4.0",
        help="Upstream release URL recorded in provenance",
    )
    args = parser.parse_args()

    coverage = json.loads(COVERAGE.read_text(encoding="utf-8"))
    target_cps: set[int] = set()
    for lo, hi in coverage["small-seal"]:
        target_cps.update(range(lo, hi + 1))

    font_paths = iter_sealie_fonts(args.font)
    hasher = hashlib.sha256()
    records: dict[str, dict] = {}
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
                if cp not in target_cps or chr(cp) in records:
                    continue
                rec = extract_vf_record(font, gname, chr(cp), scale, args.eps, light_gs, heavy_gs)
                if rec is not None:
                    records[chr(cp)] = rec

    doc = {
        "font": "Sealie 1.4.0 Regular",
        "license": "OFL-1.1",
        "source": {
            "url": args.url,
            "file": "Sealie-VF (wght 400..700)" if args.font.is_dir() else args.font.name,
            "sha256": hasher.hexdigest(),
            "copyright": copyright_text,
            "eps": args.eps,
        },
        "records": dict(sorted(records.items(), key=lambda kv: ord(kv[0]))),
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    payload = (json.dumps(doc, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")
    OUT.write_bytes(gzip.compress(payload, mtime=0))
    print(f"Wrote {OUT} ({OUT.stat().st_size:,} bytes): {len(records)} Sealie VF glyphs")


if __name__ == "__main__":
    main()
