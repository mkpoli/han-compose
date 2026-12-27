"""Host cuts listed as wrong in a style's font are not taken."""

import sys
from functools import lru_cache
from pathlib import Path

import pytest

from han_compose import compose
from han_compose.vocab import cache_root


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


@pytest.mark.parametrize(("style", "sequence", "host", "path"), [
    # 畐's first 一 is one outline with 勹 in Zhuque's 匐.
    ("fangsong", "⿹勹龍", "匐", ()),
    # The lower right 龍 of Kureedo's 𪚥 is cut below its first stroke.
    ("pen-writing", "⿱雲⿱龍龍", "𪚥", (1,)),
    # 魚's fourth 灬 dot is one outline with 𣶒 in Plangothic's 𬵞.
    ("sans", "⿰舌𣶒", "𬵞", ()),
])
def test_a_listed_host_gives_no_part(style: str, sequence: str, host: str, path: tuple) -> None:
    composer = _composer(style)
    assert composer.wrong_cut(host, compose.parse(composer.sequences[host]), path)
    assert all(part.origin.split()[-1] != host for part in composer.compose(sequence))


def test_fused_bottom_dot_host_cut_is_rejected_without_table_entry() -> None:
    composer = _composer("sans")
    # Plangothic's 𩵒 (⿰魚八) fuses 魚's fourth 灬 dot into 八 and is not listed in han-wrong-cuts.tsv.
    assert not composer.wrong_cut("𩵒")
    assert composer._cut(composer.font.glyph("𩵒"), compose.parse("⿰魚八"), strict=True) is None
    # Clean 𢏮 (⿰弓𣶒) still cuts cleanly.
    assert composer._cut(composer.font.glyph("𢏮"), compose.parse("⿰弓𣶒"), strict=True) is not None
