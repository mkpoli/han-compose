"""The falling stroke at the head of a stack (⿳丿車一, ⿱丿木), as `js/src/falling-top.js` draws it.

A face draws it there short and nearly flat, as in 重 and 禾, where its glyph of 丿 is the long stroke
that stands alone."""

import numpy as np

#: The stroke of `stroke-donor-cuts.json` cut at the head of 采.
FALLING_TOP = "㇒T"
FALLS = frozenset("丿㇒")
#: The falling strokes to the right, which 丿 meets in 氏 and 辰.
SWEEPS = frozenset("乀乁")
#: The stroke's share of the width of what it covers the most of the stack's height it takes, and
#: the shares between which one cut from another character is too steep (Regular's from 瑶).
WIDTH, HEIGHT, TALL = 0.74, 0.17, (0.2, 0.36)
#: How far up the stroke, in its own heights, the part under it starts: an upright runs into it,
#: another narrow head stands in the lee of its tip, and a bar keeps clear of the tip.
UPRIGHT, HEAD, BAR = 0.5, 0.15, -0.12
#: How far up a part, as shares of its height, its foot is read, and the widest its ink may be there
#: for it to be one upright.
FOOT, FOOT_WIDTH = (0.02, 0.07), 0.2


def _holds_chain(node) -> bool:
    return any(map(_holds_chain, node)) if isinstance(node, tuple) else isinstance(node, str) and "#(" in node


def falling_top(node, is_stroke) -> tuple | None:
    """The stack `node` with the stroke at its head named ㇒, as the faces' cuts of it are, or None
    where no falling stroke heads it. Strokes on their own (彡, 乂) keep their description, and so does
    a stack over a stroke chain: 烏 and 島 are recorded in full, their 丿 the short tick on a bird's head."""
    if type(node) is not tuple or node[0] not in ("⿱", "⿳") or node[1] not in FALLS:
        return None
    def bare(child) -> bool:
        if isinstance(child, tuple):
            return child[0] in ("⿱", "⿳") and all(map(bare, child[1:]))
        return is_stroke(child) or isinstance(child, str) and child in SWEEPS

    if all(map(bare, node[2:])):
        return None
    if any(_holds_chain(child) for child in node[2:]):
        return None
    return (node[0], "㇒", *node[2:])


def _span(parts, axis: int, value: float) -> tuple[float, float] | None:
    """The least and greatest coordinate along the other axis of the ink of `parts` at `value` on `axis`."""
    from .compose import _rings

    found = []
    for placed in parts:
        for ring in _rings(placed.part.contours, placed.contours()):
            a, b = np.asarray(ring), np.roll(ring, -1, axis=0)
            hit = (a[:, axis] <= value) != (b[:, axis] <= value)
            a, b = a[hit], b[hit]
            found.extend(a[:, 1 - axis] + (value - a[:, axis]) / (b[:, axis] - a[:, axis]) * (b[:, 1 - axis] - a[:, 1 - axis]))
    return (float(min(found)), float(max(found))) if found and min(found) < max(found) else None


def _upright(parts, box, head: bool) -> tuple[float, bool, bool] | None:
    """Where the one narrow run of ink that ends `parts` at the head or the foot of `box` stands,
    whether it is vertical and whether it is in the middle; None where the ink there is wide."""
    width, height = box[2] - box[0], box[3] - box[1]
    spans = [_span(parts, 1, box[3] - share * height if head else box[1] + share * height) for share in FOOT]
    if any(s is None or s[1] - s[0] >= FOOT_WIDTH * width for s in spans):
        return None
    first, second = ((s[0] + s[1]) / 2 for s in spans)
    return first, abs(first - second) < 0.02 * width, abs(first - (box[0] + box[2]) / 2) < 0.1 * width


def _box(parts):
    return (min(p.target[0] for p in parts), min(p.target[1] for p in parts),
            max(p.target[2] for p in parts), max(p.target[3] for p in parts))


def _move(parts, source, target) -> None:
    """Moves `parts` in place: the layout still holds them for its later adjustments."""
    from .compose import mapped

    for part in parts:
        part.target = mapped(part.target, source, target)


def seat_falling_top(parts: list, node: tuple, stroke, host: str | None, ink: float) -> None:
    """Seats the parts of a stack headed by ㇒ in place. A stroke that came from the standing glyph,
    or that stands nearly as steeply over a narrow head, is redrawn from `stroke`, the face's own cut
    of it from `host`, and the rest takes the room that leaves. Over a closing 一 the part between
    stands on the bar where it ends in one upright, as 車 does in 重."""
    if len(parts) < len(node) - 1:
        return
    fall, rest = parts[0], list(parts[1:])
    whole, under = _box(parts), _box(rest)
    head = _upright(rest, under, True)
    share = (fall.target[3] - fall.target[1]) / (whole[3] - whole[1])
    # Neighbours of three are also drawn as one character (禾 for 丿木), which is no stroke to replace.
    steep = head is not None and len(node) == 3 and len(fall.part.contours) == 1 and TALL[0] < share < TALL[1]
    if stroke is not None and (steep or fall.origin in {f"glyph {char}" for char in FALLS}):
        w, source = WIDTH * (under[2] - under[0]), stroke.box
        h = min(w * (source[3] - source[1]) / (source[2] - source[0]), HEIGHT * (whole[3] - whole[1]))
        middle, foot = (under[0] + under[2]) / 2, whole[3] - h
        fall.part, fall.source, fall.native, fall.origin = stroke, source, ink, f"host {host}"
        fall.target = (middle - w / 2, foot, middle + w / 2, whole[3])
        lap = BAR if head is None else UPRIGHT if head[1] and head[2] else HEAD
        _move(rest, under, (under[0], under[1], under[2], foot + lap * h))
    if node[0] == "⿳" and node[3] == "一" and len(rest) > 1:
        between, bar = rest[:-1], rest[-1:]
        box = _box(between)
        foot = _upright(between, box, False)
        across = _span(bar, 0, foot[0]) if foot and foot[1] else None
        if across and box[1] > (floor := (across[0] + across[1]) / 2):
            _move(between, box, (box[0], floor, box[2], box[3]))
