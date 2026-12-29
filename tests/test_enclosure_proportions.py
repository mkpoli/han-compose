"""The enclosure and vertical-stack rules ported from the JS engine."""

from types import SimpleNamespace

import numpy as np

from han_compose import compose as C
from han_compose.yen_forms import draws_yen, jiong_lid, opened_room, yen_cells, yen_spread, yen_twin


def rectangle(x0, y0, x1, y1):
    points = np.array([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], dtype=float)
    ops = [("moveTo", 1, False)] + [("lineTo", 1, False)] * 3
    return C.Part([C.Contour(ops=ops, light=points, heavy=points)])


def placed(box, origin="glyph"):
    return C.Placed(rectangle(*box), box, box, origin=origin)


def test_wide_band_stretch_widens_square_glyphs_but_not_skinny_strokes():
    band = (0, 0, 800, 200)
    assert C._wide_band_stretch((60, -80, 940, 840), band) == max(C.STRETCH, C.CELL_STRETCH)
    assert C._wide_band_stretch((450, 0, 550, 800), band) == C.STRETCH


def test_learned_falls_back_to_the_own_glyph_when_a_host_cut_exceeds_stretch():
    bar = rectangle(100, 420, 900, 500)
    frame = rectangle(120, -60, 880, 760)
    font = SimpleNamespace(glyph={"一": bar, "冂": frame}.get, own=lambda _: True, stem=((80, 80), (80, 80)))
    c = SimpleNamespace(
        font=font, exclude=set(), face=(0, -120, 1000, 880), reuse=False, standalone=None, hosted=True,
        _learned_boxes=lambda op, keys, region: [(120, 330, 880, 415), (180, -55, 840, 295)],
        _host=lambda op, i, child, siblings, box, **kw: (
            (C.Host("元", [rectangle(320, 640, 680, 730)], (0, 0, 100, 100), 0), 0) if i == 0 else None),
        _node=lambda child, box: [C.Placed(rectangle(*box), box, box, origin=f"glyph {child}")],
        _split_frame=lambda *args: None,
        _narrow_row=lambda *args: False,
        _kin=lambda *args: None,
        _space=lambda *args: None,
        _stretch=C.Composer._stretch,
        ink=lambda _: 1.0,
    )
    drawn = C.Composer._learned(c, "⿱", ["一", "冂"], None)
    assert drawn is not None
    top = next(p for p in drawn if p.origin == "glyph 一")
    assert top.target[3] - top.target[1] < 110
    frame_part = next(p for p in drawn if p.origin == "glyph 冂")
    assert frame_part.target[2] - frame_part.target[0] > 600


def test_covering_enclosure_shrinks_the_room_and_caps_flat_inner_glyphs(monkeypatch):
    room = (100, 100, 800, 800)
    expected_room = C._shrunk(room, C.OPENING_SHARE)
    seen = []
    fitted_rooms = []

    def node(child, box):
        seen.append((child, box))
        return [C.Placed(rectangle(*box), box, box, origin=f"glyph {child}")]

    c = SimpleNamespace(font=SimpleNamespace(stem=((80, 80), (80, 80))), exclude=set(),
                        _node=node, _room=lambda op, outer, region: room,
                        _split_frame=lambda *args: None, hosted=False,
                        _jiong_bar_inner=lambda *args: None,
                        _lower_right_frame=lambda *args: None)
    monkeypatch.setattr(C, "_fit_inside",
                        lambda outer, inner, region, stem, **kw: fitted_rooms.append(kw.get("room")) or True)
    C.Composer._shares(c, "⿵", ["𰀃", "亠"], (0, 0, 1000, 1000))
    assert seen[1][1] == expected_room
    assert fitted_rooms == [expected_room]
    flat = C.Placed(rectangle(50, 370, 950, 660), (50, 370, 950, 660), expected_room)
    C._cap_flat_inner([flat], expected_room)
    assert flat.target == C.fitted((50, 370, 950, 660), expected_room, 1.15)


def test_cap_flat_inner_bounds_vertical_stretch():
    room = (100, 100, 800, 800)
    flat = C.Placed(rectangle(50, 370, 950, 660), (50, 370, 950, 660), room)
    C._cap_flat_inner([flat], room)
    assert flat.target == C.fitted((50, 370, 950, 660), room, 1.15)
    assert (flat.target[3] - flat.target[1]) < (room[3] - room[1])


