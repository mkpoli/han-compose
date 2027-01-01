"""Unit tests for overlapping-stroke `㇯` subtraction on fused contours."""

from __future__ import annotations

import numpy as np
import pytest

from han_compose import compose as C
from han_compose import kanjivg_cuts as K
from han_compose import overlap_subtract

requires_overlap = pytest.mark.skipif(
    not overlap_subtract.available(),
    reason="optional [overlap] dependencies not installed",
)


def _rect_contour(x0: float, y0: float, x1: float, y1: float) -> C.Contour:
    """Clockwise rectangle contour (ink on right)."""
    pts = np.array([[x0, y0], [x0, y1], [x1, y1], [x1, y0]], dtype=float)
    ops = [("moveTo", 1, False)] + [("lineTo", 1, False)] * 3
    return C.Contour(ops=ops, light=pts, heavy=C._grown(pts, (20.0, 20.0)), width=(80.0, 80.0))


def _dummy_font(static: bool = True):
    class DummyFont:
        def __init__(self) -> None:
            self.static = static
            self.stem = ((80.0, 120.0), (80.0, 120.0))
            self.grow_y = 0.0

    return DummyFont()


@requires_overlap
def test_subtract_strokes_on_fused_cross_keeps_unbroken_vertical():
    """Subtracting the horizontal bar from a fused '+' (十) leaves the vertical unbroken."""
    from shapely.geometry import box
    from shapely.ops import unary_union

    horiz = box(100, 460, 900, 540)
    vert = box(460, 100, 540, 900)
    fused = unary_union([horiz, vert])
    pts = np.asarray(fused.exterior.coords[:-1], dtype=float)
    # Orient CW (ink on right)
    if np.sum(pts[:, 0] * np.roll(pts[:, 1], -1) - np.roll(pts[:, 0], -1) * pts[:, 1]) > 0:
        pts = pts[::-1]
    ops = [("moveTo", 1, False)] + [("lineTo", 1, False)] * (len(pts) - 1)
    fused_ct = C.Contour(ops=ops, light=pts, heavy=C._grown(pts, (20.0, 20.0)), width=(80.0, 80.0))

    guides = [
        np.array([[100.0, 500.0], [900.0, 500.0]]),  # 0: horizontal (drop)
        np.array([[500.0, 900.0], [500.0, 100.0]]),  # 1: vertical (keep)
    ]
    kept = overlap_subtract.subtract_strokes([fused_ct], guides, {0}, _dummy_font())
    assert kept is not None and len(kept) == 1
    out_poly = overlap_subtract._contours_to_polygon(kept)
    inter = out_poly.intersection(vert).area
    union = out_poly.area + vert.area - inter
    assert inter / union > 0.96
    # Heavy master was synthesized cleanly with matching point count.
    assert kept[0].heavy.shape == kept[0].light.shape


def test_subtraction_preserves_host_glyph_frame_position():
    """㇯土丨 must keep 土's two bars at their original lower-middle y positions instead of
    stretching them vertically to fill the full em box like a standalone 二."""
    from types import SimpleNamespace

    from han_compose import kanjivg_cuts as K

    # 土: vertical 丨 spans y=[0, 800], middle 一 at y=[420, 480], bottom 一 at y=[0, 60].
    vert = _rect_contour(460, 0, 540, 800)
    mid = _rect_contour(200, 420, 800, 480)
    bot = _rect_contour(100, 0, 900, 60)
    glyph = C.Part([mid, vert, bot])

    c = C.Composer(
        SimpleNamespace(
            glyph=lambda ch: glyph if ch == "土" else None,
            own=lambda ch: ch == "土",
            has=lambda ch: ch == "土",
            face=(0.0, 0.0, 1000.0, 800.0),
            stem=((60.0, 100.0), (60.0, 100.0)),
            static=False,
            grow_y=0.0,
        ),
        {},
        weighted=False,
    )
    cutter = object.__new__(K.Cutter)
    cutter.c = c
    cutter._bases_of = {}
    root = K.Group("土", None, [0, 1, 2])
    cutter.entries = {"土": K.Entry(root, ["M200 450 L800 450", "M500 0 L500 800", "M100 30 L900 30"], ["㇐", "㇑", "㇐"])}
    cutter._owners = {"土": [{0}, {1}, {2}]}
    c.kvg = cutter

    placed = c.compose("㇯土丨")
    assert len(placed) == 1
    assert not placed[0].cut
    # The source frame must be 土's full box (y_max=800), not the surviving bars' box (y_max=480).
    assert placed[0].source == glyph.box
    out_ys = np.concatenate([pts[:, 1] for pts in placed[0].contours()])
    # Surviving middle bar stays near y=480 (well below y=800), NOT stretched up to 800!
    assert out_ys.max() < 520.0


