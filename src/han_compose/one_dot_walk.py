"""The walk written with one dot (⻌, U+2ECC) and with two (⻍, U+2ECD), as `js/src/one-dot-walk.js` draws them.

A cut of a walk is filed under 辶 whichever its host draws: where the description says ⻌ and the host has two
dots, one is taken out; where it says ⻍ and the host has one, as in Fangsong and Regular, the host's own dot is
set twice. ⻎ and 辶 stay as the face draws them."""

from __future__ import annotations

from dataclasses import replace
from types import SimpleNamespace

import numpy as np

#: The walk with one dot.
ONE_DOT_WALK = "⻌"
#: The walk with two dots.
TWO_DOT_WALK = "⻍"
#: What makes a contour a dot of the walk, as shares of the walk's width and height: where it may start and end
#: from the left, how tall it may be, and how high over the foot of the sweep it stands.
START, END, TALL, OVER = 0.22, 0.4, 0.36, 0.35
#: The share of the drawing's width the sweep spans.
SWEEP = 0.6
#: A contour under this share of the walk's width and height is a scrap a cut left behind, never a dot.
SCRAP = 0.04
#: Two dots in the place of one, as shares of the walk's width and height: how large each is beside the one and how
#: small it may get, how far the upper one may rise over it, the room between them and over the body, and how far
#: the upper one stands to the right and the lower one to the left.
SIZE, LEAST, RISE, GAP, CLEAR, RIGHT, LEFT = 0.85, 0.55, 0.04, 0.02, 0.01, 0.02, 0.03


def _walk_of(boxes) -> SimpleNamespace | None:
    """What a walk is drawn of, among contours of the boxes `boxes`: its dots, the upper one first, the scraps
    beside them, and the top of its body, or None where nothing spans the drawing."""
    x0, x1 = min(b[0] for b in boxes), max(b[2] for b in boxes)
    sweeps = [i for i, b in enumerate(boxes) if b[2] - b[0] >= SWEEP * (x1 - x0)]
    if not sweeps:
        return None
    foot = min(sweeps, key=lambda i: boxes[i][1])
    sweep = boxes[foot]
    width, height = sweep[2] - sweep[0], max(b[3] for b in boxes) - sweep[1]
    column = [i for i, b in enumerate(boxes) if i != foot and b[0] <= sweep[0] + START * width
              and b[2] <= sweep[0] + END * width]
    beside = [i for i in column if boxes[i][3] - boxes[i][1] <= TALL * height
              and boxes[i][1] >= sweep[1] + OVER * height]
    scraps = [i for i in beside if boxes[i][2] - boxes[i][0] < SCRAP * width
              and boxes[i][3] - boxes[i][1] < SCRAP * height]
    body = max([sweep[1] if sweep[3] - sweep[1] <= TALL * height else sweep[3],
                *(boxes[i][3] for i in column if i not in beside)])
    dots = sorted((i for i in beside if i not in scraps), key=lambda i: -(boxes[i][1] + boxes[i][3]))
    return SimpleNamespace(width=width, height=height, dots=dots, scraps=scraps, body=body)


def walk_dots(boxes) -> tuple[int, int, list[int]] | None:
    """The indices of the walk's two dots among contours of the boxes `boxes`, the upper one first, and of the
    scraps beside them, or None where it has not two."""
    walk = _walk_of(boxes)
    return (*walk.dots, walk.scraps) if walk is not None and len(walk.dots) == 2 else None


def one_dot_walk(part):
    """`part` with one dot halfway between its walk's two, or None where it has not two."""
    boxes = [c.box for c in part.contours]
    dots = walk_dots(boxes)
    if dots is None:
        return None
    upper, lower, scraps = dots
    a, b = boxes[upper], boxes[lower]
    shift = np.array(((b[0] + b[2] - a[0] - a[2]) / 4, (b[1] + b[3] - a[1] - a[3]) / 4))
    dot = part.contours[upper]
    moved = replace(dot, light=dot.light + shift, heavy=dot.heavy + shift, width=dot.width, weigh=None)
    return type(part)([moved if i == upper else c for i, c in enumerate(part.contours)
                       if i != lower and i not in scraps])


def seat_one_dot(parts: list) -> None:
    """Leaves one dot to the walk of `parts`, a walk and what it holds. The walk comes first; the strokes of
    what it holds are never its dots."""
    if parts and (single := one_dot_walk(parts[0].part)) is not None:
        parts[0] = replace(parts[0], part=single)


def two_dot_walk(part):
    """`part` with its walk's one dot set twice, one over the other, or None where it has not one or no room for
    two."""
    boxes = [c.box for c in part.contours]
    walk = _walk_of(boxes) if boxes else None
    if walk is None or len(walk.dots) != 1:
        return None
    only = walk.dots[0]
    dot, width, height = boxes[only], walk.width, walk.height
    tall, low, gap, most = dot[3] - dot[1], walk.body + CLEAR * height, GAP * height, dot[3] + RISE * height
    scale = min(SIZE, (most - low - gap) / 2 / tall)
    if scale < LEAST:
        return None
    top = min(most, max(dot[3], low + 2 * scale * tall + gap))

    def at(x, y):
        c, corner, place = part.contours[only], np.array(dot[:2]), np.array((x, y))
        # The widths a contour states are those of its points, and `scaled` the scale drawn into both.
        return replace(c, light=place + (c.light - corner) * scale, heavy=place + (c.heavy - corner) * scale,
                       width=c.width and (c.width[0] * scale, c.width[1] * scale), weigh=None,
                       scaled=(c.scaled[0] * scale, c.scaled[1] * scale))

    pair = [at(dot[0] + RIGHT * width, top - scale * tall), at(dot[0] - LEFT * width, top - 2 * scale * tall - gap)]
    # The dots stand last: a part is weighted by its first contour, which has to be one of full size.
    return type(part)([c for i, c in enumerate(part.contours) if i != only and i not in walk.scraps] + pair)


def seat_two_dots(parts: list) -> bool:
    """Gives two dots to the walk of `parts`, a walk and what it holds. Returns whether it has two now."""
    if not parts or not parts[0].part.contours:
        return False
    if walk_dots([c.box for c in parts[0].part.contours]) is not None:
        return True
    double = two_dot_walk(parts[0].part)
    if double is not None:
        parts[0] = replace(parts[0], part=double)
    return double is not None


def whole_glyph(parts: list) -> str | None:
    """The character `parts` draw whole, by its own glyph, or None."""
    return parts[0].origin.removeprefix("glyph ") if len(parts) == 1 and parts[0].origin.startswith("glyph ") else None
