"""円 is 冂 around a stem and one bar (`js/src/yen-forms.js`). Faces that draw 青 with 月 supply no 円 at
its foot, and a face without its own 円 takes the one its 靑 stands on."""

from __future__ import annotations

import numpy as np

from ._raster import fill

Box = tuple[float, float, float, float]

RASTER = 96
#: The columns read for bars, clear of the legs, and the share of the height above the hook.
COLUMNS = (0.28, 0.72)
ABOVE_HOOK = 0.72
#: The share of those columns a brushed corner may cross once more; the second bar of 月 fills most.
STRAY = 0.15
#: How far left of its shoulder the left leg may end, as a share of the width: 月 sweeps out further.
SWEEP = 0.1
#: How far down the frame the middle of the bar stands.
BAR = 0.49
#: How far a cell may press the opened-out 円 before the foot of 靑 is cut for it instead.
STRETCH = 1.35
#: The faces whose 亠 leads with a dot (丶㇐); the others stand a stem on the bar (丨㇐).
DOTTED_LID = frozenset({"fangsong", "regular"})
DOT_BAR = ("⿱", "丶", "㇐")


def draws_yen(rings: list[np.ndarray], box: Box) -> bool:
    """Whether a cut is a 円: one bar under the roof, where 月 has two, and a left leg that stands."""
    if not rings or box[2] <= box[0] or box[3] <= box[1]:
        return False
    mask = fill(rings, RASTER, box).astype(bool)
    room = mask[:int(ABOVE_HOOK * RASTER), int(COLUMNS[0] * RASTER):int(COLUMNS[1] * RASTER)]
    strokes = room[0].astype(int) + np.count_nonzero(room[1:] & ~room[:-1], axis=0)
    if not (strokes == 2).any() or np.count_nonzero(strokes > 2) > STRAY * len(strokes):
        return False
    shoulder = mask[int(0.35 * RASTER)]
    foot = np.nonzero(mask[int(0.75 * RASTER):].any(axis=0))[0]
    return bool(shoulder.any() and len(foot) and int(shoulder.argmax()) - int(foot[0]) <= SWEEP * RASTER)


def yen_points(points: list[np.ndarray], boxes: list[Box], frame: Box) -> list[tuple[int, np.ndarray]] | None:
    """How the contours of 円 at the foot of 靑 move when it is opened out to `frame`: each contour's
    index with its points' offsets. The strokes, the corners and the hook keep their size; only the
    lengths between them grow. None where the frame does not close over two counters."""
    if not boxes:
        return None
    outer = min(range(len(boxes)), key=lambda i: boxes[i][1])
    x0, y0, x1, y1 = boxes[outer]
    held = sorted((i for i, b in enumerate(boxes)
                   if i != outer and b[0] > x0 and b[2] < x1 and b[1] > y0 and b[3] < y1), key=lambda i: boxes[i][0])
    if len(held) != 2:
        return None
    left, right = (boxes[i] for i in held)
    if left[2] >= right[0]:
        return None
    floor, leg = min(left[1], right[1]), left[0] - x0
    # Below the bar the outline runs across the lower room, then down to the hook.
    xs, ys = points[outer][:, 0], points[outer][:, 1]
    inner = ys[(xs > left[0] - 1) & (xs < right[2] + 1) & (ys < floor)]
    if len(inner) < 2:
        return None
    under = inner.max()
    below = inner[inner < under - (floor - under)]
    if not len(below):
        return None
    hook = below.max()
    spans = ((left[0] + leg, left[2]), (right[0], right[2] - leg))
    upper, lower = (floor, max(left[3], right[3]) - leg), (hook, under)
    grow_x, grow_y = (frame[2] - frame[0]) - (x1 - x0), (frame[3] - frame[1]) - (y1 - y0)
    width = sum(b - a for a, b in spans)
    grow_upper = BAR * (frame[3] - frame[1]) - (y1 - (floor + under) / 2)
    grow_lower = grow_y - grow_upper
    if not (width > 0 and upper[1] > upper[0] and lower[1] > lower[0]
            and grow_x >= 0 and grow_upper >= 0 and grow_lower >= 0):
        return None

    def share(values: np.ndarray, span: tuple[float, float]) -> np.ndarray:
        return np.clip((values - span[0]) / (span[1] - span[0]), 0, 1)

    out = []
    for i in (outer, *held):
        x, y = points[i][:, 0], points[i][:, 1]
        along = sum(share(x, span) * (span[1] - span[0]) for span in spans) / width * grow_x
        # The hook stays whole under the right leg.
        along = np.where((y < under - 1) & (x > left[2] - leg), grow_x, along)
        across = share(y, lower) * grow_lower + share(y, upper) * grow_upper
        out.append((i, np.stack([frame[0] - x0 + along, frame[1] - y0 + across], axis=1)))
    return out


def is_dot_bar(node: object) -> bool:
    """Whether a node is a dot over a bar, written as strokes."""
    return node in (DOT_BAR, ("⿱", "丶", "一"))


def jiong_lid(node: object, style: str | None) -> object | None:
    """What a lid under 冂 or 𰀃 draws: ⿵冂亠 is 円 where the face writes 亠 as 丨㇐, and holds 丶㇐
    where it writes the dot; ⿵𰀃亠 is either one under 一. None for any other description."""
    if type(node) is not tuple or len(node) != 3 or node[0] != "⿵" or node[1] not in ("冂", "𰀃"):
        return None
    child = node[2]
    dot_bar = is_dot_bar(child)
    if not dot_bar and child not in ("亠", "丄"):
        return None
    if dot_bar:
        foot: object = ("⿵", "冂", child)
    else:
        foot = ("⿵", "冂", DOT_BAR) if child == "亠" and style in DOTTED_LID else "円"
    if node[1] == "𰀃":
        return ("⿱", "一", foot)
    return None if dot_bar else foot
