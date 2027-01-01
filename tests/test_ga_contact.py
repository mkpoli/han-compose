"""Tests for provisional GA-IDS [@…] operator modifiers and contact geometry."""

from pathlib import Path
import pytest

from han_compose import compose, text
from han_compose.ga_contact import ga_modifier_at, is_ga_modifier, parse_contact_modifier


@pytest.mark.parametrize(
    "flag",
    ["c", "c0", "ct", "cb", "cl", "cr", "c:01", "c:010", "c:1111", "c:?1", "c:0-1", "ct,c:0-1", "c:1/0", "c:1/?", "c:01/0"],
)
def test_valid_ga_modifiers(flag: str) -> None:
    assert is_ga_modifier(flag)
    assert ga_modifier_at(list(f"[@{flag}]"), 0) == flag


@pytest.mark.parametrize("bad", ["", "x", "c2", "c:2", "c:-1", "GTJKV", "c:/0", "c:1/", "c:1//0"])
def test_invalid_ga_modifiers_rejected(bad: str) -> None:
    assert not is_ga_modifier(bad)
    assert ga_modifier_at(list(f"[@{bad}]"), 0) == ""


@pytest.mark.parametrize(
    "seq",
    [
        "⿳亠丷⿵[@ct]冂古",
        "⿳亠丷⿵[@c0]冂古",
        "⿴[@c:1111]囗十",
        "⿴[1][@c0]囗十",
        "⿰[@c:01]丨二",
        "⿰[@c:010]丨三",
        "⿰[@c:?1]丨二",
        "⿰[@c:0-1]丨二",
        "⿱[@c]丨一",
        "⿳[@c:1/0]土儿土",
        "⿳[@c:1/?]土儿土",
        "⿲[@c:01/0]丨二丨",
        "⿳[@c]土儿土",
        "⿳[@c0]土儿土",
    ],
)
def test_parse_key_and_text_units_round_trip(seq: str) -> None:
    tree = compose.parse(seq)
    assert compose.key(tree) == seq
    assert text.units(seq) == [seq]


def test_bai_modifier_composes_before_ga_modifier() -> None:
    node = compose.parse("⿴[1][@c0]囗十")
    assert isinstance(node, compose.Noted)
    assert node.note == "1"
    assert node.ga == "c0"
    assert compose.key(node) == "⿴[1][@c0]囗十"

    bare = compose.parse("⿵冂古")
    assert not isinstance(bare, compose.Noted)


def test_parse_contact_modifier_semantics() -> None:
    assert parse_contact_modifier("c").sides == parse_contact_modifier("c:1111").sides
    assert parse_contact_modifier("c").sides.top is True
    assert parse_contact_modifier("c0").sides.top is False
    ct = parse_contact_modifier("ct")
    assert ct is not None
    assert (ct.sides.top, ct.sides.bottom, ct.sides.left, ct.sides.right) == (True, False, False, False)
    vec = parse_contact_modifier("c:?1")
    assert vec is not None and vec.vector == "?1"
    pair = parse_contact_modifier("c:0-1")
    assert pair is not None and pair.pairs == ((0, 1),)
    tern = parse_contact_modifier("c:1/0")
    assert tern is not None and tern.boundaries == ("1", "0")
    tern_vec = parse_contact_modifier("c:01/0")
    assert tern_vec is not None and tern_vec.boundaries == ("01", "0")
    tern_open = parse_contact_modifier("c:1/?")
    assert tern_open is not None and tern_open.boundaries == ("1", "?")


def test_contact_defaults_yaml_present() -> None:
    yaml_path = Path(__file__).resolve().parent.parent / "data" / "contact-defaults.yaml"
    content = yaml_path.read_text(encoding="utf-8")
    assert "version:" in content
    assert "never_strip_explicit: true" in content
    assert "⿳亠丷⿵[@ct]冂古" in content
    assert "⿳亠丷⿵[@c0]冂古" in content


