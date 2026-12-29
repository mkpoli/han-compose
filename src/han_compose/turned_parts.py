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
    from .compose import Contour, Placed

Box = tuple[float, float, float, float]

#: The angle after ⿿ in whole degrees, at most a full turn. Source: 鹏鹏喵, 对于⿿这一IDS的补充, V1.0.2,
#: 2024-07-02, slides 2 to 5; V1.0.1 writes `[45d]` where V1.0.2 has `[±45]`.
ANGLE = re.compile(r"[-±]?(?:360|3[0-5][0-9]|[12]?[0-9]{1,2})d?", re.ASCII)

#: Below this a share of a turn is none: 45 and 45 make a quarter.
NONE = 1e-9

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
    """A turn, and whatever mirrors and stretches lie between turns: `m` the turned axes, row by row, `middle` a point and
    `to` where it goes, `size` how much is grown."""

    m: tuple[float, float, float, float]
    middle: tuple[float, float]
    to: tuple[float, float]
    size: float = 1.0

    def points(self, points: np.ndarray) -> np.ndarray:
        dx, dy = points[:, 0] - self.middle[0], points[:, 1] - self.middle[1]
        return np.stack([self.to[0] + (dx * self.m[0] + dy * self.m[1]) * self.size,
                         self.to[1] + (dx * self.m[2] + dy * self.m[3]) * self.size], axis=1)

    def box(self, box: Box) -> Box:
        x0, y0, x1, y1 = box
        return _bounds([self.points(np.array([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], dtype=float))])

    @property
    def on_side(self) -> bool:
        """Whether the turn lays the upright axis on its side."""
        return abs(self.m[0]) < NONE and abs(self.m[3]) < NONE

    @property
    def square(self) -> bool:
        """Whether the turn keeps boxes boxes."""
        return self.on_side or (abs(self.m[1]) < NONE and abs(self.m[2]) < NONE)

    def across(self, pair: tuple[float, float]) -> tuple[float, float]:
        """What holds along each axis once turned: a part on its side exchanges them, one between mixes them."""
        if self.on_side:
            return pair[1], pair[0]
        return pair if self.square else (math.sqrt(pair[0] * pair[1]),) * 2


@dataclass(frozen=True, eq=False)
class Upright:
    """A turned contour as it stood before the turn, at the size it is turned at."""

    light: np.ndarray
    heavy: np.ndarray
    scaled: tuple[float, float]
    width: tuple[float, float] | None
    turn: _Turn
    #: The turned points: a contour moved since holds others.
    drawn: np.ndarray
    #: The weight `drawn` has taken in, where the part lies between the axes.
    weight: tuple[float, float] = (0.0, 0.0)


def is_weighted(p: Placed) -> bool:
    """Whether a part carries a weight; one turned between the axes has taken it into its outlines."""
    return any(p.weight) or (_is_turned(p) and any(p.part.contours[0].upright.weight))


def _bounds(rows: list[np.ndarray]) -> Box:
    points = np.vstack(rows)
    (x0, y0), (x1, y1) = points.min(axis=0), points.max(axis=0)
    return float(x0), float(y0), float(x1), float(y1)


