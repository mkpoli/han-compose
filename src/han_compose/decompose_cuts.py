"""Host cuts from local han-decompose releases (Format 1.0 TSV and Format 2.0 JSON shards).

Format 1.0 releases (e.g. v0.1.0) supply `fonts.json`, `cuts.*.tsv.gz`, and `outlines/` shards.
Format 2.0 releases and cutting runs supply `cuts/<font>/*.json.gz` and `outlines/<font>/*.json.gz`,
including watertight `subpiece` outlines on fused glyphs. Accepted cuts are machine-checked
evidence; the composer's host checks still apply.
"""

from __future__ import annotations

import gzip
import hashlib
import itertools
import json
import math
import os
import re
from collections.abc import Iterator, Sequence
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path

import numpy as np

from . import compose as C

RELEASE_ROOT = Path.home() / ".cache" / "han-decompose" / "release"
DEFAULT_RELEASE = RELEASE_ROOT / "v0.1.0"
DEFAULT_RUNS = Path.home() / ".cache" / "han-decompose" / "runs"
CUT_TABLES = ("cuts.babelstone.tsv.gz", "cuts.zi-tools.tsv.gz", "cuts.chise.tsv.gz")
_SEMVER_RE = re.compile(r"^v(\d+)\.(\d+)\.(\d+)$")
_OP_RE = re.compile(r"([MLQC])(\d*)")
_OP_NAMES = {"M": "moveTo", "L": "lineTo", "Q": "qCurveTo", "C": "curveTo"}
_OP_ARITY = {"M": 1, "L": 1, "Q": 2, "C": 3}


def default_release() -> Path:
    """Return the highest semver local release containing `fonts.json`, or `DEFAULT_RELEASE`."""
    if RELEASE_ROOT.is_dir():
        found: list[tuple[tuple[int, int, int], Path]] = []
        for entry in RELEASE_ROOT.iterdir():
            if not entry.is_dir() or not (entry / "fonts.json").is_file():
                continue
            match = _SEMVER_RE.fullmatch(entry.name)
            if match:
                found.append((tuple(int(g) for g in match.groups()), entry))  # type: ignore[arg-type]
        if found:
            found.sort(key=lambda item: item[0], reverse=True)
            return found[0][1]
    return DEFAULT_RELEASE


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


def _decode_ops(spec: str) -> list[tuple[str, int, bool]]:
    """Decode compact Schema 2.0 contour ops (`MLLQ2C3`) into `Contour.ops` tuples."""
    ops: list[tuple[str, int, bool]] = []
    for letter, count_s in _OP_RE.findall(spec):
        n = int(count_s) if count_s else _OP_ARITY[letter]
        ops.append((_OP_NAMES[letter], n, False))
    return ops


def _outline_to_part(
    outline: tuple[tuple[str, tuple[int, ...]], ...],
    shift: np.ndarray,
) -> C.Part | None:
    """Convert a Schema 2.0 quantized sub-piece outline into a static `C.Part`."""
    contours = []
    for ops_str, flat in outline:
        ops = _decode_ops(ops_str)
        if not ops or len(flat) % 2:
            return None
        pts = np.asarray(flat, dtype=np.float64).reshape(-1, 2) / 100.0 + shift
        if len(pts) != sum(n for _, n, _ in ops):
            return None
        contours.append(C.Contour(ops, pts, pts, None, kindred=False, foreign=True))
    return C.Part(contours) if contours else None


#: A severed outline is a stray tip under this share of the rest of its piece, and with at least this
#: share of its width past the rest.
STRAY_AREA, STRAY_PAST = 0.15, 0.5


def _area(contours: Sequence[C.Contour]) -> float:
    """The ink of the outlines, less their counters. An outline that runs against the one directly
    around it turns ink into counter or back, so the inner 口 of 回 is ink again."""
    signed = [float((x * np.roll(y, -1) - y * np.roll(x, -1)).sum()) / 2 for x, y in (c.light.T for c in contours)]
    boxes = [_outline_box([c]) for c in contours]
    ink: dict[int, bool] = {}
    # Largest first, so what lies around an outline is settled before it; the last found is the closest.
    for k in sorted(range(len(contours)), key=lambda k: -abs(signed[k])):
        around = [o for o in ink if abs(signed[o]) > abs(signed[k])
                  and (boxes[k][:2] >= boxes[o][:2]).all() and (boxes[k][2:] <= boxes[o][2:]).all()]
        ink[k] = ink[around[-1]] == (signed[k] * signed[around[-1]] > 0) if around else True
    return sum(abs(signed[k]) if solid else -abs(signed[k]) for k, solid in ink.items())


