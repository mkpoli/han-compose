"""The centre line of a swept foot, and the outline redrawn along a new one: every point keeps its
distance from the line, so the stroke keeps its weight however far it is drawn out.
`js/src/foot-line.js` is the same rule for the browser composer."""

from __future__ import annotations

import math
from collections.abc import Callable
from dataclasses import dataclass

import numpy as np

from .swept_foot import Foot

#: The slope a foot runs out at in each face, as the face's own 处, 翅, 近 and 起 end theirs; a face
#: that is not named runs straight to its toe, as Fangsong and Regular do.
LEVEL = {"sans": 0.0, "serif": 0.0, "woodblock": 0.05, "pen-writing": -0.09}
#: The spacing of the points an outline is redrawn by, and the columns the line is smoothed over.
STEP, SMOOTH = 12, 3
#: The share of its greatest thickness the foot keeps up to its shoulder, where its end begins, or a
#: straight foot's where its toe begins, and the most of the foot that end may take.
FULL, SWOLLEN, TOE = 0.93, 0.85, 0.7
#: How far past the corner of its two directions the bend reaches, in lengths of the way to it, for a
#: level foot and a straight one, and the share of a straight foot's fall its shank keeps.
BEND, SHANK = (1.6, 1.2), 0.85
#: The most the toe of a straight foot is drawn out where it leaves the shank.
DRAWN = 1.5
#: The strokes a level foot stands above the lowest point of the glyph, and those over which it leaves
#: the pressed strokes, or the share of a short one's length.
LIFT, BLEND, LEAVES = 0.25, 2, 0.6
#: The share of the foot its first slope is read over, and the slope from which a straight foot's is a stem's.
NIB, UPRIGHT = 0.2, 4
#: In how many steps the end of a level line and of a straight one is found, and how much of the way each goes.
SETTLES = ((6, 1.0), (12, 0.4))
#: The cells other ink keeps off the foot of a ㇏.
CLEAR = 5
#: In its own thicknesses, how far its tip stands over the foot of a hook and how thick it is still before
#: the hook.
HOOK, EVEN = 1.2, 1.6
#: How far the top edge of a hook climbs toward the tip.
CLIMB = 0.35


@dataclass
class Spine:
    """Where a foot starts and where its hook does, and the centre line of one that ends in none, from
    its start to its shoulder, with its thickness there."""

    turn: float
    end: float
    line: np.ndarray | None = None
    thick: float = 0.0


def _round(value: float) -> int:
    """Halves rounded up, as the browser composer rounds them."""
    return math.floor(value + 0.5)


def _measured(points) -> np.ndarray:
    """`(x, y, along)` of each point of a line."""
    points = np.asarray(points, dtype=float)
    steps = np.hypot(*np.diff(points, axis=0).T)
    return np.column_stack([points, np.concatenate(([0.0], np.cumsum(steps)))])


