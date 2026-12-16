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

KVG = "{http://kanjivg.tagaini.net}"
KANJIVG_URL = "https://github.com/KanjiVG/kanjivg/releases/download/r20260714/kanjivg-20260714.xml.gz"
KANJIVG_SHA256 = "d4a8e5e11533fe6a5d81a158b2c153964322641d2982c90a919461f3c06dca6b"
KANJIVG_FILE = "kanjivg-20260714.xml.gz"
#: Share of a stroke's centreline that must lie inside an outline for the outline to hold it.
INSIDE = 0.6
#: The ideographs that name a stroke, by the stroke KanjiVG types it as (`kvg:type`); a CJK stroke
#: character (㇏) names itself.
STROKES = {"一": "㇐", "丨": "㇑", "丶": "㇔", "丿": "㇒", "乚": "㇟", "亅": "㇚", "𠃌": "㇆", "𠃍": "㇕", "𠃊": "㇗"}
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
            g = Group(node.get(KVG + "element"), node.get(KVG + "position"), part=node.get(KVG + "part"))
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
            pts = np.vstack(entry.paths)
            kx0, ky0 = pts.min(axis=0)
            kx1, ky1 = pts.max(axis=0)
            x0, y0, x1, y1 = glyph.box
            half = self.c.font.stem[0][0] / 2
            # Centrelines span the ink box less half a stroke on each side.
            cx0, cy0, cx1, cy1 = x0 + half, y0 + half, x1 - half, y1 - half
            to_em = lambda p: np.column_stack([cx0 + (p[:, 0] - kx0) / max(kx1 - kx0, 1e-6) * (cx1 - cx0),
                                               cy1 - (p[:, 1] - ky0) / max(ky1 - ky0, 1e-6) * (cy1 - cy0)])
            w, h = (x1 - x0) / SIZE, (y1 - y0) / SIZE
            masks = []
            for contour in glyph.contours:
                m = C.fill(C._rings([contour], [contour.light]), SIZE, glyph.box)
                for _ in range(GROW):
                    g = m.copy()
                    g[1:] |= m[:-1]; g[:-1] |= m[1:]; g[:, 1:] |= m[:, :-1]; g[:, :-1] |= m[:, 1:]
                    m = g
                masks.append(m)
            owners = [set() for _ in glyph.contours]
            strokes_em = [to_em(path) for path in entry.paths]
            # Each outline's ink as points, to measure how far a centreline runs from it.
            inks = []
            for m in masks:
                rr, cc = np.nonzero(m[::2, ::2])
                inks.append(np.column_stack([x0 + (cc * 2 + 0.5) * w, y1 - (rr * 2 + 0.5) * h]))
            def gap(points, ink):
                if not len(ink) or not len(points):
                    return 1e9
                d = np.sqrt(((points[:, None, :] - ink[None, :, :]) ** 2).sum(-1))
                return float(d.min(axis=1).mean())
            far = 0.0
            for s, em in enumerate(strokes_em):
                cols = np.clip(((em[:, 0] - x0) / w).astype(int), 0, SIZE - 1)
                rows = np.clip(((y1 - em[:, 1]) / h).astype(int), 0, SIZE - 1)
                held = [k for k, m in enumerate(masks) if m[rows, cols].mean() >= INSIDE]
                if not held:
                    # Drawn a little elsewhere than KanjiVG puts it: the nearest outline.
                    dists = [gap(em[::2], ink[::3]) for ink in inks]
                    best = int(np.argmin(dists))
                    held = [best]
                    far = max(far, dists[best])
                for k in held:
                    owners[k].add(s)
            for k, own in enumerate(owners):
                if not own:
                    # An outline no centreline runs inside: the stroke nearest to it.
                    dists = [gap(inks[k][::3], em[::2]) for em in strokes_em]
                    best = int(np.argmin(dists))
                    own.add(best)
                    far = max(far, dists[best])
            # A centreline further than a stroke and a half from any outline: the drawings disagree.
            if far <= 1.5 * self.c.font.stem[0][0] * 1.5:
                result = owners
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
        first; one operand no group names takes what the others leave."""
        found: list[set[int] | None] = []
        taken: set[int] = set()
        for operand in operands:
            want = self.names(C.key(operand)) if isinstance(operand, str) else ({self.c.by_sequence[C.key(operand)]} if C.key(operand) in self.c.by_sequence else set())
            hit = None
            for g in entry.root.walk():
                if g.element in want:
                    own = set(g.all_strokes())
                    if own and own <= strokes and not own & taken:
                        hit = own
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

    def less(self, char: str, taken: str) -> C.Part | None:
        """The glyph's outlines less those of the strokes KanjiVG groups as `taken` (鹿 less 比). A
        component KanjiVG draws in pieces (`kvg:part`: 衣 round the 口 of 哀) is all of them; of
        several whole ones, the last in stroke order whose outlines hold no other stroke. A stroke
        no group names (兵 less 丶) is the one stroke KanjiVG types so, where the character has
        just one and its outline holds no other. None when KanjiVG names no such group or stroke
        in the character, the glyph and KanjiVG disagree, or what is named shares an outline with
        the rest."""
        entry, owners = self.entries.get(char), self.owners(char)
        if entry is None or owners is None:
            return None
        glyph, want = self.c.font.glyph(char), self.names(taken)
        named = [g for g in entry.root.walk() if g is not entry.root and g.element in want]
        pieces = {s for g in named if g.part for s in g.all_strokes()}
        found = [set(g.all_strokes()) for g in named if not g.part] + ([pieces] if pieces else [])
        # A group inside another of the same name is that one's own part, not a component apart.
        found = [strokes for strokes in found if not any(strokes < other for other in found)]
        every = set(entry.root.all_strokes())
        for gone in sorted(found, key=max, reverse=True):
            if not gone or gone == every or any(own & gone and not own <= gone for own in owners):
                continue
            return C.Part([ct for ct, own in zip(glyph.contours, owners) if not own & gone])
        # A lone stroke no group names: the one stroke of its type, where the character has just one.
        stroke = STROKES.get(taken, taken)
        typed = [k for k, kind in enumerate(entry.types) if stroke in _stroke_types(kind)]
        if len(typed) == 1 and not found and not any(typed[0] in own and len(own) > 1 for own in owners):
            kept = [ct for ct, own in zip(glyph.contours, owners) if typed[0] not in own]
            return C.Part(kept) if kept else None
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

    def less_overlap(self, char: str, taken: str) -> C.Part | None:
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
        glyph, want = self.c.font.glyph(char), self.names(taken)
        if glyph is None:
            return None

        named = [g for g in entry.root.walk() if g is not entry.root and g.element in want]
        pieces = {s for g in named if g.part for s in g.all_strokes()}
        found = [set(g.all_strokes()) for g in named if not g.part] + ([pieces] if pieces else [])
        found = [strokes for strokes in found if not any(strokes < other for other in found)]
        every = set(entry.root.all_strokes())

        candidates: list[set[int]] = [
            gone for gone in sorted(found, key=max, reverse=True) if gone and gone != every
        ]
        if not candidates and not found:
            stroke = STROKES.get(taken, taken)
            typed = [k for k, kind in enumerate(entry.types) if stroke in _stroke_types(kind)]
            if len(typed) == 1:
                candidates.append({typed[0]})

        if not candidates:
            return None

        strokes_em = self._strokes_em(entry, glyph.box)
        for gone in candidates:
            # Partition contours into untouched, purely-dropped, and shared.
            untouched: list[C.Contour] = []
            shared: list[C.Contour] = []
            shared_strokes: set[int] = set()
            for ct, own in zip(glyph.contours, owners):
                if not (own & gone):
                    untouched.append(ct)
                elif own <= gone:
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
            cut = overlap_subtract.subtract_strokes(shared, guides, drop_local, self.c.font)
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


def across(node: tuple, names: list[str], held: list[list[int]], boxes: list[C.Box]) -> bool:
    """Whether a group made of an overlay's components draws its two operands across each other.
    `names` are the group's components, and for each of its outlines `held` lists the components
    whose strokes it holds and `boxes` its box. An operand's outlines are those holding its
    components' strokes alone; the two operands cross where the boxes of their outlines overlap by
    `OVERLAY_CROSS` of the smaller along both axes. A stack or a row of the same components does
    not (呆 in 褒 for ⿻木口). True where it cannot be told: a component both operands name, or an
    operand with no outline of its own."""
    if len(node) != 3:
        return True
    first, second = (set(_leaves(operand)) for operand in node[1:])
    if first & second:
        return True
    sides = []
    for side in (first, second):
        own = [box for box, parts in zip(boxes, held) if all(names[n] in side for n in parts)]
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


def group_cut(cutter: Cutter, char: str, group: Group) -> tuple[list[int], list[list[int]]] | None:
    """A group as its character's glyph draws it: which of the glyph's outlines lie wholly within
    the group's strokes, and for each the group's components (as `_named` orders them) whose strokes
    it holds. None when the glyph and KanjiVG disagree, or when an outline shared with strokes
    outside the group leaves some of the group's strokes out."""
    owners, glyph = cutter.owners(char), cutter.c.font.glyph(char)
    if owners is None or glyph is None:
        return None
    strokes = set(group.all_strokes())
    kept = [k for k, own in enumerate(owners) if own and own <= strokes]
    if not kept or set().union(*(owners[k] for k in kept)) != strokes:
        return None
    parts = [set(g.all_strokes()) for g in _named(group)]
    return kept, [[n for n, own in enumerate(parts) if owners[k] & own] for k in kept]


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
        if across(node, [g.element for g in _named(group)], cut[1], [c.box for c in contours]):
            out.append((char, C.Part(contours)))
    return out