@requires_overlap
def test_split_bent_stroke_contour_keeps_top_bar_when_removing_left_vertical():
    """When a bent stroke (㇕b, top + right) is split across a fused ┏ contour and a separate
    right vertical (as in Noto Serif 口), `owners` must credit ┏ with both strokes so `㇯口丨`
    removes only the left vertical and preserves the top horizontal."""
    from types import SimpleNamespace

    from shapely.geometry import box
    from shapely.ops import unary_union

    from han_compose import kanjivg_cuts as K

    def poly_to_ct(poly):
        pts = np.asarray(poly.exterior.coords[:-1], dtype=float)
        if np.sum(pts[:, 0] * np.roll(pts[:, 1], -1) - np.roll(pts[:, 0], -1) * pts[:, 1]) > 0:
            pts = pts[::-1]
        ops = [("moveTo", 1, False)] + [("lineTo", 1, False)] * (len(pts) - 1)
        return C.Contour(ops=ops, light=pts, heavy=C._grown(pts, (20.0, 20.0)), width=(60.0, 60.0))

    # Fused ┏ contour (left vertical + top horizontal), separate right vertical, separate bottom horizontal.
    top_left = poly_to_ct(unary_union([box(160, 0, 230, 720), box(160, 660, 820, 720)]))
    right_v = poly_to_ct(box(760, 0, 840, 720))
    bot_h = poly_to_ct(box(180, 60, 820, 120))
    glyph = C.Part([bot_h, right_v, top_left])

    c = C.Composer(
        SimpleNamespace(
            glyph=lambda ch: glyph if ch == "口" else None,
            own=lambda ch: ch == "口",
            has=lambda ch: ch == "口",
            face=(0.0, 0.0, 1000.0, 800.0),
            stem=((60.0, 100.0), (60.0, 100.0)),
            static=False,
            grow_y=0.0,
        ),
        {},
        weighted=False,
    )
    cutter = object.__new__(K.Cutter)
    cutter.c = c
    cutter._owners = {}
    cutter._bases_of = {}
    root = K.Group("口", None, [0, 1, 2])
    cutter.entries = {
        "口": K.Entry(
            root,
            ["M20 15 L20 90", "M20 15 L85 15 L85 90", "M20 85 L85 85"],
            ["㇑", "㇕b", "㇐b"],
        )
    }
    c.kvg = cutter

    owners = cutter.owners("口")
    assert owners is not None and owners[2] == {0, 1}
    placed = c.compose("㇯口丨")
    assert len(placed) == 1 and not placed[0].cut
    # Surviving contours must include the top horizontal near y=690 (not dropped with left 丨!).
    assert any(ct.box[3] > 650.0 and (ct.box[2] - ct.box[0]) > 400.0 for ct in placed[0].part.contours)


def test_frame_wall_vertical_distinguishes_central_spine_as_in_car():
    """A character with two ㇑ strokes where one immediately precedes ㇕ (the left wall of an
    inner frame, as in 車) selects the other standalone vertical spine for unindexed `㇯車丨`."""
    from types import SimpleNamespace

    from han_compose import kanjivg_cuts as K

    cutter = object.__new__(K.Cutter)
    cutter.c = SimpleNamespace(sequences={})
    root = K.Group("車", None, list(range(7)))
    cutter.entries = {
        "車": K.Entry(
            root,
            ["M0 0 L10 0"] * 7,
            ["㇐", "㇑", "㇕a", "㇐a", "㇐a", "㇐", "㇑"],
        )
    }
    assert cutter.inner_vertical_index("車") == 2


