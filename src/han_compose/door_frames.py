"""戸, 戶 and 户 as the frame of ⿸, where a face's enclosing cuts draw another form of the door or none.

The face's own glyph is raised to the shape a door has over another part: each bar keeps its thickness
and moves as a whole, and the leg lengthens. `js/src/door-frames.json`, which the JavaScript composer
reads too, holds the heights, as `js/src/door-frames.js` describes them."""

from __future__ import annotations

import json
from dataclasses import replace
from functools import lru_cache
from pathlib import Path
from typing import TYPE_CHECKING, Any

import numpy as np

if TYPE_CHECKING:
    from .compose import Box, Contour, Part

FRAMES = Path(__file__).resolve().parents[2] / "js" / "src" / "door-frames.json"


@lru_cache(maxsize=1)
def _frames() -> dict[str, dict[str, dict[str, Any]]]:
    return json.loads(FRAMES.read_text(encoding="utf-8"))


def door_frame(style: str, node: object) -> dict[str, Any] | None:
    return _frames().get(style, {}).get(node) if isinstance(node, str) else None


def _height_of(knots: list[list[float]], y: float) -> float:
    i = 1
    while i < len(knots) - 1 and y > knots[i][0]:
        i += 1
    (a, to), (b, end) = knots[i - 1], knots[i]
    return to + (y - a) * (end - to) / (b - a)


def raised_door(part_cls: type[Part], glyph: Part, frame: dict[str, Any]) -> Part:
    lean_from, drop = frame.get("lean", (float("inf"), 0.0))
    leg = frame.get("leg")

    def raised(c: Contour) -> Contour:
        xs, ys = c.light[:, 0], c.light[:, 1]
        left, wide = float(xs.min()), float(xs.max() - xs.min())
        lean = drop if float(ys.min()) >= lean_from else 0.0
        by = np.array([
            _height_of(leg["y"] if leg and x < leg["x"] else frame["y"], y) - y - lean * (x - left) / wide
            for x, y in zip(xs, ys)
        ])
        light, heavy = c.light.astype(float).copy(), c.heavy.astype(float).copy()
        light[:, 1] += by
        heavy[:, 1] += by
        return replace(c, light=light, heavy=heavy)

    return part_cls([raised(c) for c in glyph.contours])


def under_door(box: Box, frame: dict[str, Any], source: Box, target: Box) -> Box:
    """The box of a part framed by a raised door: its own right and foot, its head under the lower bar."""
    under = target[1] + (frame["under"] - source[1]) * (target[3] - target[1]) / (source[3] - source[1])
    left = box[0]
    if "beside" in frame:
        left = max(left, target[0] + (frame["beside"] - source[0]) * (target[2] - target[0]) / (source[2] - source[0]))
    return (left, box[1], box[2], min(box[3], under))
