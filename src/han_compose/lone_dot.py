"""The dot a ⿺, ⿸ or ⿹ holds (⿺光丶, ⿸中丶), kept the size a face draws one at (尤, 犬, 太): a bay is given to a
part to fill, and a dot that fills one is a heavy slanting stroke, with the other part squeezed beside it.
The JavaScript engine's `lone-dot.js` seats it by the same figures."""

from __future__ import annotations

import math

import numpy as np

Box = tuple[float, float, float, float]

#: The share of the cell a dot may measure before it is redrawn, the least share it must keep, and the
#: share its longer side then takes.
DOT_MOST, DOT_LEAST, DOT_SIZE = 0.32, 0.18, 0.23
LONE_DOTS = ("丶", "㇔")
#: Where the middle of a held dot belongs, as shares of the cell from its lower-left corner.
SPOTS = {"⿺": (0.78, 0.82), "⿸": (0.74, 0.26), "⿹": (0.26, 0.26)}
#: Parts approved for corner-dot reseating; other held parts remain on the default path.
DOT_HELD_PARTS = frozenset(("升", "中", "十", "王"))
#: The sizes and clearances tried in turn, as shares of a dot's own size and of the cell; and beside a
#: part already at its narrowest.
TRIES = ((1, 0.045), (0.85, 0.04), (0.7, 0.035))
LAST_TRY = (0.55, 0.03)
#: How far a dot may stand from its operator's spot, and from the middle of the bay it was given, in shares of the cell.
REACH, BAY_REACH, TIGHT_REACH = 0.18, 0.1, 0.11
#: The shares of the cell's width the other part is given in turn, until a dot fits beside it.
WIDTHS = (1, 0.92, 0.84, 0.76, 0.72)
#: How much smaller than it stands alone a part beside a dot may be drawn.
SQUEEZED = 0.92
#: The grid a dot is seated on, and the one its own shape is read on.
SEAT_GRID, SHAPE_GRID = 96, 24


def _whole(value: float) -> int:
    return math.floor(value + 0.5)


def squeezed(box: Box, full: Box) -> bool:
    """Whether the part in `box` was made smaller than the same part standing alone (`full`)."""
    return box[2] - box[0] < SQUEEZED * (full[2] - full[0]) or box[3] - box[1] < SQUEEZED * (full[3] - full[1])


def narrowed(op: str, region: Box, share: float) -> Box:
    """The cell a part beside a dot is drawn in at `share` of the width, the dot's side left free."""
    free = (1 - share) * (region[2] - region[0])
    if SPOTS[op][0] > 0.5:
        return (region[0], region[1], region[2] - free, region[3])
    return (region[0] + free, region[1], region[2], region[3])


def touching(one: np.ndarray, two: np.ndarray) -> bool:
    """Whether two inks on `SEAT_GRID` come within two cells of each other."""
    return any(one[max(0, r - 2):r + 3, max(0, c - 2):c + 3].any() for r, c in np.argwhere(two))


def on_side(op: str, box: Box, region: Box) -> bool:
    """Whether the middle of `box` is on its operator's side of the cell."""
    across = ((box[0] + box[2]) / 2 - region[0]) / (region[2] - region[0])
    up = ((box[1] + box[3]) / 2 - region[1]) / (region[3] - region[1])
    x, y = SPOTS[op]
    return (across > 0.55 if x > 0.5 else across < 0.45) and (up > 0.5 if y > 0.5 else up < 0.5)


def well_seated(op: str, box: Box, region: Box) -> bool:
    """Whether a dot in `box` is of a dot's size and on its operator's side of the cell."""
    width, height = region[2] - region[0], region[3] - region[1]
    dw, dh = box[2] - box[0], box[3] - box[1]
    scale = min(math.sqrt(width * height), 1.5 * min(width, height))
    return (on_side(op, box, region) and dw <= DOT_MOST * width and dh <= DOT_MOST * height
            and max(dw, dh) >= DOT_LEAST * scale and min(dw, dh) >= 0.55 * DOT_LEAST * scale)


def dot_seat(op: str, ink: np.ndarray, shape: np.ndarray, source: Box, region: Box,
             near: tuple[float, float] | None = None, last: bool = False,
             tries: tuple[tuple[float, float], ...] | None = None, reach: float | None = None) -> Box | None:
    """The box in `region` for a dot of the proportions of `source`, `shape` its ink on `SHAPE_GRID`: as near as
    it can stand to `near` (the operator's spot without one), clear of `ink`, the other part's on `SEAT_GRID`.
    None where no dot fits."""
    size, width, height = SEAT_GRID, region[2] - region[0], region[3] - region[1]
    w, h, (sx, sy) = source[2] - source[0], source[3] - source[1], SPOTS[op]
    spot = ((near[0] - region[0]) / width, (near[1] - region[1]) / height) if near else (sx, sy)
    scale = min(math.sqrt(width * height), 1.5 * min(width, height))
    natural = DOT_SIZE * scale / max(w, h)
    limit = reach if reach is not None else (BAY_REACH if near else REACH)
    for share, gap in tries if tries is not None else ((*TRIES, LAST_TRY) if last else TRIES):
        dw, dh, clear = w * natural * share, h * natural * share, gap * scale
        cols, rows = max(1, _whole(dw / width * size)), max(1, _whole(dh / height * size))
        px, py = max(1, _whole(clear / width * size)), max(1, _whole(clear / height * size))
        # Every place whose dot, with its clearance, meets the ink.
        blocked = np.zeros((size, size), bool)
        grown = np.zeros((rows + 2 * py, cols + 2 * px), bool)
        for r in range(rows):
            for c in range(cols):
                if shape[math.floor((r + 0.5) * SHAPE_GRID / rows), math.floor((c + 0.5) * SHAPE_GRID / cols)]:
                    grown[r:r + 2 * py + 1, c:c + 2 * px + 1] = True
        padded = np.pad(np.asarray(ink, bool), ((py, rows + py), (px, cols + px)))
        for r, c in np.argwhere(grown):
            blocked |= padded[r:r + size, c:c + size]
        best = None
        for top in range(size - rows + 1):
            for left in range(size - cols + 1):
                across, up = (left + cols / 2) / size, 1 - (top + rows / 2) / size
                if (across < 0.5 if sx > 0.5 else across > 0.5) or (up < 0.5 if sy > 0.5 else up > 0.5):
                    continue
                away = (across - spot[0]) ** 2 + (up - spot[1]) ** 2
                if away > limit ** 2 or blocked[top, left]:
                    continue
                place = (_whole(1e6 * away), top, left)
                if best is None or place < best:
                    best = place
        if best is not None:
            x0, y1 = region[0] + best[2] * width / size, region[3] - best[1] * height / size
            return (x0, y1 - dh, x0 + dw, y1)
    return None
