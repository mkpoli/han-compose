"""Internal benchmark-only GlyphWiki/KAGE-styled Serif face (`kage-serif`).

This module is strictly excluded from public `STYLES` / `FONT_STYLES` so `ids-input` and public
exports never expose it. It exists solely to feed genuine GlyphWiki KAGE Mincho component outlines
and strokes into `han-compose` so composed outputs can be compared pixel-by-pixel and structurally
against GlyphWiki's own KAGE-rendered ground truth.
"""

from __future__ import annotations

import dataclasses
import gzip
import json
import re
from collections.abc import Iterable, Mapping
from pathlib import Path

import numpy as np

from .compose import (
    ASCENT,
    EM,
    LATER,
    STATIC_GROW,
    STYLES,
    Contour,
    Font,
    Part,
    _across,
    _rings,
    full_form,
)

#: Internal-only benchmark style names; explicitly excluded from `STYLES` and public face lists.
BENCHMARK_STYLES: tuple[str, ...] = ("kage-serif",)

#: KAGE's coordinate frame is 200x200 with y pointing down; map to han-compose's 1000-unit em (y in [-120, 880]).
KAGE_UPEM = 200.0
KAGE_SCALE = EM / KAGE_UPEM

#: Default local cache built by `han-decompose` (reused without re-downloading).
DEFAULT_KAGE_DUMP = Path.home() / ".cache" / "han-decompose" / "glyphwiki" / "glyphwiki-20261115.jsonl.gz"

_UCS_RE = re.compile(r"^u([0-9a-f]{4,6})(?:-u(e01[0-9a-f]{2}))?$")

#: Internal Style descriptor cloned from Serif static parameters (never registered in `STYLES`).
KAGE_SERIF_STYLE = dataclasses.replace(
    STYLES["serif"],
    name="kage-serif",
    fallbacks=(),
    kindred=True,
    own_hosts=True,
    synthetic_y=False,
)


def kage_name_to_char(name: str) -> str | None:
    """Convert a GlyphWiki UCS name (`u6728` or `u6728-ue0100`) to a Unicode string, or None."""
    m = _UCS_RE.match(name)
    if not m:
        return None
    cp = int(m.group(1), 16)
    if not (0x2E80 <= cp <= 0x323AF):
        return None
    base = chr(cp)
    if m.group(2):
        return base + chr(int(m.group(2), 16))
    return base


def polygons_to_part(strokes: Iterable[Mapping[str, object]]) -> Part | None:
    """Convert KAGE Mincho stroke polygons (200x200, y-down) to a `han-compose` `Part`."""
    contours: list[Contour] = []
    for stroke in strokes:
        for poly in stroke.get("polygons", ()) or ():
            if len(poly) < 3:
                continue
            pts = np.array([[float(x) * KAGE_SCALE, ASCENT - float(y) * KAGE_SCALE] for x, y in poly], dtype=float)
            # Drop consecutive duplicates
            keep = np.ones(len(pts), dtype=bool)
            keep[1:] = np.hypot(np.diff(pts[:, 0]), np.diff(pts[:, 1])) > 1e-3
            pts = pts[keep]
            if len(pts) >= 2 and np.hypot(pts[-1, 0] - pts[0, 0], pts[-1, 1] - pts[0, 1]) <= 1e-3:
                pts = pts[:-1]
            if len(pts) < 3:
                continue
            # Ensure consistent clockwise outer winding for han-compose's static heavy growth
            area = 0.5 * float(np.sum(pts[:, 0] * np.roll(pts[:, 1], -1) - np.roll(pts[:, 0], -1) * pts[:, 1]))
            if area > 0:
                pts = pts[::-1].copy()
            ops = [("moveTo", 1, False), *(("lineTo", 1, False) for _ in range(len(pts) - 1))]
            contours.append(Contour(ops, pts, LATER, LATER))
    return Part(contours) if contours else None


def load_kage_records(dump_path: Path = DEFAULT_KAGE_DUMP, wanted: set[str] | None = None) -> dict[str, list[dict]]:
    """Load `char -> KAGE strokes` from a `glyphwiki-*.jsonl.gz` cache.

    When `wanted` is provided, only records whose Unicode character is in `wanted` (plus `丨` and `一`
    for stem-width calibration) are retained in memory.
    """
    keep = (wanted | {"丨", "一"}) if wanted is not None else None
    records: dict[str, list[dict]] = {}
    opener = gzip.open if dump_path.suffix == ".gz" else open
    with opener(dump_path, "rt", encoding="utf-8") as fh:
        for line in fh:
            if not line.strip():
                continue
            obj = json.loads(line)
            ch = kage_name_to_char(obj.get("name", ""))
            if ch is None:
                continue
            if keep is not None and ch not in keep:
                continue
            strokes = obj.get("strokes")
            if strokes:
                records[ch] = strokes
    return records


class KageSerifFont(Font):
    """Benchmark-only `Font` backed directly by GlyphWiki KAGE Mincho stroke polygons."""

    def __init__(self, records: Mapping[str, list[dict]], dump_path: Path | None = None):
        self.style = KAGE_SERIF_STYLE
        self.path = dump_path or DEFAULT_KAGE_DUMP
        self.fallbacks = []
        self._families = {}
        self._records: dict[str, list[dict]] = dict(records)
        self.cmap = {ord(ch): f"u{ord(ch):04x}" for ch in self._records if len(ch) == 1}
        self.variants = {}
        self.scale = 1.0
        self.shift = np.array([0.0, 0.0])
        self.static = True
        self.grow_y = 0.0
        self._parts: dict[str, Part | None] = {}

        # Calibrate stem widths directly from KAGE Mincho's 丨 (vertical) and 一 (horizontal)
        sx = self._measure_axis_stem("丨", 0, default=56.0)
        sy = self._measure_axis_stem("一", 1, default=26.0)
        self.stem = ((sx, sx + 2 * STATIC_GROW), (sy, sy + 2 * STATIC_GROW))

    @classmethod
    def from_dump(cls, dump_path: Path = DEFAULT_KAGE_DUMP, wanted: set[str] | None = None) -> KageSerifFont:
        return cls(load_kage_records(dump_path, wanted=wanted), dump_path=dump_path)

    def _measure_axis_stem(self, char: str, axis: int, default: float) -> float:
        strokes = self._records.get(char)
        if not strokes:
            return default
        part = polygons_to_part(strokes)
        if part is None or not part.contours:
            return default
        try:
            rings = _rings(part.contours, [c.light for c in part.contours], steps=4)
            return float(_across(rings, axis))
        except Exception:
            return default

    def _name(self, char: str) -> str | None:
        return char if char in self._records else None

    def own(self, char: str) -> bool:
        return char in self._records

    def kindred(self, char: str) -> bool:
        return char in self._records

    def has(self, char: str) -> bool:
        char = full_form(char) or char
        return char in self._records

    def glyph(self, char: str) -> Part | None:
        if char in self._parts:
            return self._parts[char]
        if (whole := full_form(char)) is not None and whole in self._records:
            return self.glyph(whole)
        strokes = self._records.get(char)
        if not strokes:
            self._parts[char] = None
            return None
        part = polygons_to_part(strokes)
        if part is not None and part.contours:
            self._later(part.contours, lambda contours=part.contours: self._own_heavy(char, contours))
        self._parts[char] = part
        return part
