"""Fit missing component outlines to their primary faces (skia-pathops 0.9.2).

Structures: data/vocab/han-ids.tsv, U+20B9A, 21966, 2201B, 2437E, 2A700,
2DC0F and 31EB5. The placements are editorial. The falling end of 𪜀 follows
the Vietnamese form in 𱺵. Each path is cut from the indicated face alone.
"""

import json
from pathlib import Path

import pathops
from build_ucv_dot_forms import box as rectangle
from fontTools.pens.recordingPen import RecordingPen

from han_compose import compose as C
from han_compose.web_export import outline_digest, part_record

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "src/han_compose/extension-forms.json"


def outline(contours):
    path = pathops.Path()
    pen = path.getPen()
    for c in contours:
        for kind, points in C._segments(c.ops, c.light):
            {"M": pen.moveTo, "L": pen.lineTo, "Q": pen.qCurveTo, "C": pen.curveTo}[kind](*points)
        pen.closePath()
    return path


def fit(path, left, bottom, right, top):
    l, b, r, t = path.bounds
    sx, sy = (right - left) / (r - l), (top - bottom) / (t - b)
    return path.transform(sx, 0, 0, sy, left - l * sx, bottom - b * sy)


def join(*paths):
    result = paths[0]
    for path in paths[1:]:
        result = pathops.op(result, path, pathops.PathOp.UNION)
    return result


def widen(path, amount):
    edge = pathops.Path(path)
    edge.stroke(amount, pathops.LineCap.ROUND_CAP, pathops.LineJoin.ROUND_JOIN, 2)
    edge.convertConicsToQuads(0.25)
    return join(path, edge)


def record(font, path, donors):
    pen = RecordingPen()
    path.draw(pen)
    contours = [C.Contour(ops, pts, C.LATER) for ops, pts in C._contours(pen, quadratic=True)]
    # The merged outline has no second master. Grow its stems at the face's rate.
    width = font._measured(contours)
    sign = -1 if C._ink_on_left(contours) else 1
    growth = tuple(sign * (heavy - light) / 2 for light, heavy in font.stem)
    rings = C._rings(contours, [c.light for c in contours], steps=4)
    heavy = C.grow_spine_aware(contours, rings, growth, width)
    for c, points in zip(contours, heavy, strict=True):
        c.heavy, c.width = points, width
    return {"donors": donors, "v": 1, **part_record(C.Part(contours))}


def cut(font, ch, indices=None):
    if font._name(ch) is None:
        raise LookupError(f"{font.style.name} lacks {ch}")
    cs = font.glyph(ch).contours
    return outline(cs if indices is None else [cs[i] for i in indices])


def evening(font):
    """The connected bar and sweep of 夕 in Zhuque, which has no ㇇."""
    (c,) = font.glyph("夕").contours
    segments = C._segments(c.ops, c.light)
    path = pathops.Path()
    pen = path.getPen()
    pen.moveTo(segments[0][1][0])
    for op, points in [*segments[1:4], ("L", [(357, 471)]), ("L", [(357, 517)]), *segments[39:]]:
        (pen.lineTo if op == "L" else pen.qCurveTo)(*points)
    pen.closePath()
    return path


# Widths include the projecting head or foot. The bar crosses below both heads.
# style: standalone ink bounds, stacked ink bounds, stem width, crossbar height,
#        crown contours of 罡, bottom of crown, top of lower part
NET = {
    "pen-writing": ((81, -75, 949, 785), (82, -88, 931, 787), 62, 97, [0, 1, 2, 3], 513, 472),
    "regular": ((91, -52, 914, 796), (141, -32, 854, 782), 93, 119, [1, 2, 3, 4], 532, 499),
    "fangsong": ((55, -118, 948, 810), (52, -116, 923, 766), 100, 111, [1, 2, 3, 4], 472, 430),
    "sans": ((39, -81, 966, 840), (51, -76, 953, 799), 81, 78, [0, 1, 2, 3], 544, 486),
    "serif": ((39, -78, 962, 837), (48, -75, 952, 822), 102, 112, [5, 6, 7, 8, 9], 536, 485),
}