@requires_overlap
def test_allow_partial_drop_keeps_shared_contour_when_another_contour_dropped_the_stroke():
    """When a dropped stroke's main ink already lived in a purely-dropped contour (e.g. fangsong
    刃's 丶), `allow_partial_drop=True` allows the shared contour to survive even if the dropped
    guide claims zero pixels inside it."""
    from shapely.geometry import box

    bar = box(200, 100, 300, 900)
    pts = np.asarray(bar.exterior.coords[:-1], dtype=float)
    if np.sum(pts[:, 0] * np.roll(pts[:, 1], -1) - np.roll(pts[:, 0], -1) * pts[:, 1]) > 0:
        pts = pts[::-1]
    ops = [("moveTo", 1, False)] + [("lineTo", 1, False)] * (len(pts) - 1)
    ct = C.Contour(ops=ops, light=pts, heavy=C._grown(pts, (20.0, 20.0)), width=(80.0, 80.0))

    guides = [
        np.array([[250.0, 900.0], [250.0, 100.0]]),  # 0: surviving bar
        np.array([[700.0, 500.0], [760.0, 440.0]]),  # 1: dropped dot outside this contour
    ]
    assert overlap_subtract.subtract_strokes([ct], guides, {1}, _dummy_font(), allow_partial_drop=False) is None
    kept = overlap_subtract.subtract_strokes([ct], guides, {1}, _dummy_font(), allow_partial_drop=True)
    assert kept is not None and len(kept) == 1


@requires_overlap
def test_subtract_strokes_on_fused_t_keeps_unbroken_host_bar():
    """Subtracting the vertical stem from a fused 'T' (丁) leaves the top bar unbroken."""
    from shapely.geometry import box
    from shapely.ops import unary_union

    top = box(100, 760, 900, 840)
    stem = box(460, 100, 540, 800)
    fused = unary_union([top, stem])
    pts = np.asarray(fused.exterior.coords[:-1], dtype=float)
    if np.sum(pts[:, 0] * np.roll(pts[:, 1], -1) - np.roll(pts[:, 0], -1) * pts[:, 1]) > 0:
        pts = pts[::-1]
    ops = [("moveTo", 1, False)] + [("lineTo", 1, False)] * (len(pts) - 1)
    fused_ct = C.Contour(ops=ops, light=pts, heavy=C._grown(pts, (20.0, 20.0)), width=(80.0, 80.0))

    guides = [
        np.array([[100.0, 800.0], [900.0, 800.0]]),  # 0: top bar (keep)
        np.array([[500.0, 800.0], [500.0, 100.0]]),  # 1: vertical stem (drop)
    ]
    kept = overlap_subtract.subtract_strokes([fused_ct], guides, {1}, _dummy_font())
    assert kept is not None and len(kept) == 1
    out_poly = overlap_subtract._contours_to_polygon(kept)
    inter = out_poly.intersection(top).area
    union = out_poly.area + top.area - inter
    assert inter / union > 0.96


def _composer(char, contours, paths, types, sequence=None):
    font = _dummy_font()
    glyphs = {char: C.Part(contours), "一": C.Part([_rect_contour(0, 360, 800, 440)])}
    font.glyph = glyphs.get
    font.has = font.own = glyphs.__contains__
    c = C.Composer(font, {char: sequence} if sequence else {}, weighted=False, reuse=False)
    c.kvg = K.Cutter(c)
    c.kvg.entries = {char: K.Entry(K.Group(char, None, list(range(len(paths)))), paths, types)}
    return c


def _frame(char="口"):
    outer = _rect_contour(0, 0, 800, 800)
    holes = [(80, 720)] if char == "口" else [(80, 360), (440, 720)]
    contours = []
    for low, high in holes:
        counter = _rect_contour(80, low, 720, high)
        counter.light = counter.light[::-1]
        counter.heavy = counter.heavy[::-1]
        contours.append(counter)
    paths = ["M0 0L0 90", "M0 0L90 0L90 90", "M0 90L90 90"]
    if char == "日":
        paths.insert(2, "M0 45L90 45")
    return _composer(char, [*contours, outer], paths, ["㇑", "㇕b"] + ["㇐a"] * len(holes))


def test_counter_and_outer_have_the_same_owners_even_when_the_counter_comes_first():
    k = _frame().kvg
    assert k.owners("口") == [{0, 1, 2}, {0, 1, 2}]
    assert k.less("口", "一") is None
    assert k.taken("口") == {}


