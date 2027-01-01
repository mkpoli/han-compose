"""A character with a variation selector the face lacks is drawn from its form's own components."""

import ast
from pathlib import Path
from types import SimpleNamespace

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
    composer.by_sequence, composer.spelled, composer.sequences = named or {}, set(), {}
    return composer


def written(node: compose.Node, held: list[str], exclude: frozenset[str] = frozenset()) -> compose.Node:
    return composer_of(held, exclude)._forms_written_out(node)


def test_a_form_without_a_glyph_is_laid_out_as_the_plain_character() -> None:
    assert written(("⿰", "石", FORM), ["石", "巷"]) == ("⿰", "石", FORM)
    assert compose._plain_of(composer_of([]), FORM) == "巷"


def test_a_form_that_is_a_frame_is_written_out() -> None:
    frame, held = "匿\U000e0103", "若\U000e0103"
    assert written(("⿰", "日", frame), ["日", "匿"]) == ("⿰", "日", ("⿷", "匸", held))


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


def test_a_sequence_that_names_the_plain_character_through_a_part_is_composed(monkeypatch: pytest.MonkeyPatch) -> None:
    form = "前\U000e0101"
    monkeypatch.setattr(compose, "selector_forms", lambda _style=None: {form: "⿱䒑⿰月刂"})
    composer = composer_of(["前", "刖"], named={"⿰月刂": "刖", "⿱䒑刖": "前"})
    composer._forms_written_out(form)
    assert "⿱䒑⿰月刂" in composer.spelled


def test_a_borrowed_form_keeps_the_glyph_there_is() -> None:
    form = "荂\U000e0103"
    assert form in compose.borrowed_forms()
    assert written(("⿰", "訁", form), ["訁", form]) == ("⿰", "訁", form)
    assert compose._plain_of(composer_of([form]), form) == form
    assert compose._plain_of(composer_of(["⺿", "夸"]), form) == "荂"


def test_what_a_drawing_spells_does_not_reach_the_next(monkeypatch: pytest.MonkeyPatch) -> None:
    composer = composer_of(["石", "共", "㔾", "巷"], named={"⿱共㔾": "巷"})
    for name in ("_columns", "_spaced", "_beside_rows", "_shared_frames", "_ink_values", "_aspects"):
        setattr(composer, name, {})
    seen: list[tuple[bool, dict]] = []

    class Drawn(Exception):
        pass

    def stop(tree: compose.Node) -> compose.Node:
        seen.append(("⿱共㔾" in composer.spelled, dict(composer._ink_values)))
        raise Drawn

    monkeypatch.setattr(composer, "_cancel_transforms", stop, raising=False)
    composer.spelled = {"⿰甲乙"}
    for sequence in ("⿰石⿱共㔾", f"⿰石{FORM}", "⿰石⿱共㔾"):
        composer._ink_values[("kept",)] = (1,)
        with pytest.raises(Drawn):
            composer.compose(sequence)
    assert seen == [(False, {("kept",): (1,)}), (True, {}), (False, {})]
    assert composer.spelled == {"⿰甲乙"}


def test_a_style_leaves_out_the_forms_it_draws_in_another_shape() -> None:
    form = "𦐇\U000e0100"
    assert form in compose.selector_forms() and form in compose.selector_forms("serif")
    assert form not in compose.selector_forms("sans")
    assert len(compose.selector_forms()) > len(compose.selector_forms("sans")) > 100


def test_a_form_is_measured_as_the_plain_character(monkeypatch: pytest.MonkeyPatch) -> None:
    composer = composer_of(["巷"])
    monkeypatch.setattr(composer, "_rate_metric", lambda _node: None, raising=False)
    monkeypatch.setattr(composer, "_reference_context", lambda: None, raising=False)
    monkeypatch.setattr(composer, "ink", lambda node, **_: ("ink", node), raising=False)
    composer._crossed = {("巷", 0): 3.0}
    assert composer._ink(FORM, frozenset()) == ("ink", "巷")
    assert composer.crossings(FORM, 0) == 3.0


def test_a_brush_style_does_not_build_a_form_with_a_sans_part() -> None:
    composer = composer_of(["凵", "又"])
    composer.font.sans = lambda char: char == "又"
    assert composer._sans_part("glyph 又") and not composer._sans_part("glyph 凵")
    assert not composer._sans_part("learned 又")
    # A frame with a Sans part inside stays whole, so that it is refused.
    assert composer._forms_written_out("凶\U000e0102") == "凶\U000e0102"


def test_a_sans_outline_deep_in_a_frame_is_found() -> None:
    composer = composer_of(["凵", "木", "甲"])
    composer.font.sans = lambda char: char == "甲"
    composer.sequences = {"又": "⿰木甲"}
    assert composer._forms_written_out("凶\U000e0102") == "凶\U000e0102"
    composer.sequences = {"又": "⿰木木"}
    assert composer._forms_written_out("凶\U000e0102") == ("⿶", "凵", "又")


def test_the_sans_fallback_of_a_brush_style_is_known() -> None:
    font = compose.Font.__new__(compose.Font)
    font.own = lambda char: char == "木"
    fallback = SimpleNamespace(path=Path("GenZuiSans-Regular.ttf"), cmap={ord("木"): "a", ord("又"): "b"})
    font.fallbacks = [fallback]
    for style, found in (("pen-writing", True), ("sans", False)):
        font.style = compose.STYLES[style]
        assert font.sans("又") is found and not font.sans("木") and not font.sans("廾")


def test_a_form_described_in_full_stays_borrowed_beside_a_sibling_written_the_same(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.syspath_prepend(str(Path(__file__).parents[1] / "scripts"))
    from build_selector_forms import written_alike

    full, partial = "甲\U000e0100", "乙\U000e0100"
    forms = {full: ("⿱口日", "components"), partial: ("⿱口日", "components")}
    texts = {"丙\U000e0100": f"⿰木{full}", "丙\U000e0101": f"⿰木{partial}"}
    readings = {form: [(text, "components")] for form, text in texts.items()}
    assert written_alike(readings, forms, {partial}) == {partial}
    readings["丙\U000e0102"] = [("⿰木⿱口日", "components")]
    assert written_alike(readings, forms, {partial}) == {full, partial}
    readings = {"丙\U000e0100": [(f"⿰{partial}{full}", "components")], "丙\U000e0101": [(f"⿰{partial}⿱口日", "components")]}
    assert written_alike(readings, forms, {partial}) == {full, partial}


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
