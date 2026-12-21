from __future__ import annotations

from types import SimpleNamespace

from han_compose import compose


def test_left_yan_respells_as_its_form_and_back() -> None:
    assert compose.same_shape_twins("⿰訁冝") == ["⿰言冝"]
    assert compose.same_shape_twins("⿰言冝") == ["⿰訁冝"]
    assert compose.same_shape_twins("⿲言丨冝") == ["⿲訁丨冝"]
    assert compose.same_shape_twins("⿱艹⿰言冝") == ["⿱艹⿰訁冝"]
    assert sorted(compose.same_shape_twins("⿱⿰言言言")) == sorted(["⿱⿰訁言言"])
    for sequence in ("言", "訁", "⿰口言", "⿱言口", "⿱口⿰口言"):
        assert compose.same_shape_twins(sequence) == []


def test_either_spelling_names_the_character_without_taking_anothers_own() -> None:
    drawn = set("𧨏誼唁X")
    stand_in = SimpleNamespace(
        sequences={"𧨏": "⿰訁冝", "誼": "⿰訁宜", "X": "⿰言宜", "唁": "⿰口言"},
        font=SimpleNamespace(has=drawn.__contains__),
    )
    found = compose.Composer.by_sequence.func(stand_in)
    assert found["⿰言冝"] == found["⿰訁冝"] == "𧨏"
    # A character spelled with 言 itself keeps that spelling.
    assert found["⿰言宜"] == "X"
    assert found["⿰訁宜"] == "誼"
    assert "⿰口訁" not in found
