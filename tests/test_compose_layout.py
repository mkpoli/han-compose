from __future__ import annotations

from types import SimpleNamespace

import numpy as np
import pytest

from han_compose import compose as C
from han_compose import compose_layout as L

ROWS = [
    {"c": "a", "op": "⿰", "kids": ["亻", "可"], "boxes": [[0, 0, 300, 800], [350, 0, 950, 800]]},
    {"c": "b", "op": "⿰", "kids": ["亻", "木"], "boxes": [[40, 0, 340, 800], [390, 0, 950, 800]]},
    {"c": "c", "op": "⿱", "kids": ["艹", "化"], "boxes": [[0, 600, 1000, 800], [0, 0, 1000, 550]]},
]


def test_an_operands_usual_box_can_leave_one_example_out() -> None:
    table = L.Table.of(ROWS)
    mean, spread, n = table.usual("L", "亻")
    assert n == 2 and mean.tolist() == [20, 0, 320, 800] and spread.tolist() == [20, 0, 20, 0]
    mean, spread, n = table.usual("L", "亻", np.array([0, 0, 300, 800]))
    assert n == 1 and mean.tolist() == [40, 0, 340, 800] and spread.tolist() == [0, 0, 0, 0]
    # An operand never seen in a place takes the place's usual box.
    mean, _, n = table.usual("R", "未")
    assert n == 0 and mean.tolist() == table.defaults["R"].tolist()


def test_a_model_is_saved_and_read_back_whole(tmp_path) -> None:
    table = L.Table.of(ROWS)
    rng = np.random.default_rng(0)
    layers = [rng.normal(size=(5, 4)), rng.normal(size=4), rng.normal(size=(4, 8)), rng.normal(size=8)]
    model = L.LayoutModel({"all": table, "0": table}, {"all": [layers], "0": [layers]}, {"a": 0})
    model.save(tmp_path / "m.npz")
    back = L.LayoutModel.load(tmp_path / "m.npz")
    assert back.fold_of == {"a": 0}
    assert back.tables["all"].counts == table.counts
    assert all(np.allclose(x, y) for x, y in zip(back.weights["0"][0], layers))


def test_a_models_table_and_networks_are_read_when_first_asked_for(tmp_path, monkeypatch) -> None:
    table = L.Table.of(ROWS)
    rng = np.random.default_rng(0)
    layers = [rng.normal(size=(5, 4)), rng.normal(size=4), rng.normal(size=(4, 8)), rng.normal(size=8)]
    L.LayoutModel({"all": table, "0": table}, {"all": [layers], "0": [layers]}, {"a": 0}).save(tmp_path / "m.npz")
    read, load = [], np.load

    class Spied:
        def __init__(self, path):
            self.data = load(path)

        def __enter__(self):
            return self

        def __exit__(self, *_):
            self.data.close()

        def __getitem__(self, name):
            read.append(name)
            return self.data[name]

    monkeypatch.setattr(np, "load", Spied)
    back = L.LayoutModel.load(tmp_path / "m.npz")
    assert read == ["meta"] and set(back.tables) == set(back.weights) == {"all", "0"}
    assert back.tables["all"].counts == table.counts and len(back.weights["all"][0]) == 4
    assert back.tables["all"] is back.tables["all"]
    assert {name.split(".")[0] for name in read} == {"meta", "all"}
    with pytest.raises(KeyError):
        back.tables["1"]
    # Before workers fork, every model is read.
    count = len(read)
    back.read()
    assert {name.split(".")[0] for name in read[count:]} == {"0"}
    back.read()
    assert len(read) == count + 7


def test_a_model_file_written_after_it_was_loaded_is_refused(tmp_path) -> None:
    import os

    table = L.Table.of(ROWS)
    layers = [np.zeros((5, 4)), np.zeros(4), np.zeros((4, 8)), np.zeros(8)]
    path = tmp_path / "m.npz"
    L.LayoutModel({"all": table}, {"all": [layers]}, {}).save(path)
    back = L.LayoutModel.load(path)
    assert back.tables["all"].counts == table.counts
    L.LayoutModel({"all": L.Table.of(ROWS[:1])}, {"all": [layers]}, {}).save(path)
    os.utime(path, ns=(0, path.stat().st_mtime_ns + 1))
    with pytest.raises(ValueError, match="written after it was loaded"):
        back.weights["all"]


