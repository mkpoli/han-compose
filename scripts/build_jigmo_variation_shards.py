# /// script
# requires-python = ">=3.11"
# dependencies = ["fonttools==4.63.0"]
# ///
"""Write the outlines of the variation sequences Jigmo 2025-09-12 (CC0 1.0) draws with a glyph of
their own into data/unicode/outlines/v000.json.gz..: one shard per 256 base code points, each record
keyed by the base character and its selector. A sequence Jigmo maps to its base character's glyph
gets no record. data/unicode/variation.json lists the shards, and data/unicode/outlines.json their
sizes, digests and the fonts' own.

Run:
  uv run scripts/build_jigmo_variation_shards.py cache/fonts/Jigmo-20250912-Jigmo*.ttf
"""
from __future__ import annotations

import argparse
import base64
import gzip
import hashlib
import json
import struct
from pathlib import Path

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.perimeterPen import PerimeterPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
UNICODE = ROOT / "data" / "unicode"
OUT = UNICODE / "outlines"
URL = "https://kamichikoichi.github.io/jigmo/Jigmo-20250912.zip"
COPYRIGHT = "Jigmo 2025-09-12, Kamichi Koichi and GlyphWiki's contributors (CC0 1.0)"


def packed(values: list[int]) -> str:
    return base64.b64encode(struct.pack("<" + "h" * len(values), *values)).decode("ascii")


def contours(glyphs, name: str, scale: float, quant: int) -> list[list[str]]:
    """A glyph's contours as the bundled outlines write them: pen commands (`M`, `L`, `Q` with its
    point count), the points in 1/quant units, and a heavy delta of zeros for a static font."""
    pen = DecomposingRecordingPen(glyphs)
    glyphs[name].draw(pen)
    out: list[list[str]] = []
    ops, flat = "", []

    def add(points) -> None:
        for x, y in points:
            flat.extend((round(x * scale * quant), round(y * scale * quant)))

    for op, args in pen.value:
        if op == "moveTo":
            ops, flat = "M", []
            add(args)
        elif op == "lineTo":
            ops += "L"
            add(args)
        elif op == "qCurveTo":
            if args[-1] is None:
                # A contour of off-curve points alone starts midway between its last and first.
                off = list(args[:-1])
                start = ((off[-1][0] + off[0][0]) / 2, (off[-1][1] + off[0][1]) / 2)
                ops, flat = "M", []
                add([start])
                args = (*off, start)
            ops += f"Q{len(args)}"
            add(args)
        elif op in ("closePath", "endPath"):
            if len(flat) >= 6:
                out.append([ops, packed(flat), packed([0] * len(flat))])
            ops, flat = "", []
        else:
            raise ValueError(f"{name}: unexpected pen command {op}")
    return out


def record(glyphs, name: str, key: str, scale: float, quant: int) -> dict | None:
    bounds = BoundsPen(glyphs)
    glyphs[name].draw(bounds)
    if not bounds.bounds or bounds.bounds[0] == bounds.bounds[2] or bounds.bounds[1] == bounds.bounds[3]:
        return None
    drawn = contours(glyphs, name, scale, quant)
    if not drawn:
        return None
    perimeter = PerimeterPen(glyphs)
    glyphs[name].draw(perimeter)
    return {
        "k": key,
        "G": {"v": 0, "b": [round(v * scale, 4) for v in bounds.bounds], "p": drawn},
        "ink": round(perimeter.value * scale, 4),
        "o": len(drawn),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("fonts", type=Path, nargs="+", help="Jigmo.ttf, Jigmo2.ttf and Jigmo3.ttf of the 2025-09-12 release")
    args = parser.parse_args()

    manifest_path = UNICODE / "outlines.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    quant = int(manifest["build"]["quantization"])

    shards: dict[str, dict[str, dict]] = {}
    sources = []
    for path in sorted(args.fonts):
        count = 0
        with TTFont(path) as font:
            scale = 1000.0 / font["head"].unitsPerEm
            glyphs = font.getGlyphSet()
            best = font.getBestCmap()
            for table in font["cmap"].tables:
                if table.format != 14:
                    continue
                for selector, pairs in sorted(table.uvsDict.items()):
                    for base, name in sorted(pairs, key=lambda pair: pair[0]):
                        # None, or the base character's glyph: the sequence draws as the character does.
                        if name is None or name == best.get(base):
                            continue
                        key = chr(base) + chr(selector)
                        shard = shards.setdefault(f"v{base >> 8:03x}", {})
                        if key in shard:
                            continue
                        made = record(glyphs, name, key, scale, quant)
                        if made is not None:
                            shard[key] = made
                            count += 1
        sources.append({"file": path.name, "sha256": hashlib.sha256(path.read_bytes()).hexdigest(), "license": "CC0-1.0",
                        "copyright": COPYRIGHT, "url": URL, "variationSequences": count})

    for stale in OUT.glob("v*.json.gz"):
        stale.unlink()
    total = 0
    for name in [key for key in manifest["shards"] if key.startswith("v")]:
        del manifest["shards"][name]
    for name, payload in sorted(shards.items()):
        if not payload:
            continue
        raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        packed_file = gzip.compress(raw, 9, mtime=0)
        (OUT / f"{name}.json.gz").write_bytes(packed_file)
        total += len(packed_file)
        manifest["shards"][name] = {"count": len(payload), "bytes": len(packed_file), "sha256": hashlib.sha256(packed_file).hexdigest()}
    manifest["shards"] = dict(sorted(manifest["shards"].items()))
    manifest["sources"] = [source for source in manifest["sources"] if "variationSequences" not in source] + sources
    manifest["variationSequences"] = sum(source["variationSequences"] for source in sources)
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    names = sorted(name[1:] for name, payload in shards.items() if payload)
    (UNICODE / "variation.json").write_text(json.dumps(names, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Wrote {len(names)} variation shards ({manifest['variationSequences']} sequences, {total:,} bytes)")


if __name__ == "__main__":
    main()
