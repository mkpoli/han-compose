"""Set a text in which any character may be a description sequence (清明⿰日ㄕ⿰亻哥) as one drawing.

Ordinary characters and punctuation come from the style's own fonts, so they match the composed
characters beside them. Lines break where the text does, in horizontal lines or in vertical columns
from right to left. `{base|gloss}` sets a small gloss over its base, or to the right of it in a column.
`js/src/text.js` is the same setting in JavaScript, number for number.
"""

from __future__ import annotations

import math
import re
import struct
import zlib
from copy import copy
from dataclasses import dataclass, field, replace
from functools import cached_property
from unicodedata import normalize

import numpy as np

from . import compose as C
from ._raster import fill

Matrix = tuple[float, float, float, float, float, float]

#: Operators by how many operands they take.
ARITY = {**dict.fromkeys("⿰⿱⿴⿵⿶⿷⿸⿹⿺⿻⿼⿽㇯", 2), **dict.fromkeys("⿲⿳", 3), **dict.fromkeys("⿾⿿〾", 1)}
#: Marks that stand in the lower left corner of their cell, and in the upper right one in a column.
CORNER = frozenset("、。，．")
#: Marks centred across their cell, and those centred in both directions.
ACROSS, MIDDLE = frozenset("：；！？"), frozenset("—…‥～〜·・")
#: Marks that turn with the column.
TURNED = frozenset("「」『』（）《》〈〉【】〔〕［］｛｝—…‥～〜ー")
SMALL_KANA = frozenset("ぁぃぅぇぉっゃゅょゎゕゖァィゥェォッャュョヮヵヶ")
#: Tone marks of a gloss, which stay upright in a column.
TONES = frozenset("ˊˇˋ˙ˉ")
#: What may not begin a wrapped line (it hangs at the end of the line before) or end one.
NO_START = frozenset("、。，．：；！？」』）》〉】〕］｝ー…‥—～〜·・") | SMALL_KANA
NO_END = frozenset("「『（《〈【〔［｛")
OPENING, CLOSING = frozenset("「『（《〈【〔［｛"), frozenset("」』）》〉】〕］｝")
#: Dashes and dots that join the next one in a column.
JOINED = frozenset("—…‥")
#: What a cell gains along a column, in ems, in a style whose characters fill the em from top to bottom.
TALL = {"woodblock": 0.08}
#: Styles whose brackets and dashes are much thinner than their characters, and the stroke width they are
#: brought to: that of the characters.
THIN_MARKS = {"regular": 46.0}
#: In thousandths of an em: the space between a bracket and what it holds, and over a corner mark in a column.
BRACKET_GAP, CORNER_TOP = 60, 90
#: In thousandths of an em: the corner a mark is seated in, the bearing beside a letter, a word space.
CORNER_X, CORNER_Y, BEARING, SPACE = 80, 645, 50, 300
#: In ems: a gloss's size and the room it takes, the title's size and the space after it.
GLOSS, GLOSS_ROOM, TITLE, TITLE_GAP = 0.45, 0.5, 1.25, 0.9
LEADING = 1.5
#: Where a dot that begins a row stands, and the part beside it, each fitted whole: x0, y0, x1, y1 in the em.
DOT_SEAT, BESIDE_DOT = (90, 200, 320, 430), (330, 90, 920, 910)
#: Styles whose font writes 示 on the left as 礻. In a text a description says which of the two is meant.
ALTAR_STYLES = frozenset(("woodblock", "fangsong", "regular"))
#: Styles whose fonts have no Bopomofo of their own design; TW-Kai's brush letters stand in.
BORROWED_LETTERS = frozenset(("woodblock", "fangsong"))

#: The mean stroke width of each font's ideographs, twice their area over their outline length, as a
#: line over that length in ems (428 jōyō kanji a style, within 1.5 to 3.5 units). Bopomofo letters are
#: drawn to it: TW-Kai's are half as bold again as its ideographs.
STROKES = {"sans": (79.2, -1.67), "serif": (51.3, -0.72), "woodblock": (48.9, -0.84),
           "fangsong": (56.7, -1.17), "regular": (61.3, -1.97), "pen-writing": (52.8, -1.07)}
