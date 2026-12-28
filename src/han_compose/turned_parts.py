"""Parts turned by an angle, ⿿[90]足. The outlines themselves are turned, so a turned part is weighted
and measured where it stands. `turned-parts.js` is the same in JavaScript."""

from __future__ import annotations

import math
import re
from collections.abc import Callable
from dataclasses import dataclass, replace
from typing import TYPE_CHECKING

import numpy as np

if TYPE_CHECKING:
    from .compose import Placed

Box = tuple[float, float, float, float]

#: The angle after ⿿ in whole degrees, at most a full turn. Source: 鹏鹏喵, 对于⿿这一IDS的补充, V1.0.2,
#: 2024-07-02, slides 2 to 5; V1.0.1 writes `[45d]` where V1.0.2 has `[±45]`.
ANGLE = re.compile(r"[-±]?(?:360|3[0-5][0-9]|[12]?[0-9]{1,2})d?", re.ASCII)

#: The most a part turned by other than a quarter grows to fill its region.
GROWN = 1.4


def turn_angle(note: str) -> int:
    """How far ⿿ with the modifier `note` turns its part, in degrees clockwise from 0 to 359: the slides
    draw `[90]` clockwise and `[-90]` the other way. Without a modifier, and with `[±180]`, it is a half
    turn; `±` leaves the way open, and is read clockwise."""
    return int(note.strip("±d")) % 360 if note else 180


def turned_room(region: Box, angle: int) -> Box:
    """The room a part is composed in so that it fills `region` once turned: on its side for a quarter turn."""
    if angle % 180 != 90:
        return region
    x0, y0, x1, y1 = region
    x, y = (x0 + x1) / 2, (y0 + y1) / 2
    return x - (y1 - y0) / 2, y - (x1 - x0) / 2, x + (y1 - y0) / 2, y + (x1 - x0) / 2


@dataclass(frozen=True)
class _Turn:
    cos: float
    sin: float
    middle: tuple[float, float]
    to: tuple[float, float]
    size: float = 1.0

    def points(self, points: np.ndarray) -> np.ndarray:
        dx, dy = points[:, 0] - self.middle[0], points[:, 1] - self.middle[1]
        return np.stack([self.to[0] + (dx * self.cos + dy * self.sin) * self.size,
                         self.to[1] + (dy * self.cos - dx * self.sin) * self.size], axis=1)

    def box(self, box: Box) -> Box:
        x0, y0, x1, y1 = box
        return _bounds([self.points(np.array([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], dtype=float))])


def _bounds(rows: list[np.ndarray]) -> Box:
    points = np.vstack(rows)
    (x0, y0), (x1, y1) = points.min(axis=0), points.max(axis=0)
    return float(x0), float(y0), float(x1), float(y1)


