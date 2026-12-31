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

