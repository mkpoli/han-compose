from __future__ import annotations

from types import SimpleNamespace

from han_compose import compose


def test_a_deer_frame_pairs_its_enclosure_and_stack_spellings() -> None:
    assert compose.spelling_twin("⿸鹿米") == "⿱鹿米"
    assert compose.spelling_twin("⿱鹿米") == "⿸鹿米"
    assert compose.spelling_twin("⿸鹿⿱火日") == "⿱鹿⿱火日"
    for sequence in ("鹿", "⿰鹿米", "⿸广米", "⿸麻米", "⿱艹⿸鹿米", "⿰扌⿸鹿米"):
        assert compose.spelling_twin(sequence) is None


def test_each_sequence_names_its_character_under_either_spelling() -> None:
    # One sequence per character, as a source table keeps them: 麋 under its J/K spelling, 鏖
    # under its G spelling, 麤 under its own stack, and 麂 beside a stand-in X that owns its twin.
    drawn = set("麋攗鏖麤麂") | {"X"}
    stand_in = SimpleNamespace(
        sequences={"麋": "⿱鹿米", "攗": "⿰扌麋", "鏖": "⿸鹿金", "麤": "⿱鹿𱋁", "麂": "⿸鹿几", "X": "⿱鹿几", "蘪": "⿱艹麋"},
        font=SimpleNamespace(has=drawn.__contains__),
    )
    found = compose.Composer.by_sequence.func(stand_in)
    assert found["⿸鹿米"] == found["⿱鹿米"] == "麋"
    assert found["⿱鹿金"] == found["⿸鹿金"] == "鏖"
    assert found["⿸鹿𱋁"] == "麤"
    # A character's own sequence wins over another's twin.
    assert found["⿸鹿几"] == "麂"
    assert found["⿱鹿几"] == "X"
    # Characters the font lacks name nothing, under either spelling.
    assert "⿱艹麋" not in found