def _outline_box(contours: Sequence[C.Contour]) -> np.ndarray:
    pts = np.vstack([c.light for c in contours])
    return np.concatenate([pts.min(axis=0), pts.max(axis=0)])


def without_stray_tips(pieces: Sequence[C.Part], node: tuple, glyph: C.Part, outlines) -> list[C.Part]:
    """The pieces of a cut through fused strokes, less the tips of a neighbour's strokes left on them:
    TW-Kai's 槬 gives 木 the left end of 大's bar. A tip is a small outline the glyph does not have,
    it lies past the rest of its piece towards a neighbour, and the piece has more outlines than its operand (`outlines`
    counts a character's). A severed stroke of the operand's own (忄's right dot) is one of its count."""
    axis = C.AXIS.get(node[0])
    if axis is None:
        return list(pieces)
    whole = [_outline_box([c]) for c in glyph.contours]

    def stray(contour: C.Contour, others: list[C.Contour], low: bool, high: bool) -> bool:
        box = _outline_box([contour])
        if any(np.abs(box - other).max() <= 2 for other in whole):
            return False
        rest = _outline_box(others)
        # How far it reaches past the rest, on a side where the piece has a neighbour.
        past = max(rest[axis] - box[axis] if low else 0.0, box[axis + 2] - rest[axis + 2] if high else 0.0)
        return (past > 0 and past >= STRAY_PAST * (box[axis + 2] - box[axis])
                and _area([contour]) < STRAY_AREA * _area(others))

    clean = []
    for at, (piece, operand) in enumerate(zip(pieces, node[1:])):
        known = [outlines(leaf) for leaf in C._leaves(operand)]
        kept = list(piece.contours)
        # Pieces run left to right, and top to bottom while y runs upwards.
        first, last = at == 0, at == len(pieces) - 1
        low, high = (not last, not first) if axis else (not first, not last)
        # Smallest first and again after each removal, never below the operand's own count.
        while all(known) and len(kept) > max(1, sum(known)):
            tip = next((k for k in sorted(range(len(kept)), key=lambda k: _area([kept[k]]))
                        if stray(kept[k], [*kept[:k], *kept[k + 1:]], low, high)), None)
            if tip is None:
                break
            del kept[tip]
        clean.append(piece if len(kept) == len(piece.contours) else C.Part(kept))
    return clean


OutlineSpec = tuple[tuple[str, tuple[int, ...]], ...]


@dataclass(frozen=True)
class Cut:
    indices: tuple[int, ...]
    grain: str
    fit: float
    outline: OutlineSpec | None = None


# Each candidate contains siblings from one source description of one exact tree.
CutKey = tuple[str, str, str, tuple[int, ...]]
Candidates = dict[CutKey, tuple[tuple[Cut, ...], ...]]


def _stamp(path: Path) -> tuple[str, int, int] | None:
    if not path.is_file():
        return None
    stat = path.stat()
    return str(path), stat.st_mtime_ns, stat.st_size


@lru_cache(maxsize=4)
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


