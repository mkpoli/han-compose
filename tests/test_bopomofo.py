"""Bopomofo letters beside Han parts: every style draws them, near the weight of the character."""

import numpy as np
import pytest

from han_compose import compose as C
from han_compose.vocab import cache_root


def composer(style: str) -> C.Composer:
    face = C.STYLES[style]
    needed = [s for s in (face.font, *face.fallbacks, face.letters) if s is not None and s.bundled is None]
    if not all((cache_root() / "fonts" / s.file).exists() for s in needed):
        pytest.skip(f"The fonts of {style} are not in the cache.")
    return C.Composer(C.Font.of(style), C.drawn_sequences(style))


def stroke(part: C.Placed) -> float:
    """The mean stroke width a part is drawn with: twice its area over its outline."""
    area = length = 0.0
    for ring in C._rings(part.part.contours, part.contours(), steps=8):
        after = np.roll(ring, -1, axis=0)
        area += float((ring[:, 0] * after[:, 1] - after[:, 0] * ring[:, 1]).sum()) / 2
        length += float(np.hypot(*(after - ring).T).sum())
    return 2 * abs(area) / length


@pytest.mark.parametrize("style", list(C.STYLES))
def test_letters_match_the_weight_of_the_part_beside_them(style: str) -> None:
    c = composer(style)
    for sequence in ("⿰木ㄅ", "⿰日⿳ㄇ一ㄥ", "⿰口⿱ㄉㄚ"):
        han, *letters = c.compose(sequence)
        for letter in letters:
            if "一" not in letter.origin:
                assert 0.5 < stroke(letter) / stroke(han) < 1.6, (sequence, letter.origin)


def test_a_syllable_stands_in_even_slots_with_yi_among_its_letters() -> None:
    parts = composer("sans").compose("⿳ㄑ一ㄥ")
    assert [p.origin for p in parts] == ["glyph ㄑ", "glyph 一", "glyph ㄥ"]
    middles = [(p.target[1] + p.target[3]) / 2 for p in parts]
    assert middles[0] - middles[1] == pytest.approx(middles[1] - middles[2], abs=30)