#: The most a letter's outline moves to reach it, in thousandths of an em.
MOST_GROWN = 22
#: The share of a stroke's own thickness that thinning may take from each side of it.
THINNEST = 0.22
_LETTER = re.compile("[\u3105-\u312f\u31a0-\u31bf]")


@dataclass
class Glyph:
    """The outline of one character of the text, in a 1000-unit em with y down."""

    text: str
    d: str
    cut: str = ""
    kanjivg: bool = False

    @cached_property
    def rings(self) -> list[np.ndarray]:
        return path_rings(self.d)

    @cached_property
    def box(self) -> tuple[float, float, float, float]:
        points = np.vstack(self.rings)
        return (*map(float, points.min(axis=0)), *map(float, points.max(axis=0)))


#: What stands in the place of a character that cannot be drawn: an empty frame.
MISSING = "M80 80L920 80L920 920L80 920ZM130 130L130 870L870 870L870 130Z"


@dataclass
class Cell:
    """What moves the pen by `advance` ems: glyphs placed in it, with its own origin at (0, 0)."""

    text: str
    advance: float
    placed: list[tuple[Glyph, Matrix]] = field(default_factory=list)


@dataclass
class TextDrawing:
    """A text set as one drawing, `width` × `height` pixels."""

    width: int
    height: int
    placed: list[tuple[Glyph, Matrix]]
    #: The characters no font and no description draws, each once; a frame stands where they would.
    missing: list[str]
    ink: str = "#000000"
    background: str | None = "#ffffff"

    @property
    def kanjivg(self) -> bool:
        """Whether a part was cut along KanjiVG's groups: the drawing is then CC BY-SA 3.0."""
        return any(glyph.kanjivg for glyph, _ in self.placed)

    def svg(self) -> str:
        out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {self.width} {self.height}" '
               f'width="{self.width}" height="{self.height}">']
        if self.background:
            out.append(f'<rect width="{self.width}" height="{self.height}" fill="{self.background}"/>')
        out.append(f'<g fill="{self.ink}">')
        for i, (glyph, matrix) in enumerate(self.placed):
            at = " ".join(_number(v) for v in matrix)
            if glyph.cut:
                out.append(f'<g transform="matrix({at})"><mask id="cut{i}"><rect x="-500" y="-500" width="2000" height="2000" fill="#fff"/>'
                           f'<path d="{glyph.cut}" fill="#000"/></mask><path d="{glyph.d}" mask="url(#cut{i})"/></g>')
            else:
                out.append(f'<path transform="matrix({at})" d="{glyph.d}"/>')
        return "".join(out) + "</g></svg>"

    def png(self) -> bytes:
        cover = np.zeros((self.height, self.width))
        for glyph, matrix in self.placed:
            seen = _coverage(glyph, matrix, self.width, self.height)
            if seen is not None:
                x, y, tile = seen
                part = cover[y:y + tile.shape[0], x:x + tile.shape[1]]
                part += tile * (1 - part)
        ink = np.array(_rgb(self.ink), dtype=float)
        if self.background:
            back = np.array(_rgb(self.background), dtype=float)
            pixels = np.floor(back + (ink - back) * cover[..., None] + 0.5).astype(np.uint8)
        else:
            pixels = np.dstack([np.broadcast_to(ink, (*cover.shape, 3)), np.floor(cover * 255 + 0.5)]).astype(np.uint8)
        rows = b"".join(b"\0" + row.tobytes() for row in pixels)

        def chunk(kind: bytes, data: bytes) -> bytes:
            return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

        head = struct.pack(">IIBBBBB", self.width, self.height, 8, 2 if self.background else 6, 0, 0, 0)
        return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", head) + chunk(b"IDAT", zlib.compress(rows, 9)) + chunk(b"IEND", b"")


