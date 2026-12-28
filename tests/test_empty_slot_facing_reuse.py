"""Tests for empty-slot non-sided facing reuse and squeezed sequence-less leaf instances."""
from types import SimpleNamespace as NS

import numpy as np

from han_compose import compose as C


def _rect(x0: float, y0: float, x1: float, y1: float) -> C.Part:
    pts = np.array([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], dtype=float)
    ops = (("moveTo", 1, False),) + (("lineTo", 1, False),) * 3
    contour = C.Contour(ops=ops, light=pts, heavy=pts)
    return C.Part([contour])


def _part_with_n(box: tuple[float, float, float, float], n: int) -> C.Part:
    p = _rect(*box)
    return C.Part(p.contours * n)


def _mock_composer(*, op="⿰", index=0, node="惠", alts=None, same=(), facing=(),
                   native=(), japanese=(), excluded=(), invalid=(), counts=None,
                   boxes=None, glyphs=None, outlines=6):
    place = C.slot(op, index)
    facing_slot = C.FACING_PLACES[place]
    alts = alts or [node]
    entries = {}
    for w, hs in (same.items() if isinstance(same, dict) else [(node, same)]):
        entries[(place, w)] = [(ch, (op, w, "乙") if index == 0 else (op, "乙", w), (), index) for ch in hs]
    entries[(facing_slot, node)] = [
        (ch, (op, "甲", node) if index == 0 else (op, node, "甲"), (), 1 - index) for ch in facing
    ]
    counts = counts or {}
    boxes = boxes or {}
    glyphs = glyphs or {}
    calls = []

    def host(ch, tree, path):
        calls.append(ch)
        if ch in invalid:
            return None
        p = _part_with_n(boxes.get(ch, (0, 0, 400, 800)), counts.get(ch, outlines))
        return NS(char=ch, pieces=[p, p], whole=True)

    font = NS(own=lambda ch: ch in native, glyph=lambda ch: glyphs.get(ch), style=NS(own_hosts=False))
    c = NS(
        hosted=True,
        _index=(entries, {}),
        font=font,
        exclude=set(excluded),
        japanese=set(japanese),
        ink=lambda n: 100.0,
        alternatives=lambda n, p: list(alts),
        _host_node=host,
        _outlines=lambda n: outlines,
        _native_shapes=lambda rows: rows, _door_agrees=lambda node, char: True,
        _stretch=C.Composer._stretch,
        stroked=lambda n: False,
        _strokes_along=lambda ch, axis: C.Composer._strokes_along(c, ch, axis),
    )
    return c, calls


def test_empty_left_slot_borrows_native_right_cut():
    c, _ = _mock_composer(op="⿰", index=0, node="惠", same=(), facing="穗蟪", native="穗蟪", japanese="穗")
    res = C.Composer._ranked(c, "⿰", 0, "惠", ["龠"], (0, 0, 400, 800))
    assert [h.char for _, h, _ in res] == ["穗", "蟪"]


def test_empty_slot_skips_opposite_slot_host_snap_and_ranks_cleaner_enclosure_first():
    # R host 䃍 (i=1) borrowed into L (i=0) must not HOST_SNAP to its taller R y-bounds;
    # non-sided enclosure inner cut 鐩 (⿺1) still ranks ahead at stretch ~1.07.
    entries = {
        ("R", "㒸"): [("䃍", ("⿰", "石", "㒸"), (), 1)],
        ("⿺1", "㒸"): [("鐩", ("⿺", "辶", "㒸"), (), 1)],
    }
    boxes = {"䃍": (335, -86, 985, 800), "鐩": (568, 38, 946, 793)}
    ops = {"䃍": "⿰", "鐩": "⿺"}

    def host(ch, tree, path):
        p = _part_with_n(boxes[ch], 2)
        return NS(char=ch, pieces=[p, p], whole=(ch == "䃍"), op=ops[ch])

    font = NS(own=lambda ch: ch in boxes, glyph=lambda ch: None, style=NS(own_hosts=False))
    c = NS(
        hosted=True, _index=(entries, {}), _places={"㒸": [("R", "㒸"), ("⿺1", "㒸")]},
        font=font, exclude=set(), japanese={"䃍"}, ink=lambda n: 100.0,
        alternatives=lambda n, p: ["㒸"], _host_node=host, _outlines=lambda n: 2,
        _native_shapes=lambda rows: rows, _door_agrees=lambda node, char: True, _stretch=C.Composer._stretch,
        stroked=lambda n: False, _strokes_along=lambda ch, axis: False,
    )
    res = C.Composer._ranked(c, "⿰", 0, "㒸", ["龠"], (45, -78, 448, 774), placed=True)
    assert [h.char for _, h, _ in res] == ["鐩", "䃍"]


