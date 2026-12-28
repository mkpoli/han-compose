"""Bopomofo letters beside Han parts: every style draws them, near the weight of the character."""

import pytest

from han_compose import compose as C
from han_compose import compose_layout as L
from han_compose.vocab import cache_root


def composer(style: str) -> C.Composer:
    face = C.STYLES[style]
    needed = [s for s in (face.font, *face.fallbacks, face.letters) if s is not None and s.bundled is None]
    if not all((cache_root() / "fonts" / s.file).exists() for s in needed):
        pytest.skip(f"The fonts of {style} are not in the cache.")
    return C.Composer(C.Font.of(style), C.drawn_sequences(style))


@pytest.mark.parametrize("style", list(C.STYLES))
def test_letters_match_the_weight_of_the_part_beside_them(style: str) -> None:
    c = composer(style)
    for sequence in ("⿰木ㄅ", "⿰日⿳ㄇ一ㄥ", "⿰口⿱ㄉㄚ"):
        han, *letters = c.compose(sequence)
        for letter in letters:
            assert 0.65 < C._drawn_stroke(letter)[0] / C._drawn_stroke(han)[0] < 1.0, (sequence, letter.origin)


@pytest.mark.parametrize("style", ["sans", "regular"])
def test_the_letters_of_one_stack_have_nearly_one_stroke(style: str) -> None:
    c = composer(style)
    for sequence in ("⿰氵⿳ㄑ一ㄥ", "⿰日⿳ㄍㄩㄣ"):
        strokes = [C._drawn_stroke(p)[0] for p in c.compose(sequence)[1:]]
        assert max(strokes) / min(strokes) < 1.2, (sequence, strokes)


def test_a_lone_yi_is_as_wide_as_the_bars_it_looks_like() -> None:
    c = composer("sans")
    table = type("Table", (), {"usual": lambda self, place, kid: (None, None, int(kid == "二"))})()
    assert L.table_key(c, "R", "ㄧ", table) == "二"


def test_a_syllable_stands_in_even_slots_with_yi_among_its_letters() -> None:
    parts = composer("sans").compose("⿳ㄑ一ㄥ")
    assert [p.origin for p in parts] == ["glyph ㄑ", "glyph ㄧ", "glyph ㄥ"]
    middles = [(p.target[1] + p.target[3]) / 2 for p in parts]
    assert middles[0] - middles[1] == pytest.approx(middles[1] - middles[2], abs=30)