def test_gelu_is_the_tanh_form_training_uses() -> None:
    x = np.array([-3.0, -1.0, 0.0, 0.5, 2.0])
    expected = [-0.003637, -0.158808, 0.0, 0.345714, 1.954598]
    assert L._gelu(x) == pytest.approx(expected, abs=1e-5)


def learned_composer(monkeypatch, boxes):
    c = C.Composer(SimpleNamespace(own=lambda _: False), {})
    c._faces[None] = ((0, 0, 100, 100), set())
    c.__dict__["spelled"] = set()
    calls = []

    def predict(*args):
        calls.append("predict")
        return list(boxes)

    c.layout = SimpleNamespace(ops=("⿰", "⿱", "⿸"), predict=predict, saw=lambda *args: True)
    source = SimpleNamespace(box=(0, 0, 20, 40))
    monkeypatch.setattr(c, "_host", lambda op, i, *args, **kwargs:
                        (SimpleNamespace(char=f"host{i}", whole=True, left="", pieces=[source]), 0))
    monkeypatch.setattr(c, "ink", lambda *args: 1.0)
    monkeypatch.setattr(c, "_space", lambda *args: calls.append("space"))
    monkeypatch.setattr(c, "_pair_horizontal_donors", lambda *args: None)
    return c, calls


@pytest.mark.parametrize("op", ["⿰", "⿱"])
@pytest.mark.parametrize("bad_index", [0, 1])
def test_learned_rejects_the_pair_when_either_host_is_deformed(monkeypatch, op, bad_index):
    boxes = [(0, 0, 20, 40), (30, 0, 50, 40)] if op == "⿰" else [(0, 60, 20, 100), (0, 0, 20, 40)]
    bad = list(boxes[bad_index])
    axis = C.AXIS[op]
    bad[axis + 2] = bad[axis] + (5 if axis == 0 else 10)
    boxes[bad_index] = tuple(bad)
    c, calls = learned_composer(monkeypatch, boxes)
    assert c._learned(op, ["A", "B"]) is None
    assert calls == ["predict"]


@pytest.mark.parametrize("box", [(30, 0, 25, 40), (30, 10, 50, 10)])
def test_learned_declines_a_box_with_no_extent(monkeypatch, box):
    c, calls = learned_composer(monkeypatch, [(0, 0, 20, 40), box])
    assert c._learned("⿰", ["A", "B"]) is None
    assert calls == ["predict"]


@pytest.mark.parametrize("at_root", [False, True])
def test_rejected_learned_pair_uses_geometric_path_once(monkeypatch, at_root):
    boxes = [(0, 60, 20, 100), (0, 0, 20, 10)]
    c, calls = learned_composer(monkeypatch, boxes)
    fallback = [object()]
    monkeypatch.setattr(c, "_instance", lambda *args: None)

    def transplant(*args):
        calls.append("transplant")

    def template(*args, **kwargs):
        calls.append("template")

    def shares(*args, contact=None, omit=None):
        assert contact is None and omit is None
        calls.append("shares")
        return fallback

    monkeypatch.setattr(c, "_transplant", transplant)
    monkeypatch.setattr(c, "_template", template)
    monkeypatch.setattr(c, "_shares", shares)
    assert c._node(("⿱", "A", "B"), (0, 0, 20, 100), at_root=at_root) is fallback
    assert calls == ["predict", *(["transplant"] if at_root else []), "template", "shares"]


@pytest.mark.parametrize("height", [40, 40 / C.STRETCH])
def test_accepted_learned_pair_preserves_boxes(monkeypatch, height):
    boxes = [(0, 60, 20, 60 + height), (0, 0, 20, 40)]
    c, calls = learned_composer(monkeypatch, boxes)
    monkeypatch.setattr(c, "_instance", lambda *args: None)
    result = c._node(("⿱", "A", "B"), c.face, at_root=True)
    assert [p.target for p in result] == boxes
    assert [p.origin for p in result] == ["learned host0", "learned host1"]
    assert calls == ["predict", "space"]