@lru_cache(maxsize=4)
def _load_v2_shards(stamps: tuple, wanted_fonts: frozenset[str]) -> Candidates:
    """Load Format 2.0 `cuts/<font>/*.json.gz` shards (piece, contour, and subpiece cuts)."""
    candidates: dict[CutKey, list[tuple[Cut, ...]]] = {}
    for stamp in stamps:
        if stamp is None:
            continue
        with gzip.open(stamp[0], "rt", encoding="utf-8") as stream:
            data = json.load(stream)
        if data.get("format") != "han-decompose/cuts@2.0":
            continue
        font = data.get("font", "")
        if font not in wanted_fonts:
            continue
        for reading in data.get("readings", ()):
            if not reading.get("complete"):
                continue
            grain = reading.get("method", {}).get("grain", "")
            if grain not in {"piece", "contour", "subpiece"}:
                continue
            glyph_id = reading.get("glyph", "")
            if "/" not in glyph_id:
                continue
            selector = glyph_id.split("/", 1)[1]
            char = _selector_char(selector, "")
            if char is None:
                # Format 2.0 has no separate char column; derive from selector directly.
                if not re.fullmatch(r"U\+[0-9A-Fa-f]{4,6}(?:\.[0-9A-Fa-f]{4,6})?", selector):
                    continue
                chars = [chr(int(n, 16)) for n in selector[2:].split(".")]
                if len(chars) == 2 and not C._selector(chars[1]):
                    continue
                char = "".join(chars)
            layer_raw = reading.get("layer", ())
            if not isinstance(layer_raw, list) or any(not isinstance(x, int) or x < 0 for x in layer_raw):
                continue
            layer = tuple(layer_raw)
            exprs = [s for s in (reading.get("text", ""), reading.get("tree", "")) if s]
            if not exprs:
                continue
            raw_cuts = reading.get("cuts", ())
            if not raw_cuts or any(c.get("status") != "accepted" for c in raw_cuts):
                continue
            by_idx: dict[int, Cut] = {}
            ok = True
            for c in raw_cuts:
                cpath = c.get("path", ())
                if not isinstance(cpath, list) or len(cpath) != 1 or not isinstance(cpath[0], int):
                    ok = False
                    break
                idxs = tuple(c.get("contours", ()))
                if not idxs or any(not isinstance(i, int) or i < 0 for i in idxs):
                    ok = False
                    break
                score = float(c.get("evidence", {}).get("fit", 0.0))
                if not math.isfinite(score):
                    ok = False
                    break
                outline_spec: OutlineSpec | None = None
                if "outline" in c:
                    raw_out = c["outline"]
                    if not isinstance(raw_out, list) or not raw_out:
                        ok = False
                        break
                    outline_spec = tuple((str(ops), tuple(int(v) for v in coords)) for ops, coords in raw_out)
                by_idx[cpath[0]] = Cut(idxs, grain, score, outline_spec)
            if not ok or len(by_idx) != len(raw_cuts):
                continue
            siblings = tuple(by_idx.get(i) for i in range(len(raw_cuts)))
            if any(cut is None for cut in siblings):
                continue
            # Non-subpiece cuts must be contour-disjoint across siblings.
            if grain != "subpiece":
                used = [i for cut in siblings for i in cut.indices]
                if len(set(used)) != len(used):
                    continue
            for expr in dict.fromkeys(exprs):
                key = (font, char, expr, layer)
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
    if data.get("format") not in {"han-decompose/outlines@1.0", "han-decompose/outlines@2.0"}:
        return {}
    return {selector: (len(glyph["contours"]), tuple(tuple(piece) for piece in glyph["pieces"]))
            for selector, glyph in data["glyphs"].items()}


def _discover_fonts_meta(roots: Sequence[Path]) -> list[dict]:
    """Read pinned font metadata from `fonts.json` files (Format 1.0 or 2.0)."""
    seen_files: set[Path] = set()
    rows: list[dict] = []
    candidates: list[Path] = []
    for root in roots:
        candidates.append(root / "fonts.json")
    env_fonts = os.environ.get("HAN_DECOMPOSE_FONTS")
    if env_fonts:
        candidates.append(Path(env_fonts).expanduser())
    # Also check sibling han-decompose repo's pins/fonts.json (from checkout or worktree).
    here = Path(__file__).resolve()
    for depth in (3, 4):
        if depth < len(here.parents):
            candidates.append(here.parents[depth] / "han-decompose" / "pins" / "fonts.json")
    for path in candidates:
        resolved = path.expanduser().resolve() if path.exists() else path
        if resolved in seen_files or not resolved.is_file():
            continue
        seen_files.add(resolved)
        meta = json.loads(resolved.read_text(encoding="utf-8"))
        if meta.get("format") not in {"han-decompose/fonts@1.0", "han-decompose/fonts@2.0"}:
            raise ValueError(f"Unsupported han-decompose fonts.json format in {resolved}")
        rows.extend(meta.get("fonts", []))
    return rows