def net_forms(font):
    style = font.style.name
    full, stack, width, height, indices, bottom, top = NET[style]
    stem, bar = cut(font, "丨"), cut(font, "一")
    turn = "夕" if style == "fangsong" else "㇇"
    sweep = evening(font) if turn == "夕" else cut(font, turn)
    if style == "pen-writing":
        # Open the two sides of the sweep before reducing it. Leave its pointed
        # exit in place and keep the weight of the short horizontal at the joint.
        (stroke,) = font.glyph(turn).contours
        if len(stroke.light) != 34:
            raise ValueError("Unexpected ㇇ contour")
        points = stroke.light.copy()
        points[2:6, 0] += [23, 26, 20, 7]
        points[11:15, 0] -= [16, 24, 26, 19]
        points[15:21, 1] -= 11
        points[24:32, 1] += 11
        sweep = outline([C.Contour(stroke.ops, points, points)])
    crown = cut(font, "罡", indices)

    def base(bounds, short):
        l, b, r, t = bounds
        w, h = r - l, t - b
        x, y = l + w * 0.293, l + w * 0.59
        a = width * (0.90 if short and style != "regular" else 1) / 2
        thick = height * (0.83 if short else 1)
        rail = b + h * (0.685 if short else 0.71)
        knee = b + h * 0.43
        left = fit(stem, x - a, b + h * 0.085, x + a, t - h * 0.025)
        cross = fit(bar, l, rail - thick / 2, r, rail + thick / 2)
        # The short return meets the inside of the upright. Suppress the extra
        # entry serif where the two pen strokes become one continuous turn.
        entry = {"pen-writing": 0.435, "regular": 0.43, "fangsong": 0.425}.get(style, 0.49)
        curve = fit(sweep, l + w * entry, b, l + w * 0.865, knee)
        growth = {"pen-writing": 2, "regular": 16, "fangsong": 11, "sans": 19, "serif": 8}[style]
        curve = widen(curve, growth + (4 if short else 0))
        # Trim the two starts inside the elbow, keeping the falling tip.
        off = {"regular": 0.018 if short else 0.026, "fangsong": 0.024, "pen-writing": -0.012 if short else -0.003}.get(
            style, 0
        )
        end = knee - ((0.70 if style == "sans" else 0.49) * thick + off * h)
        right = fit(stem, y - a, end, y + a, t)
        curve = pathops.op(curve, rectangle(0, knee - 0.20 * h, y, t), pathops.PathOp.DIFFERENCE)
        connected = fit(join(left, cross, right, curve), *bounds)
        if len(list(connected.contours)) != 1:
            raise ValueError(f"Disconnected strokes in {style} 𪜀")
        return connected

    donors = "丨一" + turn
    l, b, r, t = stack
    w = (r - l) * (0.42 if style in ("regular", "pen-writing") else 0.40)
    mid = (l + r) / 2
    head = fit(crown, mid - w, bottom, mid + w, t)
    body = base((l, b, r, top), True)
    # The encoded character and the written stack have different side bearings.
    whole = join(head, body)
    if style in ("sans", "serif"):
        whole = fit(whole, *((39, -80, 966, 839) if style == "sans" else (39, -78, 963, 837)))
    return {
        "𪜀": record(font, base(full, False), donors),
        "𱺵": record(font, whole, "罡" + donors),
        "net": record(font, head, "罡"),
        "under": record(font, body, donors),
    }


def brush_forms(font):
    pen = font.style.name == "pen-writing"
    forms = {}
    # A horizontal pair already has the rising left-hand stroke needed twice in 𡥦.
    left, right = cut(font, "孖", [1]), cut(font, "孖", [0])
    l, b, r, t = (64, -79, 950, 721) if pen else (89, -54, 913, 792)
    w = (r - l) / 3
    row = join(
        *(
            widen(fit(p, l + i * w + 16, b + 9, l + (i + 1) * w - 16, t - 9), 11 if pen else 14)
            for i, p in enumerate([left, left, right])
        )
    )
    forms["𡥦"] = record(font, fit(row, l, b, r, t), "孖")
    # The mouth of 吉 already sits under a wide crossbar.
    gong = widen(fit(cut(font, "工"), 75, 377, 938, 752), 12 if pen else 13)
    kou = fit(cut(font, "吉", [1, 2]), 231, -85, 786, 289)
    box = (75, -85, 938, 752) if pen else (90, -53, 914, 798)
    forms["𢀛"] = record(font, fit(join(gong, kou), *box), "工吉")
    # Draw the dot within the counter of 囗.
    frame = fit(cut(font, "囗"), *((132, -60, 894, 712) if pen else (101, -51, 908, 797)))
    dot = fit(cut(font, "丶"), *((388, 242, 609, 449) if pen else (392, 277, 596, 499)))
    forms["𠮚"] = record(font, join(frame, dot), "囗丶")
    # Keep all three water strokes together in the shape they have beside 木.
    water = cut(font, "沐", [1, 2, 3] if pen else [0, 1, 2])
    right = widen(fit(cut(font, "杂"), 347, -83, 948, 795), 9)
    pair = join(fit(water, 60, -26, 313, 738), right)
    box = (60, -83, 958, 804) if pen else (122, -23, 881, 788)
    forms["𭰏"] = record(font, fit(pair, *box), "沐杂")
    # The existing 爨 cut follows the joint under 冖, including both branches of 林.
    cuan = json.loads((ROOT / "js/src/cuan-forms.json").read_text())[font.style.name]
    if outline_digest(part_record(font.glyph("爨"))["p"]) != cuan["digest"]:
        raise ValueError("Stale 爨 cuts")
    forest = outline(C._decode_packed_part(cuan["groups"][-1]).contours)
    box = (65, -89, 949, 801) if pen else (96, -54, 912, 796)
    forms["𤍾"] = record(font, fit(forest, *box), "爨")
    forms["hand"] = record(font, cut(font, "擔", [1 if pen else 0]), "擔")
    return forms


