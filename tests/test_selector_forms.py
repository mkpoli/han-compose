"""A character with a variation selector the face lacks is drawn from its form's own components."""

import ast
from pathlib import Path

import pytest

from han_compose import compose

FORM = "巷\U000e0104"


class Font:
    """A font that has the characters of `held` and nothing else."""

    def __init__(self, held: str | list[str]) -> None:
        self.held = held

    def glyph(self, char: str) -> str | None:
        return char if char in self.held else None


def composer_of(held: list[str], exclude: frozenset[str] = frozenset(), named: dict[str, str] | None = None) -> compose.Composer:
    composer = compose.Composer.__new__(compose.Composer)
    composer.font, composer.exclude = Font(held), exclude
    composer.by_sequence, composer.spelled = named or {}, set()
    return composer


def written(node: compose.Node, held: list[str], exclude: frozenset[str] = frozenset()) -> compose.Node:
    return composer_of(held, exclude)._forms_written_out(node)


def test_a_form_without_a_glyph_is_written_out() -> None:
    assert written(("⿰", "石", FORM), ["石", "巷"]) == ("⿰", "石", ("⿱", "共", "㔾"))


def test_a_form_with_a_glyph_and_the_plain_character_stay() -> None:
    assert written(("⿰", "巷", FORM), [FORM]) == ("⿰", "巷", FORM)


def test_an_excluded_form_stays() -> None:
    assert written(("⿰", "石", FORM), ["石", "巷"], frozenset({FORM})) == ("⿰", "石", FORM)


def test_an_operator_keeps_its_modifier() -> None:
    tree = compose.parse("⿻[1]木口")
    assert compose.key(written(tree, ["木", "口"])) == "⿻[1]木口"


def test_a_sequence_that_names_the_plain_character_is_composed() -> None:
    composer = composer_of(["巷"], named={"⿱共㔾": "巷"})
    composer._forms_written_out(("⿰", "石", FORM))
    assert "⿱共㔾" in composer.spelled


def test_a_sequence_that_names_the_plain_character_through_a_part_is_composed() -> None:
    form = "前\U000e0101"
    composer = composer_of(["前", "刖"], named={"⿰月刂": "刖", "⿱䒑刖": "前"})
    composer._forms_written_out(form)
    assert "⿱䒑⿰月刂" in composer.spelled


def held_forms(node: compose.Node) -> set[str]:
    if isinstance(node, str):
        return set()
    held = {child for child in node[2:] if isinstance(child, str)} if node[0] in compose.ENCLOSE else set()
    return held.union(*(held_forms(child) for child in node[1:]))


def test_a_form_a_frame_holds_stays_whole() -> None:
    assert written(("⿵", "門", FORM), ["門", "巷"]) == ("⿵", "門", FORM)
    assert composer_of([])._plain_of(FORM) == "巷"


def test_a_borrowed_form_keeps_the_glyph_there_is() -> None:
    form = "荂\U000e0103"
    assert form in compose.borrowed_forms()
    assert written(("⿰", "訁", form), ["訁", form]) == ("⿰", "訁", form)
    assert composer_of([form])._plain_of(form) == form
    assert written(form, ["⺿", "夸"]) == ("⿱", "⺿", "夸")


def test_a_form_of_a_form_is_written_out_too() -> None:
    forms = compose.selector_forms()
    nested = {form: sequence for form, sequence in forms.items() if any(inner in sequence for inner in forms)}
    assert nested
    for form in nested:
        # A form a frame holds stays whole: 若 U+E0103 in 匿 U+E0103.
        assert set(compose._leaves(written(form, []))) & set(forms) <= held_forms(compose.parse(nested[form]))


def test_no_method_replaces_another_of_its_class() -> None:
    tree = ast.parse(Path(compose.__file__).read_text(encoding="utf-8"))
    for owner in (node for node in ast.walk(tree) if isinstance(node, ast.ClassDef)):
        names = [item.name for item in owner.body if isinstance(item, ast.FunctionDef)
                 and not any(isinstance(d, ast.Attribute) and d.attr in ("setter", "deleter") for d in item.decorator_list)]
        assert sorted(names) == sorted(set(names)), owner.name


def test_a_component_is_still_expanded_from_its_own_sequence() -> None:
    composer = compose.Composer.__new__(compose.Composer)
    composer.sequences, composer.atomic = {"処": "⿺夂几"}, {"日"}
    assert composer._written_out("処") == ("⿺", "夂", "几")
    assert composer._written_out("日") is None
    names: dict[int, str] = {}
    assert composer._expanded(("⿰", "扌", "処"), "拠", names, 1) == ("⿰", "扌", ("⿺", "夂", "几"))


@pytest.mark.parametrize("form", sorted(compose.selector_forms()))
def test_every_sequence_parses(form: str) -> None:
    assert isinstance(compose.parse(compose.selector_forms()[form]), tuple)
