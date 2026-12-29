"""A positional form the learned layout has hardly seen stands where its base does in the character
that writes the base."""

import sys
from functools import lru_cache
from pathlib import Path

import numpy as np
import pytest

from han_compose import compose
from han_compose.compose import Contour, Part, Placed
from han_compose.vocab import cache_root


def square(x0: float, y0: float, x1: float, y1: float) -> Contour:
    light = np.array([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], dtype=float)
    return Contour([("moveTo", 1, False), *[("lineTo", 1, False)] * 3], light, light.copy())


@lru_cache(maxsize=1)
def _composer(style: str) -> compose.Composer:
    s = compose.STYLES[style]
    if not all((cache_root() / "fonts" / source.file).exists() for source in (s.font, *s.fallbacks)):
        pytest.skip(f"The {style} fonts are not cached.")
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
    import compose_ids

    composer = compose_ids._composer(style)
    if composer.layout is None:
        pytest.skip(f"The {style} layout is not cached.")
    return composer


def test_a_form_narrows_until_it_crosses_its_neighbours_no_more_than_the_part_it_stands_for() -> None:
    # Legs come down to the lower box; the part there keeps its bar between them and its feet below
    # them, while the form's bar spans the box and reaches both legs until it is narrowed.
    legs = Part([square(0, 150, 100, 1000), square(900, 150, 1000, 1000)])
    base = Part([square(300, 300, 700, 400), square(0, 0, 1000, 100)])
    form = Part([square(0, 300, 1000, 400), square(450, 0, 550, 300)])
    x0, y0, x1, y1 = compose._no_more_crossing(
        form, Placed(base, base.box, base.box), [Placed(legs, legs.box, legs.box)], 0)
    assert (y0, y1) == (0, 400)
    assert 100 <= x0 <= 150 and x0 + x1 == pytest.approx(1000)
    # Asked to stand clear of the legs it is narrowed further; where nothing is wide enough, there is no box.
    wide = compose._no_more_crossing(
        form, Placed(base, base.box, base.box), [Placed(legs, legs.box, legs.box)], 0, compose.FORM_CLEAR)
    assert wide is not None and wide[0] >= 100 + (compose.FORM_CLEAR - 1) * 1000 / compose.FORM_SIZE
    wall = Part([square(480, 150, 520, 1000)])
    assert compose._no_more_crossing(
        form, Placed(base, base.box, base.box), [Placed(wall, wall.box, wall.box)], 0, compose.FORM_CLEAR) is None


@pytest.mark.parametrize("style", ["sans", "serif"])
def test_zhu_under_qi_takes_the_room_of_mu_in_qi_mu(style: str) -> None:
    # 棊 writes 木 under 其: its 其 stays where its designer put it, and 朩 takes 木's room, its bar
    # kept between 其's legs as 木's is.
    composer = _composer(style)
    host = composer._host_node("棊", ("⿱", "其", "木"), (), strict=False)
    qi, form = composer.compose("⿱其朩")
    assert qi.origin == "teacher 棊" and qi.source == qi.target == host.pieces[0].box
    base = host.pieces[1].box
    assert (form.target[1], form.target[3]) == (base[1], base[3])
    assert base[0] < form.target[0] and form.target[2] < base[2]


def test_too_flat_a_form_gives_way_to_the_faces_own_glyph() -> None:
    # The flat cut cannot be narrowed to the room between the legs within STRETCH; the squarer glyph can.
    legs = Part([square(0, 150, 240, 1000), square(760, 150, 1000, 1000)])
    flat = Part([square(0, 250, 1000, 300), square(450, 0, 550, 250)])
    glyph = Part([square(0, 600, 1000, 700), square(450, 0, 550, 1000)])

    class Fake:
        exclude: set = set()

        class font:
            static = True
            own = staticmethod(lambda char: True)
            glyph = staticmethod(lambda char: glyph)

        ink = staticmethod(lambda char: 1.0)
        _stood_clear = compose.Composer._stood_clear

    def drawn(child: str, top: list[Contour]) -> Placed:
        groups = [[Placed(Part(top), Part(top).box, Part(top).box)], [Placed(flat, flat.box, flat.box, origin="host X")]]
        compose.Composer._clear_of_legs(Fake(), child, groups)
        return groups[1][0]

    foot = drawn("朩", legs.contours)
    assert foot.origin == "glyph 朩" and foot.target[0] > 240 and foot.target[2] < 760
    # A touch at the stem is left as laid out.
    assert drawn("朩", [*legs.contours, square(480, 280, 520, 1000)]).target == flat.box


@pytest.mark.parametrize("style", ["sans", "serif", "woodblock", "fangsong", "regular", "pen-writing"])
def test_the_bar_of_zhu_stands_clear_of_the_legs_above_it(style: str) -> None:
    for sequence in ("⿱其朩", "⿱共朩", "⿱夫朩"):
        above, foot = _composer(style).compose(sequence)
        size = 512
        ink = compose.raster([above], size)
        assert not (compose._grown_mask(ink, 1) & compose.raster([foot], size)).any(), sequence


def test_a_foot_without_a_bar_keeps_its_width_under_a_wide_part() -> None:
    heart = _composer("sans").compose("⿱艮㣺")[-1]
    assert heart.target[2] - heart.target[0] > 850


