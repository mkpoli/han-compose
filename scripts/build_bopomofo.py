"""Build the browser package's Bopomofo letters (`data/sources/bopomofo/outlines.json.gz`).

Each set draws from its own primary font. The browser reads the light and heavy
outlines together with that face's metrics when there is no host export.
"""

from __future__ import annotations

import argparse
import gzip
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))

from han_compose import compose as C
from han_compose import web_export as W

OUT = ROOT / "data" / "sources" / "bopomofo" / "outlines.json.gz"
LETTERS = [chr(point) for point in (*range(0x3105, 0x3130), *range(0x31A0, 0x31C0))]
#: The key each style's letters are stored under.
SETS = {style: "records" if style == "sans" else style for style in C.STYLES}
METRICS = ("STATIC", "HEAVY", "STEM_CURVE", "PART_STEMS", "PART_SPREAD", "PART_SCALE_LEAST", "WEIGHT_GROWTH", "GROW_Y", "stem", "face", "FACING_LEAST")


def source_entry(source: C.Source) -> dict:
    return {"font": source.file, "sha256": source.sha256, "url": source.url, "license": source.licence}


def build(cache: Path | None = None) -> dict:
    out: dict = {"sources": []}
    for style, name in SETS.items():
        composer = C.Composer(C.Font(C.font_file(cache, style), [], style), {})
        out["sources"].append({**source_entry(composer.font.style.font),
                               "copyright": composer.font.font["name"].getDebugName(0)})
        shapes: dict = {}
        out[name] = {
            char: {"k": char, **W.key_record(composer, char, None, shapes),
                   "G": {"v": int(composer.font.own(char)), **W.part_record(composer.font.glyph(char))}}
            for char in LETTERS if composer.font.has(char)
        }
        constants = W.constants(composer)
        out.setdefault("metrics", {})[style] = {key: constants[key] for key in METRICS}
    return out


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=None)
    args = parser.parse_args()
    data = build(args.cache)
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    OUT.write_bytes(gzip.compress(text, 9, mtime=0))
    print({name: len(data[name]) for name in SETS.values()}, OUT.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
