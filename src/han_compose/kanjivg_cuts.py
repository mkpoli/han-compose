"""Cutting a drawn character into its operands along KanjiVG's component groups.

KanjiVG (Copyright (C) 2009-2013 Ulrich Apel, CC BY-SA 3.0, https://kanjivg.tagaini.net/;
`data/sources/kanjivg.yaml`) draws each stroke of a Japanese kanji as a centreline path and nests
the strokes in groups named by the component they form (`kvg:element`) and where it stands
(`kvg:position`). Each outline of the font's glyph is matched to the strokes whose centrelines run
inside it, so an operand's piece is exactly the outlines of its strokes: no stroke is taken from a
neighbour or left behind.

The release file is fetched and checked like the fonts (`kanjivg_file`). Glyphs drawn from these
cuts adapt KanjiVG's component data and are shared alike under CC BY-SA.
"""

from __future__ import annotations

import gzip
import re
import xml.etree.ElementTree as ET
from dataclasses import dataclass, field
from functools import cache, cached_property, lru_cache
from pathlib import Path

import numpy as np

from . import compose as C
from ._raster import nearest_distances
from .vocab import read_rows

KVG = "{http://kanjivg.tagaini.net}"
KANJIVG_URL = "https://github.com/KanjiVG/kanjivg/releases/download/r20260714/kanjivg-20260714.xml.gz"
KANJIVG_SHA256 = "d4a8e5e11533fe6a5d81a158b2c153964322641d2982c90a919461f3c06dca6b"
KANJIVG_FILE = "kanjivg-20260714.xml.gz"
#: Share of a stroke's centreline that must lie inside an outline for the outline to hold it.
INSIDE = 0.6
#: The ideographs that name a stroke, by the stroke KanjiVG types it as (`kvg:type`); a CJK stroke
#: character (㇏) names itself.
STROKES = {"一": "㇐", "丨": "㇑", "丶": "㇔", "丿": "㇒", "乚": "㇟", "亅": "㇚", "𠃌": "㇆", "𠃍": "㇕", "𠃊": "㇗", "乀": "㇏"}
#: Reverse map from KanjiVG stroke type (`㇏`) to its stroke ideograph (`乀`).
_STROKE_IDEOGRAPH = {v: k for k, v in STROKES.items()}
#: Raster size an outline is filled at to test centreline points, and the pixels it is grown by.
SIZE, GROW = 160, 2


@dataclass
class Group:
    element: str | None
    position: str | None
    strokes: list[int] = field(default_factory=list)
    groups: list[Group] = field(default_factory=list)
    #: Which piece of its component the group is (`kvg:part`), where other strokes come between its strokes.
    part: str | None = None
    #: Distinguishes separate split instances of the same element (`kvg:number`), when present.
    number: str | None = None

    def all_strokes(self) -> list[int]:
        out = list(self.strokes)
        for g in self.groups:
            out.extend(g.all_strokes())
        return sorted(out)

    def walk(self):
        yield self
        for g in self.groups:
            yield from g.walk()


@dataclass
class Entry:
    root: Group
    d: list[str]  # each stroke's path data, in stroke order
    #: Each stroke's type (`kvg:type`: ㇐, ㇑a, ㇔/㇏), in stroke order; empty where the file gives none.
    types: list[str] = field(default_factory=list)

    @cached_property
    def paths(self) -> list[np.ndarray]:
        """Sampled centreline per stroke, 109 box, y down."""
        return [sample_path(d) for d in self.d]


_NUM = re.compile(r"[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?")
_TOKEN = re.compile(r"[MmLlCcSsZzHhVv]|" + _NUM.pattern)


