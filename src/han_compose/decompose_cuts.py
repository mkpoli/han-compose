"""Contour-index host cuts from the local han-decompose v0.1.0 release.

The release's fonts.json, cuts.*.tsv.gz and outlines/ shards define the input:
https://github.com/mkpoli/han-decompose/releases/tag/v0.1.0 . Accepted cuts are
machine-checked evidence; the composer's host checks still apply.
"""

from __future__ import annotations

import gzip
import hashlib
import itertools
import json
import math
import os
import re
from collections.abc import Iterator
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path

import numpy as np

from . import compose as C

DEFAULT_RELEASE = Path.home() / ".cache" / "han-decompose" / "release" / "v0.1.0"
CUT_TABLES = ("cuts.babelstone.tsv.gz", "cuts.zi-tools.tsv.gz", "cuts.chise.tsv.gz")


def _selector_char(glyph_sel: str, char_col: str) -> str | None:
    """Read Unicode selectors exactly, including IVS; reject non-Unicode selectors."""
    if not re.fullmatch(r"U\+[0-9A-Fa-f]{4,6}(?:\.[0-9A-Fa-f]{4,6})?", glyph_sel):
        return None
    try:
        chars = [chr(int(n, 16)) for n in glyph_sel[2:].split(".")]
    except ValueError:
        return None
    if len(chars) == 2 and not C._selector(chars[1]):
        return None
    char = "".join(chars)
    return char if char_col in (chars[0], char) else None


def _parse_path(value: str) -> tuple[int, ...] | None:
    if not re.fullmatch(r"[0-2](?:\.[0-2])*", value):
        return None
    return tuple(map(int, value.split(".")))


def _node(tree: C.Node, path: tuple[int, ...]) -> C.Node | None:
    for step in path:
        if not isinstance(tree, tuple) or not 0 <= step < len(tree) - 1:
            return None
        tree = tree[step + 1]
    return tree


@dataclass(frozen=True)
class Cut:
    indices: tuple[int, ...]
    grain: str
    fit: float


# Each candidate contains siblings from one source description of one exact tree.
CutKey = tuple[str, str, str, tuple[int, ...]]
Candidates = dict[CutKey, tuple[tuple[Cut, ...], ...]]


def _stamp(path: Path) -> tuple[str, int, int] | None:
    if not path.is_file():
        return None
    stat = path.stat()
    return str(path), stat.st_mtime_ns, stat.st_size


