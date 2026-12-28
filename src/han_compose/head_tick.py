"""The falling stroke over a frame (𠂨, ⿱丿冊, ⿱丿冂), as `js/src/head-tick.js` draws it.

A face draws it there as a short slanted tick whose foot lands on the frame's top bar, as in 舟 and 向,
where its glyph of 丿 is the long stroke that stands alone."""

import math

import numpy as np

from .falling_top import FALLS

#: The stroke of `stroke-donor-cuts.json` cut at the head of 舟, and the character it is cut from.
TICK, TICK_HOST = "㇒F", "舟"
#: Where the middle of the tick stands across the frame, how far along the tick its foot is, and how far
#: the foot sinks into the bar, as a share of the bar.
ACROSS, FOOT, SINK = 0.42, 0.15, 0.5


def ticked_frame(node, is_frame):
    """The frame under a falling stroke that heads `node`, or None where it heads anything else."""
    if type(node) is not tuple or node[0] != "⿱" or len(node) != 3 or node[1] not in FALLS:
        return None
    return node[2] if is_frame(node[2]) else None


def ink_across(parts, axis: int, value: float) -> tuple[float, float] | None:
    """The least and greatest coordinate along the other axis of the ink of `parts` at `value` on `axis`,
    or None where there is none."""
    from .compose import _rings

    found = []
    for part in parts:
        for ring in _rings(part.part.contours, part.contours()):
            a, b = np.asarray(ring), np.roll(ring, -1, axis=0)
            hit = (a[:, axis] <= value) != (b[:, axis] <= value)
            a, b = a[hit], b[hit]
            found.extend(a[:, 1 - axis] + (value - a[:, axis]) / (b[:, axis] - a[:, axis]) * (b[:, 1 - axis] - a[:, 1 - axis]))
    return (float(min(found)), float(max(found))) if found and min(found) < max(found) else None


def seat_tick(region, legs, draw, tick, host, ink: float, bar: float):
    """The tick and the frame under it, in `region`. `legs` are the outer edges of the frame's two legs,
    `draw` draws the frame in a box, `tick` is the cut, `host` the box of the whole character it was cut
    from, `ink` that character's ink and `bar` how thick its bars are."""
    from .compose import Placed, mapped

    x0, y0, x1, y1 = region
    sy = (y1 - y0) / (host[3] - host[1])
    sx = min(sy, math.sqrt(sy * (x1 - x0) / (host[2] - host[0])))
    a, b, c, d = tick.box
    w, h = (c - a) * sx, (d - b) * sy
    left = legs[0] + ACROSS * (legs[1] - legs[0]) - w / 2
    box = (x0, y0, x1, y1 - h)
    frame = draw(box)
    # The tick meets the bar at its foot, on the left; a brush-drawn bar rises to the right of it.
    under = ink_across(frame, 0, left + w * FOOT)
    if under is None:
        return None
    foot = under[1] - SINK * bar * sy
    # Ink that starts in the lower half of the box is no top bar.
    if foot - y0 < (box[3] - y0) / 2:
        return None
    grown = (x0, y0, x1, y0 + (box[3] - y0) ** 2 / (foot - y0))
    for part in frame:
        part.target = mapped(part.target, box, grown)
    return [Placed(tick, tick.box, (left, y1 - h, left + w, y1), native=ink, origin=f"cut {TICK_HOST}", balance_box=host), *frame]
