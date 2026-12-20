"""A character written with an operand spelled out is recognised as that character."""

from types import SimpleNamespace

import numpy as np

from han_compose import compose as C

OPS = [("moveTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False)]


def _composer(sequences: dict[str, str], **options) -> C.Composer:
    points = np.array([[100, 0], [900, 0], [900, 800], [100, 800]], dtype=float)
    glyph = C.Part([C.Contour(OPS, points, points.copy())])
    font = SimpleNamespace(glyph=lambda char: glyph if char in sequences else None, has=lambda char: char in sequences,
                           own=lambda char: char in sequences)
    return C.Composer(font, sequences, weighted=False, hosted=False, **options)


SEQUENCES = {"喃": "⿰口南", "𬞑": "⿱艹喃", "口": "口", "南": "南", "艹": "艹"}
COMPOUND = {"辰": "辰", "曲": "曲", "雨": "雨", "農": "⿱曲辰", "𩅽": "⿱雨農"}


def test_operands_that_spell_a_character_are_joined_from_the_innermost_out() -> None:
    c = _composer(SEQUENCES)
    assert c._joined(C.parse("⿱艹⿰口南")) == ("⿱", "艹", "喃")
    assert c._joined(C.parse("⿱艹⿰口⿱南南")) == ("⿱", "艹", ("⿰", "口", ("⿱", "南", "南")))
    assert c._joined("喃") == "喃"


def test_a_character_spelled_out_is_drawn_as_its_glyph() -> None:
    c = _composer(SEQUENCES)
    assert [p.origin for p in c.compose("⿱艹⿰口南")] == ["glyph 𬞑"]


def test_an_excluded_character_is_not_joined() -> None:
    c = _composer(SEQUENCES, exclude={"喃"})
    assert c._joined(C.parse("⿱艹⿰口南")) == C.parse("⿱艹⿰口南")


def test_an_atomic_variant_names_the_character_it_is_written_as() -> None:
    c = _composer(COMPOUND)
    assert C.atomic_variants()["𮝾"] == "辰"
    assert c._joined(C.parse("⿱雨⿱曲𮝾")) == ("⿱", "雨", "農")
    assert [p.origin for p in c.compose("⿱雨⿱曲𮝾")] == ["glyph 𩅽"]


def test_an_attested_alias_description_draws_its_character() -> None:
    c = _composer({"爽": "⿻大㸚"})
    assert c.by_sequence["⿱亠⿻人⿱从丛"] == "爽"
    assert [p.origin for p in c.compose("⿱亠⿻人⿱从丛")] == ["glyph 爽"]


def test_a_canonical_sequence_keeps_its_own_metrics_before_variants_are_joined() -> None:
    c = _composer({"神": "⿰礻申", "礻": "礻", "申": "申"})
    node = C.parse("⿰礻申")
    assert c.ink(node) == c.ink("神")
    assert c._outlines(node) == c._outlines("神")


def test_an_aliased_description_takes_the_character_metrics() -> None:
    c = _composer({"爽": "⿻大㸚"})
    node = C.parse("⿱亠⿻人⿱从丛")
    assert c.ink(node) == c.ink("爽")
    assert c._outlines(node) == c._outlines("爽")


def test_a_literal_operand_identity_is_kept_before_folding_variants() -> None:
    c = _composer({"吕": "吕", "呂": "呂", "丨": "丨", "心": "心", "串": "⿻吕丨", "患": "⿱串心"})
    assert C.atomic_variants()["吕"] == "呂"
    assert c._joined(C.parse("⿱⿻吕丨心")) == ("⿱", "串", "心")
    assert [p.origin for p in c.compose("⿱⿻吕丨心")] == ["glyph 患"]


def test_a_literal_joined_outer_sequence_beats_folding_top_level_variants() -> None:
    c = _composer({"礻": "礻", "示": "示", "口": "口", "南": "南", "喃": "⿰口南", "𥘉": "⿰礻喃"})
    assert C.atomic_variants()["礻"] == "示"
    assert [p.origin for p in c.compose("⿰礻⿰口南")] == ["glyph 𥘉"]
