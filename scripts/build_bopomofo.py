"""Build the browser package's Bopomofo letters (`data/sources/bopomofo/outlines.json.gz`).

`records` holds the letters of Sans, `fangsong` and `woodblock` those the two faces borrow. Each is
the glyph the Python composer draws the letter with, at weight 400 and heavy, with the stroke width
measured on it, so that both engines bring a letter to the weight of the Han parts beside it.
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
SETS = {"sans": "records", "fangsong": "fangsong", "woodblock": "woodblock"}
#: What weighing a letter reads of a borrowing face, kept for drawings made without an export.
METRICS = ("STATIC", "HEAVY", "STEM_CURVE", "PART_STEMS", "PART_SPREAD", "PART_SCALE_LEAST", "WEIGHT_GROWTH", "GROW_Y", "stem")


def source_entry(source: C.Source) -> dict:
    return {"font": source.file, "sha256": source.sha256, "url": source.url, "license": source.licence}


def build(cache: Path | None = None) -> dict:
    fonts = {style: C.Font.of(style, cache) for style in SETS}
    pinned = {s.sha256: s for style in C.STYLES.values() for s in (style.font, *style.fallbacks, style.letters) if s}
    used = dict.fromkeys(font.source_sha256(char) for font in fonts.values() for char in LETTERS if font.has(char))
    out: dict = {"sources": [source_entry(pinned[sha]) for sha in used]}
    for style, name in SETS.items():
        composer = C.Composer(fonts[style], {})
        shapes: dict = {}
        out[name] = {
            char: {"k": char, **W.key_record(composer, char, None, shapes),
                   "G": {"v": int(composer.font.own(char)), **W.part_record(composer.font.glyph(char))}}
            for char in LETTERS if composer.font.has(char)
        }
        if name != "records":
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
