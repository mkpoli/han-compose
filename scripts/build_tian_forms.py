"""Build the two first-stroke lengths of 天 from the six pinned composer fonts."""

import argparse
import hashlib
import json
from pathlib import Path

from build_grass_comparison import Face, bounds
from build_ucv_dot_forms import composer, encode
from fontTools.ttLib import TTFont

from han_compose.compose import STYLES

# Editorial displacements in font units. Move each terminal as a unit, easing the
# displacement to zero at the central join on faces with a continuous contour.
# (native form, bottom of first stroke, left terminal, right terminal, outward shift)
STROKES = {
    "sans": ("longer", 680, 100, 900, -75),
    "serif": ("longer", 700, 100, 800, -85),
    "pen-writing": ("longer", 630, 230, 720, -70),
    "woodblock": ("shorter", 750, 200, 750, 75),
    "fangsong": ("shorter", 615, 275, 710, 95),
    "regular": ("shorter", 520, 310, 600, 140),
}


def forms(face, style):
    native, bottom, left, right, shift = STROKES[style]
    contours = face.contours("天", lang="")
    frame = bounds(contours)
    original = encode(composer(contours, face, style))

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
    for style in STROKES:
        source = STYLES[style].font
        path = args.font_dir / source.file
        if hashlib.sha256(path.read_bytes()).hexdigest() != source.sha256:
            raise ValueError(f"Unexpected font for {style}")
        with TTFont(path) as font:
            result[style] = forms(Face(font), style)
    args.output.write_text(json.dumps(result, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main()
