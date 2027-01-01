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
_POS_RE = re.compile(r"^u([0-9a-f]{4,6})-(0[1-9]|1[01])$")

#: Official GlyphWiki KAGE positional/surround suffix conventions per (IDC, operand index):
#:   -01 left (偏), -02 right (旁), -03 top (冠), -04 bottom (脚),
#:   -05 surround/enclosure frame (構/垂/繞, e.g. u8d70-05 走, u9580-05 門, u52f9-05 勹),
#:   -06 enclosed inner form, -08 narrow middle.
KAGE_POSITION_SUFFIXES: dict[tuple[str, int], tuple[str, ...]] = {
    ("⿰", 0): ("01",),
    ("⿰", 1): ("02",),
    ("⿲", 0): ("01",),
    ("⿲", 1): ("08", "01"),
    ("⿲", 2): ("02",),
    ("⿱", 0): ("03",),
    ("⿱", 1): ("04",),
    ("⿳", 0): ("03",),
    ("⿳", 2): ("04",),
    ("⿴", 0): ("05",),
    ("⿴", 1): ("06",),
    ("⿵", 0): ("05",),
    ("⿵", 1): ("06",),
    ("⿶", 0): ("05",),
    ("⿶", 1): ("06",),
    ("⿷", 0): ("05",),
    ("⿷", 1): ("06",),
    ("⿸", 0): ("05",),
    ("⿸", 1): ("06",),
    ("⿹", 0): ("05",),
    ("⿹", 1): ("06",),
    ("⿺", 0): ("05",),
    ("⿺", 1): ("06",),
    ("⿼", 0): ("05",),
    ("⿼", 1): ("06",),
    ("⿽", 0): ("05",),
    ("⿽", 1): ("06",),
}

#: GlyphWiki KAGE compound-position aliases where KAGE uses a different code point in compounds
#: (e.g. Japanese 1-dot 辶 ufa66-j for 辶 in 道/遠/通/進/運 rather than 2-dot u8fb6-j).
KAGE_POSITION_ALIASES: dict[tuple[str, int, str], str] = {
    ("⿺", 0, "辶"): "辶",
}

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


def kage_positional_key(name: str) -> tuple[str, str] | None:
    """Convert a GlyphWiki positional name (`u8d70-05`, `u6728-01`) to `(char, suffix)`, or None."""
    m = _POS_RE.match(name)
    if not m:
        return None
    cp = int(m.group(1), 16)
    if not (0x2E80 <= cp <= 0x323AF):
        return None
    return chr(cp), m.group(2)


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


def load_kage_records(
    dump_path: Path = DEFAULT_KAGE_DUMP,
    wanted: set[str] | None = None,
) -> tuple[dict[str, list[dict]], dict[tuple[str, str], list[dict]]]:
    """Load `(char -> KAGE strokes, (char, suffix) -> KAGE positional strokes)` from a dump cache.

    When `wanted` is provided, only records whose base Unicode character is in `wanted` (plus `丨`,
    `一` for stem calibration, and any `KAGE_POSITION_ALIASES` targets) are retained in memory.
    """
    keep: set[str] | None = None
    if wanted is not None:
        keep = set(wanted) | {"丨", "一"}
        for (_, _, src), dst in KAGE_POSITION_ALIASES.items():
            if src in keep:
                keep.add(dst)
    records: dict[str, list[dict]] = {}
    positional: dict[tuple[str, str], list[dict]] = {}
    opener = gzip.open if dump_path.suffix == ".gz" else open
    with opener(dump_path, "rt", encoding="utf-8") as fh:
        for line in fh:
            if not line.strip():
                continue
            obj = json.loads(line)
            name = obj.get("name", "")
            strokes = obj.get("strokes")
            if not strokes:
                continue
            ch = kage_name_to_char(name)
            if ch is not None:
                if keep is None or ch in keep:
                    records[ch] = strokes
                continue
            pos = kage_positional_key(name)
            if pos is not None and (keep is None or pos[0] in keep):
                positional[pos] = strokes
    return records, positional


class KageSerifFont(Font):
    """Benchmark-only `Font` backed directly by GlyphWiki KAGE Mincho stroke polygons."""

    def __init__(
        self,
        records: Mapping[str, list[dict]],
        positional: Mapping[tuple[str, str], list[dict]] | None = None,
        dump_path: Path | None = None,
    ):
        self.style = KAGE_SERIF_STYLE
        self.path = dump_path or DEFAULT_KAGE_DUMP
        self.fallbacks = []
        self._families = {}
        self._records: dict[str, list[dict]] = dict(records)
        self._positional: dict[tuple[str, str], list[dict]] = dict(positional or {})
        self.cmap = {ord(ch): f"u{ord(ch):04x}" for ch in self._records if len(ch) == 1}
        self.variants = {}
        self.scale = 1.0
        self.shift = np.array([0.0, 0.0])
        self.static = True
        self.grow_y = 0.0
        self._parts: dict[str, Part | None] = {}
        self._pos_parts: dict[tuple[str, str], Part | None] = {}

        # Calibrate stem widths directly from KAGE Mincho's 丨 (vertical) and 一 (horizontal)
        sx = self._measure_axis_stem("丨", 0, default=56.0)
        sy = self._measure_axis_stem("一", 1, default=26.0)
        self.stem = ((sx, sx + 2 * STATIC_GROW), (sy, sy + 2 * STATIC_GROW))

    @classmethod
    def from_dump(cls, dump_path: Path = DEFAULT_KAGE_DUMP, wanted: set[str] | None = None) -> KageSerifFont:
        records, positional = load_kage_records(dump_path, wanted=wanted)
        return cls(records, positional=positional, dump_path=dump_path)

    def positional_glyph(self, char: str, op: str, index: int) -> Part | None:
        """Return GlyphWiki's KAGE positional/surround variant for `char` at `(op, index)`, or None."""
        base = full_form(char) or char
        alias = KAGE_POSITION_ALIASES.get((op, index, base))
        if alias is not None and (part := self.glyph(alias)) is not None:
            return part
        for suffix in KAGE_POSITION_SUFFIXES.get((op, index), ()):
            key = (base, suffix)
            if key in self._pos_parts:
                part = self._pos_parts[key]
                if part is not None:
                    return part
                continue
            strokes = self._positional.get(key)
            if not strokes:
                self._pos_parts[key] = None
                continue
            part = polygons_to_part(strokes)
            if part is not None and part.contours:
                self._later(part.contours, lambda contours=part.contours, ch=base: self._own_heavy(ch, contours))
            self._pos_parts[key] = part
            if part is not None:
                return part
        return None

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