@dataclass
class DecomposeCutter:
    font: C.Font
    release_dir: Path
    sha_to_font_id: dict[str, str]
    #: Root directory supplying each loaded `font_id` (release dir or Format 2.0 run dir).
    font_roots: dict[str, Path] = field(default_factory=dict)
    cuts: Candidates = field(default_factory=dict)
    revision: dict[str, tuple[int, int] | None] = field(default_factory=dict)
    #: The design each font file belongs to; a design may be split over several files.
    designs: dict[str | None, str | None] = field(default_factory=dict)

    @classmethod
    def of(
        cls,
        font: C.Font,
        release_dir: Path | None = None,
        run_dirs: Sequence[Path] | None = None,
    ) -> DecomposeCutter | None:
        """Load local release and/or Format 2.0 run cuts for `font`; never download."""
        explicit_release = release_dir is not None
        if release_dir is None:
            env_dir = os.environ.get("HAN_DECOMPOSE_RELEASE")
            release_dir = Path(env_dir) if env_dir else default_release()
        release_dir = Path(release_dir).expanduser().resolve()

        extra_runs: list[Path] = []
        if run_dirs is not None:
            extra_runs = [Path(p).expanduser().resolve() for p in run_dirs]
        elif not explicit_release:
            env_runs = os.environ.get("HAN_DECOMPOSE_RUNS")
            runs_root = Path(env_runs).expanduser() if env_runs else DEFAULT_RUNS
            if runs_root.is_dir():
                extra_runs = sorted(p.resolve() for p in runs_root.iterdir() if (p / "cuts").is_dir())

        roots = ([release_dir] if release_dir.is_dir() else []) + extra_runs
        if not roots:
            return None

        # When an explicit release_dir is passed, require its own fonts.json (strict contract).
        if explicit_release and not (release_dir / "fonts.json").is_file():
            return None
        meta_rows = _discover_fonts_meta([release_dir] if explicit_release else roots)
        if not meta_rows:
            return None

        # The composer reads variable fonts at wght=400 and static fallbacks at default.
        supported = {font.sha256: not font.static, **{fb.sha256: False for fb in font.fallbacks}}
        sha_to_font_id: dict[str, str] = {}
        for row in meta_rows:
            sha = row.get("sha256")
            fid = row.get("id", "")
            if (sha in supported and sha not in sha_to_font_id and row.get("index", 0) == 0
                    and row.get("instance", {}) == ({"wght": 400} if supported[sha] else {})
                    and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9@._-]*", fid)):
                sha_to_font_id[sha] = fid
        if not sha_to_font_id:
            return None

        # Assign each font_id to its backing root (v1 release first, then Format 2.0 run dirs).
        font_roots: dict[str, Path] = {}
        v1_fonts: set[str] = set()
        v2_shards_by_root: dict[Path, list[Path]] = {}
        has_v1_tables = any((release_dir / table).is_file() for table in CUT_TABLES)

        for fid in sha_to_font_id.values():
            if has_v1_tables and (release_dir / "outlines" / fid).is_dir():
                font_roots[fid] = release_dir
                v1_fonts.add(fid)
                continue
            for root in roots:
                cuts_dir = root / "cuts" / fid
                if cuts_dir.is_dir():
                    shards = sorted(cuts_dir.glob("*.json.gz"))
                    if shards:
                        font_roots[fid] = root
                        v2_shards_by_root.setdefault(root, []).extend(shards)
                        break

        sha_to_font_id = {sha: fid for sha, fid in sha_to_font_id.items() if fid in font_roots}
        if not sha_to_font_id:
            return None

        primary_dir = release_dir if release_dir.is_dir() else next(iter(font_roots.values()))
        designs = {row.get("sha256"): row.get("design") for row in meta_rows if row.get("design")}
        cutter = cls(font, primary_dir, sha_to_font_id, font_roots=font_roots, designs=designs)
        cutter.revision = cutter._file_revisions()

        v1_cuts = (
            _load_tables(tuple(_stamp(release_dir / table) for table in CUT_TABLES), frozenset(v1_fonts))
            if v1_fonts
            else None
        )
        v2_cuts = None
        if v2_shards_by_root:
            v2_stamps = tuple(
                _stamp(shard)
                for root in sorted(v2_shards_by_root)
                for shard in v2_shards_by_root[root]
            )
            v2_fonts = frozenset(fid for fid in sha_to_font_id.values() if fid not in v1_fonts)
            v2_cuts = _load_v2_shards(v2_stamps, v2_fonts)

        if v1_cuts is not None and v2_cuts is not None:
            cutter.cuts = {**v1_cuts, **v2_cuts}
        elif v1_cuts is not None:
            cutter.cuts = v1_cuts
        elif v2_cuts is not None:
            cutter.cuts = v2_cuts
        else:
            cutter.cuts = {}
        cutter.fingerprint()  # Refuse a release changed while its tables were being read.
        return cutter

    def _file_revisions(self) -> dict[str, tuple[int, int] | None]:
        revs: dict[str, tuple[int, int] | None] = {}
        if any(root == self.release_dir for root in self.font_roots.values()):
            for name in ("fonts.json", *CUT_TABLES):
                path = self.release_dir / name
                if path.is_file() or name == "fonts.json":
                    revs[name] = stamp[1:] if (stamp := _stamp(path)) else None
        for font_id, root in sorted(self.font_roots.items()):
            prefix = "" if root == self.release_dir else f"{root.name}/"
            for subdir in ("outlines", "cuts"):
                folder = root / subdir / font_id
                if folder.is_dir():
                    for path in sorted(folder.glob("*.json.gz")):
                        key = f"{prefix}{subdir}/{font_id}/{path.name}"
                        revs[key] = stamp[1:] if (stamp := _stamp(path)) else None
        return revs

    def fingerprint(self) -> str:
        """Identify the loaded snapshot; changed local inputs require a fresh composer."""
        if self._file_revisions() != self.revision:
            raise ValueError("han-decompose release changed; create a new composer")
        return hashlib.sha256(json.dumps([sorted(self.sha_to_font_id.items()), self.revision], sort_keys=True).encode()).hexdigest()

    def _outlines(self, char: str, host: str) -> int:
        """How many outlines `char` has in the design that draws `host`, 0 where that design lacks it."""
        drawn, held = (self.designs.get(sha, sha) for sha in map(self.font.source_sha256, (char, host)))
        if drawn is None or drawn != held:
            return 0
        found = self.font.glyph(char)
        return 0 if found is None else len(found.contours)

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
        if not candidates and path:
            # Format 2.0 layer readings key by the node's own structure text at `path`.
            candidates = self.cuts.get((font_id, char, C.key(node), path), ())
        if not candidates:
            return None
        glyph = self.font.glyph(char)
        if glyph is None:
            return None
        root = self.font_roots.get(font_id, self.release_dir)
        selector = f"U+{ord(char[0]):04X}" + (f".{ord(char[1]):04X}" if len(char) == 2 else "")
        prefix = "" if root == self.release_dir else f"{root.name}/"
        relative = f"outlines/{font_id}/{ord(char[0]) >> 8:03x}.json.gz"
        stamp = _stamp(root / relative)
        if (stamp[1:] if stamp else None) != self.revision.get(f"{prefix}{relative}"):
            raise ValueError("han-decompose outlines changed; create a new composer")
        meta = _outline_metadata(stamp).get(selector) if stamp is not None else None
        if meta is None or meta[0] != len(glyph.contours):
            return None
        needs_pieces = not self.font.own(char) or self.font.static
        for candidate in candidates:
            if len(candidate) != len(node) - 1:
                continue
            grain = candidate[0].grain
            if grain == "subpiece":
                pieces_out: list[C.Part] = []
                ok = True
                for cut in candidate:
                    if cut.outline is not None:
                        part = _outline_to_part(cut.outline, self.font.shift)
                        if part is None:
                            ok = False
                            break
                        pieces_out.append(part)
                    else:
                        if not set(cut.indices) <= set(range(meta[0])):
                            ok = False
                            break
                        pieces_out.append(C.Part([glyph.contours[i] for i in cut.indices]))
                if not ok:
                    continue
                pieces = without_stray_tips(pieces_out, node, glyph, lambda leaf: self._outlines(leaf, char))
            else:
                sets = [set(cut.indices) for cut in candidate]
                used = set().union(*sets)
                if (any(needs_pieces and cut.grain != "piece" for cut in candidate)
                        or not used <= set(range(meta[0])) or (not path and len(used) != meta[0])):
                    continue
                if grain == "piece":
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