def test_unseen_covering_outer_expands_to_the_face_and_oversized_stays():
    face = (0, 0, 1000, 1000)
    squashed = (74, 43, 920, 754)
    inner = (334, 367, 623, 456)

    def composer(unseen):
        layout = SimpleNamespace(predict=lambda *args: [squashed, inner], saw=lambda *args: not unseen)
        return SimpleNamespace(exclude=set(), face=face, layout=layout,
                               _KANGXI_YU=frozenset(),
                               _form_proxy=lambda *args: None, _barred_proxy=lambda *args: None,
                               _form_bases=lambda *args: (), _lower_right_frame=lambda *args: None)

    boxes = C.Composer._learned_boxes(composer(True), "⿵", ["𰀃", "亠"], None)
    assert boxes[0] == face
    boxes = C.Composer._learned_boxes(composer(False), "⿵", ["𰀃", "亠"], None)
    assert boxes[0] == squashed


def test_unseen_undersized_inner_takes_the_shrunk_opening(monkeypatch):
    opening = (100, 100, 900, 900)
    expected = C._shrunk(opening, C.OPENING_SHARE)
    inner_boxes = []
    fit_rooms = []
    outer = placed((40, 420, 960, 840), "glyph 𰀃")
    font = SimpleNamespace(glyph=lambda ch: None, own=lambda _: True, stem=((80, 80), (80, 80)))
    layout = SimpleNamespace(saw=lambda *args: False)

    def node(child, box):
        if child == "亠":
            inner_boxes.append(box)
            return [C.Placed(rectangle(50, 370, 950, 660), (50, 370, 950, 660), box, origin="glyph 亠")]
        return [outer]

    c = SimpleNamespace(
        font=font, exclude=set(), face=(0, 0, 1000, 1000), layout=layout, reuse=False, standalone=None,
        _learned_boxes=lambda op, keys, region: [(40, 420, 960, 840), (334, 367, 623, 456)],
        _host=lambda *args, **kw: None,
        _node=node,
        _split_frame=lambda *args: None,
        _jiong_bar_inner=lambda *args: None,
        _room=lambda op, outer_group, region: opening,
        _enclosed_room=lambda *args: None,
        _kin=lambda *args: None,
        _stretch=C.Composer._stretch,
        ink=lambda _: 1.0,
    )
    monkeypatch.setattr(C, "_fit_inside",
                        lambda outer_group, inner_group, region, stem, **kw: fit_rooms.append(kw.get("room")) or True)
    monkeypatch.setattr(C, "_fit_under_cover", lambda *args, **kw: None)
    drawn = C.Composer._learned(c, "⿵", ["𰀃", "亠"], None)
    assert inner_boxes == [expected]
    assert fit_rooms == [expected]
    inner = next(p for p in drawn if p.origin == "glyph 亠")
    assert inner.target[3] - inner.target[1] > 140


def test_jiong_dot_bar_and_lid_inner():
    legs = [rectangle(100, -80, 200, 770), rectangle(800, -80, 900, 770), rectangle(100, 680, 900, 770)]
    frame = C.Part([leg.contours[0] for leg in legs])
    outer = [C.Placed(frame, frame.box, frame.box, origin="glyph 冂")]
    dot = rectangle(300, 220, 680, 600)
    bar = rectangle(50, 350, 950, 430)
    lid = rectangle(50, 370, 950, 660)
    font = SimpleNamespace(
        glyph={"丶": dot, "一": bar, "亠": lid}.get,
        stem=((80, 80), (80, 80)),
        style=SimpleNamespace(name="sans"),
    )
    c = SimpleNamespace(
        font=font,
        exclude=set(),
        _room=lambda op, outer_group, region: (200, -80, 800, 680),
        _face_stroke=lambda char: char,
        ink=lambda _: 1.0,
    )
    parts = C.Composer._jiong_bar_inner(c, ["冂", ("⿱", "丶", "㇐")], outer, (100, -80, 900, 770))
    assert parts is not None
    dot_part = next(p for p in parts if p.origin == "glyph 丶")
    bar_part = next(p for p in parts if p.origin == "glyph ㇐")
    assert bar_part.target[0] <= 200 and bar_part.target[2] >= 800
    assert dot_part.target[1] > bar_part.target[3]
    assert dot_part.target[3] < 680
    # A plain stroke: four corners, no serif, ending inside both legs.
    assert len(bar_part.part.contours[0].light) == 4

    lid_parts = C.Composer._jiong_bar_inner(c, ["冂", "亠"], outer, (100, -80, 900, 770))
    assert lid_parts is not None and len(lid_parts) == 1
    assert lid_parts[0].target[0] <= 200 and lid_parts[0].target[2] >= 800


