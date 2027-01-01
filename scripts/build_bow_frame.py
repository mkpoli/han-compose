"""Cut the six layers of ⿴⿻弓𠃊⿴囗⿻⿰丿丿丶 from the primary fonts (skia-pathops 0.9.2).

Reference: HanziKanji, 2025-09-28, CC0.
https://commons.wikimedia.org/wiki/File:⿴⿻弓𠃊⿴囗⿻⿰丿丿丶.png
"""

import json
from pathlib import Path

import numpy as np
import pathops
from fontTools.pens.recordingPen import RecordingPen

from han_compose import compose as C
from han_compose.web_export import part_record

ROOT = Path(__file__).resolve().parents[1]
# Ink bounds in the em, contour of the left fall in 父, widening of the fall and dot.
FACES = {
    "sans": ((38, 40, 959, 957), 2, 19, 0),
    "serif": ((38, 43, 956, 954), 1, 10, 6),
    "woodblock": ((49, 2, 941, 995), 0, 10, 0),
    "fangsong": ((53, 80, 942, 986), 1, 8, 0),
    "regular": ((89, 80, 908, 932), 1, 0, 0),
    "pen-writing": ((65, 81, 942, 964), 0, 7, 1),
}


def join(*paths):
    result = paths[0]
    for path in paths[1:]:
        result = pathops.op(result, path, pathops.PathOp.UNION)
    return result


def clip(path, l, t, r, b):
    box = pathops.Path()
    box.moveTo(l, t)
    box.lineTo(r, t)
    box.lineTo(r, b)
    box.lineTo(l, b)
    box.close()
    return pathops.op(path, box, pathops.PathOp.INTERSECTION)


def fit(path, l, t, r, b):
    x, y, u, v = path.bounds
    sx, sy = (r - l) / (u - x), (b - t) / (v - y)
    return path.transform(sx, 0, 0, sy, l - x * sx, t - y * sy)


def pressure(path, width):
    if not width:
        return path
    edge = pathops.Path(path)
    edge.stroke(width, pathops.LineCap.ROUND_CAP, pathops.LineJoin.ROUND_JOIN, 2)
    edge.convertConicsToQuads(0.2)
    return join(path, edge)


def drawing(font, ch, index=None):
    if not font._name(ch):
        raise ValueError(f"Missing native {ch}")
    contours = font.glyph(ch).contours
    path = pathops.Path()
    pen = path.getPen()
    for c in contours if index is None else [contours[index]]:
        for op, pts in C._segments(c.ops, c.light):
            {"M": pen.moveTo, "L": pen.lineTo, "Q": pen.qCurveTo, "C": pen.curveTo}[op](*pts)
        pen.closePath()
    path.simplify()
    return fit(path, 0, 1000, 1000, 0)


def stretch(path, xs=None, ys=None, shoulder=False):
    pen = RecordingPen()
    path.draw(pen)
    out = pathops.Path()
    writer = out.getPen()

    def axis(v, marks):
        return float(np.interp(v, *zip(*marks))) if marks else v

    def shift(x, y):
        if shoulder:
            # Ease the long turn in TW-Kai towards the top of its short upright.
            pull = axis(y, [(96, 0), (174, 0.92), (504, 0.95), (809, 0.87), (891, 0)])
            x += pull * (axis(x, [(0, 0), (800, 800), (880, 859), (951, 974), (982, 974), (1000, 1000)]) - x)
        return (axis(x, xs), axis(y, ys))

    for op, pts in pen.value:
        getattr(writer, op)(*(shift(x, y) for x, y in pts))
    return out