def placements(style):
    """Contextual ink boxes, in the same 1000-unit em as the isolated outlines."""
    layout = {"⿱罒𪜀": [["罒", "net"], ["𪜀", "under"]]}
    if style not in ("regular", "pen-writing"):
        return layout
    pen = style == "pen-writing"
    # The pressure on a short row compensates for its reduced height.
    l, b, r, t = (83, -86, 931, 788) if pen else (70, -78, 940, 824)
    middle = (b + t) / 2
    layout["⿱𡥦𡥦"] = [
        ["𡥦", "𡥦", [l, middle + 20, r, t - (5 if pen else 4)], [0, 0.52]],
        ["𡥦", "𡥦", [l, b + (4 if pen else 1), r, middle - 20], [0, 0.52]],
    ]
    # The hand and the opening under 厃 follow the proportions in 擔.
    layout["⿰扌⿸厃⿱儿𢀛"] = [
        ["扌", "hand", [44, -79, 378, 780] if pen else [77, -28, 395, 771]],
        ["厃", "厃", [328, -74, 968, 796] if pen else [362, -28, 933, 791]],
        ["儿", "儿", [527, 298, 916, 446] if pen else [557, 306, 901, 442], [0.47, 0.93]],
        ["𢀛", "𢀛", [527, -74 if pen else -24, 928, 263], [0.66, 0.78]],
    ]
    layout["⿰淨𭰏"] = [
        ["淨", "淨", [56, -83, 493, 757] if pen else [54, -31, 498, 784], [0.65, 0]],
        ["𭰏", "𭰏", [514, -83, 969, 757] if pen else [519, -31, 946, 784], [0.77, 0]],
    ]
    # In the dense spelling from #200 the two water components share a single
    # tier. Leave the full middle column to the three rows below 苦.
    dense = [
        ["苦", "苦", [192, 578, 815, 798], [-0.39, 0.56]],
        ["耳", "耳", [67, 273, 188, 537], [1.14, 0.42]],
        ["舌", "舌", [67, -16, 190, 243], [1.14, 0.42]],
        ["鼻", "鼻", [206, -39, 352, 519], [0.79, -0.32]],
        ["平", "平", [384, 446, 656, 548], [0.1, 1.22]],
        ["惡", "惡", [375, 307, 510, 431], [0.66, 0.47]],
        ["意", "意", [524, 307, 660, 431], [0.64, 0.44]],
        ["眼", "眼", [384, 133, 656, 284], [0.28, 0.58]],
        ["淨", "淨", [367, -87, 510, 108], [0.89, 0.51]],
        ["𭰏", "𭰏", [525, -87, 672, 108], [0.96, 0.52]],
        ["女", "女", [694, 273, 815, 537], [1.15, 0.23]],
        ["子", "子", [694, -16, 815, 243], [1.16, 0.31]],
        ["身", "身", [834, -27, 955, 523], [1.22, -0.4]],
    ]
    # Keep the outer bearings of the original composite in each face.
    l, b, r, t = (76, -98, 936, 804) if pen else (122, -71, 887, 829)
    for _, _, box, _ in dense:
        for i in (0, 2):
            box[i] = round(l + (box[i] - 67) * (r - l) / (955 - 67))
            box[i + 1] = round(b + (box[i + 1] + 87) * (t - b) / (798 + 87))
    layout["⿱苦⿲⿰⿹耳舌鼻⿳⿸⿹平惡意眼⿰淨𭰏⿰⿱女子身"] = dense
    return layout


def main():
    result = {}
    for style in (*NET, "woodblock"):
        font = C.Font(C.font_file(style=style), [], style)
        if font.sha256 != font.style.font.sha256:
            raise ValueError(f"Unexpected primary font for {style}")
        if style == "woodblock":
            # Both layers survive in Nôm Na Tống. Preserve their relative positions.
            whole = font.glyph("𱺵")
            if len(whole.contours) != 5:
                raise ValueError("Unexpected 𱺵 outline")
            target = (62, -116, 961, 868)
            forms = {}
            for name, indices in (("net", [0, 1, 2, 4]), ("under", [3])):
                layer = cut(font, "𱺵", indices)
                forms[name] = record(font, fit(layer, *C.mapped(layer.bounds, whole.box, target)), "𱺵")
        else:
            forms = net_forms(font)
            if style in ("regular", "pen-writing"):
                forms.update(brush_forms(font))
        result[style] = {
            "font": font.style.font.file,
            "sha256": font.sha256,
            "forms": forms,
            "layouts": placements(style),
        }
    OUT.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main()