def _turn_about(region: Box, angle: int) -> _Turn:
    middle = ((region[0] + region[2]) / 2, (region[1] + region[3]) / 2)
    cos, sin = (((1, 0), (0, 1), (-1, 0), (0, -1))[angle // 90] if angle % 90 == 0
                else (math.cos(math.radians(angle)), math.sin(math.radians(angle))))
    return _Turn(cos, sin, middle, middle)


def _seated(turn: _Turn, region: Box, bounds: Box) -> _Turn:
    """`turn` sized and moved so that the drawn `bounds` once turned stand in the middle of the region."""
    w, h = bounds[2] - bounds[0], bounds[3] - bounds[1]
    if not (w > 0 and h > 0):
        return turn
    size = min((region[2] - region[0]) / w, (region[3] - region[1]) / h, GROWN)
    x, y = turn.middle
    return replace(turn, size=size, to=(x - ((bounds[0] + bounds[2]) / 2 - x) * size,
                                        y - ((bounds[1] + bounds[3]) / 2 - y) * size))


@dataclass(frozen=True, eq=False)
class Upright:
    """A turned contour as it stood before the turn, at the size it is turned at."""

    light: np.ndarray
    heavy: np.ndarray
    scaled: tuple[float, float]
    width: tuple[float, float] | None
    turn: _Turn
    quarter: bool
    #: The turned points: a contour moved since holds others.
    drawn: np.ndarray


def turn_parts(parts: list[Placed], region: Box, angle: int) -> None:
    """Turn the placed parts by `angle` degrees clockwise within the region, in place."""
    quarter = angle % 180 == 90
    about = _turn_about(region, angle)
    # Both masters where they are drawn.
    drawn = [(replace(p, weight=(0.0, 0.0)).contours(), replace(p, weight=(1.0, 1.0)).contours()) for p in parts]
    inked = [about.points(row) for light, _ in drawn for row in light]
    turn = about if angle % 90 == 0 or not inked else _seated(about, region, _bounds(inked))

    only = replace(turn, size=1.0)
    middle = np.array(turn.middle)

    def across(pair: tuple[float, float]) -> tuple[float, float]:
        # A quarter turn exchanges the axes; any other angle mixes them.
        if quarter:
            return pair[1], pair[0]
        return pair if angle % 90 == 0 else (math.sqrt(pair[0] * pair[1]),) * 2

    for p, (light, heavy) in zip(parts, drawn, strict=True):
        # Turned by a quarter a box stays a box; by any other angle the ink's own is closer.
        box = turn.box(p.target) if angle % 90 == 0 or not light else _bounds([turn.points(row) for row in light])
        scale = [s * turn.size for s in p.scale]
        contours = []
        for c, thin, thick in zip(p.part.contours, light, heavy, strict=True):
            width = None if c.width is None else (c.width[0] * scale[0], c.width[1] * scale[1])
            scaled = (c.scaled[0] * scale[0], c.scaled[1] * scale[1])
            points = turn.points(thin)
            # Two quarter turns leave a part upright, or on its head.
            upright = None if angle % 180 == 0 or (quarter and c.upright is not None and c.upright.quarter) else Upright(
                middle + (thin - middle) * turn.size, middle + (thick - middle) * turn.size, scaled, width, only,
                quarter, points)
            contours.append(replace(c, light=points, heavy=turn.points(thick), weigh=None, scaled=across(scaled),
                                    width=None if width is None else across(width), upright=upright))
        p.part = type(p.part)(contours)
        if p.balance_box is not None and light:
            p.balance_box = _bounds([turn.points(row) for row in light])
        p.source = p.target = box
        p.spans = None
        if quarter:
            p.weight = (p.weight[1], p.weight[0])


def _is_turned(p: Placed) -> bool:
    """Whether every contour of a part is still where the turn left it."""
    return bool(p.part.contours) and all(c.upright is not None and c.light is c.upright.drawn for c in p.part.contours)


def balance_upright(placed: list[Placed], balance: Callable[[list[Placed]], None]) -> None:
    """`balance` with every turned part shown to it upright: a stem lying down keeps a stem's width."""
    if not any(_is_turned(p) for p in placed):
        balance(placed)
        return
    views, seen = [], {}
    for n, p in enumerate(placed):
        if not _is_turned(p):
            views.append(p)
            continue
        quarter = p.part.contours[0].upright.quarter
        contours = [replace(c, light=c.upright.light, heavy=c.upright.heavy, scaled=c.upright.scaled,
                            width=c.upright.width, weigh=None) for c in p.part.contours]
        source = _bounds([c.light for c in contours])
        sx, sy = p.scale
        scale = (sy, sx) if quarter else (math.sqrt(sx * sy),) * 2
        middle = ((source[0] + source[2]) / 2, (source[1] + source[3]) / 2)
        half = ((source[2] - source[0]) / 2 * scale[0], (source[3] - source[1]) / 2 * scale[1])
        wide = None
        if quarter and p.balance_box is not None:
            x0, y0, x1, y1 = p.balance_box
            wide = _round(middle, ((y1 - y0) / 2, (x1 - x0) / 2))
        view = replace(p, part=type(p.part)(contours), source=source, target=_round(middle, half), balance_box=wide)
        views.append(view)
        seen[n] = view, middle, half, quarter
    balance(views)
    for n, (view, middle, half, quarter) in seen.items():
        p = placed[n]
        # A lone stroke is brought to its width by its box.
        grown = tuple((view.target[k + 2] - view.target[k]) / 2 / half[k] if half[k] > 0 else 1.0 for k in (0, 1))
        if quarter:
            p.weight = (view.weight[1], view.weight[0])
            x0, y0, x1, y1 = p.target
            p.target = _round(((x0 + x1) / 2, (y0 + y1) / 2), ((x1 - x0) / 2 * grown[1], (y1 - y0) / 2 * grown[0]))
            continue
        # Between the axes neither master's growth lies along x or y: the part is weighted, then turned.
        contours = []
        for c in p.part.contours:
            u = c.upright
            points = u.light + (u.heavy - u.light) * np.array(view.weight)
            points = u.turn.points(np.array(middle) + (points - np.array(middle)) * np.array(grown))
            contours.append(replace(c, light=points, heavy=points, weigh=None, upright=replace(u, drawn=points)))
        p.part = type(p.part)(contours)
        p.weight = (0.0, 0.0)


def _round(middle: tuple[float, float], half: tuple[float, float]) -> Box:
    return middle[0] - half[0], middle[1] - half[1], middle[0] + half[0], middle[1] + half[1]