def test_missing_geometry_keeps_the_mask(monkeypatch):
    monkeypatch.setattr(overlap_subtract, "available", lambda: False)
    assert any(item.cut for item in _frame().compose("㇯口一"))


@requires_overlap
def test_closed_frame_loses_only_the_bottom_and_keeps_both_sides():
    from shapely.geometry import Point

    placed = _frame().compose("㇯口一")
    assert len(placed) == 1 and not placed[0].cut
    ink = overlap_subtract._contours_to_polygon(placed[0].part.contours)
    assert ink.geom_type == "Polygon" and not ink.interiors
    assert not ink.contains(Point(400, 40))
    for point in [(40, 200), (400, 760), (760, 200)]:
        assert ink.contains(Point(point))


@requires_overlap
def test_fused_corner_loses_left_side_and_preserves_native_bottom_and_master():
    from shapely.geometry import Point

    pts = np.array([[0, 0], [0, 800], [800, 800], [800, 0], [720, 0], [720, 720], [80, 720], [80, 0]], float)
    corner = C.Contour([("moveTo", 1, False)] + [("lineTo", 1, False)] * 7, pts, C._grown(pts, (14, 9)))
    bottom = _rect_contour(40, 0, 760, 80)
    entry = _frame().kvg.entries["口"]
    c = _composer("口", [corner, bottom], entry.d, entry.types)
    c.font.static = False
    assert c.kvg.owners("口") == [{0, 1}, {2}]
    assert c.kvg.less("口", "丨") is None
    kept = c._without("口", "丨").contours
    assert kept[0] is bottom
    ink = overlap_subtract._contours_to_polygon(kept)
    assert not ink.contains(Point(40, 400))
    assert all(ink.contains(Point(p)) for p in [(400, 760), (760, 400), (400, 40)])
    rebuilt = kept[1]
    assert C._signed_area(rebuilt.light) < 0
    i, = np.flatnonzero((rebuilt.light == [800, 800]).all(axis=1))
    np.testing.assert_allclose(rebuilt.heavy[i], corner.heavy[2])
    for y in (720, 800):
        edge = rebuilt.heavy[rebuilt.light[:, 1] == y, 1]
        assert len(edge) == 2 and np.ptp(edge) == 0


@pytest.mark.parametrize("index", [1, 2])
@requires_overlap
def test_indexed_fused_day_removes_the_requested_bar(index):
    from shapely.geometry import Point, Polygon

    placed = _frame("日").compose(f"㇯[{index}]日一")
    assert len(placed) == 1 and not placed[0].cut
    contours = placed[0].part.contours
    ink = overlap_subtract._contours_to_polygon(contours)
    assert ink.contains(Point(400, 760))
    assert ink.contains(Point(400, 400)) == (index == 2)
    assert ink.contains(Point(400, 40)) == (index == 1)
    assert len(ink.interiors) == 1
    assert sorted(np.sign(C._signed_area(t.light)) for t in contours) == [-1, 1]
    for t in contours:
        assert t.width == (80, 80) and t.light.shape == t.heavy.shape
        assert Polygon(t.heavy).is_valid


def test_index_precedes_sequence_matching_and_counts_matching_stroke_types_only():
    bars = [_rect_contour(0, y, 800, y + 60) for y in (740, 370, 0)]
    c = _composer("日", bars, ["M0 0"] * 4, ["㇑", "㇕a", "㇐a", "㇐b"], "⿴囗一")
    c.kvg._owners["日"] = [{0, 1}, {2}, {3}]
    assert c.kvg.less("日", "一") is None
    assert c.compose("㇯[1]日一")[0].part.contours == [bars[0], bars[2]]
    assert c.compose("㇯[2]日一")[0].part.contours == bars[:2]
    for index in (0, 3):
        assert any(item.cut for item in c.compose(f"㇯[{index}]日一"))


def test_second_sweep_is_the_fourth_stroke_of_pig():
    contours = [_rect_contour(x, 0, x + 50, 800) for x in range(0, 700, 100)]
    c = _composer("豕", contours, ["M0 0"] * 7, list("㇐㇒㇁㇒㇒㇒㇏"))
    c.kvg._owners["豕"] = [{i} for i in range(7)]
    assert c.kvg.less("豕", "丿") is None
    assert c.compose("㇯[2]豕丿")[0].part.contours == contours[:3] + contours[4:]