def _rect_part(rects: list[tuple[float, float, float, float]]) -> compose.Part:
    import numpy as np
    contours = []
    for x0, y0, x1, y1 in rects:
        pts = np.array([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], dtype=float)
        ops = [("moveTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False)]
        contours.append(compose.Contour(ops, pts, pts.copy(), (60.0, 60.0)))
    return compose.Part(contours)


def test_python_apply_contact_geometry() -> None:
    class _FakeFont:
        stem = ((60.0, 60.0), (60.0, 60.0))
        def __init__(self) -> None:
            self._glyphs = {
                "冂": _rect_part([(100, 0, 160, 800), (840, 0, 900, 800), (100, 740, 900, 800)]),
                "古": _rect_part([(470, 360, 530, 800), (200, 540, 800, 600), (240, 0, 760, 360)]),
                "囗": _rect_part([(100, 0, 160, 800), (840, 0, 900, 800), (100, 740, 900, 800), (100, 0, 900, 60)]),
                "十": _rect_part([(470, 100, 530, 700), (150, 370, 850, 430)]),
                "丨": _rect_part([(470, 0, 530, 800)]),
                "二": _rect_part([(150, 600, 850, 660), (150, 140, 850, 200)]),
            }
        def glyph(self, ch: str) -> compose.Part | None:
            return self._glyphs.get(ch)
        def own(self, ch: str) -> bool:
            return ch in self._glyphs

    c = compose.Composer.__new__(compose.Composer)
    c.font = _FakeFont()
    frame = (0.0, 0.0, 1000.0, 1000.0)

    # 1) ⿵[@ct] vs ⿵[@c0]
    p_outer_t = compose.Placed(c.font.glyph("冂"), (100, 0, 900, 800), (100, 0, 900, 800), native=1.0, origin="glyph 冂")
    p_inner_t = compose.Placed(c.font.glyph("古"), (200, 0, 800, 800), (260, 60, 740, 620), native=1.0, origin="glyph 古")
    c._apply_contact("⿵", [[p_outer_t], [p_inner_t]], frame, parse_contact_modifier("ct"))

    p_outer_d = compose.Placed(c.font.glyph("冂"), (100, 0, 900, 800), (100, 0, 900, 800), native=1.0, origin="glyph 冂")
    p_inner_d = compose.Placed(c.font.glyph("古"), (200, 0, 800, 800), (260, 60, 740, 620), native=1.0, origin="glyph 古")
    c._apply_contact("⿵", [[p_outer_d], [p_inner_d]], frame, parse_contact_modifier("c0"))
    assert p_inner_t.target[3] > p_inner_d.target[3] + 100

    # 2) ⿰[@c:01]丨二 stroke vector (must not crash on Contour fields!)
    p_l = compose.Placed(c.font.glyph("丨"), (470, 0, 530, 800), (200, 0, 260, 800), native=1.0, origin="glyph 丨")
    p_r = compose.Placed(c.font.glyph("二"), (150, 140, 850, 660), (420, 140, 900, 660), native=1.0, origin="glyph 二")
    c._apply_contact("⿰", [[p_l], [p_r]], frame, parse_contact_modifier("c:01"))
    drawn = p_r.contours()
    top_min_x = float(drawn[0][:, 0].min())
    bot_min_x = float(drawn[1][:, 0].min())
    assert top_min_x > 290
    assert bot_min_x <= 265

    # 3) ⿰[@c:0-1]丨二 stroke pair
    p_l2 = compose.Placed(c.font.glyph("丨"), (470, 0, 530, 800), (200, 0, 260, 800), native=1.0, origin="glyph 丨")
    p_r2 = compose.Placed(c.font.glyph("二"), (150, 140, 850, 660), (420, 140, 900, 660), native=1.0, origin="glyph 二")
    c._apply_contact("⿰", [[p_l2], [p_r2]], frame, parse_contact_modifier("c:0-1"))
    assert float(p_r2.contours()[1][:, 0].min()) <= 265


def test_python_native_satisfies_ga_contact() -> None:
    tree_ct = compose.parse("⿳亠丷⿵[@ct]冂古")
    tree_c0 = compose.parse("⿳亠丷⿵[@c0]冂古")
    assert compose.has_ga(tree_ct)
    assert compose.key(compose.strip_ga(tree_ct)) == "⿳亠丷⿵冂古"

    touching_di = _rect_part([
        (470, 820, 530, 920), (180, 760, 820, 820),
        (320, 620, 380, 720), (620, 620, 680, 720),
        (140, 0, 200, 560), (800, 0, 860, 560), (140, 500, 860, 560),
        (470, 240, 530, 540), (300, 340, 700, 400), (320, 60, 680, 240),
    ])
    detached_di = _rect_part([
        (470, 820, 530, 920), (180, 760, 820, 820),
        (320, 620, 380, 720), (620, 620, 680, 720),
        (140, 0, 200, 560), (800, 0, 860, 560), (140, 500, 860, 560),
        (470, 220, 530, 420), (300, 300, 700, 350), (320, 60, 680, 220),
    ])

    class _FakeFont:
        stem = ((60.0, 60.0), (60.0, 60.0))

    c = compose.Composer.__new__(compose.Composer)
    c.font = _FakeFont()
    assert c._native_satisfies_ga(touching_di, tree_ct) is True
    assert c._native_satisfies_ga(touching_di, tree_c0) is False
    assert c._native_satisfies_ga(detached_di, tree_c0) is True
    assert c._native_satisfies_ga(detached_di, tree_ct) is False

    # In-place adjustment keeps top/frame contours bit-for-bit identical while shifting inner 古.
    adj_c0 = c._adjust_native_ga(touching_di, tree_c0)
    assert adj_c0 is not None
    assert (adj_c0.contours[0].light == touching_di.contours[0].light).all()
    assert float(adj_c0.contours[7].light[:, 1].max()) < float(touching_di.contours[7].light[:, 1].max()) - 30

    adj_ct = c._adjust_native_ga(detached_di, tree_ct)
    assert adj_ct is not None
    assert (adj_ct.contours[0].light == detached_di.contours[0].light).all()
    assert float(adj_ct.contours[7].light[:, 1].max()) > float(detached_di.contours[7].light[:, 1].max()) + 40

    # Broad ceiling contact (wide inner rect overlapping ceiling) must classify as touching, not detached.
    broad_touch = _rect_part([
        (100, 0, 160, 800), (840, 0, 900, 800), (100, 740, 900, 800),
        (220, 200, 780, 780),
    ])
    assert c._native_satisfies_ga(broad_touch, compose.parse("⿵[@ct]冂古")) is True
    assert c._native_satisfies_ga(broad_touch, compose.parse("⿵[@c0]冂古")) is False

    # Nested enclosure inside an outer enclosure must not bypass contact via the outer wall.
    assert c._native_satisfies_ga(detached_di, compose.parse("⿵冂⿵[@c0]冂丨")) is False

    # Overshoot above ceiling is still clamped back inside ceiling on [@ct].
    frame_part = _rect_part([(100, 0, 160, 800), (840, 0, 900, 800), (100, 740, 900, 800)])
    over_part = _rect_part([(300, 100, 700, 900)])
    p_outer = compose.Placed(frame_part, frame_part.box, frame_part.box, native=1.0, origin="glyph 冂")
    p_inner = compose.Placed(over_part, over_part.box, over_part.box, native=1.0, origin="glyph 古")
    c._apply_contact("⿵", [[p_outer], [p_inner]], (0.0, 0.0, 1000.0, 1000.0), parse_contact_modifier("ct"))
    assert p_inner.target[3] < 800.0



def _outline(points, heavy=None) -> compose.Contour:
    import numpy as np
    ops = [("moveTo", 1, False)] + [("lineTo", 1, False)] * (len(points) - 1)
    return compose.Contour(ops, np.array(points, dtype=float), np.array(heavy or points, dtype=float))


@pytest.fixture
def stem_composer():
    from types import SimpleNamespace
    entry = _outline([(460, 0), (460, 800), (580, 780), (540, 740), (540, 0)])
    c = compose.Composer.__new__(compose.Composer)
    c.exclude = set()
    c.font = SimpleNamespace(stem=((60, 60), (60, 60)), style=SimpleNamespace(name="regular"),
                             glyph=lambda _: compose.Part([entry]))
    return c


def test_detached_gu_preserves_sans_bars_and_clears_serif_hook(stem_composer):
    glyph = _rect_part([(150, 0, 210, 560), (790, 0, 850, 560), (150, 500, 850, 560),
                        (320, 60, 680, 250), (470, 230, 530, 520), (290, 340, 710, 400),
                        (450, 840, 550, 900)])
    node = compose.parse("⿳亠丷⿵[@c0]冂古")
    stem_composer.font.stem = ((60, 120), (40, 80))
    regular = stem_composer._adjust_native_ga(glyph, node).contours
    assert regular[3].box[1] == 60
    stem_composer.font.style.name = "sans"
    sans = stem_composer._adjust_native_ga(glyph, node).contours
    vector = stem_composer._adjust_native_ga(glyph, compose.parse("⿳亠丷⿵[@c:0000]冂古")).contours
    assert (vector[5].light == sans[5].light).all()
    stem_composer.font.style.name = "serif"
    serif = stem_composer._adjust_native_ga(glyph, node).contours
    mouth, shaft, bar = glyph.contours[3:6]
    for master in ("light", "heavy"):
        assert (getattr(sans[3], master) == getattr(mouth, master)).all()
        assert 455 < getattr(sans[4], master)[:, 1].max() < 475
        y = getattr(sans[5], master)[:, 1]
        assert y.max() - y.min() == pytest.approx(60)
        assert 250 < y.min() < y.max() < 400
        assert y.min() - 250 == pytest.approx(getattr(sans[4], master)[:, 1].max() - y.max())
        assert getattr(serif[3], master)[:, 1].min() == pytest.approx(81 if master == "light" else 121)
        assert 455 < getattr(serif[4], master)[:, 1].max() < 475
        assert getattr(shaft, master)[:, 1].max() == 520
    bar.heavy[0, 1] += 1
    assert not stem_composer._detach_sans_gu([shaft, bar, mouth], 55)
    assert shaft.light[:, 1].max() == 520


def test_stem_joins_sloping_crossbar_in_both_masters(stem_composer):
    bar = [(300, 340), (300, 380), (470, 385), (478, 386), (443, 460), (559, 438),
           (522, 390), (530, 391), (700, 400), (700, 340)]
    contours = [_outline(bar, [(x - 10 if x < 500 else x + 10, y) for x, y in bar])]
    assert stem_composer._replace_stem_top(contours, [0], 525, 60, True)
    assert contours[0].light.tolist() == [[530, 391], [700, 400], [700, 340], [300, 340],
                                          [300, 380], [470, 385], [470, 525], [530, 525]]
    assert contours[0].heavy[-2:].tolist() == [[460, 525], [540, 525]]
    assert not stem_composer._replace_stem_top(contours * 2, [0, 1], 550, 60, True)


def test_asymmetric_entry_matches_both_walls(stem_composer):
    contours = [_outline([(470, 520), (530, 520), (530, 200), (470, 200)])]
    assert stem_composer._replace_stem_top(contours, [0], 440, 60, False)
    assert len(contours) == 1
    assert contours[0].light.tolist() == [[530, 200], [470, 200], [470, 356], [470, 440],
                                          [560, 425], [530, 395], [530, 356]]


def test_merged_ceiling_closes_at_original_corners(stem_composer):
    merged = _outline([(140, 0), (140, 560), (860, 560), (860, 0), (800, 0), (800, 510),
                       (530, 504), (556, 470), (530, 390), (700, 390), (700, 330), (530, 330), (530, 120),
                       (470, 120), (470, 330), (300, 330), (300, 390), (470, 390), (470, 500), (200, 496), (200, 0)])
    part = stem_composer._adjust_native_ga(compose.Part([merged]), compose.parse("⿵[@c0]冂古"))
    assert part is not None and len(part.contours) == 2
    assert part.contours[0].light.tolist() == [[470, 500], [200, 496], [200, 0], [140, 0], [140, 560],
                                               [860, 560], [860, 0], [800, 0], [800, 510], [530, 504]]
    assert part.contours[1].box[3] < 460
    stem_composer.exclude.add("丨")
    plain = stem_composer._adjust_native_ga(compose.Part([merged]), compose.parse("⿵[@c0]冂古"))
    assert plain.contours[1].box[3] == plain.contours[1].light[:, 1].max() < 460


def test_wrapped_arc_preserves_first_quadratic(stem_composer):
    import numpy as np
    points = np.array([[80, 30], [100, 50], [50, 100], [0, 50]], dtype=float)
    ops = [("qCurveTo", 2, False), ("lineTo", 1, False), ("lineTo", 1, False)]
    arc = stem_composer._contour_arc(compose.Contour(ops, points, points.copy()), 2, 1)
    assert arc.ops[1] == ("qCurveTo", 2, False)
    assert arc.light.tolist() == [[0, 50], [80, 30], [100, 50], [50, 100]]


def test_stem_rejects_folded_master_and_excluded_entry(stem_composer):
    bar = [(300, 340), (300, 380), (470, 380), (470, 460), (530, 460), (530, 380), (700, 380), (700, 340)]
    contours = [_outline(bar, [(x, y + 120) for x, y in bar])]
    assert not stem_composer._replace_stem_top(contours, [0], 490, 60, True)
    stem_composer.exclude.add("丨")
    assert not stem_composer._replace_stem_top(contours, [0], 565, 60, False)
    assert contours[0].light.tolist() == [list(p) for p in bar]


def test_separate_flared_serif_stem_keeps_other_contours(stem_composer):
    stem = _outline([(464, 836), (568, 826), (567, 815), (550, 800), (531, 797), (531, 334), (464, 334)])
    stem.ops[2:5] = [("qCurveTo", 3, False)]
    bar = _rect_part([(120, 500, 800, 550)]).contours[0]
    contours = [bar, stem]
    assert stem_composer._replace_stem_top(contours, [0, 1], 950, 105, True)
    assert contours[0] is bar
    assert contours[1].light.tolist() == [[531, 334], [464, 334], [464, 950], [531, 950]]


def test_roof_attachment_respects_clear_side_bearing(stem_composer):
    frame = _rect_part([(140, 0, 200, 560), (800, 0, 860, 560), (140, 500, 860, 560)])
    tree = compose.parse("⿵[@ct]冂古")
    for end in (780, 800):
        inner = _rect_part([(470, 120, 530, 450), (300, 310, end, 360)])
        part = stem_composer._adjust_native_ga(compose.Part(frame.contours + inner.contours), tree)
        assert part.contours[3].box[3] > 500
        if end == 780:
            assert part.contours[4].box == inner.contours[1].box
        else:
            assert part.contours[4].box[2] < 780