def _number(value: float) -> str:
    return f"{value:.4f}".rstrip("0").rstrip(".") if value else "0"


def _rgb(colour: str) -> tuple[int, int, int]:
    return tuple(int(colour[i:i + 2], 16) for i in (1, 3, 5))


def _colour(value: str) -> str:
    if not re.fullmatch(r"#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})", value):
        raise ValueError(f"{value!r} is not a colour written #rgb or #rrggbb.")
    return value.lower() if len(value) == 7 else "#" + "".join(c * 2 for c in value[1:].lower())


def path_rings(d: str, steps: int = 8) -> list[np.ndarray]:
    """An SVG path of absolute M, L, Q, C and Z commands as closed rings of points."""
    rings, ring, last = [], [], None
    for kind, args in re.findall(r"([MLQCZ])([^MLQCZ]*)", d):
        points = np.array([float(v) for v in re.split(r"[\s,]+", args.strip()) if v]).reshape(-1, 2)
        if kind in "MZ" and len(ring) > 2:
            rings.append(np.array(ring))
        if kind in "MZ":
            ring = []
        if kind in "ML":
            ring.append(points[0])
        elif kind in "QC":
            t = (np.arange(1, steps + 1) / steps)[:, None]
            u = 1 - t
            if kind == "Q":
                ring.extend(u * u * last + 2 * u * t * points[0] + t * t * points[1])
            else:
                ring.extend(u**3 * last + 3 * u * u * t * points[0] + 3 * u * t * t * points[1] + t**3 * points[2])
        if len(points):
            last = points[-1]
    if len(ring) > 2:
        rings.append(np.array(ring))
    return rings


def _measure(d: str) -> tuple[float, float]:
    """A path's area, its sign by the way it winds, and the length of its outline."""
    area = length = 0.0
    for ring in path_rings(d):
        after = np.roll(ring, -1, axis=0)
        area += float((ring[:, 0] * after[:, 1] - after[:, 0] * ring[:, 1]).sum()) / 2
        length += float(np.hypot(*(after - ring).T).sum())
    return area, length


def _across(corners: list[tuple[float, float]], at: int, ux: float, uy: float) -> float:
    """How far it is from a corner of an outline to the other side of its ink, in a direction."""
    x, y = corners[at]
    nearest = math.inf
    for i, (qx, qy) in enumerate(corners):
        if i == at or (i - 1) % len(corners) == at:
            continue
        px, py = corners[i - 1]
        ex, ey = qx - px, qy - py
        cross = ux * ey - uy * ex
        if abs(cross) < 1e-9:
            continue
        along = ((px - x) * ey - (py - y) * ex) / cross
        share = ((px - x) * uy - (py - y) * ux) / cross
        if along > 0 and 0 <= share <= 1:
            nearest = min(nearest, along)
    return nearest


def grown_path(d: str, by: float) -> str:
    """A path with its outline moved outwards by `by`, or inwards where that is negative; corners keep
    their shape up to twice the move. Moving inwards, no point goes further than `THINNEST` of the ink
    before it, so that a fine tip stays one."""
    outwards = by if _measure(d)[0] > 0 else -by
    out = []
    for contour in re.findall(r"M[^MZ]*", d):
        parts = re.findall(r"([MLQC])([^MLQCZ]*)", contour)
        points = [tuple(p) for _, args in parts
                  for p in np.array([float(v) for v in re.split(r"[\s,]+", args.strip()) if v]).reshape(-1, 2).tolist()]
        # The corners, each once: a repeated point has no direction of its own.
        corners = [p for i, p in enumerate(points) if p != points[i - 1]]
        moved = {}
        for i, (x, y) in enumerate(corners):
            (px, py), (nx, ny) = corners[i - 1], corners[(i + 1) % len(corners)]
            before, after = math.hypot(x - px, y - py), math.hypot(nx - x, ny - y)
            ax, ay = (y - py) / before, (px - x) / before
            bx, by_ = (ny - y) / after, (x - nx) / after
            reach = outwards
            if by < 0:
                turn = math.copysign(1.0, outwards) / max(math.hypot(ax + bx, ay + by_), 1e-9)
                across = _across(corners, i, (ax + bx) * turn, (ay + by_) * turn)
                reach = math.copysign(min(-by, THINNEST * across), outwards)
            share = reach / max(1 + ax * bx + ay * by_, 0.5)
            moved.setdefault((x, y), (x + (ax + bx) * share, y + (ay + by_) * share))
        at = 0
        for kind, args in parts:
            count = {"M": 1, "L": 1, "Q": 2, "C": 3}[kind]
            out.append(kind + " ".join(f"{moved[p][0]:.1f} {moved[p][1]:.1f}" for p in points[at:at + count]))
            at += count
        out.append("Z")
    return "".join(out)


