"""Right-side 半 and 肖 in Noto Sans CJK JP 2.004 and Serif CJK JP 2.003."""

import numpy as np

from . import compose as C

# Layout glyph and number of left contours. Where the requested orientation
# has no whole glyph, take the right side from a compound with those dots.
_HOSTS = {
    "氵半": (("泮", 3, "伴", 2), ("泮", 3)),
    "亻半": (("伴", 2), ("伴\U000e0101", 2)),
    "氵肖": (("消", 3), ("消\U000e0101", 3)),
    "金肖": (("銷", 8, "消", 3), ("銷", 8)),
    "立肖": (("䇌", 5), ("䇌", 5, "消\U000e0101", 3)),
}


def _sides(composer, key, count, right):
    if key in composer.exclude or key[0] in composer.exclude:
        return None
    glyph = composer._own_glyph(key)
    if not glyph or len(glyph.contours) != count + right:
        return None
    centres = sorted(((c.box[0] + c.box[2]) / 2, i) for i, c in enumerate(glyph.contours))
    if centres[count][0] - centres[count - 1][0] < 60:
        return None
    return glyph.split([i for _, i in centres[:count]])


def _bounds(parts):
    ink = np.concatenate([ring for p in parts for ring in C._rings(p.part.contours, p.contours(), steps=32)])
    return (*ink.min(axis=0), *ink.max(axis=0))


def prepare_pairs(tree, exclude):
    """Record leaf offsets only for unmodified rows and stacks. The two selector pairs
    name the same two orientations in Noto JP."""
    pairs = []
    leaf = 0

    def visit(node):
        nonlocal leaf
        if isinstance(node, str):
            leaf += 1
            return node
        if type(node) is not tuple or node[0] not in C.AXIS:
            return None
        if node[0] == "⿰" and all(isinstance(child, str) for child in node[1:]):
            _, left, form = node
            pair = _HOSTS.get(("金" if left == "釒" else left) + form[:1])
            if pair and len(form) == 2 and 0xE0100 <= ord(form[1]) <= 0xE0103:
                index = ord(form[1]) % 2
                canonical = form[0] + chr(0xE0100 + index)
                if not {left, form, form[0], canonical} & exclude:
                    pairs.append((leaf, (pair[index], 5 if form[0] == "半" else 7)))
                    node = ("⿰", left, canonical)
        children = tuple(visit(child) for child in node[1:])
        return None if None in children else (node[0], *children)

    normalized = visit(tree)
    return (normalized, pairs) if normalized and pairs else (tree, [])


def fit_dot_pair(composer, spec, parts):
    """Keep the composed ink edges and both editable operands at native relative positions."""
    (host, count, *other), right = spec
    sides = _sides(composer, host, count, right)
    if not sides:
        return parts
    source = _sides(composer, *other, right) if other else sides
    if not source:
        return parts
    result = [C.Placed(part, part.box, side.box, origin=f"host {name}", fixed=True)
              for part, side, name in zip((sides[0], source[1]), sides, (host, other[0] if other else host), strict=True)]
    # A different dot angle cannot use the original interlocking margins.
    if other:
        target = result[1].target
        result[1].target = (max(target[0], sides[0].box[2] + 18), *target[1:])
    before, after = _bounds(parts), _bounds(result)
    for p in result:
        p.target = C.mapped(p.target, after, before)
    if other:
        # A side borrowed from another compound needs the font's weight at its new scale.
        p = result[1]
        bounds = _bounds([p])
        p.fixed = False
        composer._balance([p])
        p.fixed = True
        p.weight = tuple(max(-0.4, min(1.0, w)) for w in p.weight)
        p.target = C.mapped(p.target, _bounds([p]), bounds)
    return result
