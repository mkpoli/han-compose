"""A part held by a ⿺ whose outer part is built from several and leaves it only a scrap stands beside it."""

import sys
from pathlib import Path

import pytest

from han_compose import compose
from han_compose.vocab import cache_root


def test_a_scrap_is_an_opening_too_small_to_hold_a_part() -> None:
    region = (0.0, 0.0, 1000.0, 1000.0)
    assert compose._is_scrap(None, region)
    assert compose._is_scrap((700, 0, 950, 900), region)
    assert compose._is_scrap((100, 0, 950, 250), region)
    assert not compose._is_scrap((600, 0, 950, 400), region)


def test_a_part_under_a_built_holder_stands_beside_it() -> None:
    style = compose.STYLES["fangsong"]
    if not all(source.bundled or (cache_root() / "fonts" / source.file).exists() for source in (style.font, *style.fallbacks)):
        pytest.skip("The Fangsong fonts are not cached.")
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
    import compose_ids

    composer = compose_ids._composer("fangsong")
    if composer.layout is None:
        pytest.skip("The Fangsong layout is not cached.")
    held = composer.compose("⿺䖍木")[-1].target
    assert held[3] - held[1] > 500 and held[2] - held[0] > 300


def test_a_row_inside_the_holder_keeps_its_clearance() -> None:
    inside, earlier = [["a"], ["b"]], [["x"], ["y"]]

    class Stub:
        _columns = [earlier]

        def _node(self, node: tuple, region: tuple) -> list[str]:
            self._columns.extend([inside, [["a", "b"], ["c"]]])
            return ["a", "b", "c"]

    stub = Stub()
    assert compose.Composer._beside_no_foot(stub, ["A", "C"], (0, 0, 1, 1)) == ["a", "b", "c"]
    assert stub._columns == [earlier, inside]


def test_a_surround_with_another_head_is_left_to_the_stroke_check(monkeypatch: pytest.MonkeyPatch) -> None:
    """The ink of a surround whose head sits lower than its fellows' lies elsewhere; its strokes are the same."""
    import numpy as np

    def bar(row: int) -> np.ndarray:
        mask = np.zeros((64, 64), bool)
        mask[row:row + 8] = True
        return mask

    composer = compose.Composer.__new__(compose.Composer)
    monkeypatch.setattr(compose, "_square", lambda piece: bar(40))
    monkeypatch.setattr(compose.Composer, "_consensus", lambda self, place, operand: ([bar(4)] * 5, True))
    monkeypatch.setattr(compose.Composer, "_strokes_kept", lambda self, *args: True)
    assert composer._like_fellows(None, "⿸0", "虍")
    assert not composer._like_fellows(None, "⿰0", "虍")


def test_strokes_alone_are_no_part_to_stand_beside() -> None:
    assert compose._only_strokes("丶")
    assert compose._only_strokes(("⿱", "丿", "丶"))
    assert not compose._only_strokes("口")
    assert not compose._only_strokes(("⿱", "丶", "口"))