def _coverage(glyph: Glyph, matrix: Matrix, width: int, height: int, fine: int = 4) -> tuple[int, int, np.ndarray] | None:
    """How much of each pixel the glyph covers, as the tile it lies in and that tile's corner."""
    a, b, c, d, e, f = matrix
    turn, move = np.array([[a, b], [c, d]]), np.array([e, f])
    rings = [ring @ turn + move for ring in glyph.rings]
    if not rings:
        return None
    points = np.vstack(rings)
    x0, y0 = np.maximum(np.floor(points.min(axis=0)).astype(int), 0)
    x1, y1 = np.minimum(np.ceil(points.max(axis=0)).astype(int), (width, height))
    if x0 >= x1 or y0 >= y1:
        return None
    side = max(x1 - x0, y1 - y0)

    def mask(some: list[np.ndarray]) -> np.ndarray:
        # `fill` counts y upwards.
        return fill([ring * (1.0, -1.0) for ring in some], int(side * fine), (float(x0), float(-y0 - side), float(x0 + side), float(-y0)))

    inked = mask(rings)
    if glyph.cut:
        inked = inked & ~mask([ring @ turn + move for ring in path_rings(glyph.cut)])
    tile = inked.reshape(side, fine, side, fine).mean(axis=(1, 3))
    return int(x0), int(y0), tile[:y1 - y0, :x1 - x0]


def _extends(char: str) -> bool:
    """Whether `char` belongs to the one before it: a variation selector or a combining mark."""
    point = ord(char)
    return 0xFE00 <= point <= 0xFE0F or 0xE0100 <= point <= 0xE01EF or 0x300 <= point <= 0x36F or point in (0x3099, 0x309A)


#: A component no code point names: BabelStone's `{53}`, CHISE's `&CDP-8BD0;`, a stroke chain `#(-𠃌㇉)`.
_NAMED = re.compile(r"\{[0-9]{1,4}\}|&[A-Za-z][A-Za-z0-9+_-]*;|#\([^\s()\[\]{}#&;]{1,126}\)")


def _unit(chars: str, at: int) -> int | None:
    """Where the character or the description starting at `at` ends; None where a description is cut short."""
    wanted = 1
    while wanted:
        if at >= len(chars):
            return None
        wanted -= 1
        if (arity := ARITY.get(chars[at])) is not None:
            note = C._modifier(chars, at + 1) if chars[at] in C.MODIFIABLE else ""
            at += len(note) + 3 if note else 1
            ga = C.ga_modifier_at(chars, at)
            if ga:
                at += len(ga) + 3
            wanted += arity
            continue
        named = _NAMED.match(chars, at)
        at = named.end() if named else C._jamo_run(chars, at) or at + 1
        while at < len(chars) and _extends(chars[at]):
            at += 1
    return at


def _accented(unit: str) -> str:
    """A letter or a kana written with a combining mark, as the one character it is where there is one."""
    return normalize("NFC", unit) if (
        ord(unit[0]) < 0x3100 and unit[0] not in ARITY and re.search("[\u0300-\u036f\u3099\u309a]$", unit)) else unit


