"""The walk written with one dot (⻌, U+2ECC), as `js/src/one-dot-walk.js` draws it.

A cut of a walk is filed under 辶 whichever its host draws, and most hosts of Sans, Serif, Woodblock and Pen
draw two dots: where the description says ⻌, one is taken out. ⻍, ⻎ and 辶 stay as the face draws them."""

from __future__ import annotations

from dataclasses import replace

import numpy as np

#: The walk with one dot.
ONE_DOT_WALK = "⻌"
#: What makes a contour a dot of the walk, as shares of the walk's width and height: where it may start and end
#: from the left, how tall it may be, and how high over the foot of the sweep it stands.
START, END, TALL, OVER = 0.22, 0.4, 0.36, 0.35
#: The share of the drawing's width the sweep spans.
SWEEP = 0.6
#: A contour under this share of the walk's width and height is a scrap a cut left behind, never a dot.
SCRAP = 0.04


def walk_dots(boxes) -> tuple[int, int, list[int]] | None:
    """The indices of the walk's two dots among contours of the boxes `boxes`, the upper one first, and of the
    scraps beside them, or None where it has not two."""
    x0, x1 = min(b[0] for b in boxes), max(b[2] for b in boxes)
    sweeps = [i for i, b in enumerate(boxes) if b[2] - b[0] >= SWEEP * (x1 - x0)]
    if not sweeps:
        return None
    foot = min(sweeps, key=lambda i: boxes[i][1])
    sweep = boxes[foot]
    width, height = sweep[2] - sweep[0], max(b[3] for b in boxes) - sweep[1]
    beside = [i for i, b in enumerate(boxes) if i != foot and b[0] <= sweep[0] + START * width
              and b[2] <= sweep[0] + END * width and b[3] - b[1] <= TALL * height and b[1] >= sweep[1] + OVER * height]
    scraps = [i for i in beside if boxes[i][2] - boxes[i][0] < SCRAP * width and boxes[i][3] - boxes[i][1] < SCRAP * height]
    dots = [i for i in beside if i not in scraps]
    if len(dots) != 2:
        return None
    upper, lower = sorted(dots, key=lambda i: -(boxes[i][1] + boxes[i][3]))
    return upper, lower, scraps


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
