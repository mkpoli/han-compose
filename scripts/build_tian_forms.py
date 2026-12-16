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
    tian, = contours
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


def forms(face, style):
    contours = face.contours("天", lang="")
    frame = bounds(contours)
    original = encode(composer(contours, face, style))
    if style in {"sans", "serif"}:
        native = "longer"
        noto_top(face, contours)
    elif style == "regular":
        native = "shorter"
        regular_top(face, contours)
    else:
        native, *adjustment = STROKES[style]
        move_terminals(contours, *adjustment)
    if bounds(contours) != frame:
        raise ValueError(f"Changed ink bounds for {style}")
    other = "shorter" if native == "longer" else "longer"
    return {native: original, other: encode(composer(contours, face, style))}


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
            result[style] = forms(Face(font), style)
    args.output.write_text(json.dumps(result, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main()
