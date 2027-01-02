"""A character only a fallback of another design draws is composed in the main font."""

import sys
from pathlib import Path
from types import SimpleNamespace

import pytest

from han_compose import compose
from han_compose.vocab import cache_root


def test_names_stroke_looks_only_for_cjk_strokes_characters() -> None:
    assert compose._names_stroke(compose.parse("⿱𠂆㇇"))
    assert not compose._names_stroke(compose.parse("⿺走馬"))


@pytest.mark.parametrize(("kindred", "own", "foreign"), [(False, False, True), (False, True, False), (True, False, False)])
def test_foreign_is_a_character_only_a_fallback_of_another_design_draws(kindred: bool, own: bool, foreign: bool) -> None:
    font = SimpleNamespace(style=SimpleNamespace(kindred=kindred), own=lambda _: own, glyph=lambda _: None, has=lambda _: True)
    assert compose.Composer(font, {}, weighted=False)._foreign("靇") is foreign


@pytest.fixture(scope="module")
def fangsong() -> compose.Composer:
    style = compose.STYLES["fangsong"]
    if not (cache_root() / "fonts" / style.font.file).exists():
        pytest.skip("The Fangsong fonts are not cached.")
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
    import compose_ids

    return compose_ids._composer("fangsong")


@pytest.mark.parametrize(("sequence", "char"), [("⿱雨龍", "靇"), ("⿺走馬", "𧽙"), ("⿰虫⿱艹魚", "䔡"), ("⿺辶叀", "𰺿"), ("⿺𰺿口", "𰺿"), ("⿺𰺿刂", "𰺿")])
def test_fangsong_never_falls_back_to_jigmo_and_composes_in_zhuque(fangsong: compose.Composer, sequence: str, char: str) -> None:
    assert not fangsong.font.has(char) and not fangsong.font.own(char)
    drawn = fangsong.compose(sequence)
    assert drawn
    assert all(fangsong.font.own(part.origin.split()[-1]) for part in drawn)


@pytest.mark.parametrize("sequence", ["𰺿", "⿺𰺿口", "⿺𰺿刂"])
def test_woodblock_cart(sequence: str) -> None:
    if not (cache_root() / "fonts" / compose.STYLES["woodblock"].font.file).exists():
        pytest.skip("Nôm Na Tống is not cached.")
    font = compose.Font.of("woodblock")
    walk, head, base, *side = compose.Composer(font, {}).compose(sequence)
    assert all(font.own(p.origin.split()[-1]) and p.fixed for p in [walk, head, base, *side])
    assert len(head.part.contours) == 5
    for counter in (head.part.contours[1], head.part.contours[3]):
        x, y = counter.light.T
        roof = x[y == max(y)]
        assert (max(roof) - min(roof)) / (max(x) - min(x)) == pytest.approx(0.89, abs=0.03)
    assert (compose.raster([head], 512) & compose.raster([base], 512)).any()
    assert not (compose.raster([walk], 512) & compose.raster([head, base, *side], 512)).any()
    if sequence != "𰺿":
        assert side[0].target[0] - max(head.target[2], base.target[2]) > 30
    with pytest.raises(LookupError, match="Missing native Woodblock cuts"):
        compose.Composer(font, {}, exclude={"牟"}).compose(sequence)