def test_a_stem_under_jiong_is_yen_and_a_lid_is_a_dot_over_a_bar():
    dotted = ("⿵", "冂", ("⿱", "丶", "㇐"))
    assert jiong_lid(("⿵", "冂", "丄")) == "円"
    assert jiong_lid(("⿵", "𰀃", "丄")) == ("⿱", "一", "円")
    assert jiong_lid(("⿵", "冂", "亠")) == dotted
    assert jiong_lid(("⿵", "𰀃", "亠")) == ("⿱", "一", dotted)
    assert jiong_lid(dotted) is None


def test_a_yue_is_no_host_for_yen():
    frame = [(0, 0, 60, 900), (740, 0, 800, 900), (0, 840, 800, 900)]
    yen = [*frame, (0, 420, 800, 460), (370, 420, 430, 900)]
    yue = [*frame, (0, 560, 800, 600), (0, 320, 800, 360)]

    def drawn(boxes):
        return draws_yen([np.array([(a, b), (c, b), (c, d), (a, d)], float) for a, b, c, d in boxes], (0, 0, 800, 900))

    assert drawn(yen)
    assert not drawn(yue)


def test_a_dotted_foot_is_read_beside_its_yen_twin():
    dotted = ("⿵", "冂", ("⿱", "丶", "㇐"))
    twin = ("⿱", "艹", ("⿱", "龶", "円"))
    assert yen_twin(("⿱", "𦬒", ("⿵", "𰀃", "亠"))) == (twin, dotted)
    assert yen_twin(("⿱", "艹", ("⿱", "龶", ("⿵", "冂", "亠")))) == (twin, dotted)
    assert yen_twin(("⿱", "𦬒", ("⿵", "𰀃", "丄"))) == (twin, "円")
    assert yen_twin(twin) is None


def test_a_foot_written_as_yen_is_found_and_one_written_as_yue_is_not():
    qing = ("⿱", "龶", "円")
    assert len(yen_cells(("⿱", "𥫗", qing))) == 1
    assert yen_cells(("⿰", "月", qing))[0][0] == 0.4
    assert yen_cells(("⿰", qing, "爭"))[0][2] == 0.5
    assert yen_cells(("⿱", "𥫗", ("⿱", "龶", "月"))) == []
    assert yen_cells("箐") == []
    assert len(yen_cells(("⿻", ("⿱", "𥫗", qing), "木"))) == 1
    assert len(yen_cells(("〾", ("⿸", ("⿱", "𥫗", qing), "木")))) == 1
    assert yen_cells(("⿳", "艹", "龶", "円")) == [(0, 0, 1, 0.75)]


def test_a_part_under_a_corner_is_let_out_over_the_open_sides_only():
    assert opened_room((364, 15, 811, 622), (315, -51, 886, 655)) == (364, -51, 886, 622)


def test_yen_at_a_foot_stands_midway_between_its_cut_and_its_cell() -> None:
    assert yen_spread((200, 0, 600, 400), (0, 10, 900, 500)) == (150, 10, 750, 500)
    assert yen_spread((200, 0, 600, 400), (300, 10, 500, 500)) == (200, 10, 600, 500)
    dotted = ("⿵", "冂", ("⿱", "丶", "㇐"))
    assert yen_twin(dotted) == ("円", dotted)


def test_a_frame_no_host_can_be_cut_for_comes_from_what_a_host_leaves():
    glyph = rectangle(40, -80, 960, 840)
    left = rectangle(40, 600, 960, 660)
    asked = []

    def less(char, held):
        asked.append((char, held))
        return left if held == "木" else None

    c = SimpleNamespace(
        exclude=set(), font=SimpleNamespace(own=lambda _: True, glyph=lambda _: glyph), _frames_left={},
        kvg=SimpleNamespace(less=less, less_overlap=lambda char, held: None),
        wrong_cut=lambda char: False, _host_node=lambda char, tree, path: None,
        _memo=lambda store, name, compute: store.setdefault(name, compute()),
    )
    c._frame_left = lambda char, held: C.Composer._frame_left(c, char, held)
    entries = [("栽", ("⿹", "𢦏", "木"), (), 0), ("哉", ("⿹", "𢦏", "口"), (), 0),
               ("鐵", ("⿰", "釒", ("⿹", "𢦏", "呈")), (1,), 0)]
    found = C.Composer._left_frames(c, "⿹", entries)
    assert list(found) == ["栽"]
    assert found["栽"].pieces == [left] and found["栽"].whole and found["栽"].frame == glyph.box
    # The frame names the part it held, which 岸 (⿱山厈) does not say of 干 itself.
    assert found["栽"].left == "木"
    # A host that holds the frame deeper is not read, nor one that can be cut.
    assert asked == [("栽", "木"), ("哉", "口")]
    c._host_node = lambda char, tree, path: object()
    assert C.Composer._left_frames(c, "⿹", entries) == {}


