"""Build the two first-stroke lengths of 天 from the six pinned composer fonts."""

import argparse
import hashlib
import json
from pathlib import Path

from build_grass_comparison import Face, bounds, fit
from build_ucv_dot_forms import composer, encode
from fontTools.ttLib import TTFont

from han_compose.compose import STYLES

# Editorial displacements in font units. Move each terminal as a unit, easing the
# displacement to zero at the central join on faces with a continuous contour.
# (native form, bottom of first stroke, left terminal, right terminal, outward shift)
STROKES = {
    "pen-writing": ("longer", 630, 230, 720, -70),
    "woodblock": ("shorter", 750, 200, 750, 75),
    "fangsong": ("shorter", 615, 275, 710, 95),
}


def noto_top(face, contours):
    """Use the hani/ZHS localized horizontal, preserving the terminal shapes and crown."""
    def top(cs):
        return max(cs, key=lambda c: bounds([c])[1])

    old = top(contours)
    new = top(face.contours("天", lang="ZHS "))
    left, bottom, right, crown = bounds([new])
    dy = bounds([old])[3] - crown
    if right - left >= bounds([old])[2] - bounds([old])[0]:
        raise ValueError("Missing short Chinese horizontal")
    contours[contours.index(old)], = fit([new], (left, bottom + dy, right, crown + dy))


def regular_top(face, contours):
    """Seat the long horizontal of TW-Kai 不 on the stem of 天 at its native weight."""
    tian = contours[0]
    bu, = face.contours("不", lang="")
    # Both strokes share a contour with their stem. Keep the two joins of 天
    # (407, 530) and (463, 538), centring the bar between the ends of stroke 2
    # (147 and 788) and aligning its crown with the original top of 天.
    tian.value[22:45] = [
        (op, tuple((x - 72, y - 1) for x, y in points))
        for op, points in bu.value[1:30]
    ]


def move_terminals(contours, bottom, left, right, shift):
    def move(x, y):
        if y < bottom:
            return x, y
        if x < 400:
            return x - shift * min(1, (400 - x) / (400 - left)), y
        if x > 550:
            return x + shift * min(1, (x - 550) / (right - 550)), y
        return x, y

    for contour in contours:
        contour.value = [(op, tuple(move(x, y) for x, y in points)) for op, points in contour.value]


def dot(contour, frame, slant):
    """Reach toward the neighbour by shearing the dot, keeping the tip light."""
    left, bottom, right, top = frame
    dot, = fit([contour], (left, bottom, right - slant, top))
    dot.value = [
        (op, tuple((x + slant * (top - y) / (top - bottom), y) for x, y in points))
        for op, points in dot.value
    ]
    return dot


def yielding_left(face, style, tian):
    """Use the shortened right stroke of 夫 in 規, in the coordinate space of 天."""
    gui = face.contours("規", lang="")
    # Noto exports the stroke as a separate contour in both glyphs.
    if style == "sans":
        tian[0] = dot(gui[3], (420, 29, 886, 325), 52)
    elif style == "serif":
        tian[2] = dot(gui[0], (443, 38, 886, 322), 65)
    else:
        # The brush faces join the outgoing stroke to 撇. Keep its outside edge,
        # splicing at the two sides of the fork below the second horizontal.
        path = tian[0].value
        if style == "woodblock":
            # 規 starts at the lower side of the fork and returns to the stem.
            path[1:7] = [
                ("qCurveTo", ((238, -59), (377, 95), (450, 238))),
                *branch(gui[3], 1, 6, (242, 234), (450, 238), 2.29, 1.12),
                ("lineTo", ((484, 379),)),
            ]
        elif style == "regular":
            # TW-Kai has a separate dot in 規. Continue the edge to the stem.
            path[67:92] = [("lineTo", ((476, 290),))]
            tian.append(dot(gui[4], (423, 28, 888, 249), 182))
        elif style == "fangsong":
            path[64:75] = [
                ("lineTo", ((483, 299),)),
                *branch(gui[1], 50, 61, (291, 222), (483, 299), 2.74, 1.61),
            ]
        elif style == "pen-writing":
            path[0] = ("moveTo", ((502, 385),))
            path[40:46] = [
                ("qCurveTo", (*path[40][1][:-2], (471, 266))),
                *branch(gui[0], 42, 46, (271, 235), (471, 266), 2.35, 1.24),
                ("lineTo", ((502, 385),)),
            ]


def branch(contour, start, stop, source, target, sx, sy):
    """Fit a connected stroke at its on-curve entry point, retaining the native tip."""
    def place(x, y):
        return target[0] + (x - source[0]) * sx, target[1] + (y - source[1]) * sy

    return [(op, tuple(place(*p) for p in points)) for op, points in contour.value[start:stop]]


def forms(face, style, *, paired=False):
    contours = face.contours("天", lang="")
    frame = bounds(contours)
    if paired:
        yielding_left(face, style, contours)

    def checked():
        # The shortened form may lose ink at the right and bottom. Both lengths
        # must still fit the original placement and keep the left edge and crown.
        x, y, right, top = bounds(contours)
        if paired:
            if x != frame[0] or y < frame[1] or right > frame[2] or top != frame[3]:
                raise ValueError(f"Invalid left 天 bounds for {style}")
        elif (x, y, right, top) != frame:
            raise ValueError(f"Changed ink bounds for {style}")
        return encode(composer(contours, face, style))

    original = checked()
    if style in {"sans", "serif"}:
        native = "longer"
        noto_top(face, contours)
    elif style == "regular":
        native = "shorter"
        regular_top(face, contours)
    else:
        native, *adjustment = STROKES[style]
        move_terminals(contours, *adjustment)
    other = "shorter" if native == "longer" else "longer"
    return {native: original, other: checked()}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("font_dir", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    result = {}
    for style in ("sans", "serif", *STROKES, "regular"):
        source = STYLES[style].font
        path = args.font_dir / source.file
        if hashlib.sha256(path.read_bytes()).hexdigest() != source.sha256:
            raise ValueError(f"Unexpected font for {style}")
        with TTFont(path) as font:
            face = Face(font)
            result[style] = forms(face, style)
            result[style]["beforeTian"] = forms(face, style, paired=True)
    args.output.write_text(json.dumps(result, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main()