def _turn_about(region: Box, angle: int) -> _Turn:
    middle = ((region[0] + region[2]) / 2, (region[1] + region[3]) / 2)
    cos, sin = (((1, 0), (0, 1), (-1, 0), (0, -1))[angle // 90] if angle % 90 == 0
                else (math.cos(math.radians(angle)), math.sin(math.radians(angle))))
    return _Turn((cos, sin, -sin, cos), middle, middle)


def _seated(turn: _Turn, region: Box, bounds: Box) -> _Turn:
    """`turn` sized and moved so that the drawn `bounds` once turned stand in the middle of the region."""
    w, h = bounds[2] - bounds[0], bounds[3] - bounds[1]
    if not (w > 0 and h > 0):
        return turn
    size = min((region[2] - region[0]) / w, (region[3] - region[1]) / h, GROWN)
    x, y = turn.middle
    return replace(turn, size=size, to=(x - ((bounds[0] + bounds[2]) / 2 - x) * size,
                                        y - ((bounds[1] + bounds[3]) / 2 - y) * size))


def _is_turned(p: Placed) -> bool:
    """Whether every contour of a part is still where a turn left it."""
    return bool(p.part.contours) and all(c.upright is not None and c.light is c.upright.drawn for c in p.part.contours)


def mirrored(contour: Contour, light: np.ndarray, middle: tuple[float, float], axes: tuple[int, ...]) -> Upright | None:
    """The upright state of `contour` once its points are reflected about `middle` along `axes` into `light`."""
    u = contour.upright
    if u is None or contour.light is not u.drawn:
        return None
    m, to = list(u.turn.m), list(u.turn.to)
    for axis in axes:
        m[2 * axis], m[2 * axis + 1] = -m[2 * axis], -m[2 * axis + 1]
        to[axis] = 2 * middle[axis] - to[axis]
    return replace(u, turn=replace(u.turn, m=tuple(m), to=tuple(to)), drawn=light)


def _until_now(p: Placed) -> tuple[_Turn, list[tuple], tuple[float, float]]:
    """A placed part as it stands before any turn, and the turn from there to where it is drawn: itself and
    none, unless a turn inside this one has moved it."""
    scale = p.scale
    middle = ((p.target[0] + p.target[2]) / 2, (p.target[1] + p.target[3]) / 2)
    inner = p.part.contours[0].upright.turn if _is_turned(p) else None
    if inner is None:
        light, heavy = (replace(p, weight=(w, w)).contours() for w in (0.0, 1.0))
        return _Turn((1, 0, 0, 1), middle, middle), [
            (thin, thick, _times(c.scaled, scale), _times(c.width, scale))
            for c, thin, thick in zip(p.part.contours, light, heavy, strict=True)], scale
    to = tuple(middle[k] + (inner.to[k] - (p.source[k] + p.source[k + 2]) / 2) * scale[k] for k in (0, 1))
    along, m = inner.across(scale), inner.m
    if not inner.square:
        # A part between the axes that was stretched since keeps the stretch in its turned axes.
        m = tuple(v * scale[k // 2] / along[0] for k, v in enumerate(m))
    origin = np.array(inner.middle)
    return replace(inner, m=m, to=to), [
        (origin + (u.light - origin) * np.array(along), origin + (u.heavy - origin) * np.array(along),
         _times(u.scaled, along), _times(u.width, along)) for u in (c.upright for c in p.part.contours)], along


def _times(pair: tuple[float, float] | None, by: tuple[float, float]) -> tuple[float, float] | None:
    return None if pair is None else (pair[0] * by[0], pair[1] * by[1])


def turn_parts(parts: list[Placed], region: Box, angle: int) -> None:
    """Turn the placed parts by `angle` degrees clockwise within the region, in place."""
    about = _turn_about(region, angle)
    # Only what is seen is fitted into the region.
    shown = [p for p in parts if not p.cut] or parts
    rows = [about.points(row) for p in shown for row in replace(p, weight=(0.0, 0.0)).contours()]
    outer = about if angle % 90 == 0 or not rows else _seated(about, region, _bounds(rows))
    a, b, c, d = outer.m
    size = (outer.size, outer.size)
    for p in parts:
        if not p.part.contours:
            p.source = p.target = outer.box(p.target)
            continue
        inner, stood, along = _until_now(p)
        e, f, g, h = inner.m
        to = outer.points(np.array([inner.to], dtype=float))[0]
        turn = _Turn((a * e + b * g, a * f + b * h, c * e + d * g, c * f + d * h), inner.middle, (float(to[0]), float(to[1])))
        origin = np.array(inner.middle)
        contours = []
        for contour, (thin, thick, scaled, width) in zip(p.part.contours, stood, strict=True):
            light, heavy = origin + (thin - origin) * outer.size, origin + (thick - origin) * outer.size
            scaled, width, drawn = _times(scaled, size), _times(width, size), turn.points(light)
            contours.append(replace(contour, light=drawn, heavy=turn.points(heavy), weigh=None, scaled=turn.across(scaled),
                                    width=None if width is None else turn.across(width),
                                    upright=Upright(light, heavy, scaled, width, turn, drawn)))
        if p.balance_box is not None:
            room = _carried(p.balance_box, p.source, p.target)
            # Half the room a stroke is weighted in, as it stands upright.
            p.balance_half = _times(_times(p.balance_half, along) if p.balance_half is not None
                                    else ((room[2] - room[0]) / 2, (room[3] - room[1]) / 2), size)
            p.balance_box = outer.box(room)
        # Turned by quarters a box stays a box; by any other angle the ink's own is closer.
        p.source = p.target = outer.box(p.target) if outer.square else _bounds([c.light for c in contours])
        p.part = type(p.part)(contours)
        if outer.on_side:
            p.weight = (p.weight[1], p.weight[0])


def turned_spacing(spaced: list[tuple], parts: list[Placed], angle: int) -> list[tuple]:
    """Neighbours kept apart, `(axis, first, second)`, once `parts` are turned, or mirrored (`angle` 0): a
    quarter turn stands them along the other axis. The first is the one now on the left or above, whatever
    mirrors lie between. Between the axes no gap is kept."""
    turned, out = {id(p) for p in parts}, []
    for pair in spaced:
        axis, a, b = pair
        if not all(id(p) in turned for p in (*a, *b)):
            out.append(pair)
        elif angle % 90 == 0:
            along = 1 - axis if angle % 180 else axis
            first, second = (min(p.target[along] for p in group) + max(p.target[along + 2] for p in group) for group in (a, b))
            out.append((along, a, b) if (first < second) == (along == 0) else (along, b, a))
    return out


def _carried(box: Box, source: Box, target: Box) -> Box:
    """`box` moved as `source` moves into `target`."""
    scale = [(target[k + 2] - target[k]) / max(source[k + 2] - source[k], 1) for k in (0, 1)]
    return tuple(target[k % 2] + (v - source[k % 2]) * scale[k % 2] for k, v in enumerate(box))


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
        turn = p.part.contours[0].upright.turn
        contours = [replace(c, light=c.upright.light, heavy=c.upright.heavy, scaled=c.upright.scaled,
                            width=c.upright.width, weigh=None) for c in p.part.contours]
        source = _bounds([c.light for c in contours])
        scale = turn.across(p.scale)
        middle = ((source[0] + source[2]) / 2, (source[1] + source[3]) / 2)
        half = ((source[2] - source[0]) / 2 * scale[0], (source[3] - source[1]) / 2 * scale[1])
        wide = _round(middle, p.balance_half) if p.balance_box is not None and p.balance_half is not None else None
        view = replace(p, part=type(p.part)(contours), source=source, target=_round(middle, half), balance_box=wide)
        views.append(view)
        seen[n] = view, middle, half, turn
    balance(views)
    for n, (view, middle, half, turn) in seen.items():
        p = placed[n]
        # A lone stroke is brought to its width by its box.
        grown = tuple((view.target[k + 2] - view.target[k]) / 2 / half[k] if half[k] > 0 else 1.0 for k in (0, 1))
        if turn.square:
            p.weight = turn.across(view.weight)
            x0, y0, x1, y1 = p.target
            wide = turn.across(grown)
            p.target = _round(((x0 + x1) / 2, (y0 + y1) / 2), ((x1 - x0) / 2 * wide[0], (y1 - y0) / 2 * wide[1]))
            continue
        # Between the axes neither master's growth lies along x or y: the part is weighted, then turned.
        contours = []
        for c in p.part.contours:
            u = c.upright
            points = u.light + (u.heavy - u.light) * np.array(view.weight)
            points = u.turn.points(np.array(middle) + (points - np.array(middle)) * np.array(grown))
            contours.append(replace(c, light=points, heavy=points, weigh=None, upright=replace(u, drawn=points, weight=tuple(view.weight))))
        p.part = type(p.part)(contours)
        p.weight = (0.0, 0.0)


def _round(middle: tuple[float, float], half: tuple[float, float]) -> Box:
    return middle[0] - half[0], middle[1] - half[1], middle[0] + half[0], middle[1] + half[1]