def test_hosts_kanjivg_does_not_cover_leave_room_for_those_it_does():
    glyph, left = rectangle(40, -80, 960, 840), rectangle(40, 600, 960, 660)
    asked = []

    def less(char, held):
        asked.append(char)
        return left

    c = SimpleNamespace(
        exclude=set(), font=SimpleNamespace(own=lambda _: True, glyph=lambda _: glyph), _frames_left={},
        kvg=SimpleNamespace(entries={"塵": None}, less=less, less_overlap=lambda char, held: None),
        wrong_cut=lambda char: False, _host_node=lambda char, tree, path: None,
        _memo=lambda store, name, compute: store.setdefault(name, compute()),
    )
    c._frame_left = lambda char, held: C.Composer._frame_left(c, char, held)
    rare = [(char, ("⿸", "鹿", "丸"), (), 0) for char in "䴟䴠䴢䴤䴥䴦䴩䴪麀麃" * C.FRAMES_TRIED]
    found = C.Composer._left_frames(c, "⿸", [*rare, ("塵", ("⿸", "鹿", "土"), (), 0)])
    assert list(found) == ["塵"] and asked == ["塵"]


def test_a_left_frame_is_weighed_by_the_part_its_host_held():
    box, frame = (0, 0, 1000, 1000), rectangle(0, 0, 1000, 1000)
    left = {char: C.Host(char, [frame], box, 0.0, whole=True, op="⿸", left=held) for char, held in (("崖", "圭"), ("岸", "干"))}
    # 岸 is written ⿱山厈: only the name of the held part says that its 屵 stands over 干.
    entries = [("崖", ("⿱", "山", "厓"), (), 0), ("岸", ("⿱", "山", "厈"), (), 0)]
    c = SimpleNamespace(
        hosted=True, _index=({(C.slot("⿸", 0), "屵"): entries}, None), ink=lambda node: 1.0, by_sequence={}, hands={},
        exclude=set(), japanese={"岸", "崖"}, font=SimpleNamespace(own=lambda _: True), _door_agrees=lambda *_: True,
        alternatives=lambda node, place: [node], _host_node=lambda *_: None, _native_shapes=lambda rows: rows,
        _top_er_hosts=lambda *_: [], _left_frames=lambda op, rows, written: left, _outlines=lambda _: 1,
    )
    ranked = C.Composer._ranked(c, "⿸", 0, "屵", ["干"], box)
    assert [host.char for _, host, _ in ranked] == ["岸", "崖"]
    # Beside the very same part: 干 with 干.
    assert [score[0] for score, _, _ in ranked] == [False, True]


def test_of_the_frames_hosts_leave_the_closest_that_opens_far_enough_is_taken():
    box, piece = (0, 0, 1000, 1000), rectangle(0, 0, 1000, 1000)
    rooms = {"虎": (200, 0, 1000, 350), "膚": (200, 0, 1000, 600), "慮": (200, 0, 1000, 300)}
    c = SimpleNamespace(ink=lambda _: 1.0, _stretch=lambda a, b: 1.0,
                        _room=lambda op, outer, region: rooms[outer[0].origin[-1]])

    def take(names, held, left="口"):
        c._ranked = lambda *_: [((), C.Host(n, [piece], box, 0.0, left=left), 0) for n in names]
        found = C.Composer._open_frame(c, "⿸", ["虍", "言"], box, held, box, True)
        return found and found[0].char

    assert take("虎膚", (300, 0, 900, 340)) == "虎"
    assert take("虎膚", (300, 0, 900, 700)) == "膚"
    assert take("慮虎", (300, 0, 900, 900)) == "虎"
    assert take("膚", (300, 0, 900, 700), left="") is None
