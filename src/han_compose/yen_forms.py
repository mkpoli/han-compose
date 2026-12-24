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
#: The thickness, in units of the em, no bar is thinned past.
HAIRLINE = 30
#: The least and the most of a glyph's height its 円 or 月 foot takes.
FOOT = (0.2, 0.65)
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
    if not (all(b > a for a, b in spans) and upper[1] > upper[0] and lower[1] > lower[0]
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


def jiong_lid(node: object) -> object | None:
    """What a lid under 冂 or 𰀃 draws, in every face: ⿵冂丄 is 円 and ⿵冂亠 holds a dot over a
    bar; under 𰀃 each stands below 一. None for any other description."""
    if type(node) is not tuple or len(node) != 3 or node[0] != "⿵" or node[1] not in ("冂", "𰀃"):
        return None
    child = node[2]
    dot_bar = is_dot_bar(child)
    if not dot_bar and child not in ("亠", "丄"):
        return None
    foot: object = "円" if child == "丄" else ("⿵", "冂", child if dot_bar else DOT_BAR)
    if node[1] == "𰀃":
        return ("⿱", "一", foot)
    return None if dot_bar else foot


def _is_dotted(node: object) -> bool:
    return type(node) is tuple and len(node) == 3 and node[:2] == ("⿵", "冂") and is_dot_bar(node[2])


def yen_twin(node: object) -> tuple[object, object] | None:
    """⿵冂亠, or a stack standing on it, with 円 in its place, and the foot it is to stand on:
    ⿱𥫗⿱龶⿵冂亠 as 箐 is written. 𦬒 over 𰀃 draws the strokes of 艹 over 龶 over 冂 and is read so. None for any
    other node."""
    if _is_dotted(node):
        return "円", node
    if type(node) is not tuple or len(node) != 3 or node[0] != "⿱":
        return None
    below = jiong_lid(node[2]) or node[2]
    if (node[1] == "𦬒" and type(below) is tuple and len(below) == 3 and below[:2] == ("⿱", "一")
            and (below[2] == "円" or _is_dotted(below[2]))):
        return ("⿱", "艹", ("⿱", "龶", "円")), below[2]
    if _is_dotted(below):
        return ("⿱", node[1], "円"), below
    inner = yen_twin(below)
    return (("⿱", node[1], inner[0]), inner[1]) if inner and _is_dotted(inner[1]) else None


def yen_foot(points: list[np.ndarray], rings: list[list[np.ndarray]],
             among: list[int] | None = None) -> tuple[list[int], Box, float | None] | None:
    """The 円 or 月 a glyph stands on: its contours, the box its frame fills (from the shoulder, where
    a leg sweeps out) and how high in it the bar of 円 stands, None under 月. `rings` holds each
    contour's outline, and `among` names the contours the foot may be made of, all unless given."""
    if not points or among == []:
        return None
    allowed = np.isin(np.arange(len(points)), among) if among is not None else np.ones(len(points), bool)
    boxes = np.array([(*p.min(axis=0), *p.max(axis=0)) for p in points])
    whole = (*boxes[:, :2].min(axis=0), *boxes[:, 2:].max(axis=0))
    middle = (boxes[:, 1] + boxes[:, 3]) / 2
    centre = (boxes[:, 0] + boxes[:, 2]) / 2
    box = tuple(boxes[np.where(allowed, boxes[:, 1], np.inf).argmin()])
    while True:
        # Some faces write the frame in strokes laid over one another, others in one outline.
        inside = (centre > box[0]) & (centre < box[2])
        crossing = (boxes[:, 0] < box[2]) & (boxes[:, 2] > box[0]) & (boxes[:, 1] < box[3]) & (boxes[:, 3] > box[1])
        held = allowed & (middle < box[3]) & (inside | crossing)
        grown = (min(box[0], *boxes[held, 0]), min(box[1], *boxes[held, 1]),
                 max(box[2], *boxes[held, 2]), max(box[3], *boxes[held, 3]))
        if grown == box:
            break
        box = grown
    foot = [int(i) for i in np.nonzero(held)[0]]
    height = (box[3] - box[1]) / (whole[3] - whole[1])
    if len(foot) == len(points) or not FOOT[0] <= height <= FOOT[1] or box[2] - box[0] < FOOT[0] * (whole[2] - whole[0]):
        return None
    joined = np.vstack([points[i] for i in foot])
    shoulder = joined[joined[:, 1] > (box[1] + box[3]) / 2, 0].min()
    drawn = [ring for i in foot for ring in rings[i]]
    if not _stands_open(drawn, box):
        return None
    bar = _bar_height(drawn, box) if draws_yen(drawn, box) else None
    return foot, tuple(float(v) for v in (shoulder, *box[1:])), bar


def _stands_open(rings: list[np.ndarray], box: Box) -> bool:
    """Whether a foot is a frame on two legs with strokes under its roof, as 円 and 月 are and 口 and 木 are not."""
    mask = fill(rings, RASTER, box).astype(bool)

    def inked(x0: float, x1: float, y0: float, y1: float) -> bool:
        return bool(mask[int(y0 * RASTER):int(y1 * RASTER), int(x0 * RASTER):int(x1 * RASTER)].any())

    between = mask[int(0.75 * RASTER):, int(0.3 * RASTER):int(0.6 * RASTER)]
    return (not between.any(axis=0).all() and inked(0, 0.3, 0.75, 0.9) and inked(0.7, 1, 0.75, 0.9)
            and any(len(_runs(mask[:, int(x * RASTER)])) > 1 for x in (0.38, 0.5, 0.62)))


def _bar_height(rings: list[np.ndarray], box: Box) -> float | None:
    """How high in `box` the bar under the roof of a 円 stands, as a share of the height."""
    mask = fill(rings, RASTER, box).astype(bool)[:int(ABOVE_HOOK * RASTER)]
    runs = [_runs(mask[:, int(at * RASTER)]) for at in COLUMNS]
    read = [sum(found[1]) / 2 for found in runs if len(found) > 1]
    return 1 - sum(read) / len(read) / RASTER if read else None


def _runs(cells: np.ndarray) -> list[tuple[int, int]]:
    """The stretches of ink among `cells`, as [start, end) pairs."""
    edges = np.flatnonzero(np.diff(np.concatenate([[0], cells.astype(int), [0]])))
    return [(int(a), int(b)) for a, b in zip(edges[::2], edges[1::2])]


def _stroke_body(rings: list[np.ndarray], points: list[np.ndarray]) -> tuple[float, float] | None:
    """The thickness of 一 at its middle and the slope it lies at, clear of its serif."""
    joined = np.vstack(points)
    box = (*joined.min(axis=0), *joined.max(axis=0))
    mask, cell = fill(rings, RASTER, box).astype(bool), (box[3] - box[1]) / RASTER
    runs = [_runs(mask[:, int(at * RASTER)]) for at in (0.3, 0.5, 0.7)]
    if not all(runs):
        return None
    left, body, right = ((found[0][0], found[-1][1]) for found in runs)
    slope = (sum(left) - sum(right)) / 2 * cell / (0.4 * (box[2] - box[0]))
    return (body[1] - body[0]) * cell, slope


def wall_bar(light: tuple, heavy: tuple, frame: list[np.ndarray], box: Box, y: float, press: float,
             squash: float) -> tuple[np.ndarray, np.ndarray, Box] | None:
    """The bar of 円 for a frame already placed: a plain stroke as thick and as sloped as the face's own
    一, without its serif, from the middle of one leg to the middle of the other. `light` and `heavy`
    are 一's rings and points in each master, `frame` the rings of 冂 as drawn in `box`, `y` the height
    of the bar's middle, `press` the frame's height as a share of a whole character's and `squash`
    how much more its height is pressed than its width. The bar's corners in both masters, and where
    they are drawn."""
    thin, thick = _stroke_body(*light), _stroke_body(*heavy)
    if thin is None or thick is None or thin[0] <= 0:
        return None
    # A bar thins less than its frame shrinks, and a hairline not at all.
    scale = max(min(1.0, HAIRLINE / thin[0]), press ** 0.5)
    # The bar lies at the roof's slope, which a flat or a narrow frame changes.
    slope = thin[1] * min(1.0, squash)
    mask = fill(frame, RASTER, box).astype(bool)
    rise = slope * (box[2] - box[0]) / 2

    def wall(at: float, side: int) -> float | None:
        row = min(RASTER - 1, max(0, int((box[3] - at) / (box[3] - box[1]) * RASTER)))
        found = _runs(mask[row])
        return box[0] + sum(found[side]) / 2 * (box[2] - box[0]) / RASTER if found else None

    x0, x1 = wall(y - rise, 0), wall(y + rise, -1)
    if x0 is None or x1 is None or x1 - x0 <= (box[2] - box[0]) / 2:
        return None
    width, half = x1 - x0, slope * (x1 - x0) / 2 / scale

    def corners(t: float) -> np.ndarray:
        return np.array([(0, -half - t / 2), (0, -half + t / 2), (width, half + t / 2), (width, half - t / 2)], float)

    reach = (abs(half) + thin[0] / 2) * scale
    return corners(thin[0]), corners(thick[0]), (x0, y - reach, x1, y + reach)


def yen_cells(node: object, cell: Box = (0.0, 0.0, 1.0, 1.0)) -> list[Box]:
    """Where in a character, as shares of its width and height (y up), a description stands a part on 円."""
    if isinstance(node, tuple) and node[0] == "〾":
        return yen_cells(node[1], cell)
    # A turned part settles its own feet before it is turned.
    if not isinstance(node, tuple) or len(node) < 3:
        return []
    op, *children = node
    last = len(children) - 1

    def within(a: float, b: float, c: float, d: float) -> Box:
        width, height = cell[2] - cell[0], cell[3] - cell[1]
        return cell[0] + a * width, cell[1] + b * height, cell[0] + c * width, cell[1] + d * height

    twin = yen_twin(node)
    stands = op in ("⿱", "⿳") and (
        children[last] == "円" or jiong_lid(children[last]) == "円" or (twin is not None and twin[1] == "円"))
    out: list[Box] = []
    for i, child in enumerate(children):
        if i == last and stands:
            out.append(within(0, 0, 1, 0.75))
        elif op in ("⿰", "⿲"):
            out += yen_cells(child, within(0, 0, 0.5, 1) if i == 0 else within(0.4, 0, 1, 1) if i == last else within(0.25, 0, 0.75, 1))
        elif op in ("⿱", "⿳"):
            out += yen_cells(child, within(0, 0.35, 1, 1) if i == 0 else cell if i == last else within(0, 0.2, 1, 0.8))
        elif op == "⿻" or (not i and op != "⿺"):
            out += yen_cells(child, cell)
        elif op == "⿺" and not i:
            out += yen_cells(child, within(0, 0, 0.6, 1))
        elif op != "㇯":
            out += yen_cells(child, within(0.25, 0, 1, 1) if op in ("⿸", "⿺") else within(0.1, 0, 0.9, 1))
    return out


def _frame_stems(rings: list[np.ndarray], points: list[np.ndarray]) -> tuple[float, float] | None:
    """How thick the left leg and the roof of a frame are drawn."""
    joined, size = np.vstack(points), 2 * RASTER
    box = (*joined.min(axis=0), *joined.max(axis=0))
    mask = fill(rings, size, box).astype(bool)

    def first(lines: np.ndarray) -> int:
        runs = [_runs(line) for line in lines[int(0.35 * size):int(np.ceil(0.65 * size))]]
        return min((found[0][1] - found[0][0] for found in runs if found), default=0)

    leg = first(mask) * (box[2] - box[0]) / size
    roof = first(mask.T) * (box[3] - box[1]) / size
    return (leg, roof) if leg and roof else None


Master = tuple[list[np.ndarray], list[np.ndarray]]


def on_yen(old: tuple[Master, Master], box: Box, yen: tuple[Master, Master],
           yen_box: Box) -> tuple[list[np.ndarray], list[np.ndarray]] | None:
    """円 in the `box` of the 月 (or the 円 with a swept leg) a glyph stands on, weighted to its strokes:
    the points of `yen` in both masters. Each master is given as its rings and its points, light first.
    None where either cannot be measured."""
    own, asked = [_frame_stems(*m) for m in yen], [_frame_stems(*m) for m in old]
    if not all((*own, *asked)):
        return None
    light, heavy = yen[0][1], yen[1][1]

    def master(at: int) -> list[np.ndarray]:
        weight = np.zeros(2)
        for axis in (0, 1):
            scale = (box[axis + 2] - box[axis]) / (yen_box[axis + 2] - yen_box[axis])
            grown = own[1][axis] - own[0][axis]
            if grown > 1:
                weight[axis] = min(2.5, max(-0.3, (asked[at][axis] / scale - own[0][axis]) / grown))
        drawn = [a + (b - a) * weight for a, b in zip(light, heavy)]
        # Weight moves the outline, and the frame keeps to the box in both masters alike.
        joined = np.vstack(drawn)
        start = np.array(yen_box[:2]) if at else joined.min(axis=0)
        end = np.array(yen_box[2:]) if at else joined.max(axis=0)
        low, high = np.array(box[:2]), np.array(box[2:])
        return [low + (p - start) * (high - low) / (end - start) for p in drawn]

    return master(0), master(1)


def yen_bar(rings: list[np.ndarray], box: Box) -> float | None:
    """How high the bar of a 円 stands in it, None for any other drawing."""
    return _bar_height(rings, box) if draws_yen(rings, box) else None


def yen_spread(own: Box, cell: Box) -> Box:
    """The seat of a 円 at the foot of a stack whose cut is narrower than its cell: the few characters
    standing on 円 tell little of its width, which is set midway between theirs and the cell's."""
    if cell[2] - cell[0] <= own[2] - own[0]:
        return own[0], cell[1], own[2], cell[3]
    width, middle = float(np.sqrt((own[2] - own[0]) * (cell[2] - cell[0]))), (cell[0] + cell[2]) / 2
    return middle - width / 2, cell[1], middle + width / 2, cell[3]


def dot_share(strokes: float) -> float:
    """The share of the counter over a bar its dot is high: more where the counter is only a few
    strokes high, so that the dot is still read as one."""
    return 0.72 + 0.24 * max(0.0, min(1.0, (4 - strokes) / 3))


def dan_dot(points: list[np.ndarray]) -> int | None:
    """Which contour of 丹 is its dot: small, solid and in the middle of the upper half; None where
    none stands alone."""
    boxes = [(*p.min(axis=0), *p.max(axis=0)) for p in points]
    x0, y0 = min(b[0] for b in boxes), min(b[1] for b in boxes)
    x1, y1 = max(b[2] for b in boxes), max(b[3] for b in boxes)
    turns = [float(np.dot(p[:, 0], np.roll(p[:, 1], -1)) - np.dot(np.roll(p[:, 0], -1), p[:, 1])) for p in points]
    # A counter runs against the outline round it.
    solid = np.sign(max(turns, key=abs))
    found = [i for i, b in enumerate(boxes)
             if np.sign(turns[i]) == solid and b[2] - b[0] < (x1 - x0) / 2 and b[3] - b[1] < (y1 - y0) / 2
             and b[1] + b[3] > y0 + y1 and abs(b[0] + b[2] - x0 - x1) < 0.4 * (x1 - x0)]
    return found[0] if len(found) == 1 else None


def opened_room(room: Box, box: Box) -> Box:
    """The opening of ⿸ let out to a part's own seat over its two open sides: the outer part ends
    there, and what it covers need not."""
    return room[0], min(room[1], box[1]), max(room[2], box[2]), room[3]
