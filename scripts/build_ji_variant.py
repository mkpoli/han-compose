"""Build 卽 U+E0102 across all six faces, with two bars below 白 on a continuous upright.

GlyphWiki contributors, u2f830, accessed 2027-01-02, https://glyphwiki.org/wiki/u2f830
Unicode Consortium, IVD 2026-08-03, MJ007893,
https://www.unicode.org/ivd/data/2026-08-03/IVD_Charts_Moji_Joho.pdf#page=27

    uv run --with skia-pathops==0.9.2 python scripts/build_ji_variant.py
"""
import json
from pathlib import Path

import numpy as np
import pathops
from build_ucv_dot_forms import Face, bounds, box, composer, fit, outline
from fontTools.pens.recordingPen import RecordingPen

from han_compose import compose as C
from han_compose import web_export

ROOT = Path(__file__).resolve().parents[1]
OUTS = (ROOT / "js/src/ji-variant.json", ROOT / "src/han_compose/ji-variant.json")
STYLES = ("sans", "serif", "woodblock", "fangsong", "regular", "pen-writing")


def noto(font, style):
    """Splice the bars of 鄕 into the wall of 卽 in both native weight masters."""
    sans = style == "sans"
    head = font.glyph("卽").contours[:6 if sans else 9]
    wall = 4 if sans else 5
    side = head[wall]
    centre = font.glyph("鄕").contours
    bars = centre[1:3] if sans else centre[5:7]
    stem = font.glyph("丨").contours[0]
    # Start at the upper left, follow 白 clockwise, then each free end
    # and finally the foot of 丨. The closing segment is the whole left edge.
    line = ("lineTo", 1, False)
    ops = side.ops[:4]
    for bar in bars:
        ops.extend([line, *bar.ops[1:]])
    ops.extend(stem.ops[-2:] if sans else stem.ops[-3:])

    def master(weight):
        top = getattr(side, weight)[:4].copy()
        if sans:
            top[3, 0] = getattr(head[2], weight)[0, 0]  # inside of the lower counter
        left, right = top[0, 0], top[3, 0]
        pieces = [top]
        for bar in bars:
            points = getattr(bar, weight).copy()
            points += (-125, -24) if sans else (-132, -18)
            points[[0, -1], 0] = right
            pieces.append(points)
        foot = getattr(stem, weight)[-2 if sans else -6:].copy()
        foot[:, 0] = left + (foot[:, 0] - foot[-1, 0]) * (right - left) / (foot[0, 0] - foot[-1, 0])
        return np.vstack([*pieces, foot])

    head[wall] = C.Contour(ops, master("light"), master("heavy"))
    return C.Part(head), "卽鄕丨"


def static_face(font, style):
    face = Face(font.font)
    donors = []

    def read(char):
        donors.append(char)
        return composer(face.contours(char, None), face, style)

    def clip(shape, left, bottom=-200, top=1000):
        return pathops.op(shape, box(left, bottom, 1000, top), pathops.PathOp.INTERSECTION)

    def join(shape, part):
        return pathops.op(shape, part, pathops.PathOp.UNION)

    # Cut through both counters of 白. Extend the exposed ends into the
    # stem so that even after quantization there is no seam at the wall.
    if style == "woodblock":
        head = [c for i, c in enumerate(read("卽")) if i != 2]
        # Keep the entrance of 卽 above the top horizontal. Fit the shaft
        # and foot of 丨 to the original wall, from x=68 to x=125.
        stem = RecordingPen()
        clip(outline(read("丨")), 0, top=680).draw(stem)
        upright = outline(fit([stem], (68, -119, 125, 705)))
        entrance = pathops.op(outline(head), box(0, 705, 137, 1000), pathops.PathOp.INTERSECTION)
        upright = join(upright, entrance)
        cut, inside = 128, 123
    else:
        # The brush faces keep both ends of their own long 丨.
        if style == "fangsong":
            # Zhuque lacks 卽. 皇 supplies 白 at the height of a top component.
            head = fit(read("皇")[1:], (86, 302, 493, 796)) + [read("即")[0]]
        else:
            head = read("卽")[:4]
        cut, inside, frame = {
            "regular": (225, 196, (138, -36, 246, 685)),
            "pen-writing": (208, 185, (139, -91, 197, 665)),
            "fangsong": (160, 151, (96, -105, 201, 675)),
        }[style]
        upright = outline(fit(read("丨"), frame))

    pen = RecordingPen()
    keep = box(cut, -200, 1000, 1000)
    if style == "regular":
        # The tip of the slant starts to the left of the counter.
        keep = join(keep, box(200, 650, cut + 1, 1000))
    pathops.op(outline(head), keep, pathops.PathOp.INTERSECTION).draw(pen)
    pen.value = [(op, tuple((inside if x == cut else x, y) for x, y in points))
                 for op, points in pen.value]
    shape = join(outline([pen]), upright)

    # Trim off the entry of 二 inside the stem. Keep each face's rise,
    # stroke contrast and brush ending at the free end.
    start, frames = {
        "woodblock": (95, ((-151, 23, 527, 98), (-62, 187, 504, 274))),
        "regular": (192, ((86, 87, 503, 172), (136, 242, 482, 315))),
        "pen-writing": (172, ((54, 34, 510, 103), (97, 183, 489, 248))),
        "fangsong": (144, ((48, 13, 513, 102), (83, 161, 487, 248))),
    }[style]
    bars = sorted(read("二"), key=lambda c: bounds([c])[1])
    for bar, frame in zip(bars, frames, strict=True):
        shape = join(shape, clip(outline(fit([bar], frame)), start))

    pen = RecordingPen()
    pathops.simplify(shape, clockwise=True).draw(pen)
    contours = [C.Contour(ops, p, p) for ops, p in C._contours(pen, quadratic=True)]
    heavy, width = font._own_heavy("卽", contours)
    for c, h in zip(contours, heavy, strict=True):
        c.heavy, c.width = h, width
    return C.Part(contours), "".join(donors)


def record(style, cache=None):
    font = C.Font(C.font_file(cache, style), [], style)
    if font.sha256 != font.style.font.sha256:
        raise ValueError(f"Unexpected primary font for {style}")
    part, donors = (static_face if font.static else noto)(font, style)
    return {"v": 1, "donors": donors, **web_export.part_record(part)}


if __name__ == "__main__":
    data = {s: record(s) for s in STYLES}
    payload = json.dumps(data, indent=2, ensure_ascii=False) + "\n"
    for out in OUTS:
        out.write_text(payload)