def test_index_of_repeated_components_is_chosen_before_cleanliness():
    left, right = _rect_contour(0, 0, 300, 800), _rect_contour(500, 0, 800, 800)
    c = _composer("林", [left, right], ["M0 0"] * 4, [])
    c.kvg.entries["林"].root = K.Group("林", None, groups=[
        K.Group("木", "left", [0, 1]), K.Group("木", "right", [2, 3])
    ])
    c.kvg._owners["林"] = [{0, 1}, {2, 3}]
    assert c.kvg.less("林", "木", 1).contours == [right]
    assert c.kvg.less("林", "木", 2).contours == [left]
    c.kvg._owners["林"] = [{0, 1, 4}, {2, 3}]
    assert c.kvg.less("林", "木", 1) is None


def test_vertical_requires_a_distinct_frame_side_without_an_index():
    centre, frame, right = [_rect_contour(x, 0, x + 60, 800) for x in (370, 0, 740)]
    c = _composer("山", [centre, frame, right], ["M0 0"] * 3, ["㇑a", "㇄a", "㇑"], "⿶凵丨")
    c.kvg.entries["凵"] = K.Entry(K.Group("凵", None, [0, 1]), ["M0 0"] * 2, ["㇄a", "㇑"])
    c.kvg.entries["丨"] = K.Entry(K.Group("丨", None, [0]), ["M0 0"], ["㇑"])
    c.kvg._owners["山"] = [{0}, {1}, {2}]
    assert c.kvg.less("山", "丨") is None
    assert c.kvg.inner_vertical_index("山") == 1
    c.kvg.entries["山"].types[0] = "㇑"
    assert c.kvg.inner_vertical_index("山") is None


def test_long_sweep_outweighs_the_short_bend_inside_a_neighbour():
    left, right = _rect_contour(0, 0, 560, 800), _rect_contour(570, 0, 800, 800)
    paths = ["M50 0L50 90", "M46 0L47 1L48 2L49 3L50 4L0 90"]
    c = _composer("豕", [left, right], paths, ["㇑", "㇒"])
    # The sweep spends most of its length on the left despite its many short initial segments.
    assert c.kvg.owners("豕") == [{1}, {0}]


@requires_overlap
def test_reversed_static_winding_grows_ink_and_shrinks_the_counter_when_balanced():
    from shapely.geometry import Polygon

    c = _frame("日")
    for contour in c.font.glyph("日").contours:
        contour.light = contour.light[::-1]
        contour.heavy = contour.heavy[::-1]
    part = c._without("日", "一", 1)
    outer, hole = part.contours
    assert C._signed_area(outer.heavy) > C._signed_area(outer.light) > 0
    assert C._signed_area(hole.light) < C._signed_area(hole.heavy) < 0
    c.font.width = lambda density, axis: 65.0
    placed = C.Placed(part, part.box, (0, 0, 400, 800), native=c.ink("日"))
    c._balance([placed])
    assert placed.weight[0] > 0
    edge, counter = placed.contours()
    assert Polygon(edge, [counter]).is_valid


@requires_overlap
def test_taken_overlap_emits_compact_cuts_aliases_and_indexed_keys():
    c = _frame("日")
    ov = c.kvg.taken_overlap("日")
    assert "㇐@1" in ov and "㇐@2" in ov
    assert ov["一@1"] == "㇐@1" and ov["一@2"] == "㇐@2"
    assert ov["丨"] == "㇑"
    untouched, cut = ov["㇐@1"]
    assert untouched == [] and len(cut) >= 1


@requires_overlap
def test_taken_overlap_preserves_untouched_indices_for_fused_variable_corner():
    pts = np.array([[0, 0], [0, 800], [800, 800], [800, 0], [720, 0], [720, 720], [80, 720], [80, 0]], float)
    corner = C.Contour([("moveTo", 1, False)] + [("lineTo", 1, False)] * 7, pts, C._grown(pts, (14, 9)))
    bottom = _rect_contour(40, 0, 760, 80)
    entry = _frame().kvg.entries["口"]
    c = _composer("口", [corner, bottom], entry.d, entry.types)
    c.font.static = False
    gone = c.kvg.taken("口")
    assert "一" in gone and "丨" not in gone
    ov = c.kvg.taken_overlap("口", already=set(gone))
    assert "一" not in ov and "㇐" not in ov
    assert "㇑" in ov and ov["丨"] == "㇑"
    untouched, cut = ov["㇑"]
    assert untouched == [1] and len(cut) >= 1


