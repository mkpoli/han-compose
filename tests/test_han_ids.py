"""Tests for building `data/vocab/han-ids.tsv` from `ids-input` (without BabelStone IDS)."""

from __future__ import annotations

import importlib.util
from pathlib import Path

from han_compose import compose

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("build_han_ids", ROOT / "scripts/build_han_ids.py")
build = importlib.util.module_from_spec(spec)
spec.loader.exec_module(build)


def test_lv0_positional_variants_map_to_positional_forms() -> None:
    assert build.clean_lv0_sequence("鉄", "⿰金dt失.") == "⿰釒失"
    assert build.clean_lv0_sequence("理", "⿰王t里.") == "⿰𤣩里"
    assert build.clean_lv0_sequence("物", "⿰牛t勿") == "⿰牜勿"
    assert build.clean_lv0_sequence("語", "⿰言.吾") == "⿰訁吾"
    assert build.clean_lv0_sequence("尙", "⿱小s冋") == "⿱𡭔冋"
    # Full forms outside those positional variants stay intact.
    assert build.clean_lv0_sequence("釜", "⿱父金.") == "⿱父金"
    assert build.clean_lv0_sequence("誓", "⿱折言.") == "⿱折言"


def test_lv0_preserves_expressive_modifiers_and_stroke_chains() -> None:
    assert build.clean_lv0_sequence("与", "⿺⿻[b]㇉一.一.") == "⿺⿻[b]㇉一一"
    assert build.clean_lv0_sequence("之", "⿱丶#(㇇乀)") == "⿱丶#(㇇乀)"
    assert build.clean_lv0_sequence("甩", "⿻[1:]乚月.") == "⿻[1:]乚月"
    # Atomic markers and single-stroke identities are skipped.
    assert build.clean_lv0_sequence("◜", "#") is None
    assert build.clean_lv0_sequence("㇀", "#(T)") is None


def test_format_row_entries_merges_unihan_regions_and_curated_overrides() -> None:
    # Japan differs from default: explicit J stays J, default gets remaining Unihan regions.
    assert build.format_row_entries("侮", "⿰亻每(.);⿰亻毎(J)", "GHTJKP", None) == [
        "⿰亻每(GHTKP)",
        "⿰亻毎(J)",
    ]
    # Pure stroke-variant tags like (d) do not become regional forms.
    assert build.format_row_entries("承", "⿻了.⿲㇇三⿺乀.丿(.);⿻了.⿲㇇三⿺丶.丿(d)", "GHTJKPV", None) == [
        "⿻了⿲㇇三⿺乀丿(GHTJKPV)",
    ]
    # Trailing stroke chains without a region tag stay intact.
    assert build.format_row_entries("卍", "⿻㇅#(丨-一丨)", "GHTJKV", None) == [
        "⿻㇅#(丨-一丨)(GHTJKV)",
    ]
    # Curated ids-project.tsv reading takes precedence.
    assert build.format_row_entries("𣲍", "⿰水兀", "V", "⿰氵兀")[0] == "⿰氵兀(V)"


def test_built_table_covers_extension_j_and_has_no_babelstone_placeholders() -> None:
    seqs = compose.japanese_sequences()
    assert len(seqs) > 100_000
    assert any(0x323B0 <= ord(ch) <= 0x33479 for ch in seqs)
    assert all("{" not in s and "？" not in s for s in seqs.values())
    assert seqs["侮"] == "⿰亻毎"
    assert seqs["与"] == "⿺⿻[b]㇉一一"
    assert seqs["鉄"] == "⿰釒失"
    assert seqs["理"] == "⿰𤣩里"
