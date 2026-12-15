from __future__ import annotations

from types import SimpleNamespace

from han_compose import compose


def test_a_stacked_deer_frame_gains_its_enclosure_spelling_at_any_depth() -> None:
    assert compose.spelling_twins("⿱鹿米") == ["⿸鹿米"]
    assert compose.spelling_twins("⿰月⿱鹿灬") == ["⿰月⿸鹿灬"]
    assert sorted(compose.spelling_twins("⿰⿱鹿米⿱鹿几")) == sorted(["⿰⿸鹿米⿱鹿几", "⿰⿱鹿米⿸鹿几", "⿰⿸鹿米⿸鹿几"])
    assert compose.spelling_twins("⿰⿱鹿米⿸鹿金") == ["⿰⿸鹿米⿸鹿金"]
    for sequence in ("鹿", "⿸鹿米", "⿸鹿金", "⿰鹿米", "⿱广米", "⿱麻米", "⿲⿱鹿一⿱鹿二⿱鹿三⿱鹿四"):
        assert compose.spelling_twins(sequence) == []


def test_stacked_deer_sequences_accept_enclosure_spelling_without_collapsing_enclosed_ones() -> None:
    # One sequence per character, as a source table keeps them: 麋 under its J/K spelling, 鏖
    # under its G/J/K/P enclosure spelling, 麤 under its own stack, and 麂 beside a stand-in X that
    # owns its enclosure twin.
    drawn = set("麋攗鏖麤麂") | {"X"}
    stand_in = SimpleNamespace(
        sequences={"麋": "⿱鹿米", "攗": "⿰扌麋", "鏖": "⿸鹿金", "麤": "⿱鹿𱋁", "麂": "⿱鹿几", "X": "⿸鹿几", "蘪": "⿱艹麋"},
        font=SimpleNamespace(has=drawn.__contains__),
    )
    found = compose.Composer.by_sequence.func(stand_in)
    assert found["⿸鹿米"] == found["⿱鹿米"] == "麋"
    assert found["⿸鹿金"] == "鏖"
    assert "⿱鹿金" not in found
    assert found["⿸鹿𱋁"] == "麤"
    # A character's own sequence wins over another's twin.
    assert found["⿱鹿几"] == "麂"
    assert found["⿸鹿几"] == "X"
    # Characters the font lacks name nothing, under either spelling, and keep their own spelling.
    assert "⿱艹麋" not in found
    stand_in.font = SimpleNamespace(has=(drawn - {"X"}).__contains__)
    assert "⿸鹿几" not in compose.Composer.by_sequence.func(stand_in)
    # A nested stacked frame takes its enclosure twin too.
    stand_in.sequences["臕"], stand_in.font = "⿰月⿱鹿灬", SimpleNamespace(has=(drawn | {"臕"}).__contains__)
    assert compose.Composer.by_sequence.func(stand_in)["⿰月⿸鹿灬"] == "臕"
