"""The foot of a glyph (㇏, ㇟, ㇂) found by following its ink from the tip, for `compose._swept_foot` to
draw out under the part it holds: a stroke of its own, or one stretch of an outline that joins every
stroke of the glyph. `js/src/swept-foot.js` is the same rule for the browser composer."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from ._raster import grown_mask

#: Cells across the glyph's box.
SIZE = 160
#: The share of the width the tip must reach, and of the height its foot is looked for in.
REACH, LOW = 0.85, 0.3
#: The share of the width from the tip over which a hook or a tapered end may change the foot's
#: thickness freely.
TIP = 0.2
#: The share of the foot whose end carries more than the ink followed, and the height it may stand to.
CURL, HIGH = 0.3, 0.5
#: The growth over the last `LOOK` columns that ends the foot at a stem or a crossing.
LOOK, GROW, SLACK = 6, 1.5, 2.5
#: The foot's least length, and the least one without a hook rises toward its head.
LEAST, RISE = 0.12, 0.07
#: The thickness, in feet, at which a stroke that never meets another has turned up into its own stem.
STEEP = 3
#: The length and the rise of a ㇏ that is a stroke of its own, how near its head other ink stands, and
#: how far from its tip it is thickest, where a dot is thickest at its end.
FREE, BESIDE, FAT = (0.3, 0.25), 0.06, 0.3
#: The widest stem a flat foot is followed across, and the height it climbs past it.
STEM, CLIMB = 0.15, 0.12


@dataclass
class Foot:
    """The column the foot starts at, the column its hook starts at, its tip's, and its cells."""

    start: int
    end: int
    tip: int
    cells: np.ndarray


def _round(value: float) -> int:
    """Halves rounded up, as the browser composer rounds them."""
    return int(np.floor(value + 0.5))


def _run(column: np.ndarray, near: tuple[int, int] | None) -> tuple[int, int] | None:
    """The lowest run of a column, or the lowest one touching the run beside it."""
    edges = np.flatnonzero(np.diff(np.concatenate(([0], column.astype(np.int8), [0]))))
    for top, after in reversed(edges.reshape(-1, 2).tolist()):
        if near is None or (top <= near[1] + 1 and after - 1 >= near[0] - 1):
            return top, after - 1
    return None


