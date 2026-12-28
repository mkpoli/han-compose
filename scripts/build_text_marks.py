"""Build the punctuation of each style for the JavaScript text setting (`data/sources/text-marks/outlines.json.gz`).

The exports hold no punctuation, so `js/src/text.js` would set every style's in Noto Sans. This draws
the marks from each style's own fonts, or the serif one's where they lack one, as
`han_compose.text` does: an SVG path a mark, in a
1000-unit em with y down. Run with the fonts' cache in HAN_COMPOSE_CACHE.
"""

from __future__ import annotations

import gzip
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))

from han_compose import compose as C

MARKS = "、。，．：；！？「」『』（）《》〈〉【】〔〕［］｛｝—…‥～〜·・“”‘’ˊˇˋ˙ˉ＊／" + "!\"#%&'()*+,-./:;=?@[]_~"
OUT = ROOT / "data" / "sources" / "text-marks" / "outlines.json.gz"


def main() -> None:
    faces, sources = {}, {}
    serif = C.Font.of("serif")
    for style in C.STYLES:
        own = C.Font.of(style)
        drawn = {}
        for char in MARKS:
            font = own if own.glyph(char) is not None else serif
            glyph = font.glyph(char)
            drawn[char] = C.svg_path([C.Placed(glyph, glyph.box, glyph.box)])
            digest = font.source_sha256(char)
            source = next(s for s in (font.style.font, *font.style.fallbacks) if s.sha256 == digest)
            sources[source.file] = {"font": source.file, "sha256": source.sha256, "url": source.url, "license": source.licence}
        faces[style] = drawn
        print(f"{style}: {len(drawn)} marks, from serif {''.join(c for c in MARKS if own.glyph(c) is None) or 'none'}")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    raw = json.dumps({"sources": list(sources.values()), "faces": faces}, ensure_ascii=False, separators=(",", ":")).encode()
    OUT.write_bytes(gzip.compress(raw, compresslevel=9, mtime=0))
    print(f"{OUT.relative_to(ROOT)}: {OUT.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