@lru_cache(maxsize=2)
def _load_tables(stamps: tuple, wanted_fonts: frozenset[str]) -> Candidates:
    candidates: dict[CutKey, list[tuple[Cut, ...]]] = {}
    for stamp in stamps:
        if stamp is None:
            continue
        readings: dict[tuple, dict[tuple[int, ...], Cut | None]] = {}
        with gzip.open(stamp[0], "rt", encoding="utf-8") as stream:
            lines = (line.rstrip("\r\n") for line in stream if line.strip() and not line.startswith("#"))
            header = next(lines, "").split("\t")
            required = ("font", "glyph", "char", "source", "description", "tree", "path", "text", "contours", "grain", "fit", "status")
            if not set(required) <= set(header):
                raise ValueError(f"Invalid han-decompose header in {Path(stamp[0]).name}")
            positions = [header.index(name) for name in required]
            font_col = header.index("font")
            for line in lines:
                cols = line.split("\t")
                if len(cols) != len(header) or cols[font_col] not in wanted_fonts:
                    continue
                font, selector, char, source, description, tree, path, text, indices, grain, fit, status = (cols[i] for i in positions)
                char = _selector_char(selector, char)
                path = _parse_path(path)
                if char is None or path is None:
                    continue
                reading = readings.setdefault((font, char, tree, source, description), {})
                cut = None
                try:
                    nums = tuple(map(int, indices.split()))
                    score = float(fit) if fit else 0.0
                    operand = _node(C.parse(tree), path)
                    if (status == "accepted" and grain in {"piece", "contour"}
                            and nums and min(nums) >= 0 and len(set(nums)) == len(nums)
                            and math.isfinite(score) and operand is not None and C.key(operand) == text):
                        cut = Cut(nums, grain, score)
                except (ValueError, TypeError):
                    pass
                # Conflicting duplicate rows invalidate this reading at this path.
                reading[path] = cut if path not in reading or reading[path] == cut else None
        for (font, char, tree, _source, _description), reading in readings.items():
            try:
                parsed = C.parse(tree)
            except ValueError:
                continue
            for parent in {path[:-1] for path in reading}:
                node = _node(parsed, parent)
                if not isinstance(node, tuple) or len(node) < 3:
                    continue
                siblings = tuple(reading.get((*parent, i)) for i in range(len(node) - 1))
                if any(cut is None for cut in siblings):
                    continue
                used = [i for cut in siblings for i in cut.indices]
                if len(set(used)) != len(used) or len({cut.grain for cut in siblings}) != 1:
                    continue
                # A stored ancestor, if present, must accept and contain this node's ink.
                if any(prefix in reading and (reading[prefix] is None or not set(used) <= set(reading[prefix].indices))
                       for length in range(1, len(parent) + 1) if (prefix := parent[:length])):
                    continue
                if parent in reading and set(used) != set(reading[parent].indices):
                    continue
                if any(cut is not None and other[:len(parent)] != parent
                       and parent[:len(other)] != other and set(used).intersection(cut.indices)
                       for other, cut in reading.items()):
                    continue
                key = (font, char, tree, parent)
                bucket = candidates.setdefault(key, [])
                if siblings not in bucket:
                    bucket.append(siblings)
    return {key: tuple(sorted(rows, key=lambda row: min(cut.fit for cut in row), reverse=True))
            for key, rows in candidates.items()}


# Peer checks revisit many blocks; retain compact metadata across those checks.
@lru_cache(maxsize=512)
def _outline_metadata(stamp: tuple) -> dict:
    """Retain counts and piece partitions, without keeping the shard's point arrays."""
    with gzip.open(stamp[0], "rt", encoding="utf-8") as stream:
        data = json.load(stream)
    if data.get("format") != "han-decompose/outlines@1.0":
        return {}
    return {selector: (len(glyph["contours"]), tuple(tuple(piece) for piece in glyph["pieces"]))
            for selector, glyph in data["glyphs"].items()}


