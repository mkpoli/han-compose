"""Letter constructions for gaps in the six primary cmaps.

The Han correspondences follow js/src/assimilation-forms.js. The placements
below are editorial, in a 1000-unit square, y up. Each stroke comes from the
selected font. A native letter always takes precedence over its construction.
"""
from __future__ import annotations

import numpy as np

# Direct equivalents with the same skeleton in both Nom Na Tong and Zhuque.
EQUIVALENTS = {
    "ㄅ": "勹", "ㄆ": "攵", "ㄈ": "匚", "ㄌ": "力", "ㄏ": "厂",
    "ㄔ": "彳", "ㄙ": "厶", "ㄚ": "丫", "ㄠ": "幺", "ㄡ": "又", "ㄤ": "尢",
    "ㄦ": "儿", "ㄧ": "一", "ㄨ": "乂", "ㄩ": "凵", "ㄪ": "万", "ㄫ": "兀",
    "ㄬ": "广", "ㆤ": "乜", "ㆲ": "工", "ㆺ": "十",
}


def bar(x, y, end):
    return ("一", x, y - 32, end, y + 65)


def stem(x, y, bottom, end=None):
    """Move the foot of 丨 sideways for a diagonal, keeping the cut at each end."""
    return ("丨", x - 46, bottom, x + 46, y, 0 if end is None else end - x)


# The entries are (donor, left, bottom, right, top[, offset of the foot]).
# A single fold of 巛 supplies ㄑ and the two folds in ㄍ.
FOLD = ("巛", 192, 72, 792, 926)
RECIPES = {
    "ㄇ": [("冂", 120, 74, 884, 922)],
    "ㄉ": [("勹", 70, 31, 907, 963), ("丿", 132, 46, 575, 788)],
    "ㄊ": [bar(55, 710, 935), stem(554, 958, 84, 160), bar(148, 105, 827), stem(661, 400, 52, 848)],
    "ㄋ": [bar(120, 862, 796), stem(757, 880, 513, 342), ("hook", 290, 20, 883, 602)],
    "ㄍ": [("巛", 115, 52, 459, 945), ("巛", 536, 52, 880, 945)],
    "ㄎ": [bar(50, 855, 940), stem(448, 860, 528, 293), ("hook", 247, 32, 864, 606)],
    "ㄐ": [stem(168, 836, 265), ("一", 120, 268, 837, 431), stem(808, 956, 35)],
    "ㄑ": [FOLD],
    "ㄒ": [bar(74, 846, 928), stem(506, 850, 43)],
    "ㄓ": [("凵", 133, 370, 867, 815), stem(500, 958, 105), bar(49, 87, 953)],
    "ㄕ": [("尸", 82, 37, 909, 936)],
    "ㄖ": [("口", 122, 57, 878, 947), ("丶", 335, 357, 667, 653)],
    "ㄗ": [bar(64, 851, 506), ("卩", 349, 40, 894, 921)],
    "ㄘ": [bar(93, 721, 913), stem(441, 962, 431, 291), ("hook", 249, 33, 841, 534)],
    "ㄛ": [bar(113, 847, 895), stem(553, 854, 577), ("curve", 255, 48, 815, 624)],
    "ㄜ": [bar(84, 708, 897), stem(534, 971, 546), ("curve", 229, 41, 810, 603)],
    "ㄝ": [bar(52, 660, 943), stem(285, 941, 99), stem(698, 931, 335), bar(250, 103, 831)],
    "ㄞ": [bar(65, 863, 932), ("力", 116, 36, 875, 842), ("丿", 112, 484, 283, 797)],
    "ㄟ": [stem(323, 750, 501, 44), stem(323, 750, 151, 947)],
    "ㄢ": [bar(54, 861, 888), stem(777, 859, 480, 594), stem(322, 745, 483, 195), ("hook", 158, 37, 889, 571)],
    "ㄣ": [stem(174, 936, 472), bar(123, 502, 877), stem(835, 523, 62, 602)],
    "ㄥ": [stem(587, 899, 124, 118), bar(63, 144, 926)],
    "ㄭ": [bar(48, 867, 949), ("冂", 141, 167, 859, 677), stem(500, 875, 37)],
    "ㄮ": [("ㄜ", 85, 29, 921, 761), ("丶", 422, 794, 573, 965)],
    "ㄯ": [("ㄋ", 85, 45, 913, 946), stem(387, 576, 44)],
    "ㆦ": [bar(85, 871, 937), ("巛", 187, 68, 619, 897), stem(845, 445, 52, 474)],
    "ㆨ": [("乂", 69, 29, 915, 948), bar(447, 445, 940)],
    "ㆬ": [("冂", 69, 27, 933, 917), stem(497, 858, 55)],
    "ㆭ": [("兀", 57, 38, 955, 935), stem(500, 877, 55)],
    "ㆰ": [("ㆬ", 39, 27, 963, 673), ("丷", 227, 663, 774, 954)],
    "ㆱ": [bar(34, 900, 960), ("冂", 91, 42, 906, 691), ("巛", 298, 133, 612, 886), stem(710, 452, 108, 509)],
    "ㆸ": [bar(74, 826, 915), stem(873, 839, 141, 124), bar(86, 128, 937)],
    "ㆹ": [stem(171, 905, 139), bar(131, 122, 876)],
    "ㆼ": [("乂", 113, 41, 911, 692), stem(347, 951, 548, 142)],
    "ㆽ": [("ㆼ", 85, 23, 903, 827), bar(57, 835, 957)],
    "ㆾ": [stem(184, 928, 43, 502), stem(821, 928, 43, 502), bar(45, 594, 956)],
    "ㆿ": [stem(336, 858, 116, 77), stem(659, 858, 116, 929)],
}
for letter, full in zip("ㆴㆵㆶㆷㆻ", "ㄅㄉㄎㄏㄍ", strict=True):
    RECIPES[letter] = [(full, 227, 252, 779, 757)]
