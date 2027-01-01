"""Right-side 半 and 肖 in Noto Sans CJK JP 2.004 and Serif CJK JP 2.003."""

import numpy as np

from . import compose as C

# Layout glyph and number of left contours. Where the requested orientation
# has no whole glyph, the second source supplies that side or its dots.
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


def _side_dots(part, outward):
    """Find the flanking strokes and reject a selector aliased to the opposite drawing."""
    l, bottom, r, top = part.box
    h = top - bottom
    dots = []
    for i, contour in enumerate(part.contours):
        x0, y0, x1, y1 = contour.box
        if y0 > bottom + h / 2 and y1 - y0 < h / 3 and x1 - x0 < (r - l) / 2:
            dots.append(i)
    if len(dots) != 2:
        return None
    dots.sort(key=lambda i: part.contours[i].box[0])
    for pos, i in enumerate(dots):
        c = part.contours[i]
        centre = (np.array(c.box[:2]) + c.box[2:]) / 2
        x, y = (c.light - centre).T
        tilt = x @ y
        if (tilt if outward == (pos == 0) else -tilt) <= 0:
            return None
    return dots


def _narrow_xiao(composer, sides, donor):
    """Preserve the stem and 月 from 䇌, replacing only the short flanking strokes."""
    left, base = sides

    slots, source = _side_dots(base, False), _side_dots(donor, True)
    if not slots or not source:
        return None
    contours = list(base.contours)
    # The outward tips share one baseline above the top corners of 月.
    floor = max(contours[i].box[1] for i in slots)
    top = max(contours[i].box[3] for i in slots)
    for i, j in zip(slots, source, strict=True):
        x0, _, x1, _ = contours[i].box
        shift = max(0, left.box[2] + 18 - x0)
        target = x0 + shift, floor, x1 + shift, top
        dot = donor.contours[j]
        placed = C.Placed(C.Part([dot]), dot.box, target)
        composer._balance([placed])
        light = dot.light + (dot.heavy - dot.light) * np.clip(placed.weight, -0.4, 1)
        contours[i] = composer._map_contour_to_box(C.Contour(dot.ops, light, dot.heavy), target)
    return C.Part(contours)


def _bounds(parts):
    ink = np.concatenate([ring for p in parts for ring in C._rings(p.part.contours, p.contours(), steps=32)])
    return (*ink.min(axis=0), *ink.max(axis=0))


def prepare_pairs(tree, composer):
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
                if not {left, form, form[0], canonical} & composer.exclude:
                    prepared = _native_pair(composer, pair[index], 5 if form[0] == "半" else 7, bool(index))
                    if prepared is not None:
                        pairs.append((leaf, prepared))
                        # Only alias selectors missing from Noto. A custom font can
                        # draw E0102/E0103 itself, even when the row resolves as one part.
                        if form != canonical and not composer.font.own(form):
                            node = ("⿰", left, canonical)
        children = tuple(visit(child) for child in node[1:])
        return None if None in children else (node[0], *children)

    normalized = visit(tree)
    return (normalized, pairs) if normalized and pairs else (tree, [])


def _native_pair(composer, spec, right, outward):
    """Validate the actual outlines before normalizing the requested selector."""
    host, count, *other = spec
    sides = _sides(composer, host, count, right)
    if not sides:
        return None
    source = _sides(composer, *other, right) if other else sides
    if not source:
        return None
    narrow = host == "䇌" and bool(other)
    donor = _narrow_xiao(composer, sides, source[1]) if narrow else source[1]
    if donor is None or (not narrow and not _side_dots(donor, outward)):
        return None
    borrowed = bool(other) and not narrow
    left, slot = sides
    # Shifting a tip clear of 立 must not stretch 月 back across the vacated space.
    result = [
        C.Placed(left, left.box, left.box, origin=f"host {host}", fixed=True),
        C.Placed(donor, donor.box if borrowed else slot.box, slot.box,
                 origin=f"host {other[0] if borrowed else host}", fixed=True),
    ]
    if borrowed:
        target = result[1].target
        result[1].target = (max(target[0], sides[0].box[2] + 18), *target[1:])
    return result, borrowed


def fit_dot_pair(composer, spec, parts):
    """Keep the composed ink edges and both editable operands at native relative positions."""
    result, borrowed = spec
    before, after = _bounds(parts), _bounds(result)
    for p in result:
        p.target = C.mapped(p.target, after, before)
    if borrowed:
        # A side borrowed from another compound needs the font's weight at its new scale.
        p = result[1]
        bounds = _bounds([p])
        p.fixed = False
        composer._balance([p])
        p.fixed = True
        p.weight = tuple(max(-0.4, min(1.0, w)) for w in p.weight)
        p.target = C.mapped(p.target, _bounds([p]), bounds)
    return result