@requires_overlap
def test_char_record_exports_lo_and_omits_when_overlap_unavailable(monkeypatch):
    from han_compose import web_export as W

    c = _frame("日")
    rec = W.char_record(c, "日", [], {}, {})
    lo = rec["G"].get("lo")
    assert lo is not None
    assert "㇐@1" in lo and "㇐@2" in lo
    assert lo["一@1"] == "㇐@1"
    assert "p" in lo["㇐@1"] and "b" in lo["㇐@1"]

    monkeypatch.setattr(overlap_subtract, "available", lambda: False)
    rec_off = W.char_record(c, "日", [], {}, {})
    assert "lo" not in rec_off["G"]


def test_unclaimed_contour_reclaims_marginally_overlapping_stroke_from_frame():
    # A closed 口 frame plus a standalone lower-right stroke whose KanjiVG guide sits slightly
    # high and clips the lower-right corner of 口: the unclaimed contour should reclaim it.
    outer = _rect_contour(200, 300, 800, 580)
    counter = _rect_contour(280, 370, 720, 510)
    counter.light = counter.light[::-1]
    counter.heavy = counter.heavy[::-1]
    tick = _rect_contour(620, 120, 900, 260)
    paths = [
        "M24 5L24 55",
        "M26 5L76 5L76 55",
        "M26 55L76 55",
        "M68 45L85 75",
    ]
    c = _composer("哀", [counter, outer, tick], paths, ["㇑", "㇕b", "㇐b", "㇒"])
    owners = c.kvg.owners("哀")
    assert owners is not None
    assert owners[0] == {0, 1, 2}
    assert owners[1] == {0, 1, 2}
    assert owners[2] == {3}


@requires_overlap
def test_thin_upper_arm_goes_with_its_heavy_foot():
    from shapely.geometry import Point, Polygon
    from shapely.ops import unary_union

    # 又: ㇇ along the top and down to the left, crossed by a ㇏ that starts at the bar's left end.
    hook = Polygon([(100, 800), (720, 800), (720, 750), (180, 80), (100, 150), (590, 740), (100, 740)])
    leg = Polygon([(100, 770), (130, 800), (440, 440), (620, 270), (1000, 120), (980, 60), (700, 20), (380, 400)])
    ink = unary_union([hook, leg])
    guides = [np.array([[100, 770], [680, 770], [130, 120]], float), np.array([[110, 780], [420, 410], [640, 190], [960, 80]], float)]
    font = _dummy_font()
    fused = overlap_subtract._polygon_to_contours(ink, font, [_rect_contour(100, 20, 1000, 800)])
    kept = overlap_subtract._contours_to_polygon(overlap_subtract.subtract_strokes(fused, guides, {1}, font))
    arm = Point(235, 620)
    assert ink.contains(arm)
    assert not kept.contains(arm)
    assert all(kept.contains(Point(p)) for p in ((400, 770), (560, 640), (200, 180)))