def units(line: str) -> list[str]:
    """The characters and descriptions of a line, in order; an operator without its operands stands alone."""
    out, at = [], 0
    while at < len(line):
        end = _unit(line, at) or at + 1
        out.append(_accented(line[at:end]))
        at = end
    return out


def runs(line: str) -> list[tuple[str, str | None]]:
    """A line as (text, gloss) runs: `{漢字|かんじ}` is a base with its gloss, everything else has None."""
    out, at = [], 0
    for found in re.finditer(r"\{([^{}|]+)\|([^{}|]+)\}", line):
        if found.start() > at:
            out.append((line[at:found.start()], None))
        out.append((found[1], found[2]))
        at = found.end()
    if at < len(line):
        out.append((line[at:], None))
    return out


_NARROW = re.compile("[\0-\u10ff\u1200-\u1fff][\u0300-\u036f\ufe00-\ufe0f]*|[“”‘’]")


def _is_narrow(text: str) -> bool:
    """Whether a character takes its own width instead of a full cell: letters, with their marks, digits and
    curly quotes. A Hangul letter or syllable and a component written out do not."""
    return bool(_NARROW.fullmatch(text)) and text != "·"


def _shifted(matrix: Matrix, dx: float, dy: float, scale: float = 1.0) -> Matrix:
    a, b, c, d, e, f = matrix
    return (a * scale, b * scale, c * scale, d * scale, e * scale + dx, f * scale + dy)


def _is_letter(part: C.Placed) -> bool:
    return bool(_LETTER.fullmatch(part.origin.removeprefix("glyph ")))


def mark_path(style: str, char: str, d: str) -> str:
    """A font's mark, its strokes brought to the characters' where the style's are thinner."""
    if style in THIN_MARKS and (char in OPENING or char in CLOSING or char == "—"):
        area, length = _measure(d)
        return grown_path(d, max(0.0, (THIN_MARKS[style] - 2 * abs(area) / length) / 2))
    return d