@pytest.mark.parametrize("height, kept", [(42, (0, 0, 20, 40)), (46, (0, 0, 20, 46))])
def test_a_host_part_a_learned_box_barely_stretches_keeps_its_extent(monkeypatch, height, kept):
    boxes = [(0, 0, 20, height), (30, 0, 50, 40)]
    c, _ = learned_composer(monkeypatch, boxes)
    assert c._learned("⿰", ["A", "B"])[0].target == kept


def test_learned_guard_runs_after_cross_axis_correction(monkeypatch):
    boxes = [(0, 60, 100, 100), (0, 0, 20, 40)]
    c, calls = learned_composer(monkeypatch, boxes)
    assert c._stretch((0, 0, 20, 40), boxes[0]) > C.STRETCH
    result = c._learned("⿱", ["A", "B"])
    assert result[0].target == (0, 60, 20, 100)
    assert calls == ["predict", "space"]


def test_linear_rejection_guard_does_not_change_enclosures(monkeypatch):
    boxes = [(0, 0, 100, 100), (40, 20, 60, 30)]
    c, calls = learned_composer(monkeypatch, boxes)
    monkeypatch.setattr(c, "_room", lambda *args: None)
    assert all(c._stretch((0, 0, 20, 40), b) > C.STRETCH for b in boxes)
    result = c._learned("⿸", ["A", "B"])
    assert [p.target for p in result] == boxes
    assert calls == ["predict"]


def teacher_composer(monkeypatch, op, bare_index, extent):
    axis = C.AXIS.get(op, 1)
    # Leave a ten-unit gap and give the bare operand the requested axial extent.
    intervals = [(100 - extent, 100), (0, 90 - extent)] if bare_index == 0 else [(extent + 10, 100), (0, extent)]
    if axis == 0:
        intervals = [(100 - hi, 100 - lo) for lo, hi in intervals]
    boxes = [(lo, 0, hi, 100) if axis == 0 else (0, lo, 100, hi) for lo, hi in intervals]
    points = np.array([(0, 0), (100, 0), (100, 100), (0, 100)], dtype=float)
    source = C.Part([C.Contour([("moveTo", 1, False)] + [("lineTo", 1, False)] * 3, points, points.copy())])
    c = C.Composer(SimpleNamespace(glyph=lambda _: source), {})
    c._faces[None] = ((0, 0, 100, 100), set())
    c.__dict__["spelled"] = set()
    teacher = C.Host("donor", [SimpleNamespace(box=box) for box in boxes], c.face, 10)
    same = [i != bare_index for i in range(2)]
    calls = []
    fallback = [object()]
    monkeypatch.setattr(c, "ink", lambda *args: 1.0)
    monkeypatch.setattr(c, "_instance", lambda *args: None)
    monkeypatch.setattr(c, "_transplant", lambda *args: None)
    monkeypatch.setattr(c, "_template", lambda *args, **kwargs: (teacher, same))
    monkeypatch.setattr(c, "_host", lambda *args, **kwargs: None)
    monkeypatch.setattr(c, "_space", lambda *args: calls.append("space"))

    def shares(operator, children, region, at_root=False):
        calls.append(("shares", operator, children, region))
        return fallback

    monkeypatch.setattr(c, "_shares", shares)
    return c, boxes, source, calls, fallback


@pytest.mark.parametrize("op", ["⿰", "⿱"])
@pytest.mark.parametrize("bare_index", [0, 1])
@pytest.mark.parametrize("at_root", [False, True])
def test_teacher_reallocates_whole_pair_when_bare_glyph_loses_width(monkeypatch, op, bare_index, at_root):
    c, boxes, source, calls, fallback = teacher_composer(monkeypatch, op, bare_index, 25)
    across = 1 - C.AXIS[op]
    fitted = C.fitted(source.box, boxes[bare_index])
    assert fitted[across + 2] - fitted[across] == 40
    assert c._node((op, "A", "B"), c.face, at_root=at_root) is fallback
    assert calls == [("shares", op, ["A", "B"], c.face)]