def layers(font):
    style = font.style.name
    bounds, index, fall_weight, dot_weight = FACES[style]
    frame = drawing(font, "囗")
    # Work in screen coordinates relative to the outer ink bounds. Reuse both
    # shoulders and the projecting feet. Shorten only the long walls of 囗.
    # The middle turn starts on the left shoulder of a second, much shorter 囗.
    # Keep its terminals and set the three horizontals independently.
    stem, top_end, bend, ceiling, bottom, side, inner_y, inner_b, low = {
        "sans": (99, 230, 342, 376, 835, 0, 462, 755, 735),
        "serif": (81, 230, 357, 371, 858, 0, 483, 788, 773),
        "woodblock": (75, 233, 356, 371, 857, 0, 485, 788, 776),
        "fangsong": (135, 226, 380, 393, 833, 0, 476, 770, 742),
        "regular": (109, 210, 375, 393, 826, 8, 477, 771, 740),
        "pen-writing": (96, 239, 360, 390, 829, 4, 487, 775, 745),
    }[style]
    # The bottom bar sits just above the ends of the long uprights.
    baseline = [(790, 824), (930, 947), (1000, 1000)]
    edge = stretch(frame, ys=[(0, 0), (145, 110), *baseline])
    foot = join(clip(edge, -1, -1, 200, 1001), clip(edge, -1, 775, 920, 1001))
    top = stretch(frame, ys=[(0, 0), (145, 110), (810, 120), (950, top_end - 6), (1000, top_end)])
    if style == "sans":
        top = stretch(frame, ys=[(0, 0), (145, 110), (848, 162), (935, 219), (1000, 236)])
    if style == "regular":
        # The native foot turns in. Let the short upright carry the outer shoulder.
        top = stretch(
            frame, ys=[(0, 0), (145, 110), (740, 151), (820, 152), (930, 217), (1000, 240)], shoulder=True
        )
    upper = join(clip(top, 145, -1, 1001, 114), clip(top, 366, 96, 1001, 300))
    lower = stretch(frame, ys=[(0, 274 - side), (170, 406 - side), *baseline])
    corner = join(
        clip(lower, 374 if style == "fangsong" else 365, 220, 1001, 510), clip(lower, 810, 460, 1001, 1001)
    )
    shoulder = stretch(frame, ys=[(0, 119), (170, 176), (800, 309), (1000, bend)])
    if style in ("regular", "fangsong"):
        shaft = drawing(font, "丨")
        knee = fit(shaft, 307, 121, 425, bend)
    else:
        knee = clip(shoulder, -1, 115, stem, 400).transform(1, 0, 0, 1, 324, 0)
    if style in ("woodblock", "serif"):
        # The projecting turn is the foot of this face's 𠃊.
        elbow = drawing(font, "𠃊")
        if style == "serif":
            elbow = clip(elbow, 0, 813, 129, 1000)
            elbow = fit(elbow, 278, 242, 416, 373)
        else:
            elbow = clip(elbow, 0, 825, 165, 1000)
            elbow = fit(elbow, 270, 240, 435, 376)
        knee = join(clip(knee, 300, 0, 440, 334), elbow)
    bow = join(upper, corner, knee)
    inner = stretch(
        frame,
        [(0, 155), (170, 282), (830, 702), (1000, 830)],
        [(0, ceiling), (150, inner_y), (820, inner_b - 10), (940, bottom - 18), (1000, bottom)],
    )
    if style in ("regular", "fangsong", "pen-writing"):
        inner = pressure(inner, 5)
    fall = drawing(font, "㇒") if style == "sans" else drawing(font, "父", index)
    dot = drawing(font, "丶")
    if style in ("regular", "woodblock"):
        # Reduce the dot across its diagonal, retaining the loaded brush tip.
        dot = dot.transform(0.84, 0, 0.16, 1, 0, 0)
    if style == "sans":
        dot = dot.transform(0.91, 0, 0.09, 1, 0, 0)
    high = {"fangsong": 481, "regular": 469, "sans": 457, "pen-writing": 465}.get(style, 452)
    first = pressure(
        fit(fall, 288 if style == "fangsong" else 273, high, 565, low - (61 if style == "sans" else 77)),
        fall_weight,
    )
    second = pressure(fit(fall, 330 if style == "sans" else 315, 524 + side, 687, low), fall_weight)
    sweep = pressure(fit(dot, 286, 509 + side, 649, low), dot_weight)
    l, t, r, b = bounds
    return [
        p.transform((r - l) / 1000, 0, 0, -(b - t) / 1000, l, 880 - t)
        for p in [bow, foot, inner, first, second, sweep]
    ]


def record(font, path):
    pen = RecordingPen()
    path.draw(pen)
    contours = [C.Contour(ops, pts, C.LATER) for ops, pts in C._contours(pen, quadratic=True)]
    width = font._measured(contours)
    sign = -1 if C._ink_on_left(contours) else 1
    growth = tuple(sign * (heavy - light) / 2 for light, heavy in font.stem)
    rings = C._rings(contours, [c.light for c in contours], steps=4)
    for c, points in zip(contours, C.grow_spine_aware(contours, rings, growth, width), strict=True):
        c.heavy, c.width = points, width
    return part_record(C.Part(contours))


def main():
    data = {}
    for style in FACES:
        font = C.Font(C.font_file(style=style), [], style)
        if font.sha256 != font.style.font.sha256:
            raise ValueError(f"Unexpected primary font for {style}")
        parts = layers(font)
        if [len(list(p.contours)) for p in parts] != [1, 1, 2, 1, 1, 1] or len(
            list(join(*parts[:2]).contours)
        ) != 2:
            raise ValueError(f"Broken enclosure in {style}")
        origins = ["囗", "囗", "囗", "父", "父", "丶"]
        if style == "sans":
            origins[3:5] = ["㇒", "㇒"]
        if style in ("woodblock", "serif"):
            origins[0] += "𠃊"
        if style in ("regular", "fangsong"):
            origins[0] += "丨"
        data[style] = {
            "font": font.style.font.file,
            "sha256": font.sha256,
            "parts": [{"donors": donors, **record(font, p)} for p, donors in zip(parts, origins, strict=True)],
        }
    (ROOT / "src/han_compose/bow-frame.json").write_text(json.dumps(data, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main()
