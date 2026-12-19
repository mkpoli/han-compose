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


@pytest.mark.parametrize("style", ["sans", "serif"])
def test_zhu_under_qi_takes_the_room_of_mu_in_qi_mu(style: str) -> None:
    # 棊 writes 木 under 其: its 其 stays where its designer put it, and 朩 takes 木's room, its bar
    # kept between 其's legs as 木's is.
    composer = _composer(style)
    host = composer._host_node("棊", ("⿱", "其", "木"), ())
    qi, form = composer.compose("⿱其朩")
    assert qi.origin == "teacher 棊" and qi.source == qi.target == host.pieces[0].box
    base = host.pieces[1].box
    assert (form.target[1], form.target[3]) == (base[1], base[3])
    assert base[0] < form.target[0] and form.target[2] < base[2]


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
    assert composer._form_bases("⿱", 0, "\uFA5D") == []
    assert composer._learned_boxes("⿱", ["田", "朩"], None) == composer._learned_boxes("⿱", ["田", "木"], None)
    tian, _ = composer.compose("⿱田朩")
    assert tian.target == composer.compose("⿱田木")[0].target
