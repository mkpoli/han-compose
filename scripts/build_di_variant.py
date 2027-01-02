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
from fontTools.pens.transformPen import TransformPen

from build_ucv_dot_forms import Face, bounds, composer, fit, outline
from han_compose import compose as C, web_export

OUT = Path(__file__).resolve().parents[1] / "src/han_compose/di-variant.json"


def kai_bars(di, shi):
    """Use both horizontals of TW-Kai 示 with their native width ratio."""
    outer, counter, mouth = di
    cross, _, short, _ = shi

    # Follow 啇 up the left dot and resume at the right dot. Join the
    # inner edges of the dots to the outer edges under the new bar.
    body = RecordingPen()
    body.value = outer.value[:24]
    body.lineTo(counter.value[1][1][-1])
    body.value.extend(counter.value[2:-1])
    body.lineTo(outer.value[50][1][-1])
    body.value.extend(outer.value[51:])

    # The long stroke of 示 starts on the right side of 丨. Close its underside
    # across the root of 丨, retaining both terminals and the entire upper edge.
    long = RecordingPen()
    long.moveTo(cross.value[25][1][-1])
    long.value.extend(cross.value[26:])
    left, _, right, _ = bounds(di)
    x, _, end, _ = bounds([long, short])
    sx = (right - left) / (end - x)
    # Keep the standalone height. Allow a little more weight than a uniform
    # reduction of 示 so the long bar meets the two dots at full thickness.
    sy = 0.89
    bars = []
    for bar, ceiling in [(long, 735), (short, 859.4)]:
        placed = RecordingPen()
        bar.replay(TransformPen(placed, (sx, 0, 0, sy, left - sx * x, ceiling - sy * bounds([bar])[3])))
        bars.append(placed)
    return [body, mouth, *bars]


def drawing(face, style):
    def read(char):
        return composer(face.contours(char, None), face, style)

    # The dot is separate in Zhuque's 摘. Fit the rest of the right side to the
    # width of a standalone 啇 before the layout places it beside another part.
    if style == "fangsong":
        host = read("摘")
        lower = fit([host[i] for i in (0, 2, 3)], (167, -109, 833, 697))
    elif style == "regular":
        return kai_bars(read("啇"), read("示"))
    else:
        lower = read("啇")
        # Bridge the stem/dot along the top edge of the long bar without horizontal
        # wings that would notch into the rising bar edge or leave dot-root hooks.
        seams = {
            "woodblock":   [(469.0, 744.0), (524.0, 744.0)],
            "pen-writing": [(468.0, 691.0), (522.0, 694.0), (535.0, 695.5)],
        }
        pts = seams[style]
        cut = pathops.Path()
        cut.moveTo(pts[0][0] - 60, 950)
        for x, y in pts:
            cut.lineTo(x, y)
        cut.lineTo(pts[-1][0] + 60, 950)
        cut.close()
        body = pathops.op(outline(lower), cut, pathops.PathOp.DIFFERENCE)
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


def kai_layouts(font):
    """Retain the companion and the box of 啇 from each corresponding TW-Kai glyph."""
    di = "啇\U000E0102"
    layouts = {}
    for host, name, indices in (
        ("嫡", "女", [0, 1]), ("摘", "扌", [0]), ("敵", "攵", [0]),
        ("蹢", "𧾷", [3, 4]), ("鏑", "釒", [0, 1, 2]),
    ):
        side, slot = font.glyph(host).split(indices)
        first = host == "敵"
        sequence = "⿰" + (di + name if first else name + di)
        left, bottom, right, top = slot.box
        # The standalone 冂 is wider beneath the crossbar. Leave the tip of 女
        # and both leftward strokes of 攵 clear of its verticals.
        if host == "嫡":
            left += 26
        elif host == "敵":
            right -= 44
        layouts[sequence] = {
            "host": host, "name": name, "side": web_export.part_record(side),
            "box": [round(float(v), 2) for v in (left, bottom, right, top)],
        }
    return layouts


def record(style, cache=None):
    font = C.Font(C.font_file(cache, style), [], style)
    if font.sha256 != font.style.font.sha256:
        raise ValueError(f"Unrecognized primary font for {style}")
    pen = RecordingPen()
    shape = outline(drawing(Face(font.font), style))
    pathops.simplify(shape, clockwise=True).draw(pen)
    contours = [C.Contour(ops, p, p) for ops, p in C._contours(pen, quadratic=True)]
    heavy, width = font._own_heavy("啇", contours)
    for c, h in zip(contours, heavy, strict=True):
        c.heavy, c.width = h, width
    donors = "摘示" if style == "fangsong" else "啇示"
    result = {"v": 1, "donors": donors, "font": font.style.font.file, "sha256": font.sha256,
              **web_export.part_record(C.Part(contours))}
    if style == "regular":
        result["layouts"] = kai_layouts(font)
        result["weight"] = [0.22, 0.07]
    return result


if __name__ == "__main__":
    data = {s: record(s) for s in ("woodblock", "fangsong", "regular", "pen-writing")}
    OUT.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
