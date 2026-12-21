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


def test_enclosing_deer_sequences_rekey_to_enclosure_without_collapsing_stacked_queries() -> None:
    # One sequence per character, as a source table keeps them: 麋 under its J/K spelling, 鏖
    # under its G/J/K/P enclosure spelling, truly stacked 麤 under its own stack, and 麂 beside a
    # stand-in X that owns its enclosure twin.
    drawn = set("麋攗鏖麤麂") | {"X"}
    stand_in = SimpleNamespace(
        sequences={"麋": "⿱鹿米", "攗": "⿰扌麋", "鏖": "⿸鹿金", "麤": "⿱鹿𱋁", "麂": "⿱鹿几", "X": "⿸鹿几", "蘪": "⿱艹麋"},
        font=SimpleNamespace(has=drawn.__contains__),
    )
    found = compose.Composer.by_sequence.func(stand_in)
    assert found["⿸鹿米"] == "麋"
    assert "⿱鹿米" not in found
    assert found["⿰扌麋"] == "攗"
    assert "⿰扌⿱鹿米" not in found
    assert found["⿸鹿金"] == "鏖"
    assert "⿱鹿金" not in found
    # Truly stacked 麤 stays at ⿱鹿𱋁 and does not claim ⿸鹿𱋁.
    assert found["⿱鹿𱋁"] == "麤"
    assert "⿸鹿𱋁" not in found
    # A character's own sequence wins over another's twin, and enclosing 麂 does not claim ⿱鹿几.
    assert "⿱鹿几" not in found
    assert found["⿸鹿几"] == "X"
    # Characters the font lacks name nothing, under either spelling, and keep their own spelling.
    assert "⿱艹麋" not in found
    stand_in.font = SimpleNamespace(has=(drawn - {"X"}).__contains__)
    assert "⿸鹿几" not in compose.Composer.by_sequence.func(stand_in)
    # A nested enclosing deer frame re-keys to its enclosure twin and drops its stacked spelling.
    stand_in.sequences["臕"], stand_in.font = "⿰月⿱鹿灬", SimpleNamespace(has=(drawn | {"臕"}).__contains__)
    found_biao = compose.Composer.by_sequence.func(stand_in)
    assert found_biao["⿰月⿸鹿灬"] == "臕"
    assert "⿰月⿱鹿灬" not in found_biao


def test_enclosing_deer_hosts_index_as_enclosure_not_stacked() -> None:
    sequences = {"麋": "⿱鹿米", "攗": "⿰扌麋", "麤": "⿱鹿𱋁", "粟": "⿱覀米"}
    drawn = set(sequences) | {"鹿", "米", "扌", "𱋁", "覀"}
    stand_in = SimpleNamespace(
        sequences=sequences,
        atomic=frozenset(),
        font=SimpleNamespace(has=drawn.__contains__, own=drawn.__contains__),
    )
    stand_in._written_out = lambda c: compose.Composer._written_out(stand_in, c)
    stand_in._expanded = lambda n, ch, names, d: compose.Composer._expanded(stand_in, n, ch, names, d)
    stand_in._indexed = lambda fn: compose.Composer._indexed(stand_in, fn)
    hosts = compose.Hosts(stand_in, drawn.__contains__)
    # 麋 indexes under ⿸0/in, never under stacked T/B; 麤 stays under T and 粟 under B.
    assert [e[0] for e in hosts.get(("T", "鹿"), ())] == ["麤"]
    assert [e[0] for e in hosts.get(("B", "米"), ())] == ["粟"]
    assert [e[0] for e in hosts.get(("⿸0", "鹿"), ())] == ["麋", "攗"]
    assert [e[0] for e in hosts.get(("⿸1", "米"), ())] == ["麋", "攗"]
    # Expanding 攗 (⿰扌麋) must not populate R/⿱鹿米 with an enclosing 麋 cut.
    assert hosts.get(("R", "⿱鹿米"), []) == []
    assert [e[0] for e in hosts.get(("R", "⿸鹿米"), ())] == ["攗"]
    # Full-table indexing matches lazy Hosts lookups.
    whole, _ = hosts.whole
    assert [e[0] for e in whole.get(("T", "鹿"), ())] == ["麤"]
    assert [e[0] for e in whole.get(("B", "米"), ())] == ["粟"]
    assert whole.get(("R", "⿱鹿米"), []) == []