@pytest.mark.parametrize("op", ["⿰", "⿱"])
@pytest.mark.parametrize("extent", [65, 100 / C.STRETCH])
def test_teacher_preserves_feasible_bare_glyph_pair(monkeypatch, op, extent):
    c, boxes, _, calls, _ = teacher_composer(monkeypatch, op, 0, extent)
    result = c._node((op, "A", "B"), c.face, at_root=True)
    assert [p.target for p in result] == boxes
    assert [p.origin for p in result] == ["glyph A", "teacher donor"]
    assert calls == ["space"]


def test_teacher_keeps_fitting_that_only_shortens_composition_axis(monkeypatch):
    c, boxes, source, calls, _ = teacher_composer(monkeypatch, "⿱", 0, 65)
    source.box = (0, 0, 100, 20)
    result = c._node(("⿱", "A", "B"), c.face, at_root=True)
    assert result[0].target[2] - result[0].target[0] == 100
    assert result[0].target[3] - result[0].target[1] == 32
    assert result[1].target == boxes[1]
    assert calls == ["space"]


def test_teacher_keeps_hosted_replacement(monkeypatch):
    c, boxes, _, calls, _ = teacher_composer(monkeypatch, "⿱", 0, 25)
    source = SimpleNamespace(box=boxes[0])
    host = C.Host("host", [source], c.face, 0)
    monkeypatch.setattr(c, "_host", lambda *args, **kwargs: (host, 0))
    result = c._node(("⿱", "A", "B"), c.face, at_root=True)
    assert [p.origin for p in result] == ["host host", "teacher donor"]
    assert [p.target for p in result] == boxes
    assert calls == ["space"]


def test_teacher_guard_leaves_enclosures_unchanged(monkeypatch):
    c, boxes, source, calls, _ = teacher_composer(monkeypatch, "⿸", 1, 25)
    result = c._node(("⿸", "A", "B"), c.face, at_root=True)
    assert [p.origin for p in result] == ["teacher donor", "glyph B"]
    assert result[1].target == C.fitted(source.box, boxes[1])
    assert calls == []


@pytest.mark.parametrize("nested", [False, True])
@pytest.mark.parametrize("opening", [None, (30, 30, 50, 50), (20, 20, 80, 80), (10, 10, 90, 90)])
def test_missing_enclosed_host_uses_cleared_opening_without_another_inset(monkeypatch, nested, opening):
    boxes = [(0, 0, 100, 100), (20, 20, 80, 80)]
    c, _ = learned_composer(monkeypatch, boxes)
    c.font.stem = ((4, 4),)
    source = SimpleNamespace(contours=[], box=c.face)
    outer = C.Host("outer", [source], c.face, 0)
    monkeypatch.setattr(c, "_host", lambda op, i, *args, **kwargs: (outer, 0) if i == 0 else None)
    monkeypatch.setattr(c, "_room", lambda *args: opening)
    monkeypatch.setattr(c, "_node", lambda child, box: [C.Placed(source, source.box, box, origin=f"glyph {child}")])
    fits = []
    monkeypatch.setattr(C, "_fit_inside", lambda outer, inner, region, stem, room, **_: fits.append((inner[0].target, room)))
    region = c.face if nested else None
    result = c._learned("⿷", ["A", "B"], region)
    expected = opening if opening is not None and C._area(opening) > C._area(boxes[1]) else boxes[1]
    assert fits == [(boxes[1], expected)]
    assert [p.origin for p in result] == ["learned outer", "glyph B"]


def test_hosted_corner_refit_to_bare_glyph_opens_on_its_free_sides(monkeypatch):
    boxes = [(0, 0, 100, 100), (20, 20, 80, 80)]
    c, _ = learned_composer(monkeypatch, boxes)
    c.font.stem = ((4, 4),)
    source = SimpleNamespace(contours=[], box=(0, 0, 100, 10))
    host = C.Host("donor", [source], c.face, 0)
    monkeypatch.setattr(c, "_host", lambda *args, **kwargs: (host, 0))
    opening = (10, 10, 90, 90)
    room = C.opened_room(opening, boxes[1])
    monkeypatch.setattr(c, "_room", lambda *args: opening)
    monkeypatch.setattr(c, "_node", lambda child, box: [C.Placed(source, source.box, box, origin=f"glyph {child}")])
    fits = []
    monkeypatch.setattr(C, "_fit_inside", lambda outer, inner, region, stem, room, anchor=None, **_:
                        fits.append((inner[0].target, room, anchor)))
    result = c._learned("⿸", ["A", "B"])
    assert fits == [(room, room, (50, 50))]
    assert result[1].origin == "glyph B"


