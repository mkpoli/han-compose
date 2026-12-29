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