class Setter:
    """Draws the characters of a text in one style, each once."""

    #: What a cell gains along a column.
    tall = 0.0

    def __init__(self, composer: C.Composer):
        self.composer, self.style = composer, composer.font.style.name
        self.tall = TALL.get(self.style, 0.0)
        self.glyphs: dict[str, Glyph] = {}
        self.missing: list[str] = []
        self._lent = False

    def glyph(self, text: str) -> Glyph:
        if text not in self.glyphs:
            try:
                drawn = self._described(text) if text[0] in ARITY or len(text) > 1 else self._plain(text)
            except (LookupError, ValueError, RecursionError):
                drawn = None
            if drawn is None or not drawn.d:
                self.missing.append(text)
                drawn = Glyph(text, MISSING)
            self.glyphs[text] = drawn
        return self.glyphs[text]

    def _drawn(self, text: str, placed: list[C.Placed]) -> Glyph:
        """The parts as one path, Bopomofo letters brought to the stroke width of the style's ideographs."""
        if self.style in BORROWED_LETTERS:
            # A borrowed letter is thinned below, from its own outline: the style's law is no measure of it.
            placed = [replace(p, weight=(0.0, 0.0)) if _is_letter(p) else p for p in placed]
        paths = [C.svg_path([part]) for part in placed]
        cut = C.svg_path(placed, cut=True)
        if text.startswith("⿰丶") and len(placed) > 1 and not cut:
            # A dot that begins a row keeps the size of a dot, and is not stretched to a stroke.
            paths = [*_fitted(paths[:1], DOT_SEAT), *_fitted(paths[1:], BESIDE_DOT)]
        if any(map(_is_letter, placed)):
            start, slope = STROKES[self.style]
            goal = start + slope * sum(_measure(d)[1] for d in paths) / 1000
            for i, part in enumerate(placed):
                if not part.cut and paths[i] and _is_letter(part):
                    area, length = _measure(paths[i])
                    by = (goal - 2 * abs(area) / length) / 2
                    paths[i] = grown_path(paths[i], max(-MOST_GROWN, min(MOST_GROWN, by)))
        return Glyph(text, "".join(paths), cut, any(getattr(p.part, "kv", False) for p in placed))

    def _plain(self, char: str) -> Glyph | None:
        """A character as the font sets it, at its own place in the em."""
        self._lend_letters(char)
        part = self.composer.font.glyph(char)
        if part is None:
            try:
                return self._described(char)
            except LookupError:
                # A mark or a kana the style's fonts lack.
                part = C.Font.of("serif").glyph(char)
        if part is None:
            return None
        drawn = self._drawn(char, [C.Placed(part, part.box, part.box, origin=f"glyph {char}")])
        if self._lent and _LETTER.fullmatch(char):
            # Seated as TW-Kai seats it in its own style.
            return replace(drawn, d=_moved(drawn.d, 1.0, 0.0, self.composer.font.style.y_shift - C.STYLES["regular"].y_shift))
        return replace(drawn, d=mark_path(self.style, char, drawn.d))

    def _lend_letters(self, text: str) -> None:
        """Draw with TW-Kai's Bopomofo in a style without letters of its own: from a copy of the composer
        and its font, since both keep what they have measured and serve other drawings too."""
        if self._lent or self.style not in BORROWED_LETTERS or not _LETTER.search(text):
            return
        own, font = self.composer, copy(self.composer.font)
        font.family  # the first fallback's stroke widths, settled before another stands before it
        borrowed = C.Fallback(C.font_file(None, "regular"), C.EM, family="TW-Kai")
        borrowed.cmap = {point: name for point, name in borrowed.cmap.items()
                         if 0x3105 <= point <= 0x312F or 0x31A0 <= point <= 0x31BF or chr(point) in "丨一"}
        font.fallbacks, font._parts, font._families = [borrowed, *font.fallbacks], {}, dict(font._families)
        self.composer, self._lent = replace(own, font=font, exclude=set(own.exclude)), True
        # What characters are written with does not depend on the font.
        vars(self.composer).update(by_sequence=own.by_sequence, _index=own._index)

    def _described(self, sequence: str) -> Glyph:
        self._lend_letters(sequence)
        composer, before = self.composer, set(self.composer.exclude)
        if "⿰示" in sequence and self.style in ALTAR_STYLES:
            hosts, _ = composer._index
            try:
                composer.exclude = before | {entry[0] for entry in hosts.get(("L", "示"), [])}
                return self._drawn(sequence, composer.compose(sequence))
            except LookupError:
                pass
            finally:
                composer.exclude = before
        return self._drawn(sequence, composer.compose(sequence))


def _fitted(paths: list[str], seat: tuple[int, int, int, int]) -> list[str]:
    """Paths scaled together to the most their seat holds, in its middle."""
    points = np.vstack([ring for d in paths for ring in path_rings(d)])
    (x0, y0), (x1, y1) = points.min(axis=0).tolist(), points.max(axis=0).tolist()
    scale = min((seat[2] - seat[0]) / (x1 - x0), (seat[3] - seat[1]) / (y1 - y0))
    dx, dy = (seat[0] + seat[2] - (x0 + x1) * scale) / 2, (seat[1] + seat[3] - (y0 + y1) * scale) / 2
    return [_moved(d, scale, dx, dy) for d in paths]


def _moved(d: str, scale: float, dx: float, dy: float) -> str:
    """A path of absolute commands scaled and then moved."""
    def command(found: re.Match) -> str:
        values = [float(v) for v in re.split(r"[\s,]+", found[2].strip()) if v]
        return found[1] + " ".join(f"{v * scale + (dy if i % 2 else dx):.1f}" for i, v in enumerate(values))

    return re.sub(r"([MLQC])([^MLQCZ]*)", command, d)


