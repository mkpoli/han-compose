"""Build the matched Latin outlines (OFL Fraunces) for Regular Kai."""

from __future__ import annotations

import gzip
import hashlib
import json
import math
import sys
import urllib.request
from pathlib import Path

import numpy as np
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))

from han_compose import compose as C
from han_compose import web_export as W

FONT_NAME = "Fraunces[SOFT,WONK,opsz,wght].ttf"
FONT_URL = "https://github.com/google/fonts/raw/main/ofl/fraunces/Fraunces%5BSOFT%2CWONK%2Copsz%2Cwght%5D.ttf"
FONT_SHA256 = "177ff6c0f14e5550a3c624247cd1189611d4eb65d000b14944c63d967958abbb"
LICENCE = "SIL OFL 1.1"
AXES = {"opsz": 24, "SOFT": 100, "wght": 215}
OPTICAL_SCALE = 0.94
RANGES = ((0x0021, 0x007E), (0x00A1, 0x00FF))
OUT = ROOT / "data" / "sources" / "regular-latin" / "outlines.json.gz"


def fetch_font(cache: Path) -> Path:
    path = cache / FONT_NAME
    if not path.exists():
        cache.mkdir(parents=True, exist_ok=True)
        req = urllib.request.Request(FONT_URL, headers={"User-Agent": "han-compose"})
        with urllib.request.urlopen(req, timeout=30) as response:
            path.write_bytes(response.read())
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    if digest != FONT_SHA256:
        raise ValueError(f"{FONT_NAME} SHA-256 mismatch: got {digest}, expected {FONT_SHA256}")
    return path


def contour_length(light: np.ndarray) -> float:
    if len(light) < 2:
        return 0.0
    deltas = np.roll(light, -1, axis=0) - light
    return float(np.hypot(deltas[:, 0], deltas[:, 1]).sum())


def build(font_path: Path) -> dict:
    tt = instantiateVariableFont(TTFont(font_path), AXES, inplace=False)
    gs = tt.getGlyphSet()
    cmap = tt.getBestCmap()
    scale = OPTICAL_SCALE * C.EM / tt["head"].unitsPerEm
    default_stem = C.STYLES["regular"].stem_curve
    records: dict[str, dict] = {}

    for lo, hi in RANGES:
        for cp in range(lo, hi + 1):
            gname = cmap.get(cp)
            if not gname:
                continue
            pen = DecomposingRecordingPen(gs)
            gs[gname].draw(pen)
            raw = C._contours(pen)
            if not raw:
                continue
            light_contours = [C.Contour(ops, pts * scale, pts * scale) for ops, pts in raw]
            by = -C.STATIC_GROW if C._ink_on_left(light_contours) else C.STATIC_GROW
            rings = C._rings(light_contours, [c.light for c in light_contours], steps=2)
            mask = C.fill(rings, 200, (0.0, C.ASCENT - C.EM, C.EM, C.ASCENT))
            measured = tuple(
                float(w) if np.isfinite(w) else float(default_stem[axis][0])
                for axis, w in enumerate(C.stems(mask, C.EM / 200))
            )
            contours = []
            for c in light_contours:
                heavy = C._grown(c.light, (by, by))
                contours.append(C.Contour(c.ops, c.light, heavy, width=measured))
            part = C.Part(contours)
            box = part.box
            ink = sum(contour_length(c.light) for c in contours)
            grid = C.fill(rings, 32, box).astype(float).reshape(8, 4, 8, 4).mean(axis=(1, 3)).ravel()
            shape = [
                1.0,
                *(np.array(box) / 1000.0),
                math.log(max(ink, 1.0)) / 10.0,
                math.log(max(box[2] - box[0], 1.0) / max(box[3] - box[1], 1.0)),
                *grid,
            ]
            ch = chr(cp)
            records[ch] = {
                "k": ch,
                "G": {"v": 1, **W.part_record(part)},
                "os": OPTICAL_SCALE,
                "ink": round(ink, 1),
                "o": len(contours),
                "nl": len(contours),
                "f": W._r(shape, 4),
            }

    return {
        "sources": [
            {
                "font": FONT_NAME,
                "sha256": FONT_SHA256,
                "url": FONT_URL,
                "license": LICENCE,
                "axes": AXES,
                "optical_scale": OPTICAL_SCALE,
                "faces": ["regular"],
            }
        ],
        "records": records,
    }


def main() -> None:
    cache = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("/tmp/fraunces-build")
    font_path = fetch_font(cache)
    payload = build(font_path)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    OUT.write_bytes(gzip.compress(raw, compresslevel=9, mtime=0))
    print(f"Wrote {OUT} ({len(payload['records'])} glyphs, {OUT.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