def foot_of(mask: np.ndarray) -> Foot | None:
    """The foot of a `SIZE` square mask (row 0 at the top) from its tip to the stem or the crossing it
    leaves."""
    n = SIZE
    mask = mask.astype(bool)
    for tip in range(n - 1, int(np.ceil(REACH * n)) - 1, -1):
        found = _run(mask[:, tip], None)
        if found and found[1] >= (1 - LOW) * n:
            break
    else:
        return None
    runs: list[tuple[int, int]] = []
    joined = False

    def height(run: tuple[int, int]) -> int:
        return run[1] - run[0] + 1

    for c in range(tip, -1, -1):
        run = _run(mask[:, c], runs[-1] if runs else None)
        if run is None:
            break
        # A stem can stand within the tip's columns, where it is far taller than any hook (机).
        if runs and height(run) > HIGH * n:
            joined = True
            break
        if tip - c >= TIP * n and height(run) > GROW * min(map(height, runs[-LOOK:])) + SLACK:
            joined = True
            break
        runs.append(run)
    # The growth is noticed a few columns after it begins.
    length = len(runs) - 2
    if not joined or length > 0.9 * n:
        skip, thin, up = _round(0.1 * n), np.inf, None
        for i, run in enumerate(runs):
            if i >= skip:
                thin = min(thin, height(run))
            if i >= TIP * n and height(run) > STEEP * thin + SLACK:
                up = i
                break
        if up is not None:
            joined, length = True, up
        elif not joined and len(runs) >= FREE[0] * n and runs[0][1] - runs[-1][1] >= FREE[1] * n \
                and int(np.argmax([height(r) for r in runs])) >= FAT * len(runs):
            # A ㇏ drawn as a stroke of its own (长) begins beside the strokes it leaves.
            gap, start, (top, bottom) = _round(BESIDE * n), tip - len(runs) + 1, runs[-1]
            left = max(0, start - gap)
            joined = bool(mask[max(0, top - gap):bottom + gap + 1, left:start].any()
                          # Past the head only the ink clear above the stroke is another's.
                          or any(mask[max(0, top - gap):min(top, runs[tip - c][0]), c].any()
                                 for c in range(start, start + gap)))
            length = len(runs)
    # One that leaves no other stroke is a dot (心) or stands apart.
    if not joined or not LEAST * n <= length <= 0.9 * n:
        return None
    body = runs[:length]
    floor = min(map(height, body[_round(0.1 * n):]))
    hook = 0
    if any(height(r) > 2.2 * floor + SLACK and r[0] < body[-1][0] for r in body[:_round(TIP * n)]):
        hook = 1 + max((i for i, r in enumerate(body) if i < length / 2 and height(r) > GROW * floor + SLACK), default=-1)
    heel = sum(body[_round(0.1 * n)]) / 2
    if not hook and heel - sum(body[-1]) / 2 < RISE * n:
        # A ㇏ can run flat right of the stem standing on it and climb only beyond (足 in a woodblock
        # face); a bar (土) lies flat on both sides.
        near, beyond, stem = body[-1], None, 0
        for c in range(tip - length, -1, -1):
            run = _run(mask[:, c], near)
            if run is None:
                break
            if height(run) > GROW * floor + SLACK:
                stem += 1
                if beyond or stem > STEM * n:
                    break
            elif stem:
                beyond = run
            near = run
        if beyond is None or heel - sum(beyond) / 2 < CLIMB * n:
            return None
    # The foot is the ink followed, and whatever stands on its end: a hook may lean back over it. A dot
    # resting on a ㇏ nearer its head (火) is no part of it.
    start = tip - length + 1
    zone = length if hook else _round(length * CURL)
    cells = np.zeros((n, n), dtype=bool)
    queue = []
    for i, (top, bottom) in enumerate(body):
        cells[top:bottom + 1, tip - i] = True
        if i <= zone:
            queue.extend((r, tip - i) for r in range(top, bottom + 1))
    # A hairline can fall between the mask's cells: the ink is followed a cell thicker.
    ink = grown_mask(mask, 1)
    while queue:
        r, c = queue.pop()
        for y, x in ((r, c - 1), (r, c + 1), (r - 1, c), (r + 1, c)):
            if not (0 <= y < n and start <= x < n) or not ink[y, x] or cells[y, x]:
                continue
            # Ink standing so high is another stroke joined to the hook (秘).
            if hook and y < (1 - HIGH) * n:
                return None
            cells[y, x] = True
            queue.append((y, x))
    return Foot(start, tip + 1 - hook, tip, cells)


def passed(points: np.ndarray, ops: list[tuple[str, int, bool]]) -> np.ndarray:
    """The points an outline passes through, without the control points that bend it; all of them where
    it states none."""
    drawn = [i == count and not implied for _, count, implied in ops for i in range(1, count + 1)]
    return points[np.array(drawn)] if any(drawn) else points


def holds(outer: np.ndarray, inner: np.ndarray) -> bool:
    """Whether an outline runs round every point of another (even-odd, over its control polygon). A
    stroke that overlaps it has points outside."""
    a, b = outer, np.roll(outer, 1, axis=0)
    level = a[:, 1] != b[:, 1]
    a, b = a[level], b[level]
    x, y = inner[:, :1], inner[:, 1:]
    crosses = (a[:, 1] > y) != (b[:, 1] > y)
    left = x < a[:, 0] + (b[:, 0] - a[:, 0]) * (y - a[:, 1]) / (b[:, 1] - a[:, 1])
    return bool((np.count_nonzero(crosses & left, axis=1) % 2 == 1).all())