@requires_overlap
def test_an_arm_is_taken_only_where_nothing_else_goes():
    from shapely.geometry import box
    from shapely.ops import unary_union

    ink = unary_union([box(0, -10, 200, 10), box(170, -100, 190, 100)])
    kept = ink.difference(box(0, -10, 50, 10))
    guides = [np.array([[0.0, 0.0], [200.0, 0.0]]), np.array([[180.0, -100.0], [180.0, 100.0]])]
    only = overlap_subtract._only_an_arm
    assert only(kept, kept.difference(box(60, -10, 168, 10)), guides, {0}, ink)
    # The crossing belongs to the upright too, and many specks are no speck.
    assert not only(kept, kept.difference(box(100, -10, 196, 10)), guides, {0}, ink)
    specks = [box(177.5, -90 + 9 * i, 182.5, -85 + 9 * i) for i in range(20)]
    assert not only(kept, kept.difference(unary_union([box(60, -10, 168, 10), *specks])), guides, {0}, ink)
    # Two crossings given away in part are as bad as one.
    posts = [box(76, -20, 84, 20), box(136, -20, 144, 20)]
    crossed = unary_union([ink, *posts])
    left = crossed.difference(box(0, -10, 50, 10))
    lines = [*guides, np.array([[80.0, -20.0], [80.0, 20.0]]), np.array([[140.0, -20.0], [140.0, 20.0]])]
    assert not only(left, left.difference(box(60, -3, 168, 5)), lines, {0}, crossed)
    for nothing in (np.empty((0, 2)), np.full((2, 2), np.nan), np.array([[7.0, 5.0], [7.0, 5.0]])):
        assert not only(kept, kept.difference(box(60, -10, 168, 10)), [nothing, guides[1]], {0}, ink)
    # A bar beside the gone one does not go on in it, though the line lies on it (捧 less its lower 一).
    beside = unary_union([ink, box(0, 40, 200, 60)])
    left = beside.difference(box(0, -10, 168, 10))
    line = [np.array([[0.0, 44.0], [200.0, 44.0]]), guides[1]]
    assert not only(left, left.difference(box(60, 40, 168, 60)), line, {0}, beside)


@requires_overlap
def test_a_splinter_goes_only_beside_the_cut():
    from shapely.geometry import Point, Polygon, box
    from shapely.ops import unary_union

    bar, gone = box(0, 0, 400, 40), box(400, -100, 440, 140)
    beside = Polygon([(385, 40), (400, 40), (400, 58)])
    serif = Polygon([(0, 40), (15, 40), (0, 58)])
    kept = unary_union([bar, beside, serif])
    left = overlap_subtract._without_spurs(kept, unary_union([kept, gone]))
    assert not left.contains(Point(398, 48))
    assert left.contains(Point(2, 48)) and left.contains(Point(395, 20))
    # A taper that reaches the next stroke is the bar going on.
    joined = unary_union([bar, Polygon([(400, 10), (400, 30), (430, 20)]), box(430.5, -100, 480, 140)])
    assert overlap_subtract._without_spurs(joined, unary_union([joined, box(400, 21, 430, 140)])).contains(Point(405, 20))
    # Nor is a hairline longer than a stroke is wide, and what stood apart cuts no edge.
    hair = unary_union([box(0, 0, 40, 400), box(40, 200, 140, 202)])
    assert overlap_subtract._without_spurs(hair, unary_union([hair, box(140, 180, 180, 240)])).contains(Point(135, 201))
    apart = unary_union([bar, serif])
    assert overlap_subtract._without_spurs(apart, unary_union([apart, box(-40, 10, -0.5, 60)])).equals(apart)
    # A thin stroke that ends at the cut is no splinter.
    thin = unary_union([box(0, 0, 40, 400), box(40, 200, 400, 208)])
    assert overlap_subtract._without_spurs(thin, unary_union([thin, gone.buffer(100)])).equals(thin)


@requires_overlap
def test_an_arm_that_is_another_strokes_is_known_by_its_line():
    from shapely.geometry import box
    from shapely.ops import unary_union

    # Two bars; the line of the lower one lies just under the upper bar (挿).
    upper, lower = box(0, 300, 400, 340), box(0, 200, 400, 240)
    ink = unary_union([upper, lower, box(180, 0, 220, 400)])
    guides = [np.array([[0.0, 345.0], [400.0, 345.0]]), np.array([[0.0, 285.0], [400.0, 285.0]]), np.array([[200.0, 400.0], [200.0, 0.0]])]
    bares = overlap_subtract._bares_another
    assert bares(ink, ink.difference(box(220, 300, 400, 340)), guides, {1}, ink)
    assert not bares(ink, ink.difference(box(220, 200, 400, 240)), guides, {1}, ink)
    # Two short ends do not add up across a gap in the line.
    ends = np.array([[230.0, 345.0], [250.0, 345.0], [np.nan, np.nan], [350.0, 345.0], [370.0, 345.0]])
    assert not bares(ink, ink.difference(box(220, 300, 400, 340)), [ends, *guides[1:]], {1}, ink)