def test_fangsong_draws_zhu_as_its_tea_does() -> None:
    # The face has no 朩: crossing its 十 with its 八 draws another shape.
    for sequence in ("朩", "⿱其朩", "⿱田朩"):
        assert _composer("fangsong").compose(sequence)[-1].origin.endswith(" 茶"), sequence


def test_a_form_the_layout_has_seen_there_is_laid_out_by_it() -> None:
    composer = _composer("sans")
    # 訂 writes 言 beside 丁, but 訁 on the left is common enough for the layout to place itself.
    assert composer.by_sequence.get("⿰言丁") == "訂"
    assert composer.layout.tables["all"].counts.get(("L", "訁"), 0) >= compose.FORM_LEARNED
    assert composer._form_sibling("⿰", ["訁", "丁"], composer.face, True) is None


def test_the_forms_are_the_browsers() -> None:
    import json

    rows = json.loads((Path(__file__).resolve().parents[1] / "js/src/positional-forms.json").read_text(encoding="utf-8"))
    mine = [(place, base, form) for form, found in compose.radical_places().items() for base, place in found]
    assert sorted(mine) == sorted(map(tuple, rows))


def test_a_form_takes_the_boxes_its_base_would_where_no_character_writes_the_base() -> None:
    # No character is ⿱田木: ⿱田朩 stands as the learned layout stands ⿱田木, 田 the same height.
    composer = _composer("sans")
    assert composer.by_sequence.get("⿱田木") is None
    assert composer._form_bases("⿱", 1, "朩") == ["木"]
    assert composer._form_bases("⿺", 0, "朩") == ["𣎳", "木"]
    assert composer._form_bases("⿺", 1, "朩") == []
    assert composer._form_bases("⿱", 0, "\uFA5D") == []
    assert composer._learned_boxes("⿱", ["田", "朩"], None) == composer._learned_boxes("⿱", ["田", "木"], None)
    tian, _ = composer.compose("⿱田朩")
    assert tian.target == composer.compose("⿱田木")[0].target


def test_clear_upward_lifts_dot_above_higher_bar_without_dropping_below() -> None:
    # Outer bar at y∈[600, 660] with a vertical stem at x∈[460, 540]; dot starts overlapping the bar.
    outer = Part([square(80, 600, 920, 660), square(460, 0, 540, 840)])
    dot = Part([square(620, 630, 820, 790)])
    region = (0.0, 0.0, 1000.0, 840.0)
    outer_group = [Placed(outer, outer.box, outer.box)]
    dot_group = [Placed(dot, dot.box, dot.box)]
    compose._clear_upward(outer_group, dot_group, region, 75.0)
    assert dot_group[0].target[1] > 660.0
    assert dot_group[0].target[3] <= region[3] + 2.0
    assert compose._collision(outer_group, dot_group, region, size=96) == 0.0


@pytest.mark.parametrize("style", ["sans", "serif"])
def test_zhu_dot_and_water_zhu_dot_follow_shu_with_clear_dot(style: str) -> None:
    composer = _composer(style)
    assert composer._form_proxy("⿺朩丶") == "朩"
    assert composer._learned_boxes("⿰", ["氵", "⿺朩丶"], None) == composer._learned_boxes("⿰", ["氵", "朩"], None)
    root = composer.compose("⿺朩丶")
    assert any(p.origin in ("teacher 朮", "teacher 术") for p in root)
    outer_root = [p for p in root if p.origin not in ("teacher 朮", "teacher 术")]
    dot_root = [p for p in root if p.origin in ("teacher 朮", "teacher 术")]
    assert compose._collision(outer_root, dot_root, composer.face, size=96) == 0.0

    water = composer.compose("⿰氵⿺朩丶")
    assert any(p.origin in ("teacher 朮", "teacher 术") for p in water)
    assert not any(p.origin == "teacher 戈" for p in water)
    dot_w = [p for p in water if p.origin in ("teacher 朮", "teacher 术")]
    zhu_w = [p for p in water if "朩" in p.origin]
    assert zhu_w and dot_w
    assert compose._collision(zhu_w, dot_w, zhu_w[0].target, size=96) == 0.0

    grass = composer.compose("⿱艹⿺朩丶")
    assert any(p.origin in ("teacher 朮", "teacher 术") for p in grass)

    narrow = composer.compose("⿰水⿺朩丶")
    assert any(p.origin in ("teacher 朮", "teacher 术") for p in narrow)
    dot_n = [p for p in narrow if p.origin in ("teacher 朮", "teacher 术")][0]
    zhu_n = [p for p in narrow if "朩" in p.origin][0]
    assert dot_n.target[0] > (zhu_n.target[0] + zhu_n.target[2]) / 2


def test_shu_agrees_rejects_wood_drawn_shu_for_zhu_ids() -> None:
    composer = _composer("woodblock")
    # Woodblock's 沭 draws 术 (2 right-side contours) while 朮 draws 𣎳+丶 (4 contours),
    # so ⿰氵朮 must compose from 氵 and 朮 rather than collapsing to glyph 沭.
    parts = composer.compose("⿰氵朮")
    assert not (len(parts) == 1 and parts[0].origin == "glyph 沭")
