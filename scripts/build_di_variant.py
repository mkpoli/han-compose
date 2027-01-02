"""Draw 啇 U+E0102 (MJ057165) in the four brush faces.

GlyphWiki contributors, u5547-var-002, dump of 2026-11-15, https://glyphwiki.org/wiki/u5547-var-002
Unicode Consortium, IVD 2026-08-03, https://www.unicode.org/ivd/data/2026-08-03/
The two horizontal strokes distinguish this form from U+E0100 and U+E0101.


    uv run --with skia-pathops==0.9.2 python scripts/build_di_variant.py
"""
import json
from pathlib import Path

import pathops
from fontTools.pens.recordingPen import RecordingPen

from build_ucv_dot_forms import Face, bounds, composer, fit, outline
from han_compose import compose as C, web_export

OUT = Path(__file__).resolve().parents[1] / "js/src/di-variant.json"


def drawing(face, style):
    def read(char):
        return composer(face.contours(char, None), face, style)

    # The dot is separate in Zhuque's 摘. Fit the rest of the right side to the
    # width of a standalone 啇 before the layout places it beside another part.
    if style == "fangsong":
        host = read("摘")
        lower = fit([host[i] for i in (0, 2, 3)], (167, -109, 833, 697))
    else:
        lower = read("啇")
        # Bridge the stem/dot along the top edge of the long bar without horizontal
        # wings that would notch into the rising bar edge or leave dot-root hooks.
        # For Regular Kai, first fill the 2.5-unit concave hollow at the dot root
        # (525.4, 713.0) up to the smooth chord (525.4, 716.0) so the bar has no 凹陷.
        seams = {
            "woodblock":   [(469.0, 744.0), (524.0, 744.0)],
            "regular":     [(440.4, 707.1), (525.4, 716.0), (575.0, 720.6)],
            "pen-writing": [(468.0, 691.0), (522.0, 694.0), (535.0, 695.5)],
        }
        pts = seams[style]
        base_shape = outline(lower)
        if style == "regular":
            bridge = pathops.Path()
            bridge.moveTo(440.4, 685.0)
            bridge.lineTo(440.4, 707.1)
            bridge.lineTo(525.4, 716.0)
            bridge.lineTo(571.3, 719.8)
            bridge.lineTo(571.3, 685.0)
            bridge.close()
            base_shape = pathops.op(base_shape, bridge, pathops.PathOp.UNION)
        cut = pathops.Path()
        cut.moveTo(pts[0][0] - 60, 950)
        for x, y in pts:
            cut.lineTo(x, y)
        cut.lineTo(pts[-1][0] + 60, 950)
        cut.close()
        body = pathops.op(base_shape, cut, pathops.PathOp.DIFFERENCE)
        body_pen = RecordingPen()
        body.draw(body_pen)
        lower = [body_pen]
    # Take the native top bar of 示 (a 二-top character in each face) and scale
    # width and vertical thickness independently instead of squashing its bbox,
    # preserving native stroke weight, brush terminals, and top-vs-bottom tilt.
    bar = max(read("示"), key=lambda c: bounds([c])[1])
    bx0, by0, bx1, by1 = bounds([bar])
    bw, bh = bx1 - bx0, by1 - by0
    left, _, right, top = bounds(lower)
    lw = right - left
    # Calibrated against native 二-top glyphs (示/元/云/亍) per face:
    #   (target_width_ratio_of_lower, sy_for_native_thickness_ratio, center_gap_above_lower_top)
    spec = {
        "woodblock":   (0.71, 0.94, 30),
        "fangsong":    (0.67, 0.91, 28),
        "regular":     (0.58, 0.93, 36),
        "pen-writing": (0.62, 0.89, 44),
    }[style]
    w_ratio, sy, y_lift = spec
    target_w = lw * w_ratio
    sx = target_w / bw
    cx_lower = (left + right) / 2
    cx_bar = (bx0 + bx1) / 2
    # Place bar centered over lower's horizontal bar with edge clearance y_lift.
    placed = RecordingPen()
    for op, args in bar.value:
        pts = tuple(((x - cx_bar) * sx + cx_lower, (y - by0) * sy + top + y_lift) for x, y in args)
        getattr(placed, op)(*pts)
    return lower + [placed]


def record(style, cache=None):
    font = C.Font.of(style, cache=cache)
    pen = RecordingPen()
    shape = outline(drawing(Face(font.font), style))
    pathops.simplify(shape, clockwise=True).draw(pen)
    contours = [C.Contour(ops, p, p) for ops, p in C._contours(pen, quadratic=True)]
    heavy, width = font._own_heavy("啇", contours)
    for c, h in zip(contours, heavy, strict=True):
        c.heavy, c.width = h, width
    return {"v": 1, **web_export.part_record(C.Part(contours))}


if __name__ == "__main__":
    default_cache = Path(__file__).resolve().parents[3] / "han-compose/cache"
    cache = default_cache if default_cache.is_dir() else None
    data = {s: record(s, cache=cache) for s in ("woodblock", "fangsong", "regular", "pen-writing")}
    OUT.write_text(json.dumps(data, indent=2) + "\n")