@dataclass
class DecomposeCutter:
    font: C.Font
    release_dir: Path
    sha_to_font_id: dict[str, str]
    cuts: Candidates = field(default_factory=dict)
    revision: dict[str, tuple[int, int] | None] = field(default_factory=dict)

    @classmethod
    def of(cls, font: C.Font, release_dir: Path | None = None) -> DecomposeCutter | None:
        """Load local data once per release revision/font set; never download it."""
        if release_dir is None:
            release_dir = Path(os.environ.get("HAN_DECOMPOSE_RELEASE") or DEFAULT_RELEASE)
        release_dir = Path(release_dir).expanduser().resolve()
        fonts_path = release_dir / "fonts.json"
        if not fonts_path.is_file():
            return None
        meta = json.loads(fonts_path.read_text(encoding="utf-8"))
        if meta.get("format") != "han-decompose/fonts@1.0":
            raise ValueError("Unsupported han-decompose fonts.json format")
        # The composer reads variable fonts at wght=400 and static fallbacks at default.
        supported = {font.sha256: not font.static, **{fb.sha256: False for fb in font.fallbacks}}
        sha_to_font_id = {
            row["sha256"]: row["id"] for row in meta.get("fonts", [])
            if row.get("sha256") in supported and row.get("index", 0) == 0
            and row.get("instance", {}) == ({"wght": 400} if supported[row["sha256"]] else {})
            and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9@._-]*", row.get("id", ""))
        }
        if not sha_to_font_id:
            return None
        cutter = cls(font, release_dir, sha_to_font_id)
        cutter.revision = cutter._file_revisions()
        cutter.cuts = _load_tables(tuple(_stamp(release_dir / table) for table in CUT_TABLES), frozenset(sha_to_font_id.values()))
        cutter.fingerprint()  # Refuse a release changed while its tables were being read.
        return cutter

    def _file_revisions(self) -> dict[str, tuple[int, int] | None]:
        paths = [self.release_dir / name for name in ("fonts.json", *CUT_TABLES)]
        for font_id in sorted(self.sha_to_font_id.values()):
            paths.extend(sorted((self.release_dir / "outlines" / font_id).glob("*.json.gz")))
        return {path.relative_to(self.release_dir).as_posix(): stamp[1:] if (stamp := _stamp(path)) else None
                for path in paths}

    def fingerprint(self) -> str:
        """Identify the loaded snapshot; changed local inputs require a fresh composer."""
        if self._file_revisions() != self.revision:
            raise ValueError("han-decompose release changed; create a new composer")
        return hashlib.sha256(json.dumps([sorted(self.sha_to_font_id.items()), self.revision], sort_keys=True).encode()).hexdigest()

    def host_node(self, char: str, tree: tuple, path: tuple) -> C.Host | None:
        """Return the best complete partition before the composer's shape checks."""
        return next(self.host_nodes(char, tree, path), None)

    def host_nodes(self, char: str, tree: tuple, path: tuple) -> Iterator[C.Host]:
        """Offer coherent partitions in fit order so a failed gate can try the next."""
        font_id = self.sha_to_font_id.get(self.font.source_sha256(char))
        node = _node(tree, path)
        if font_id is None or not isinstance(node, tuple):
            return None
        candidates = self.cuts.get((font_id, char, C.key(tree), path), ())
        if not candidates:
            return None
        glyph = self.font.glyph(char)
        if glyph is None:
            return None
        selector = f"U+{ord(char[0]):04X}" + (f".{ord(char[1]):04X}" if len(char) == 2 else "")
        relative = f"outlines/{font_id}/{ord(char[0]) >> 8:03x}.json.gz"
        stamp = _stamp(self.release_dir / relative)
        if (stamp[1:] if stamp else None) != self.revision.get(relative):
            raise ValueError("han-decompose outlines changed; create a new composer")
        meta = _outline_metadata(stamp).get(selector) if stamp is not None else None
        if meta is None or meta[0] != len(glyph.contours):
            return None
        needs_pieces = not self.font.own(char) or self.font.static
        for candidate in candidates:
            sets = [set(cut.indices) for cut in candidate]
            used = set().union(*sets)
            if (len(candidate) != len(node) - 1 or any(needs_pieces and cut.grain != "piece" for cut in candidate)
                    or not used <= set(range(meta[0])) or (not path and len(used) != meta[0])):
                continue
            if candidate[0].grain == "piece":
                flattened = [i for piece in meta[1] for i in piece]
                if (not all(meta[1]) or len(flattened) != meta[0] or set(flattened) != set(range(meta[0]))
                        or any(set(piece) & indices and not set(piece) <= indices
                               for piece in meta[1] for indices in sets)):
                    continue
            pieces = [C.Part([glyph.contours[i] for i in cut.indices]) for cut in candidate]
            frame = C.Part([contour for piece in pieces for contour in piece.contours]).box
            gap = 0.0
            if node[0] in C.AXIS:
                axis = C.AXIS[node[0]]
                spans = sorted((piece.box[axis], piece.box[axis + 2]) for piece in pieces)
                gap = float(np.mean([b[0] - a[1] for a, b in itertools.pairwise(spans)]))
            yield C.Host(char, pieces, frame, gap, whole=not path, op=node[0])
