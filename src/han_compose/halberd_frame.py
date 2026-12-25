"""The frame 戊 makes round another part (⿵戊口), the counterpart of `js/src/halberd-frame.js`.

Standing alone, 戊 runs its long stroke and the sweep across it through the space such a part needs;
round one, each face draws both nearer the edge. The frame is cut from a native character that holds a
full part, and that part's box is the seat it gives."""

from __future__ import annotations

from typing import NamedTuple

import numpy as np


class HalberdFrame(NamedTuple):
    """A face's donor: the character, the digest of its outline, the contours of its frame, and the
    seat as shares of the frame's box, y up."""

    char: str
    digest: str
    contours: tuple[int, ...]
    seat: tuple[float, float, float, float]


HALBERD_FRAMES = {
    "sans": HalberdFrame("𢧿", "83a76bbc09205476bb24194d6d95fe63e8a1a5e55ad929b1e8f1fb43f37372fd",
                 (6, 7), (0.215, 0.041, 0.632, 0.731)),
    "serif": HalberdFrame("𢧿", "6a4ef4a43cfbc1063a18f7339b5397ef55a844485eebbec1fd71b3fcca8f10b0",
                 (0, 1), (0.175, 0.015, 0.610, 0.750)),
    "woodblock": HalberdFrame("戚", "ea498f535000721b5f8c70df5d6be8e32ce5583b5596f0ad276fcfa240045808",
                 (3, 4), (0.140, 0.043, 0.625, 0.720)),
    # 咸 holds the smallest part of these; 威, whose parts are joined, fills this much of the same frame.
    "fangsong": HalberdFrame("咸", "d0c9485248ad30b0bccdabdae446d81b61952b606cce869fbc90abecf2249eeb",
                 (0, 4), (0.200, 0.060, 0.610, 0.660)),
    "regular": HalberdFrame("𢧯", "364dfed349964e9efee26acbd769945f56728d6d21df8f9da78d183660db169d",
                 (0, 1), (0.175, 0.019, 0.599, 0.691)),
    "pen-writing": HalberdFrame("戚", "21f20e0539d41deaa962d07bdf827052a6d4bfc92af386669d74fa2f209fc33c",
                 (0, 1), (0.190, 0.049, 0.625, 0.688)),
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


def opened_across(edge: float, share: np.ndarray) -> np.ndarray:
    """Where shares of the frame's width go when its opening is widened, as print draws it round a
    dense part: the long stroke leans less, and the head and the sweep right of it close up. The left
    sweep keeps its place. `edge` is the right edge of the seat."""
    still = 0.18
    t = np.clip(np.where(share < edge, (share - still) / (edge - still), (1 - share) / (1 - edge)), 0, 1)
    return share + OPENED * t * t * (3 - 2 * t)