def _cell(setter: Setter, text: str, vertical: bool) -> Cell:
    """One character in its cell, longer in a column of a style with tall characters."""
    cell = _seated(setter, text, vertical)
    if not vertical or not setter.tall or cell.advance != 1.0 or text in JOINED:
        return cell
    return Cell(text, 1.0 + setter.tall, [(glyph, _shifted(matrix, 0, setter.tall * 500)) for glyph, matrix in cell.placed])


def _seated(setter: Setter, text: str, vertical: bool) -> Cell:
    """One character or description in its cell, seated as horizontal or vertical setting seats it."""
    if text in (" ", "\t", "\u3000"):
        return Cell(text, 1.0 if text == "\u3000" else SPACE / 1000)
    glyph = setter.glyph(text)
    if glyph.d == MISSING:
        return Cell(text, 1.0, [(glyph, (1, 0, 0, 1, 0, 0))])
    x0, y0, x1, y1 = glyph.box
    if _is_narrow(text) and text not in TONES:
        advance = (x1 - x0 + 2 * BEARING) / 1000
        return Cell(text, advance, [(glyph, (0, 1, -1, 0, 1000, BEARING - x0) if vertical else (1, 0, 0, 1, BEARING - x0, 0))])
    dx = dy = 0.0
    if text in CORNER:
        dx, dy = (1000 - CORNER_X - x1, max(1000 - CORNER_Y - y1, CORNER_TOP - y0)) if vertical else (CORNER_X - x0, CORNER_Y - y0)
    elif text in ACROSS or text in MIDDLE or text in TONES:
        dx = 500 - (x0 + x1) / 2
        if text in MIDDLE:
            dy = 500 - (y0 + y1) / 2
    elif text in OPENING:
        dx = max(0.0, 1000 - BRACKET_GAP - x1)
    elif text in CLOSING:
        dx = min(0.0, BRACKET_GAP - x0)
    elif vertical and text in SMALL_KANA:
        dx, dy = 110, -110
    if vertical and text in TURNED:
        # The long vowel mark is turned and mirrored, so that its stroke still begins at its head.
        matrix = (0, 1, 1, 0, dy, dx) if text == "ー" else (0, 1, -1, 0, 1000 - dy, dx)
    else:
        matrix = (1, 0, 0, 1, dx, dy)
    return Cell(text, 1.0, [(glyph, matrix)])


def _row(cells: list[Cell], vertical: bool, spacing: float, scale: float = 1.0) -> tuple[float, list[tuple[Glyph, Matrix]]]:
    """Cells one after another: the length they take, in ems, and their glyphs in thousandths of one."""
    pen, placed = 0.0, []
    for i, cell in enumerate(cells):
        pen += spacing if i else 0
        for glyph, matrix in cell.placed:
            along = pen * 1000
            placed.append((glyph, _shifted(matrix, 0 if vertical else along, along if vertical else 0, scale)))
        pen += cell.advance * scale
    return pen, placed


def _glossed(setter: Setter, base: str, gloss: str, vertical: bool, spacing: float) -> Cell:
    """A base with its gloss over it, or at its right in a column, each centred on the other."""
    long, inner = _row([_cell(setter, t, vertical) for t in units(base)], vertical, spacing)
    small, over = _row([_cell(setter, t, vertical) for t in units(gloss)], vertical, 0.0, GLOSS)
    advance = max(long, small)
    at, side = (advance - long) * 500, (advance - small) * 500
    placed = [(g, _shifted(m, 0 if vertical else at, at if vertical else 0)) for g, m in inner]
    placed += [(g, _shifted(m, 1000 if vertical else side, side if vertical else -GLOSS * 1000)) for g, m in over]
    return Cell(base, advance, placed)


def _cells(setter: Setter, line: str, vertical: bool, spacing: float) -> list[Cell]:
    out = []
    for text, gloss in runs(line):
        if gloss is None:
            out.extend(_cell(setter, unit, vertical) for unit in units(text))
        else:
            out.append(_glossed(setter, text, gloss, vertical, spacing))
    return out


