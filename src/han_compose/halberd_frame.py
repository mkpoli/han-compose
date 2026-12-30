"""The frame 戊 makes round another part (⿵戊口), the counterpart of `js/src/halberd-frame.js`.

Standing alone, 戊 runs its long stroke and the sweep across it through the space such a part needs;
round one, each face draws both nearer the edge. The frame is cut from a native character that holds a
full part, and that part's box is the seat it gives."""

from __future__ import annotations

from collections.abc import Callable
from typing import NamedTuple

import numpy as np

Box = tuple[float, float, float, float]


class HalberdFrame(NamedTuple):
    """A face's donor: the character, the digest of its outline, the contours of its frame, and as
    shares of the frame's box, y up, the seat and the underside of the bar over its middle."""

    char: str
    digest: str
    contours: tuple[int, ...]
    seat: tuple[float, float, float, float]
    bar: float


HALBERD_FRAMES = {
    "sans": HalberdFrame("𢧿", "83a76bbc09205476bb24194d6d95fe63e8a1a5e55ad929b1e8f1fb43f37372fd",
                 (6, 7), (0.215, 0.041, 0.632, 0.731), 0.777),
    "serif": HalberdFrame("𢧿", "6a4ef4a43cfbc1063a18f7339b5397ef55a844485eebbec1fd71b3fcca8f10b0",
                 (0, 1), (0.175, 0.015, 0.610, 0.750), 0.786),
    "woodblock": HalberdFrame("戚", "ea498f535000721b5f8c70df5d6be8e32ce5583b5596f0ad276fcfa240045808",
                 (3, 4), (0.140, 0.043, 0.625, 0.720), 0.773),
    # 咸 holds the smallest part of these; 威, whose parts are joined, fills this much of the same frame.
    "fangsong": HalberdFrame("咸", "d0c9485248ad30b0bccdabdae446d81b61952b606cce869fbc90abecf2249eeb",
                 (0, 4), (0.200, 0.060, 0.610, 0.660), 0.680),
    "regular": HalberdFrame("𢧯", "364dfed349964e9efee26acbd769945f56728d6d21df8f9da78d183660db169d",
                 (0, 1), (0.175, 0.019, 0.599, 0.691), 0.705),
    "pen-writing": HalberdFrame("戚", "21f20e0539d41deaa962d07bdf827052a6d4bfc92af386669d74fa2f209fc33c",
                 (0, 1), (0.190, 0.049, 0.625, 0.688), 0.714),
}
#: The parts 戊 holds as strokes of its own: 戌, 戍 and 成 seat them where no other part goes.
OWN_STROKES = frozenset("一㇐丶㇔𠃌㇆")
DENSE = 5  # From this many parts on, what 戊 holds is dense.
OPENED = 0.10  # How far the edge of the seat moves out for a dense part, as a share of the frame's width.


def _parts(node: object) -> int:
    return sum(map(_parts, node[1:])) if isinstance(node, tuple) else 1


def is_dense(node: object) -> bool:
    """Whether `node` is so full that 戊 opens wider round it."""
    return _parts(node) >= DENSE


#: How much taller than natural a part may stand, and a box, whose upright sides show it soonest; the air
#: between two stacked parts as a share of their width; and the least air over and under the part, as a
#: share of the height from the foot of the frame to its bar. 𢦽 and 威 leave about this much.
TALLER, BOX_TALLER, STACK_AIR, AIR = 1.4, 1.15, 0.12, 0.09
#: The tallest shape a box takes in any face, and how far a box alone draws in on each side
#: once it is fitted: its upright side runs along the sweep of 戊, where the least clearance reads as a touch.
BOX_TALLEST, BOX_INSET = 1.25, 0.05
BOXES = frozenset("口囗日曰田目回")

#: The widths a lone part is tried at, and how much taller it must come out at a narrower one.
NARROWER, GAINED = (1.0, 0.9, 0.8), 1.05


def _tallness(node: object, box_of: Callable[[str], Box | None]) -> float:
    """The most height `node` takes, as a share of its width."""
    if not isinstance(node, tuple):
        if node in OWN_STROKES and node != "一":
            return 0.3
        box = box_of(node)
        natural = (box[3] - box[1]) / (box[2] - box[0]) if box is not None else 1.0
        return min(BOX_TALLER * natural, BOX_TALLEST) if node in BOXES else TALLER * natural
    kids = [_tallness(kid, box_of) for kid in node[1:]]
    if node[0] in "⿱⿳":
        return sum(kids) + STACK_AIR * (len(kids) - 1)
    # Parts side by side are drawn narrower, so that 如 is about as tall as it is wide.
    return TALLER


def room_for(node: object, room: Box, opening: tuple[float, float], box_of: Callable[[str], Box | None]) -> Box:
    """The room `node` takes: a dense part the whole seat, a simple one no more height than its own
    shape asks for, halfway up the `opening` between the foot of the frame and its bar."""
    if is_dense(node):
        return room
    foot, bar = opening
    height = min(_tallness(node, box_of) * (room[2] - room[0]), (1 - 2 * AIR) * (bar - foot))
    return room[0], (foot + bar - height) / 2, room[2], (foot + bar + height) / 2


def is_flat(own: Box, room: Box) -> bool:
    """Whether a part of this shape cannot be stretched to the height of the seat."""
    return TALLER * (own[3] - own[1]) / (own[2] - own[0]) < (room[3] - room[1]) / (room[2] - room[0])


def inset_box(node: object, box: Box) -> Box:
    """A box alone, drawn in evenly from where it was fitted."""
    if not isinstance(node, str) or node not in BOXES:
        return box
    x, y = BOX_INSET * (box[2] - box[0]), BOX_INSET * (box[3] - box[1])
    return box[0] + x, box[1] + y, box[2] - x, box[3] - y


def aired_box(node: object, room: Box, upper: Box, lower: Box) -> Box:
    """The box under another part, with its top lowered where the two nearly meet."""
    if not isinstance(node, tuple) or node[0] != "⿱" or not isinstance(node[2], str) or node[2] not in BOXES:
        return lower
    return lower[0], lower[1], lower[2], min(lower[3], upper[1] - STACK_AIR * (room[2] - room[0]))


def opened_across(edge: float, share: np.ndarray) -> np.ndarray:
    """Where shares of the frame's width go when its opening is widened, as print draws it round a
    dense part: the long stroke leans less, and the head and the sweep right of it close up. The left
    sweep keeps its place. `edge` is the right edge of the seat."""
    still = 0.18
    t = np.clip(np.where(share < edge, (share - still) / (edge - still), (1 - share) / (1 - edge)), 0, 1)
    return share + OPENED * t * t * (3 - 2 * t)