@cache
def _weights(steps: int) -> tuple[list[float], list[tuple[float, float, float, float]]]:
    """The parameters past a segment's start, and a cubic's four weights at each."""
    ts = np.linspace(0, 1, steps)[1:]
    cubic = [((1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t ** 2, t ** 3) for t in ts]
    return [float(t) for t in ts], [tuple(float(w) for w in row) for row in cubic]


def sample_path(d: str, steps: int = 12) -> np.ndarray:
    """Points along an SVG path of M, L, C, S commands (absolute or relative), as KanjiVG writes them."""
    tokens = _TOKEN.findall(d)
    ts, cubic = _weights(steps)
    pts: list[tuple[float, float]] = []
    x = y = sx = sy = 0.0
    ctrl: tuple[float, float] | None = None
    cmd, i, n = None, 0, len(tokens)
    while i < n:
        if tokens[i][0].isalpha():
            cmd = tokens[i]
            i += 1
            if cmd in "Zz":
                x, y = sx, sy
                continue
        rel = cmd.islower()
        c = cmd.upper()
        bx, by = (x, y) if rel else (0.0, 0.0)
        if c == "M":
            x, y = bx + float(tokens[i]), by + float(tokens[i + 1])
            i += 2
            sx, sy = x, y
            pts.append((x, y))
            cmd = "l" if rel else "L"
            ctrl = None
        elif c == "L":
            nx, ny = bx + float(tokens[i]), by + float(tokens[i + 1])
            i += 2
            dx, dy = nx - x, ny - y
            pts.extend((x + dx * t, y + dy * t) for t in ts)
            x, y, ctrl = nx, ny, None
        elif c == "H":
            x = float(tokens[i]) + (x if rel else 0)
            i += 1
            pts.append((x, y))
            ctrl = None
        elif c == "V":
            y = float(tokens[i]) + (y if rel else 0)
            i += 1
            pts.append((x, y))
            ctrl = None
        elif c in "CS":
            if c == "C":
                x1, y1 = bx + float(tokens[i]), by + float(tokens[i + 1])
                i += 2
            elif ctrl is not None:
                x1, y1 = 2 * x - ctrl[0], 2 * y - ctrl[1]
            else:
                x1, y1 = x, y
            x2, y2 = bx + float(tokens[i]), by + float(tokens[i + 1])
            x3, y3 = bx + float(tokens[i + 2]), by + float(tokens[i + 3])
            i += 4
            pts.extend((a * x + b * x1 + e * x2 + f * x3, a * y + b * y1 + e * y2 + f * y3) for a, b, e, f in cubic)
            x, y, ctrl = x3, y3, (x2, y2)
        else:
            i += 1
    return np.array(pts) if pts else np.zeros((0, 2))


def kanjivg_file(cache: Path | None = None) -> Path:
    """KanjiVG's release file under `<cache>/fonts`, fetched and checked against its SHA-256 when missing."""
    return C._fetched(C.Source(KANJIVG_FILE, KANJIVG_URL, KANJIVG_SHA256, "CC BY-SA 3.0"), cache)


@lru_cache(maxsize=1)
def load(path: str) -> dict[str, Entry]:
    """Every kanji of a KanjiVG file (plain or gzipped): its groups and its strokes' path data."""
    out: dict[str, Entry] = {}
    with (gzip.open(path) if str(path).endswith(".gz") else open(path, "rb")) as f:
        root = ET.parse(f).getroot()
    for kanji in root:
        top = next(iter(kanji), None)
        if top is None:
            continue
        paths: list[str] = []
        types: list[str] = []

        def build(node, paths=paths, types=types) -> Group:
            g = Group(
                node.get(KVG + "element"),
                node.get(KVG + "position"),
                part=node.get(KVG + "part"),
                number=node.get(KVG + "number"),
            )
            for child in node:
                if child.tag == "g":
                    g.groups.append(build(child, paths, types))
                elif child.tag == "path":
                    g.strokes.append(len(paths))
                    paths.append(child.get("d", ""))
                    types.append(child.get(KVG + "type", ""))
            return g

        root = build(top)
        char = root.element
        if char and len(char) == 1 and ord(char) >= 0x2E80:
            out[char] = Entry(root, paths, types)
    return out


class Cutter:
    """Cuts drawn characters along KanjiVG's groups, for the composer's `_host_node`."""

    def __init__(self, composer: C.Composer, path: Path | None = None):
        self.c = composer
        self.path = path
        self._owners: dict[str, list[set[int]] | None] = {}
        self._bases_of: dict[str, set[str]] = {}
        for base, forms in composer.forms.items():
            for form, _ in forms:
                self._bases_of.setdefault(form, set()).add(base)

    @cached_property
    def entries(self) -> dict[str, Entry]:
        """Every kanji of the KanjiVG file, read when a cut first asks about one: a sequence that
        names an encoded character is drawn from its glyph and cuts nothing."""
        return load(str(self.path or kanjivg_file()))

    def owners(self, char: str) -> list[set[int]] | None:
        """For each outline of the glyph, the KanjiVG strokes whose centrelines run inside it; None when
        a stroke is in no outline (the glyph's drawing and KanjiVG's disagree)."""
        if char in self._owners:
            return self._owners[char]
        entry, glyph = self.entries.get(char), self.c.font.glyph(char)
        result = None
        if entry is not None and glyph is not None and entry.paths and all(len(p) for p in entry.paths):
            x0, y0, x1, y1 = glyph.box
            strokes_em = self._strokes_em(entry, glyph.box)
            w, h = (x1 - x0) / SIZE, (y1 - y0) / SIZE
            masks = []
            # A counter bounds the same ink as its outer contour. Matching it
            # separately would measure the distance to the empty centre of 口.
            units = C._units(glyph.contours)
            for unit in units:
                m = C.fill(C._rings(unit, [c.light for c in unit]), SIZE, glyph.box)
                masks.append(C._grown_mask(m, GROW))
            owners = [set() for _ in units]
            # Each outline's ink as points, to measure how far a centreline runs from it.
            inks = []
            for m in masks:
                rr, cc = np.nonzero(m[::2, ::2])
                inks.append(np.column_stack([x0 + (cc * 2 + 0.5) * w, y1 - (rr * 2 + 0.5) * h]))
            def gap(points, ink):
                if not len(ink) or not len(points):
                    return 1e9
                return float(nearest_distances(points, ink).mean())
            far = 0.0
            limit = 1.5 * self.c.font.stem[0][0] * 1.5
            unmatched: list[int] = []
            stroke_shares: list[list[float]] = []
            for s, em in enumerate(strokes_em):
                cols = np.clip(((em[:, 0] - x0) / w).astype(int), 0, SIZE - 1)
                rows = np.clip(((y1 - em[:, 1]) / h).astype(int), 0, SIZE - 1)
                # A short initial bend has as many samples as a long sweep
                # (豕's second 丿). Count length inside each unit, not samples.
                lengths = np.linalg.norm(np.diff(em, axis=0), axis=1)
                weights = np.zeros(len(em))
                weights[:-1] += lengths
                weights[1:] += lengths
                if not weights.any():
                    weights.fill(1)
                total_w = float(weights.sum())
                threshold = INSIDE * total_w
                shares = [float(m[rows, cols] @ weights) / max(total_w, 1e-9) for m in masks]
                stroke_shares.append(shares)
                held = [k for k, sh in enumerate(shares) if sh * total_w >= threshold]
                if not held:
                    # A bent stroke drawn across two contours (e.g. Noto Serif 口's ㇕b split
                    # between a fused ┏ contour and the right vertical) belongs to every contour
                    # that carries a substantial segment of it.
                    split_held = [k for k, sh in enumerate(shares) if sh >= 0.25]
                    if split_held and sum(shares[k] for k in split_held) >= INSIDE:
                        held = split_held
                if held:
                    for k in held:
                        owners[k].add(s)
                else:
                    unmatched.append(s)
            # Pair strokes whose KanjiVG guide sits slightly off-register with unclaimed contours
            # before falling back to already-claimed neighbours.
            unclaimed = {k for k, own in enumerate(owners) if not own}
            still_unmatched: list[int] = []
            if unmatched and unclaimed:
                pairs: list[tuple[float, float, int, int]] = []
                for s in unmatched:
                    em = strokes_em[s]
                    for k in unclaimed:
                        d_s = gap(em[::2], inks[k][::3])
                        if d_s <= limit:
                            d_i = gap(inks[k][::3], em[::2])
                            pairs.append((0.5 * (d_s + d_i), d_s, s, k))
                pairs.sort()
                used_s: set[int] = set()
                for _, d_s, s, k in pairs:
                    if s in used_s or k not in unclaimed:
                        continue
                    owners[k].add(s)
                    used_s.add(s)
                    unclaimed.remove(k)
                    far = max(far, d_s)
                still_unmatched = [s for s in unmatched if s not in used_s]
            else:
                still_unmatched = unmatched
            for s in still_unmatched:
                # Drawn a little elsewhere than KanjiVG puts it: the nearest outline.
                em = strokes_em[s]
                dists = [gap(em[::2], ink[::3]) for ink in inks]
                best = int(np.argmin(dists))
                owners[best].add(s)
                far = max(far, dists[best])
            for k, own in enumerate(owners):
                if not own:
                    # An outline no centreline runs inside: prefer the stroke with the lowest
                    # symmetric Chamfer distance, and reclaim it from a multi-stroke neighbour if
                    # that neighbour only overlapped it marginally (e.g. Noto Sans 哀's ㇒ vs 口).
                    ink = inks[k][::3]
                    cands = []
                    for s, em in enumerate(strokes_em):
                        d_i = gap(ink, em[::2])
                        d_s = gap(em[::2], ink)
                        cands.append((0.5 * (d_i + d_s), d_i, s))
                    sym_k, d_i, best = min(cands)
                    own.add(best)
                    far = max(far, d_i)
                    em = strokes_em[best]
                    for other, other_own in enumerate(owners):
                        if other == k or best not in other_own or len(other_own) <= 1:
                            continue
                        if stroke_shares[best][other] >= 0.85:
                            continue
                        sym_other = 0.5 * (gap(inks[other][::3], em[::2]) + gap(em[::2], inks[other][::3]))
                        if sym_k < sym_other:
                            other_own.remove(best)
            # A centreline further than a stroke and a half from any outline: the drawings disagree.
            if far <= limit:
                by_id = {id(c): own for unit, own in zip(units, owners) for c in unit}
                result = [by_id[id(c)].copy() for c in glyph.contours]
        self._owners[char] = result
        return result

    def groups(self, char: str) -> list[list] | None:
        """The glyph's contours by KanjiVG stroke: `[[stroke, [contour indices]], ...]`. A contour
        holding several strokes (口's top and right sides) appears in each; None when the glyph and
        KanjiVG do not agree."""
        owners = self.owners(char)
        if owners is None:
            return None
        out: dict[int, list[int]] = {}
        for contour, strokes in enumerate(owners):
            for stroke in strokes:
                out.setdefault(stroke, []).append(contour)
        return [[stroke, sorted(contours)] for stroke, contours in sorted(out.items())]

    def names(self, operand: str) -> set[str]:
        out = {operand}
        out.update(self.c.bases.get(operand, ()))
        out.update(self._bases_of.get(operand, ()))
        return out

    def split(self, entry: Entry, strokes: set[int], operands: list) -> list[set[int]] | None:
        """The strokes of each operand within `strokes`: a group named like the operand, outermost
        first (reuniting `kvg:part` pieces of a split component such as 衣 in 襃/裏/哀/衷); one
        operand no group names takes what the others leave."""
        found: list[set[int] | None] = []
        taken: set[int] = set()
        for operand in operands:
            want = self.names(C.key(operand)) if isinstance(operand, str) else ({self.c.by_sequence[C.key(operand)]} if C.key(operand) in self.c.by_sequence else set())
            hit = None
            for g in entry.root.walk():
                if g is not entry.root and g.part is None and g.element in want:
                    own = set(g.all_strokes())
                    if own and own <= strokes and not own & taken:
                        hit = own
                        break
            if hit is None and want:
                # Reunite split `kvg:part` pieces (e.g. 衣 part="1" 亠 and part="2" 𧘇) so a split
                # enclosure never matches only its first piece and dumps the rest into another operand.
                by_key: dict[tuple[str, str | None], list[Group]] = {}
                for g in entry.root.walk():
                    if g is not entry.root and g.part is not None and g.element in want:
                        own = set(g.all_strokes())
                        if own and own <= strokes and not own & taken:
                            by_key.setdefault((g.element, g.number), []).append(g)
                for parts in by_key.values():
                    if len({g.part for g in parts}) >= 2:
                        hit = {s for g in parts for s in g.all_strokes()}
                        break
            found.append(hit)
            if hit:
                taken |= hit
        missing = [k for k, f in enumerate(found) if f is None]
        rest = strokes - taken
        if len(missing) > 1 or (missing and not rest) or (not missing and rest):
            return None
        if missing:
            found[missing[0]] = rest
        return found

    def inner_vertical_index(self, char: str) -> int | None:
        """The one-based index of a vertical distinguished by an enclosure (⿶凵丨, ⿴囗十).

        The frame must account for the other vertical by its exact KanjiVG
        form, and the components must account for the whole stroke count.
        """
        def verticals(part):
            return [t for t in part.types if "㇑" in _stroke_types(t)]

        tree = C._parsed(self.c.sequences.get(char, ""))
        if isinstance(tree, tuple) and tree[0] in ("⿴", "⿵", "⿶"):
            entry, frame, inner = (self.entries.get(ch) for ch in (char, *tree[1:]))
            if entry and frame and inner and len(frame.types) + len(inner.types) == len(entry.types):
                whole, sides = verticals(entry), verticals(frame)
                if len(whole) == 2 and len(sides) == 1 and len(verticals(inner)) == 1 and whole.count(sides[0]) == 1:
                    return 2 if whole[0] == sides[0] else 1
        # A character with two ㇑ strokes where one is the left wall of an inner frame (immediately
        # followed by ㇕, as in 車) and the other is the standalone central vertical spine.
        entry = self.entries.get(char)
        if entry is not None:
            v_idx = [k for k, kind in enumerate(entry.types) if "㇑" in _stroke_types(kind)]
            if len(v_idx) == 2:
                frame_side = [
                    k + 1 < len(entry.types) and "㇕" in _stroke_types(entry.types[k + 1])
                    for k in v_idx
                ]
                if frame_side.count(True) == 1:
                    return 2 if frame_side[0] else 1
        return None

    def occurrences(self, char: str, taken: str, *, indexed: bool) -> list[set[int]]:
        """Whole matches in writing order, before checking shared outlines.

        An explicit stroke index counts every stroke of its type, including
        those outside named groups. Without one, only a unique type suffices.
        """
        entry = self.entries.get(char)
        if entry is None:
            return []
        stroke = STROKES.get(taken, taken)
        typed = [{k} for k, kind in enumerate(entry.types) if stroke in _stroke_types(kind)]
        if indexed and typed:
            return typed
        if taken == "丶" and not indexed and not typed:
            leg = self._eight_leg(entry)
            if leg is not None:
                return [{leg}]
        # Single strokes must not expand through radical-variant aliases (e.g. 乀→丿, 乚→乙)
        # or map a canonical CJK stroke (㇑, ㇔) onto an ideograph group (丨, 丶).
        want = {taken} if (taken in STROKES or taken in _STROKE_IDEOGRAPH) else self.names(taken)
        named = [g for g in entry.root.walk() if g is not entry.root and g.element in want]
        pieces = {s for g in named if g.part for s in g.all_strokes()}
        found = [set(g.all_strokes()) for g in named if not g.part] + ([pieces] if pieces else [])
        # A group inside another of the same name is that one's own part.
        found = [s for s in found if s and not any(s < other for other in found)]
        if not found:
            return typed if len(typed) == 1 else []
        return sorted(found, key=min)

    @staticmethod
    def _eight_leg(entry: Entry) -> int | None:
        """The right leg of 八 where KanjiVG names it ㇏ and it is the character's one ㇏ (the last
        stroke of 眞): written either way, it answers to 丶 too. None in a character that holds 亠
        or 宀, whose own dot KanjiVG names no 丶."""
        legs = [k for k, kind in enumerate(entry.types) if "㇏" in _stroke_types(kind)]
        groups = [g for g in entry.root.walk() if g is not entry.root and g.element]
        if len(legs) != 1 or any(g.element in ("亠", "宀") for g in groups):
            return None
        return legs[0] if any(g.element == "八" and legs[0] in g.all_strokes() for g in groups) else None

    def _candidates(self, char: str, taken: str, index: int | None) -> list[set[int]]:
        found = self.occurrences(char, taken, indexed=index is not None)
        if not found:
            return []
        if index is not None:
            if not 1 <= index <= len(found):
                return []
            found = [found[index - 1]]
        every = set(self.entries[char].root.all_strokes())
        return [s for s in sorted(found, key=max, reverse=True) if s != every]

    @cached_property
    def _first_cut_rows(self) -> dict[str, list[str]]:
        """character → what `data/vocab/han-first-cuts.tsv` lists as taken out of it in this style's font."""
        style = getattr(getattr(self.c.font, "style", None), "name", None)
        out: dict[str, list[str]] = {}
        for name, char, taken, *_ in read_rows("han-first-cuts.tsv"):
            if name == style:
                out.setdefault(char, []).append(taken)
        return out

    def _first_cuts(self, char: str) -> set[frozenset[int]]:
        """The sets of strokes whose first cut stays as it is, by whatever name they are taken."""
        out = set()
        for row in self._first_cut_rows.get(char, ()):
            taken, _, k = row.partition("@")
            out |= {frozenset(gone) for gone in self._candidates(char, taken, int(k) if k else None)[:1]}
        return out

    def less(self, char: str, taken: str, index: int | None = None) -> C.Part | None:
        """Drop whole outlines for a named component or unique stroke. Of repeated components,
        take the last clean one unless a one-based occurrence was requested."""
        owners = self.owners(char)
        if owners is None:
            return None
        glyph = self.c.font.glyph(char)
        for gone in self._candidates(char, taken, index):
            if any(own & gone and not own <= gone for own in owners):
                continue
            kept = [ct for ct, own in zip(glyph.contours, owners) if not own & gone]
            if kept:
                return C.Part(kept)
        return None

    def _strokes_em(self, entry: Entry, box: C.Box) -> list[np.ndarray]:
        """Map KanjiVG stroke centrelines (109-box, y down) into the glyph's 1000-unit em."""
        pts = np.vstack(entry.paths)
        kx0, ky0 = pts.min(axis=0)
        kx1, ky1 = pts.max(axis=0)
        x0, y0, x1, y1 = box
        half = self.c.font.stem[0][0] / 2
        cx0, cy0, cx1, cy1 = x0 + half, y0 + half, x1 - half, y1 - half
        return [
            np.column_stack([
                cx0 + (p[:, 0] - kx0) / max(kx1 - kx0, 1e-6) * (cx1 - cx0),
                cy1 - (p[:, 1] - ky0) / max(ky1 - ky0, 1e-6) * (cy1 - cy0),
            ])
            for p in entry.paths
        ]

    def less_overlap(self, char: str, taken: str, index: int | None = None) -> C.Part | None:
        """Overlapping-stroke fallback for `less`: when a KanjiVG component or lone stroke shares
        a fused contour with surviving strokes (common in static fonts and Noto Sans corners),
        reconstruct overlapping per-stroke polygons on the shared contour(s) and return the union
        of surviving strokes together with any untouched contours."""
        from . import overlap_subtract

        if not overlap_subtract.available():
            return None
        entry, owners = self.entries.get(char), self.owners(char)
        if entry is None or owners is None:
            return None
        if not entry.paths or not all(len(p) >= 2 for p in entry.paths):
            return None
        glyph = self.c.font.glyph(char)
        candidates = self._candidates(char, taken, index)
        if not candidates:
            return None

        strokes_em = self._strokes_em(entry, glyph.box)
        for gone in candidates:
            # Partition contours into untouched, purely-dropped, and shared.
            untouched: list[C.Contour] = []
            shared: list[C.Contour] = []
            shared_strokes: set[int] = set()
            had_pure_drop = False
            for ct, own in zip(glyph.contours, owners):
                if not (own & gone):
                    untouched.append(ct)
                elif own <= gone:
                    had_pure_drop = True
                    continue
                else:
                    shared.append(ct)
                    shared_strokes |= own
            if not shared:
                if untouched:
                    return C.Part(untouched)
                continue
            ordered = sorted(shared_strokes)
            guides = [strokes_em[s] for s in ordered]
            drop_local = {idx for idx, s in enumerate(ordered) if s in gone}
            cut = overlap_subtract.subtract_strokes(
                shared, guides, drop_local, self.c.font, allow_partial_drop=had_pure_drop,
                refine=frozenset(gone) not in self._first_cuts(char),
            )
            if cut:
                return C.Part(untouched + cut)
        return None

    def taken(self, char: str) -> dict[str, list[int]]:
        """Every component and stroke `less` takes out of `char`, by the name ㇯ writes it with, and
        the glyph's outlines (their indices) that go with it: what a port reads in place of KanjiVG.
        A name is a group's component, a form or a base the table gives that component, a stroke's
        type or the character written for that type."""
        entry, glyph = self.entries.get(char), self.c.font.glyph(char)
        if entry is None or glyph is None:
            return {}
        if not hasattr(self, "_named_by"):
            # component → every operand `names` answers it for.
            named: dict[str, set[str]] = {}
            for table in (self.c.bases, self._bases_of):
                for operand, components in table.items():
                    for component in components:
                        named.setdefault(component, set()).add(operand)
            self._named_by = named
        names = set()
        for g in entry.root.walk():
            if g is not entry.root and g.element:
                names |= {g.element} | self._named_by.get(g.element, set())
        for kind in entry.types:
            for stroke in _stroke_types(kind):
                names |= {stroke} | {name for name, typed in STROKES.items() if typed == stroke}
        out = {}
        for name in sorted(names - {""}):
            kept = self.less(char, name)
            if kept is not None:
                stays = {id(contour) for contour in kept.contours}
                out[name] = [k for k, contour in enumerate(glyph.contours) if id(contour) not in stays]
        return out

    def taken_overlap(self, char: str, already: set[str] | None = None) -> dict[str, tuple[list[int], list[C.Contour]] | str]:
        """Precomputed overlapping-stroke `㇯` cuts for `char` that contour-grain `taken` cannot
        express (shared contours in static fonts and fused corners, plus 1-based indexed cuts
        ``name@k`` for repeated strokes/components).

        Each value is either ``(untouched_contour_indices, cut_contours)`` or a string alias
        naming another key in the returned dict that resolves to the same stroke set.
        """
        from . import overlap_subtract

        if not overlap_subtract.available():
            return {}
        entry, owners = self.entries.get(char), self.owners(char)
        glyph = self.c.font.glyph(char)
        if entry is None or owners is None or glyph is None:
            return {}
        if not entry.paths or not all(len(p) >= 2 for p in entry.paths):
            return {}

        if not hasattr(self, "_named_by"):
            named: dict[str, set[str]] = {}
            for table in (self.c.bases, self._bases_of):
                for operand, components in table.items():
                    for component in components:
                        named.setdefault(component, set()).add(operand)
            self._named_by = named

        skip = already or set()
        names: set[str] = set()
        for g in entry.root.walk():
            if g is not entry.root and g.element:
                names |= {g.element} | self._named_by.get(g.element, set())
        for kind in entry.types:
            for stroke in _stroke_types(kind):
                names |= {stroke} | {name for name, typed in STROKES.items() if typed == stroke}

        # Cache (untouched_indices, cut_contours) by frozenset(gone) and track first key per set
        # so synonyms (e.g. `一` / `㇐`) emit a string alias instead of duplicating geometry.
        cache: dict[frozenset[int], tuple[list[int], list[C.Contour]] | None] = {}
        canonical: dict[frozenset[int], str] = {}
        strokes_em = self._strokes_em(entry, glyph.box)
        every = set(entry.root.all_strokes())
        first_cuts = self._first_cuts(char)

        def cut_for(gone: set[int]) -> tuple[list[int], list[C.Contour]] | None:
            key = frozenset(gone)
            if key in cache:
                return cache[key]
            untouched_idx: list[int] = []
            shared: list[C.Contour] = []
            shared_strokes: set[int] = set()
            had_pure_drop = False
            for idx, (ct, own) in enumerate(zip(glyph.contours, owners)):
                if not (own & gone):
                    untouched_idx.append(idx)
                elif own <= gone:
                    had_pure_drop = True
                    continue
                else:
                    shared.append(ct)
                    shared_strokes |= own
            if not shared:
                result = (untouched_idx, []) if untouched_idx else None
            else:
                ordered = sorted(shared_strokes)
                guides = [strokes_em[s] for s in ordered]
                drop_local = {idx for idx, s in enumerate(ordered) if s in gone}
                cut = overlap_subtract.subtract_strokes(
                    shared, guides, drop_local, self.c.font, allow_partial_drop=had_pure_drop, refine=key not in first_cuts
                )
                result = (untouched_idx, cut) if cut else None
            cache[key] = result
            return result

        out: dict[str, tuple[list[int], list[C.Contour]] | str] = {}

        def record_key(label: str, gone: set[int]) -> bool:
            res = cut_for(gone)
            if res is None:
                return False
            key = frozenset(gone)
            if key in canonical:
                out[label] = canonical[key]
            else:
                canonical[key] = label
                out[label] = res
            return True

        for name in sorted(names - {""}):
            # 1. Unindexed cut (only when not already handled by contour-grain `taken`).
            if name not in skip:
                index = self.inner_vertical_index(char) if STROKES.get(name, name) == "㇑" else None
                cands = self._candidates(char, name, index)
                for gone in cands:
                    if gone == every:
                        continue
                    if record_key(name, gone):
                        break
            # 2. Indexed cuts (`name@1`, `name@2`, ...) when a stroke or component occurs >= 2 times.
            occ = self.occurrences(char, name, indexed=True)
            if len(occ) >= 2:
                for k, gone in enumerate(occ, start=1):
                    if not gone or gone == every:
                        continue
                    record_key(f"{name}@{k}", gone)
        return out

    def host_node(self, char: str, tree: tuple, path: tuple) -> C.Host | None:
        entry, owners = self.entries.get(char), self.owners(char)
        if entry is None or owners is None:
            return None
        glyph = self.c.font.glyph(char)
        strokes = set(range(len(entry.d)))
        node = tree
        for step in [*path, None]:
            if not isinstance(node, tuple):
                return None
            parts = self.split(entry, strokes, list(node[1:]))
            if parts is None:
                return None
            if step is None:
                break
            strokes, node = parts[step], node[1 + step]
        pieces = []
        for part_strokes in parts:
            contours = [ct for ct, own in zip(glyph.contours, owners) if own and own <= part_strokes]
            if not contours:
                return None
            pieces.append(C.Part(contours))
        # An outline holding strokes of two operands (a merged crossing) belongs to neither: ambiguous.
        used = sum(len(p.contours) for p in pieces)
        inside = [ct for ct, own in zip(glyph.contours, owners) if own and own <= set().union(*parts)]
        if used != len(inside):
            return None
        whole_box = C.Part([ct for p in pieces for ct in p.contours]).box
        gap = 0.0
        if node[0] in C.AXIS:
            axis = C.AXIS[node[0]]
            spans = sorted((p.box[axis], p.box[axis + 2]) for p in pieces)
            gap = float(np.mean([spans[k + 1][0] - spans[k][1] for k in range(len(spans) - 1)]))
        return C.Host(char, pieces, whole_box, gap, whole=not path, op=node[0])


def _stroke_types(kind: str) -> list[str]:
    """The strokes a `kvg:type` names: ㇑a is ㇑ in one of its forms, ㇔/㇏ either of two."""
    return [name.rstrip("abcdefghijklmnopqrstuvwxyz") for name in kind.split("/")]


def _leaves(node) -> list[str]:
    """The components a sequence names, nested sequences flattened: ⿻人⿰二二 → 人 二 二."""
    if isinstance(node, str):
        return [node]
    return [leaf for child in node[1:] for leaf in _leaves(child)]


def _parts(group: Group, pieces: set[str] | None = None) -> list[str] | None:
    """A group's components one level down, an unnamed subgroup flattened and a component drawn in
    pieces counted once (`kvg:part`: 木 above and below the 口 of 束); None when a stroke stands
    outside any named component."""
    if group.strokes:
        return None
    pieces = set() if pieces is None else pieces
    out = []
    for g in group.groups:
        if g.element:
            if g.part is None or g.element not in pieces:
                out.append(g.element)
            if g.part is not None:
                pieces.add(g.element)
        else:
            inner = _parts(g, pieces)
            if inner is None:
                return None
            out.extend(inner)
    return out


def _named(group: Group) -> list[Group]:
    """A group's named components one level down, an unnamed subgroup flattened (`_parts`)."""
    return [g for sub in group.groups for g in ([sub] if sub.element else _named(sub))]


def across(node: tuple, names: list[str], boxes: list[C.Box]) -> bool:
    """Whether a group made of an overlay's components draws its two operands across each other.
    `names` are the group's components and `boxes` the box of each as KanjiVG draws it. An
    operand's box is the union of its components' boxes; the two operands cross where those boxes
    overlap by `OVERLAY_CROSS` of the smaller along both axes. A stack or a row of the same
    components does not (呆 in 褒 for ⿻木口). True where it cannot be told: a component both
    operands name, or an operand holding none of the group's components."""
    if len(node) != 3:
        return True
    first, second = (set(_leaves(operand)) for operand in node[1:])
    if first & second:
        return True
    sides = []
    for side in (first, second):
        own = [box for name, box in zip(names, boxes) if name in side]
        if not own:
            return True
        sides.append((min(b[0] for b in own), min(b[1] for b in own), max(b[2] for b in own), max(b[3] for b in own)))
    a, b = sides
    return all(min(a[axis + 2], b[axis + 2]) - max(a[axis], b[axis])
               >= C.OVERLAY_CROSS * min(a[axis + 2] - a[axis], b[axis + 2] - b[axis]) for axis in (0, 1))


def group_index(cutter: Cutter) -> dict[tuple[str, ...], list[tuple[str, Group]]]:
    """Every KanjiVG group made of two components or more, by its components sorted: the
    character and the group. The character's own group is left out, and so is a piece of a
    component drawn in pieces, which is not that component (the lower half of 束 in 柬)."""
    if not hasattr(cutter, "_by_parts"):
        index: dict[tuple[str, ...], list[tuple[str, Group]]] = {}
        for char, entry in cutter.entries.items():
            for g in entry.root.walk():
                parts = _parts(g)
                if parts and len(parts) >= 2 and g is not entry.root and g.part is None:
                    index.setdefault(tuple(sorted(parts)), []).append((char, g))
        cutter._by_parts = index
    return cutter._by_parts


def group_cut(cutter: Cutter, char: str, group: Group) -> tuple[list[int], list[list[int]], list[C.Box]] | None:
    """A group as its character's glyph draws it: which of the glyph's outlines lie wholly within
    the group's strokes, and for each the group's components (as `_named` orders them) whose strokes
    it holds, and the box of each component's strokes as KanjiVG maps them onto the glyph. None
    when the glyph and KanjiVG disagree, or when an outline shared with strokes outside the group
    leaves some of the group's strokes out."""
    owners, glyph = cutter.owners(char), cutter.c.font.glyph(char)
    entry = cutter.entries.get(char)
    if owners is None or glyph is None or entry is None:
        return None
    strokes = set(group.all_strokes())
    kept = [k for k, own in enumerate(owners) if own and own <= strokes]
    if not kept or set().union(*(owners[k] for k in kept)) != strokes:
        return None
    parts = [set(g.all_strokes()) for g in _named(group)]
    held = [[n for n, own in enumerate(parts) if owners[k] & own] for k in kept]
    centres = cutter._strokes_em(entry, glyph.box)
    boxes = []
    for own in parts:
        points = np.vstack([centres[s] for s in sorted(own)])
        boxes.append((float(points[:, 0].min()), float(points[:, 1].min()),
                      float(points[:, 0].max()), float(points[:, 1].max())))
    return kept, held, boxes


def groups_like(cutter: Cutter, node: tuple, exclude: set[str]) -> list[tuple[str, C.Part]]:
    """Pieces of other characters whose KanjiVG group is made of `node`'s components and draws its
    operands across each other (the top of 脊 inside 瘠 for ⿻人⿰二二), each the glyph's outlines
    lying wholly within that group's strokes."""
    want = sorted(_leaves(node))
    if len(want) < 2:
        return []
    out = []
    for char, group in group_index(cutter).get(tuple(want), []):
        cut = None if char in exclude else group_cut(cutter, char, group)
        if cut is None:
            continue
        contours = [cutter.c.font.glyph(char).contours[k] for k in cut[0]]
        if across(node, [g.element for g in _named(group)], cut[2]):
            out.append((char, C.Part(contours)))
    return out