def _wrapped(cells: list[Cell], limit: float, spacing: float) -> list[list[Cell]]:
    """Cells broken into lines of at most `limit` ems. A closing mark hangs at the end of its line, and
    an opening one goes with what it opens."""
    lines: list[list[Cell]] = [[]]
    pen = 0.0
    for cell in cells:
        line = lines[-1]
        step = cell.advance + (spacing if line else 0)
        if line and pen + step > limit + 1e-6 and cell.text not in NO_START:
            end = len(line)
            while end and line[end - 1].text in NO_END:
                end -= 1
            # A line of opening marks alone has nowhere to break.
            if end:
                line[end:], line = [], line[end:]
                lines.append(line)
            pen = sum(c.advance for c in line) + spacing * max(len(line) - 1, 0)
            step = cell.advance + (spacing if line else 0)
        line.append(cell)
        pen += step
    return lines


def set_text(composer: C.Composer, text: str, *, title: str = "", vertical: bool = False, size: float = 64, wrap: float = 0,
             leading: float = 0, spacing: float = 0, margin: float = 1, ink: str = "#000000",
             background: str | None = "#ffffff") -> TextDrawing:
    """`text` drawn in the composer's style, a line of it to a line of the drawing.

    `size` is the pixels of one character; `leading`, `spacing` and `margin` are in characters: from
    line to line, between two characters, and round the whole. `wrap` breaks lines longer than that
    many characters. A character that cannot be drawn leaves an empty frame and is named in `missing`."""
    if not size > 0 or wrap < 0 or leading < 0 or margin < 0:
        raise ValueError("size must be positive, and wrap, leading and margin may not be negative.")
    ink, background = _colour(ink), _colour(background) if background else None
    setter = Setter(composer)
    title = title.replace("\r\n", "\n").strip("\n").replace("\n", " ")
    lines = []
    for line in text.replace("\r\n", "\n").strip("\n").split("\n"):
        cells = _cells(setter, line, vertical, spacing)
        lines.extend(_wrapped(cells, wrap * (1 + (setter.tall if vertical else 0)), spacing) if wrap else [cells])
    title_cells = _cells(setter, title, vertical, spacing)
    has_gloss = any(gloss is not None for line in [title, *text.split("\n")] for _, gloss in runs(line))
    room = GLOSS_ROOM if has_gloss else 0.0
    leading = leading or LEADING + room / 2
    rows = [_row(cells, vertical, spacing) for cells in lines]
    heading = _row(title_cells, vertical, spacing)
    # Along the lines, and across them from the first.
    longest = max([length for length, _ in rows] + [heading[0] * TITLE + (2 if vertical else 0)])
    begin = TITLE * (1 + room) + TITLE_GAP if title else 0.0
    across = begin + room + (len(rows) - 1) * leading + 1
    placed: list[tuple[Glyph, Matrix]] = []

    def put(row: list[tuple[Glyph, Matrix]], along: float, down: float, scale: float) -> None:
        """A row whose cells begin `along` the line and `down` across the lines, the latter up to their far edge."""
        x, y = (across - down - scale, along) if vertical else (along, down)
        k = size / 1000
        placed.extend((glyph, _shifted(_shifted(matrix, x * 1000, y * 1000, scale), margin * size, margin * size, k)) for glyph, matrix in row)

    if title:
        put(heading[1], 2.0 if vertical else (longest - heading[0] * TITLE) / 2, TITLE * room, TITLE)
    for i, (_, row) in enumerate(rows):
        put(row, 0.0, begin + room + i * leading, 1.0)
    wide, high = (across, longest) if vertical else (longest, across)
    return TextDrawing(int(np.ceil((wide + 2 * margin) * size)), int(np.ceil((high + 2 * margin) * size)), placed, setter.missing, ink, background)
