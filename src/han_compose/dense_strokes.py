"""Closely packed rows and columns of unencoded characters.

A cut of 木 suited to the left of 林 and a full 木 take different amounts of room. In a grid
use the same drawing in every cell, and reserve the gaps on the finished outlines.
"""

from __future__ import annotations

from dataclasses import replace
from unicodedata import name

import numpy as np

from . import compose as C

MIN_LEAVES = 8
# A simple stem's share of its cell, and the share of ink along a line crossing several strokes.
STEM_SHARE, INK_SHARE = 0.15, 0.58
# Column and row gaps in the 1000-unit em, capped in small cells.
GAP, GAP_SHARE = 22.0, 0.036
# The exponent softens differences in outline length. A lone side part such as 月
# stands a little short of the stack on its inner side.
INK_POWER, SIDE_INSET = 0.48, 0.035
FRAME_WEIGHT = -0.35


def _crowding(lines: np.ndarray) -> float:
    """Median ink between the outer strokes on lines crossing at least four strokes and
    within one of the maximum. Measure the light master while its gaps are still open."""
    runs = lines[:, 0] + (lines[:, 1:] & ~lines[:, :-1]).sum(axis=1)
    dense = lines[runs >= max(4, runs.max() - 1)]
    if not len(dense):
        return 0.0
    span = lines.shape[1] - dense.argmax(axis=1) - dense[:, ::-1].argmax(axis=1)
    return float(np.median(dense.sum(axis=1) / span))


def limit_growth(drawn: tuple[list, list]) -> None:
    """Limit the extra weight before matching neighbouring stems. A small 木 needs the
    stem limit even though no line crosses four strokes. 馬 needs room between its bars too."""
    shares = {}
    for axis, parts in enumerate(drawn):
        for p, base, grown in parts:
            if base <= 0 or grown <= 0:
                continue
            if id(p.part) not in shares:
                mask = C._square(p.part, 128)
                shares[id(p.part)] = (_crowding(mask), _crowding(mask.T))
            ink = shares[id(p.part)][axis]
            span = p.target[axis + 2] - p.target[axis]
            ratio = STEM_SHARE * span / base
            if ink:
                ratio = min(ratio, INK_SHARE / ink)
            weight = list(p.weight)
            cap = max(0.0, min(1.0, (ratio - 1) / grown))
            weight[axis] = min(weight[axis], cap)
            p.weight = tuple(weight)


def _bounds(parts: list[C.Placed]) -> C.Box:
    """Visible edges of the curves. A control point can be well beyond a brush tip."""
    points = np.concatenate([ring for p in parts for ring in C._rings(p.part.contours, p.contours(), steps=32)])
    return (*points.min(axis=0), *points.max(axis=0))


def _aligned(node: C.Node) -> bool:
    if isinstance(node, str):
        return len(node) == 1 and name(node, "").startswith("CJK UNIFIED IDEOGRAPH") and not C._is_stroke(node)
    return type(node) is tuple and node[0] in C.AXIS and all(map(_aligned, node[1:]))


def dense_layout(composer: C.Composer, tree: C.Node, ordinary: list[C.Placed]) -> list[C.Placed] | None:
    """An aligned drawing, optionally inside 囗, at the original ink width and height."""
    if type(tree) is not tuple or len(C._leaves(tree)) < MIN_LEAVES:
        return None
    enclosed = tree[:2] == ("⿴", "囗")
    body = tree[2] if enclosed else tree
    if not _aligned(body) or not ordinary or any(p.cut or p.fixed or not p.part.contours for p in ordinary):
        return None
    operators = set(C.key(body))
    if not (operators & {"⿰", "⿲"} and operators & {"⿱", "⿳"}):
        return None
    if C.key(tree) in composer.spelled or C.key(composer._joined(tree)) in composer.by_sequence:
        return None
    glyphs = {}
    lengths = {}
    for char in dict.fromkeys(C._leaves(body)):
        # Resolve the corrected component (e.g. unhooked 夊) through the ordinary
        # drawing path. Multi-part substitutions keep their original layout.
        try:
            pieces = composer._node(char, composer.face)
        except LookupError:
            return None
        if len(pieces) != 1 or pieces[0].fixed or pieces[0].cut:
            return None
        part = pieces[0].part
        if not part.contours or C._area(part.box) <= 0:
            return None
        glyphs[char] = part
        lengths[char] = composer.ink(char, part)

    bounds = _bounds(ordinary)
    region = bounds
    frame = []
    if enclosed:
        outer = replace(ordinary[0])
        # Only the variable face's drawn stems can take a lighter weight here. Keep the
        # fine horizontal strokes of a Mincho frame at their original weight.
        if not composer.font.static:
            x, y = outer.weight
            outer.weight = (min(x, FRAME_WEIGHT), y if composer.font.grow_y else min(y, FRAME_WEIGHT))
            outer.target = C.mapped(outer.target, _bounds([outer]), bounds)
        frame = [outer]
        region = composer._room("⿴", frame, bounds, size=96)
        if region is None:
            return None

    def place(node: C.Node, box: C.Box) -> list[C.Placed]:
        left, bottom, right, top = box
        if isinstance(node, str):
            glyph = glyphs[node]
            target = C.fitted(glyph.box, box, stretch=4)
            return [C.Placed(glyph, glyph.box, target, native=lengths[node], origin=f"glyph {node}")]
        axis = C.AXIS[node[0]]
        children = node[1:]
        # Count all the leaves even when a row has a compact encoded form (糹言糹 as 龻).
        weights = [sum(lengths[ch] for ch in C._leaves(kid)) ** INK_POWER for kid in children]
        span = box[axis + 2] - box[axis]
        gap = min(GAP, GAP_SHARE * span)
        unit = (span - (len(children) - 1) * gap) / sum(weights)
        parts = []
        for kid, weight in zip(children, weights):
            if axis:
                cell = (left, top - unit * weight, right, top)
                top = cell[1] - gap
            else:
                inset = SIDE_INSET * (top - bottom) if node is body and isinstance(kid, str) else 0
                cell = (left, bottom + inset, left + unit * weight, top - inset)
                left = cell[2] + gap
            parts.extend(place(kid, cell))
        return parts

    parts = place(body, region)
    cells = [p.target for p in parts]
    composer._balance(parts, dense=True)
    for p, cell in zip(parts, cells):
        p.target = C.mapped(p.target, _bounds([p]), cell)
    result = frame + parts
    after = _bounds(result)
    for p in result:
        p.target = C.mapped(p.target, after, bounds)
    return result
