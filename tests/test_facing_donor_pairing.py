"""Facing-aware horizontal donor pairing avoids pinch-driven rivers on ⿰ compositions."""

from types import SimpleNamespace

import numpy as np

from han_compose import compose as C

OPS = [("moveTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False)]


def _part(*rects: tuple[float, float, float, float]) -> C.Part:
    contours = []
    for x0, y0, x1, y1 in rects:
        points = np.array([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], dtype=float)
        contours.append(C.Contour(OPS, points, points.copy()))
    return C.Part(contours)


def _host(char: str, part: C.Part, whole: bool = False) -> C.Host:
    return C.Host(char=char, pieces=[part], frame=part.box, gap=0.0, whole=whole)


def _composer(own_chars: set[str], glyphs: dict[str, C.Part] | None = None, style: str = "serif") -> C.Composer:
    glyph_map = glyphs or {}
    font = SimpleNamespace(
        style=C.STYLES[style],
        own=lambda ch: ch in own_chars,
        glyph=lambda ch: glyph_map.get(ch),
        has=lambda ch: ch in glyph_map,
        stem=((80.0, 80.0), (80.0, 80.0)),
    )
    return C.Composer(font, {}, weighted=False)


def test_re_pairs_pinching_left_donor_to_compact_facing_edge() -> None:
    # Top-1 left donor flares at the bottom right into the right donor's bottom-left dot,
    # forcing a large pinch push; #2 has a compact bottom-right edge and matches native spacing.
    flared_left = _part((40, 0, 340, 800), (340, 0, 440, 80))
    compact_left = _part((40, 0, 360, 800))
    right = _part((460, 0, 960, 800), (390, 0, 460, 80))

    c = _composer({"甲", "乙", "丙"})
    boxes = [(40.0, 0.0, 440.0, 800.0), (390.0, 0.0, 960.0, 800.0)]
    c._ranked = lambda op, idx, child, sibs, box, placed=False: (
        [((False, 0.10), _host("甲", flared_left), 0), ((False, 0.35), _host("乙", compact_left), 0)]
        if idx == 0 else [((False, 0.10), _host("丙", right), 0)]
    )
    groups = [
        [C.Placed(flared_left, flared_left.box, boxes[0], origin="learned 甲")],
        [C.Placed(right, right.box, boxes[1], origin="learned 丙")],
    ]
    c._pair_horizontal_donors(["魚", "惠"], boxes, groups, None)
    assert groups[0][0].origin == "learned 乙"
    assert groups[1][0].origin == "learned 丙"


def test_keeps_top_pair_when_unpushed_and_within_style_clearance() -> None:
    left0 = _part((40, 0, 390, 800))
    left1 = _part((40, 0, 405, 800))
    right = _part((445, 0, 960, 800))

    c = _composer({"甲", "乙", "丙"})
    boxes = [(40.0, 0.0, 390.0, 800.0), (445.0, 0.0, 960.0, 800.0)]
    ranked_calls = 0

    def spy_ranked(*args, **kwargs):
        nonlocal ranked_calls
        ranked_calls += 1
        return [((False, 0.10), _host("甲", left0), 0), ((False, 0.15), _host("乙", left1), 0)]

    c._ranked = spy_ranked
    groups = [
        [C.Placed(left0, left0.box, boxes[0], origin="learned 甲")],
        [C.Placed(right, right.box, boxes[1], origin="learned 丙")],
    ]
    c._pair_horizontal_donors(["木", "公"], boxes, groups, None)
    assert ranked_calls == 0
    assert groups[0][0].origin == "learned 甲"


def test_does_not_downgrade_own_font_donor_to_foreign_fallback() -> None:
    flared_own = _part((40, 0, 340, 800), (340, 0, 440, 80))
    compact_foreign = _part((40, 0, 360, 800))
    right = _part((460, 0, 960, 800), (390, 0, 460, 80))

    c = _composer({"甲", "丙"})  # 乙 is foreign
    boxes = [(40.0, 0.0, 440.0, 800.0), (390.0, 0.0, 960.0, 800.0)]
    c._ranked = lambda op, idx, child, sibs, box, placed=False: (
        [((False, 0.10), _host("甲", flared_own), 0), ((False, 0.20), _host("乙", compact_foreign), 0)]
        if idx == 0 else [((False, 0.10), _host("丙", right), 0)]
    )
    groups = [
        [C.Placed(flared_own, flared_own.box, boxes[0], origin="learned 甲")],
        [C.Placed(right, right.box, boxes[1], origin="learned 丙")],
    ]
    c._pair_horizontal_donors(["魚", "惠"], boxes, groups, None)
    assert groups[0][0].origin == "learned 甲"


def test_considers_right_bare_glyph_when_right_hosts_are_sparse() -> None:
    left = _part((40, 0, 370, 800), (370, 700, 440, 780))
    overhanging_host = _part((460, 0, 960, 800), (350, 700, 460, 780))
    clean_glyph = _part((420, 0, 960, 800))

    c = _composer({"甲", "乙", "恵"}, glyphs={"恵": clean_glyph}, style="fangsong")
    boxes = [(40.0, 0.0, 440.0, 800.0), (350.0, 0.0, 960.0, 800.0)]
    c._ranked = lambda op, idx, child, sibs, box, placed=False: (
        [((False, 0.10), _host("甲", left), 0)]
        if idx == 0 else [((False, 0.20), _host("乙", overhanging_host), 0)]
    )
    groups = [
        [C.Placed(left, left.box, boxes[0], origin="learned 甲")],
        [C.Placed(overhanging_host, overhanging_host.box, boxes[1], origin="learned 乙")],
    ]
    c._pair_horizontal_donors(["石", "恵"], boxes, groups, None)
    assert groups[1][0].origin == "glyph 恵"


def test_lower_ranked_donor_never_gets_negative_rank_bonus() -> None:
    # An exact nested match can have a higher numeric score than a non-exact donor ranked after it;
    # clamping dr >= 0 ensures identical geometry never switches away from #0.
    left = _part((40, 0, 340, 800), (340, 0, 440, 80))
    right = _part((460, 0, 960, 800), (390, 0, 460, 80))

    c = _composer({"甲", "乙", "丙"})
    boxes = [(40.0, 0.0, 440.0, 800.0), (390.0, 0.0, 960.0, 800.0)]
    c._ranked = lambda op, idx, child, sibs, box, placed=False: (
        [((False, 0.80), _host("甲", left), 0), ((True, 0.50), _host("乙", left), 0)]
        if idx == 0 else [((False, 0.10), _host("丙", right), 0)]
    )
    groups = [
        [C.Placed(left, left.box, boxes[0], origin="learned 甲")],
        [C.Placed(right, right.box, boxes[1], origin="learned 丙")],
    ]
    c._pair_horizontal_donors(["魚", "惠"], boxes, groups, None)
    assert groups[0][0].origin == "learned 甲"


def test_repeated_horizontal_operands_skip_re_pairing() -> None:
    flared = _part((40, 0, 340, 800), (340, 0, 440, 80))
    compact = _part((40, 0, 360, 800))
    right = _part((460, 0, 960, 800), (390, 0, 460, 80))

    c = _composer({"甲", "乙", "丙"})
    boxes = [(40.0, 0.0, 440.0, 800.0), (390.0, 0.0, 960.0, 800.0)]
    c._learned_boxes = lambda op, keys, region: boxes
    c._ranked = lambda op, idx, child, sibs, box, placed=False: (
        [((False, 0.10), _host("甲", flared), 0), ((False, 0.35), _host("乙", compact), 0)]
        if idx == 0 else [((False, 0.10), _host("丙", right), 0)]
    )
    placed = c._learned("⿰", ["木", "木"], None)
    assert placed is not None
    assert placed[0].origin == "learned 甲"


def test_post_apart_gaps_applies_bounded_affine_squeeze() -> None:
    # A stroke indented at x=300 in [100, 500] moves half as far as a tip at x=500 under _apart().
    size = 100
    re = np.full(size, -1, dtype=int)
    le = np.full(size, -1, dtype=int)
    for y in range(10, 30):
        re[y] = 29   # ~295 (halfway across [100, 500])
        le[y] = 50   # ~505 (left edge of [500, 800])
    for y in range(30, 40):
        re[y] = 49   # ~495 (right edge of [100, 500])
        le[y] = 50   # ~505
    ba, bb = (100.0, 0.0, 500.0, 800.0), (500.0, 0.0, 800.0, 800.0)
    raw = C._gaps_from_edges(re, le, size)
    post = C._post_apart_gaps(re, le, ba, bb, 20.0, size)
    assert raw is not None
    # Indented rows shift by ~15u (5u from left + 10u from right); tip rows shift by ~20u.
    delta = post - raw
    assert 14.0 <= float(delta[0]) <= 16.0
    assert 19.0 <= float(delta[-1]) <= 20.5


def test_large_collision_push_triggers_search_even_below_p10_target() -> None:
    # A sharp corner collision (-35u -> push ~51u) blows up median seam even when p10 stays modest.
    colliding = _part((40, 0, 380, 800), (380, 0, 470, 50))
    clean = _part((40, 0, 410, 800))
    right = _part((460, 0, 960, 800), (425, 0, 460, 50))

    c = _composer({"甲", "乙", "丙"}, style="fangsong")
    boxes = [(40.0, 0.0, 470.0, 800.0), (425.0, 0.0, 960.0, 800.0)]
    c._ranked = lambda op, idx, child, sibs, box, placed=False: (
        [((False, 0.10), _host("甲", colliding), 0), ((False, 0.25), _host("乙", clean), 0)]
        if idx == 0 else [((False, 0.10), _host("丙", right), 0)]
    )
    groups = [
        [C.Placed(colliding, colliding.box, boxes[0], origin="learned 甲")],
        [C.Placed(right, right.box, boxes[1], origin="learned 丙")],
    ]
    c._pair_horizontal_donors(["鳥", "惠"], boxes, groups, None)
    assert groups[0][0].origin == "learned 乙"


def test_rejects_candidate_with_persistent_overlap_after_capped_squeeze() -> None:
    # Default pair clears cleanly (+64u min); alternative still overlaps after SQUEEZE-capped apart().
    left = _part((40, 0, 200, 800), (200, 720, 440, 800))
    right = _part((650, 0, 960, 800), (260, 0, 650, 80))
    overlapping_alt = _part((40, 0, 440, 800))

    c = _composer({"甲", "乙", "丙"})
    boxes = [left.box, right.box]
    c._ranked = lambda op, idx, child, sibs, box, placed=False: (
        [((False, 0.10), _host("甲", left), 0), ((False, 0.15), _host("乙", overlapping_alt), 0)]
        if idx == 0 else [((False, 0.10), _host("丙", right), 0)]
    )
    groups = [
        [C.Placed(left, left.box, boxes[0], origin="learned 甲")],
        [C.Placed(right, right.box, boxes[1], origin="learned 丙")],
    ]
    c._pair_horizontal_donors(["鳥", "惠"], boxes, groups, None)
    assert groups[0][0].origin == "learned 甲"