def _point_at(line: np.ndarray, s: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """The points and the directions of a line `s` along it, straight on past its ends."""
    k = np.clip(np.searchsorted(line[:, 2], s, side="left"), 1, len(line) - 1)
    a, b = line[k - 1], line[k]
    length = (b[:, 2] - a[:, 2])[:, None]
    ahead = (b[:, :2] - a[:, :2]) / length
    return a[:, :2] + ahead * (s - a[:, 2])[:, None], ahead


def _against(line: np.ndarray, points: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """How far along a line each point stands, and how far to its left."""
    a, length = line[:-1], np.diff(line[:, 2])
    ahead = np.diff(line[:, :2], axis=0) / length[:, None]
    away = points[:, None, :] - a[None, :, :2]
    t = (away * ahead).sum(axis=2)
    low, high = np.zeros(len(a)), length.copy()
    low[0], high[-1] = -np.inf, np.inf
    t = np.clip(t, low, high)
    off = away - t[:, :, None] * ahead
    at = np.argmin(np.hypot(off[:, :, 0], off[:, :, 1]), axis=1)
    row = np.arange(len(points))
    off, ahead = off[row, at], ahead[at]
    return a[at, 2] + t[row, at], ahead[:, 0] * off[:, 1] - ahead[:, 1] * off[:, 0]


def foot_line(outline: list[np.ndarray], foot: Foot, mask: np.ndarray, corner: tuple[float, float],
              cell: tuple[float, float], style: str) -> Spine:
    """The centre line of a foot found by `foot_of`, from where it leaves the other strokes to its
    shoulder. `outline` is the glyph's rings and `corner` the top left of the box they were masked in.
    The end past the shoulder (a cut, a toe, a hook) is no guide to the line's direction."""
    x0, y1 = corner
    a, b = np.vstack(outline), np.vstack([np.roll(ring, -1, axis=0) for ring in outline])
    samples = []
    for i in range(len(foot.runs) - 1, -1, -1):
        c = foot.tip - i
        if c >= foot.end:
            break
        x, (top, bottom) = x0 + (c + 0.5) * cell[0], foot.runs[i]
        # The mask says which edges the foot has, the outline exactly where they stand.
        over = ((a[:, 0] <= x) & (x < b[:, 0])) | ((b[:, 0] <= x) & (x < a[:, 0]))
        p, q = a[over], b[over]
        ys = p[:, 1] + (x - p[:, 0]) / (q[:, 0] - p[:, 0]) * (q[:, 1] - p[:, 1])
        found = []
        for edge in (y1 - top * cell[1], y1 - (bottom + 1) * cell[1]):
            near = np.abs(ys - edge)
            found.append(ys[near.argmin()] if len(ys) and near.min() < 2 * cell[1] else edge)
        samples.append((x, (found[0] + found[1]) / 2, found[0] - found[1]))
    count = len(samples)
    xs, middle, heights = np.array(samples).T
    points = np.empty((count, 2))
    for i in range(count):
        near = min(SMOOTH, i, count - 1 - i)
        points[i] = xs[i], middle[i - near:i + near + 1].mean()
    at = np.arange(count)
    ahead = points[np.minimum(count - 1, at + 2)] - points[np.maximum(0, at - 2)]
    thick = heights * ahead[:, 0] / np.hypot(ahead[:, 0], ahead[:, 1])
    # A foot before a hook is drawn out along itself, with the curve and the swelling it was given
    # there; so is one too short to have a line.
    plain = Spine(points[0, 0] - cell[0] / 2, x0 + foot.end * cell[0])
    if foot.end <= foot.tip:
        return plain
    usual = np.sort(thick)[count >> 1]
    # A ㇂ whose hook thickens it little by little (武). A brush swells into it; in a face of even
    # weight it is a hook from where it has grown. The top edge of a ㇏ still coming down at
    # its end climbs nowhere (长, 瓜): it has no hook.
    half, tops = count >> 1, [top for top, _ in foot.runs[:max(1, _round(len(foot.runs) / 3))]]
    before = points[half:count - tops.index(min(tops)), 1]
    rows = np.array([top for top, _ in foot.runs[:(len(foot.runs) + 1) // 2]])
    climb = (np.maximum.accumulate(rows[::-1])[::-1] - rows).max()
    if climb * cell[1] > CLIMB * usual and y1 - min(tops) * cell[1] > before.min() + HOOK * usual:
        grown = np.flatnonzero(thick[half:] > EVEN * usual) + half if style == "sans" else []
        return Spine(plain.turn, points[grown[0] - 1, 0]) if len(grown) and grown[0] > 0 else plain
    # The foot of a ㇏ starts clear of the strokes that touch it (根's ㇒, 长's ㇀), and right of where the
    # lowest ink is another stroke's (根's ㇀).
    start = 0
    for i, (top, bottom) in enumerate(foot.runs):
        column = mask[:, foot.tip - i]
        if i >= TOE * len(foot.runs) / 2 and (column[max(0, top - CLEAR):max(0, top - 1)].any()
                                              or column[bottom + 2:bottom + CLEAR + 1].any()):
            start = min(len(foot.runs) - i, count - 1)
            break
    head = start + int(np.argmax(points[start:, 1]))
    points, thick = points[head:], thick[head:]
    least = math.floor(len(points) * (1 - TOE))
    body = thick[least:-2]
    if not len(body):
        return plain
    # A cut end begins where the thickness falls off, a toe where the shank has swollen to it. The line
    # is smoothed over the shoulder too: it is read clear of it.
    most = body.max()
    shoulder = least - SMOOTH + int(np.flatnonzero(body >= FULL * most)[-1] if style in LEVEL
                                    else np.flatnonzero(body >= SWOLLEN * most)[0])
    if shoulder < 3:
        return plain
    line = _measured(points[:shoulder + 1])
    across, up = _point_at(line, np.array([NIB * line[-1, 2]]))[0][0] - line[0, :2]
    # A straight foot that begins as an upright is the end of a stem turning into it (𤝂's 𠃊), and no ㇏.
    if style not in LEVEL and -up > UPRIGHT * across:
        return plain
    return Spine(points[0, 0] - cell[0] / 2, plain.end, line, float(thick[shoulder]))


def _bent(start: np.ndarray, way: np.ndarray, to: np.ndarray, level: float | None) -> np.ndarray:
    """The line a foot runs from `start` along `way` to `to`, bending to the slope of its face."""
    span = to - start
    slope = min(0.0, SHANK * span[1] / span[0]) if level is None else level
    out = np.array([1.0, slope]) / math.hypot(1, slope)
    # The corner of the two directions.
    cross = way[0] * out[1] - way[1] * out[0]
    reach = (span[0] * out[1] - span[1] * out[0]) / cross if cross > 0.02 else -1.0
    t = np.linspace(0, 1, 49)[:, None]
    u = 1 - t
    if reach > 0 and reach * way[0] < 0.7 * span[0]:
        corner = start + reach * way
        meets = corner + min(math.hypot(*(to - corner)), BEND[level is None] * reach) * out
        points = u * u * start + 2 * u * t * corner + t * t * meets
        if math.hypot(*(to - meets)) > 1:
            points = np.vstack([points, to])
    else:
        # Directions that never meet on the way: one curve leaves along the first and arrives along the
        # second.
        third = math.hypot(*span) / 3
        points = u**3 * start + 3 * u * u * t * (start + third * way) + 3 * u * t * t * (to - third * out) + t**3 * to
    return _measured(points)


def foot_map(spine: Spine, press: Callable[[np.ndarray], np.ndarray], pressed: float, out: Callable[[np.ndarray], np.ndarray],
             points: np.ndarray, style: str, right: float | None = None) -> Callable[..., tuple[np.ndarray, np.ndarray]] | None:
    """The map that redraws a foot: points to where they go, and the turn (its cosine and sine) its
    strokes make there. `press` maps the x of the strokes the foot leaves and `pressed` is how far it
    narrows them; `points` are the foot's own, which end as far right as they did, or at `right`. The map
    takes where the pressed strokes stand as well, when `press` does not say it. A foot before a hook
    is drawn out along `out`, at its own height, and the hook stands where it did."""
    line, thick = spine.line, spine.thick
    if line is None:
        def plain(at: np.ndarray, left: np.ndarray | None = None) -> tuple[np.ndarray, np.ndarray]:
            x = np.where(at[:, 0] >= spine.end, at[:, 0], out(at[:, 0]))
            return np.column_stack([x, at[:, 1]]), np.tile([1.0, 0.0], (len(at), 1))

        return plain
    if not len(points):
        return None
    length, level = line[-1, 2], LEVEL.get(style)
    # The slope of its first stretch: a brush enters the stroke with a nib.
    ahead = _point_at(line, np.array([NIB * length]))[0][0] - line[0, :2]
    ahead /= math.hypot(*ahead)
    lead = math.hypot(pressed * ahead[0], ahead[1])
    # The bend begins where the strokes are still pressed, halfway to the slope the foot had.
    way = np.array([(1 + pressed) / 2 * ahead[0], ahead[1]])
    way /= math.hypot(*way)
    start = np.array([float(press(line[:1, 0])[0]), line[0, 1]])
    along, off = _against(line, points)
    # The toe of a straight foot goes on swelling as the shank it leaves was drawn out, and comes to its
    # own length by its tip: at once, it would stand under the shank as a bump.
    past = max(1.0, float((along - length).max()))
    far = points[:, 0].max() if right is None else right
    stretch = (far - start[0]) / max(1.0, points[:, 0].max() - line[0, 0])
    last = min(DRAWN, max(1.0, 2 * stretch - lead)) if level is None else 1.0

    def drawn(target: np.ndarray, along: np.ndarray, off: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        whole = target[-1, 2]
        u = along / length
        swell = whole / length - (lead + last) / 2
        v = np.clip((along - length) / past, 0, 1)
        s = np.where(along >= length, whole + along - length + past * (last - 1) * (v - v * v / 2), np.where(
            along <= 0, along * lead, length * (lead * u + (last - lead) * u * u / 2 + swell * u * u * (3 - 2 * u))))
        (_, own), (centre, new) = _point_at(line, along), _point_at(target, s)
        moved = centre + off[:, None] * np.column_stack([-new[:, 1], new[:, 0]])
        return moved, np.column_stack([(own * new).sum(axis=1), own[:, 0] * new[:, 1] - own[:, 1] * new[:, 0]])

    # The end turns with the stroke: the line is laid again until the foot reaches as far right and as
    # low as it did. A straight foot's toe goes on down its slope, and carries its end past where the
    # line was moved to: its line is moved in shorter steps.
    edge = np.array([far, points[:, 1].min() + (0 if level is None else LIFT * thick)])
    to = line[-1, :2].copy()
    times, share = SETTLES[level is None]
    for _ in range(times):
        target = _bent(start, way, to, level)
        moved, _ = drawn(target, along, off)
        to = to + share * (edge - [moved[:, 0].max(), moved[:, 1].min()])
        if to[0] <= start[0] + thick:
            return None

    # A short foot has left them well before its end begins.
    over = min(BLEND * thick, LEAVES * (line[-1, 0] - spine.turn))

    def blended(at: np.ndarray, left: np.ndarray | None = None) -> tuple[np.ndarray, np.ndarray]:
        moved, turned = drawn(target, *_against(line, at))
        t = np.clip((at[:, 0] - spine.turn) / over, 0, 1)
        w = (t * t * (3 - 2 * t))[:, None]
        if left is None:
            left = np.column_stack([press(at[:, 0]), at[:, 1]])
        turned = (1 - w) * [1.0, 0.0] + w * turned
        return left + (moved - left) * w, turned / np.hypot(turned[:, :1], turned[:, 1:])

    if level is not None:
        return blended

    # The shank of a straight foot is thinnest where it leaves the pressed strokes, and drawn out it
    # would dip there before its toe.
    def under(at: np.ndarray) -> np.ndarray:
        return (at[:, 0] >= spine.turn) & (_against(line, at)[1] < 0)

    fill = _filled(blended(points)[0][under(points)])

    def redraw(at: np.ndarray, left: np.ndarray | None = None) -> tuple[np.ndarray, np.ndarray]:
        to, turned = blended(at, left)
        to[:, 1] += np.where(under(at), fill(to[:, 0]), 0.0)
        return to, turned

    return redraw


def _filled(under: np.ndarray) -> Callable[[np.ndarray], np.ndarray]:
    """How far down each x of an underside moves for it to run to its lowest point without a dip."""
    if not len(under):
        return np.zeros_like
    rows = under[np.lexsort((under[:, 1], under[:, 0]))]
    rows = rows[:rows[:, 1].argmin() + 1]
    hull: list[np.ndarray] = []
    for row in rows:
        while len(hull) > 1:
            a, b = hull[-2:]
            if (b[1] - a[1]) * (row[0] - a[0]) < (row[1] - a[1]) * (b[0] - a[0]):
                break
            hull.pop()
        hull.append(row)
    line = np.array(hull)

    def fill(x: np.ndarray) -> np.ndarray:
        down = np.interp(x, line[:, 0], line[:, 1]) - np.interp(x, rows[:, 0], rows[:, 1])
        return np.where((x > rows[0, 0]) & (x < rows[-1, 0]), np.minimum(0.0, down), 0.0)

    return fill


def _divided(points: np.ndarray, t: float) -> tuple[np.ndarray, np.ndarray]:
    """A Bézier curve cut in two at `t`."""
    left, right = [points[0]], [points[-1]]
    while len(points) > 1:
        points = points[:-1] + (points[1:] - points[:-1]) * t
        left.append(points[0])
        right.insert(0, points[-1])
    return np.array(left), np.array(right)


#: A segment's command as `Contour.ops` names it.
_NAMES = {"M": "moveTo", "L": "lineTo", "Q": "qCurveTo", "C": "curveTo"}


def finer(light: list[tuple[str, list[np.ndarray]]], heavy: list[tuple[str, list[np.ndarray]]], scale: np.ndarray,
          reaches: Callable[[np.ndarray], np.ndarray]) -> tuple[list[tuple[str, int, bool]], np.ndarray, np.ndarray]:
    """A contour's segments with every one that `reaches` the foot cut into short ones, in both masters,
    so that the outline can bend between the points it was drawn with: its ops and its points."""
    ops: list[tuple[str, int, bool]] = []
    out: tuple[list, list] = ([], [])
    pairs = [(kind, np.array(a), np.array(b)) for (kind, a), (_, b) in zip(light, heavy)]
    if pairs[0][0] != "M":
        # A contour that opens on a curve starts at its last point.
        pairs.insert(0, ("M", pairs[-1][1][-1:], pairs[-1][2][-1:]))
    first = pairs[0][1][0], pairs[0][2][0]
    if math.hypot(*(pairs[-1][1][-1] - first[0])) > 1e-6:
        pairs.append(("L", first[0][None], first[1][None]))
    last = first
    for kind, a, b in pairs:
        rest = [a, b] if kind == "M" else [np.vstack([last[0], a]), np.vstack([last[1], b])]
        count = 1
        if kind != "M" and any(reaches(side).any() for side in rest):
            count = max(1, math.ceil(np.hypot(*(np.diff(rest[0], axis=0) * scale).T).sum() / STEP))
        for k in range(count, 0, -1):
            ops.append((_NAMES[kind], len(a), False))
            for side in (0, 1):
                if kind == "M":
                    out[side].extend(rest[side])
                    continue
                piece, rest[side] = _divided(rest[side], 1 / k)
                out[side].extend(piece[1:])
        last = a[-1], b[-1]
    return ops, np.array(out[0]), np.array(out[1])