def test_layout_features_fall_back_to_positional_and_spelled_forms(monkeypatch) -> None:
    table = L.Table.of(ROWS)
    c = C.Composer(SimpleNamespace(own=lambda _: False, has=lambda _: True, glyph=lambda _: None), {"可": "⿰口丁"})
    monkeypatch.setattr(c, "alternatives", lambda node, place: [node, "亻"] if (node, place) == ("人", "L") else [node])
    # Bare radical on the left takes its positional form's usual box; spelled-out operand takes its character's.
    assert L.features(c, "⿰", ["人", "⿰口丁"], table, {}) == L.features(c, "⿰", ["亻", "可"], table, {})
    # Training with an explicit own box does not substitute another key.
    own = [np.array([0, 0, 300, 800]), np.array([350, 0, 950, 800])]
    assert L.features(c, "⿰", ["人", "可"], table, {}, own=own) != L.features(c, "⿰", ["亻", "可"], table, {}, own=own)


def test_a_part_the_layout_reads_under_another_name_counts_as_seen(monkeypatch) -> None:
    c = C.Composer(SimpleNamespace(own=lambda _: False, has=lambda _: True, glyph=lambda _: None), {"可": "⿰口丁"})
    monkeypatch.setattr(c, "alternatives", lambda node, place: [node, "亻"] if (node, place) == ("人", "L") else [node])
    model = SimpleNamespace(tables={"all": L.Table.of(ROWS)}, table_for=lambda _: "all")
    assert all(L.LayoutModel.saw(model, c, place, kid) for place, kid in (("L", "人"), ("L", "亻"), ("R", "⿰口丁")))
    assert not L.LayoutModel.saw(model, c, "L", "龍")


@pytest.mark.parametrize(("inner", "room", "origin"), [
    ("一", (30, 0, 60, 60), "glyph 一"),
    ("一", (0, 0, 90, 12), "teacher donor"),
    ("B", (30, 0, 60, 60), "teacher donor"),
])
def test_a_stroke_of_a_teacher_is_not_squeezed_into_another_enclosing_parts_room(monkeypatch, inner, room, origin):
    c, boxes, _, _, _ = teacher_composer(monkeypatch, "⿸", 0, 25)
    points = np.array([(0, 0), (100, 0), (100, 10), (0, 10)], dtype=float)
    bar = C.Part([C.Contour([("moveTo", 1, False)] + [("lineTo", 1, False)] * 3, points, points.copy())])
    teacher = C.Host("donor", [SimpleNamespace(box=boxes[0]), bar], c.face, 10)
    monkeypatch.setattr(c, "_template", lambda *args, **kwargs: (teacher, [False, True]))
    monkeypatch.setattr(c, "_room", lambda *args, **kwargs: room)
    monkeypatch.setattr(c, "_shares", lambda *args, **kwargs: pytest.fail("shared"))
    monkeypatch.setattr(c, "_host", lambda *args, **kwargs: None)
    c.font = SimpleNamespace(glyph=lambda _: bar, stem=[[10.0]])
    seen = []
    monkeypatch.setattr(C, "_fit_inside", lambda outer, held, *args, **kwargs: seen.append(held[0].origin) or True)
    c._node(("⿸", "A", inner), c.face, at_root=True)
    assert seen[0] == origin


def test_an_enclosing_stroke_of_a_teacher_fills_its_place_at_any_proportions(monkeypatch):
    c, _, source, _, _ = teacher_composer(monkeypatch, "⿸", 1, 25)
    teacher = C.Host("donor", [source, SimpleNamespace(box=(30, 0, 100, 70))], c.face, 10)
    monkeypatch.setattr(c, "_template", lambda *args, **kwargs: (teacher, [True, False]))
    result = c._node(("⿸", "丿", "B"), (0, 0, 300, 900))
    assert result[0].origin == "teacher donor" and result[0].target == (0, 0, 300, 900)