for letter, full, x, y in (
    ("ㆠ", "ㄅ", 494, 163), ("ㆡ", "ㄗ", 254, 159), ("ㆢ", "ㄐ", 675, 157),
    ("ㆣ", "ㄍ", 828, 165), ("ㆥ", "ㆤ", 803, 199), ("ㆧ", "ㆦ", 785, 408),
    ("ㆩ", "ㄚ", 388, 162), ("ㆪ", "ㄧ", 822, 581), ("ㆫ", "ㄨ", 821, 259),
    ("ㆮ", "ㄞ", 201, 231), ("ㆯ", "ㄠ", 789, 247), ("ㆳ", "丨", 423, 169),
):
    body = (full, 491, 82, 565, 941) if full == "丨" else (full, 74, 403, 945, 506) if full == "ㄧ" else (full, 66, 92, 915, 939)
    RECIPES[letter] = [body, ("〇", x - 107, y - 107, x + 107, y + 107)]


def _primary(font, donor):
    if not font.own(donor):
        raise LookupError(f"No primary outline for {donor} in {font.style.name}")
    return font.glyph(donor)


def _cut(font, donor):
    """Open the frame, hook or bowl at existing on-curve points in the pinned faces."""
    from .compose import LATER, Contour, Part, _segments

    wood = font.style.name == "woodblock"
    source = {"hook": "勹", "curve": "〇"}.get(donor, donor)
    paths = [_segments(c.ops, c.light) for c in _primary(font, source).contours]

    def line(path, index):
        return ("L", [path[index][1][-1]])

    if donor == "hook":  # Horizontal and hooked return of 勹 without its first sweep.
        outer = paths[0]
        a, b = (8, 18) if wood else (14, 31)
        path = [*outer[:a + 1], line(outer, b), *outer[b + 1:]]
    elif donor == "冂":  # Cut the hook back to the right wall for ㄇ.
        outer = paths[0]
        if wood:
            path = [line(outer, 2), *outer[3:15], ("L", [np.array([783, -115])]),
                    ("L", [np.array([844, -91])])]
        else:
            path = [outer[0], ("L", [np.array([759, -77])]), *outer[8:]]
    elif donor == "尸":  # Open the upper left corner for ㄕ.
        inner, outer = paths if wood else paths[::-1]
        if wood:
            path = [*outer[:12], line(inner, 1), *inner[2:5], line(outer, 16), *outer[17:]]
        else:
            path = [*outer[:6], line(inner, 3), *inner[4:], *inner[1:3], line(outer, 12), *outer[13:]]
    else:  # Open 〇 on the right for the rounded return of ㄛ and ㄜ.
        outer, inner = paths
        if wood:
            path = [line(outer, 5), *outer[6:17], line(inner, 11), *inner[12:], *inner[1:7]]
        else:
            path = [line(outer, 7), *outer[8:], *outer[1:4], line(inner, 3), *inner[4:12]]
    path[0] = ("M", path[0][1])
    verbs = {"M": "moveTo", "L": "lineTo", "Q": "qCurveTo"}
    ops = [(verbs[k], len(points), False) for k, points in path]
    return Part([Contour(ops, np.vstack([points for _, points in path]), LATER, LATER)])


def construct(font, letter):
    """Read only this font's own contours. Components may themselves be letters."""
    from .compose import ASCENT, EM, LATER, Contour, Part

    if font.style.name == "woodblock" and letter in "ㄥㄎㄊㄓㄐ":
        return _primary(font, {"ㄥ": "𠃋", "ㄎ": "丂", "ㄊ": "𠫓", "ㄓ": "㞢", "ㄐ": "丩"}[letter])
    if letter in EQUIVALENTS:
        return _primary(font, EQUIVALENTS[letter])
    contours = []
    for donor, left, bottom, right, top, *foot in RECIPES[letter]:
        if letter == "ㄑ" and font.style.name == "woodblock":
            donor = "𡿨"
        if donor == "丷" and not font.own(donor):
            donor = "八"
        if donor in ("hook", "curve", "冂", "尸") and font.style.name in ("woodblock", "fangsong"):
            part = _cut(font, donor)
        else:
            part = _primary(font, donor)
        if donor == "巛":
            part = Part([min(part.contours, key=lambda c: c.box[0])])
        box = np.array(part.box)
        scale = np.array([right - left, top - bottom]) / (box[2:] - box[:2])
        for c in part.contours:
            light = (c.light - box[:2]) * scale + (left, bottom)
            if donor == "𡿨":
                # Keep the turn open in a short slot and trim the projecting head.
                light[4:9, 0] += [16, 40, 56, 40, 16]
                light[12] += (-62, 16)
            if foot:
                light[:, 0] += foot[0] * (top - light[:, 1]) / (top - bottom)
            light[:, 1] -= EM - ASCENT
            contours.append(Contour(c.ops, light, LATER, LATER))
    font._later(contours, lambda: font._letter_heavy(contours))
    return Part(contours)