def test_opposite_slot_borrowed_host_does_not_snap_vertical_bounds():
    # Borrowing R 率 from 膟 (⿰月率, i=1, taller y=[-100, 813]) into L (i=0) of ⿰率遺
    # must preserve the predicted vertical bounds [-87, 795] rather than snapping to R's height.
    left_cut = _part_with_n((366, -100, 952, 813), 7)
    right_cut = _part_with_n((363, -69, 982, 793), 10)
    font = NS(own=lambda ch: True, has=lambda ch: True, glyph=lambda ch: None,
              style=NS(name="pen-writing", own_hosts=False, weighted=False, facing_least=(25.0, 20.0)))
    comp = C.Composer(font, {}, weighted=False)
    comp._learned_boxes = lambda op, keys, region: [(55.0, -87.0, 452.0, 795.0), (460.0, -69.0, 982.0, 793.0)]
    comp._host = lambda op, i, child, sibs, box, placed=False: (
        (C.Host("膟", [left_cut, left_cut], left_cut.box, 0.0, whole=True, op="⿰"), 1)
        if i == 0 else (C.Host("𨯯", [right_cut, right_cut], right_cut.box, 0.0, whole=True, op="⿰"), 1)
    )
    placed = comp._learned("⿰", ["率", "遺"], None)
    assert placed is not None
    assert placed[0].target[1] == -87.0 and placed[0].target[3] == 795.0


def test_cross_axis_host_does_not_snap_in_learned_axis():
    # A right-side ⿰ cut borrowed into a top ⿱ slot must not snap its x coordinates to the right half.
    top_cut = _part_with_n((400, 0, 950, 500), 6)
    bot_cut = _part_with_n((100, 0, 900, 300), 4)
    font = NS(own=lambda ch: True, has=lambda ch: True, glyph=lambda ch: None,
              style=NS(name="regular", own_hosts=False, weighted=False, facing_least=(24.0, 20.0)))
    comp = C.Composer(font, {}, weighted=False)
    comp._learned_boxes = lambda op, keys, region: [(100.0, 300.0, 900.0, 800.0), (100.0, 0.0, 900.0, 280.0)]
    comp._host = lambda op, i, child, sibs, box, placed=False: (
        (C.Host("穗", [top_cut, top_cut], top_cut.box, 0.0, whole=True, op="⿰"), 1)
        if i == 0 else (C.Host("慈", [bot_cut, bot_cut], bot_cut.box, 0.0, whole=True, op="⿱"), 1)
    )
    placed = comp._learned("⿱", ["惠", "心"], None)
    assert placed is not None
    assert placed[0].target[0] == 100.0 and placed[0].target[2] == 900.0


def test_excluded_or_uncut_left_slot_borrows_native_right_cut():
    c, _ = _mock_composer(
        op="⿰", index=0, node="惠", same="𬺡𮋍", facing="穗",
        native="𬺡𮋍穗", japanese="穗", excluded="𬺡", invalid="𮋍",
    )
    res = C.Composer._ranked(c, "⿰", 0, "惠", ["龠"], (0, 0, 400, 800))
    assert [h.char for _, h, _ in res] == ["穗"]


def test_empty_top_slot_borrows_native_bottom_cut():
    c, _ = _mock_composer(
        op="⿱", index=0, node="惠", same=(), facing="蕙",
        native="蕙", japanese="蕙", boxes={"蕙": (0, 0, 800, 400)},
    )
    res = C.Composer._ranked(c, "⿱", 0, "惠", ["心"], (0, 0, 800, 400))
    assert [h.char for _, h, _ in res] == ["蕙"]


def test_empty_right_slot_does_not_borrow_from_sided_left():
    c, calls = _mock_composer(op="⿰", index=1, node="木", same=(), facing="林", native="林", japanese="林")
    res = C.Composer._ranked(c, "⿰", 1, "木", ["甲"], (500, 0, 900, 800))
    assert res == [] and calls == []


def test_positional_alternative_wins_before_empty_slot_rescue():
    c, _ = _mock_composer(
        op="⿰", index=0, node="人", alts=["人", "亻"],
        same={"人": (), "亻": ("休",)}, facing="仙", native="休仙", japanese="休仙",
    )
    res = C.Composer._ranked(c, "⿰", 0, "人", ["木"], (0, 0, 350, 800))
    assert [h.char for _, h, _ in res] == ["休"]


def test_empty_slot_rescue_allows_brush_extra_outlines_and_rejects_short_cuts():
    # Brush font: standalone 惠 has 6 outlines, 穗 right cut has 7 (+1 <= EXTRA_OUTLINES); 缺 has 3 (< 0.75*6).
    c, _ = _mock_composer(
        op="⿰", index=0, node="惠", same=(), facing="穗缺",
        native="穗缺", japanese="穗缺", counts={"穗": 7, "缺": 3}, outlines=6,
    )
    res = C.Composer._ranked(c, "⿰", 0, "惠", ["龠"], (0, 0, 400, 800))
    assert [h.char for _, h, _ in res] == ["穗"]


def test_empty_slot_rescue_rejects_excessive_stretch():
    # Borrowed flat cut (800x200) into tall left slot (300x800) exceeds STRETCH and must not abort learned().
    c, _ = _mock_composer(
        op="⿰", index=0, node="惠", same=(), facing="穗",
        native="穗", japanese="穗", boxes={"穗": (0, 0, 800, 200)},
    )
    res = C.Composer._ranked(c, "⿰", 0, "惠", ["龠"], (0, 0, 300, 800))
    assert res == []


def test_empty_slot_rescue_skips_parallel_strokes_along_axis():
    # Two horizontal bars (二) have all contours running along x (axis=0) -> must not borrow from R.
    bar1 = _rect(100, 600, 900, 660)
    bar2 = _rect(100, 200, 900, 260)
    er = C.Part(bar1.contours + bar2.contours)
    c, calls = _mock_composer(
        op="⿰", index=0, node="二", same=(), facing="仁",
        native="二仁", japanese="仁", glyphs={"二": er}, outlines=2,
    )
    res = C.Composer._ranked(c, "⿰", 0, "二", ["爲"], (0, 0, 400, 800))
    assert res == [] and calls == []


def test_squeezed_sequenceless_leaf_uses_non_sided_instance():
    # Standalone 惠 is square (1000x1000), placed in tall box (400x800, stretch=2.0 > STRETCH).
    # It has no sequence, so _node must fall back to _instance("惠", region) from R host 穗.
    square_hui = _part_with_n((0, 0, 1000, 1000), 6)
    tall_cut = _part_with_n((450, 0, 900, 850), 7)
    host_tree = ("⿰", "禾", "惠")

    font = NS(
        own=lambda ch: ch in {"惠", "穗"},
        has=lambda ch: ch in {"惠", "穗"},
        glyph=lambda ch: square_hui if ch == "惠" else None,
        style=NS(name="fangsong", own_hosts=False, weighted=False),
    )
    comp = C.Composer(font, {"穗": "⿰禾惠"}, weighted=False)
    comp._host_node = lambda ch, tree, path: NS(char=ch, pieces=[tall_cut, tall_cut], whole=True) if ch == "穗" else None

    placed = comp._node("惠", (50, 0, 450, 850), at_root=False)
    assert len(placed) == 1
    assert placed[0].origin == "instance 穗"
    assert placed[0].target == (50, 0, 450, 850)

    # At root, standalone glyph must remain untouched even if region is narrow.
    root_placed = comp._node("惠", (50, 0, 450, 850), at_root=True)
    assert root_placed[0].origin == "glyph 惠"
