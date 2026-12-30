"""辶 radical variants (⻌ U+2ECC, ⻍ U+2ECD, ⻎ U+2ECE) inherit 辶's ⿺ enclosure room and never collapse to ⿰."""

import sys
from pathlib import Path

import pytest

from han_compose import compose
from han_compose.vocab import cache_root


def test_chuo_variants_inherit_enclosed_share_and_twins() -> None:
    for ch in ("⻌", "⻍", "⻎"):
        assert compose.Composer._SIBLING_RADICAL_TWINS[ch] == "辶"

    expected = (0.26, 0.14, 0.99, 1.03)
    fake = compose.Composer.__new__(compose.Composer)
    fake.exclude = set()
    fake.__dict__["_written_round"] = {}
    fake.__dict__["_enclosed_shares"] = {("⿺", "辶"): expected}
    for ch in ("⻌", "⻍", "⻎"):
        assert fake._enclosed_share("⿺", ch) == expected
    # Non-⿺ operators do not alias to 辶.
    assert fake._enclosed_share("⿰", "⻌") is None


def test_chuo_variants_wrap_in_serif() -> None:
    style = compose.STYLES["serif"]
    if not all((cache_root() / "fonts" / source.file).exists() for source in (style.font, *style.fallbacks)):
        pytest.skip("The Serif fonts are not cached.")
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
    import compose_ids

    composer = compose_ids._composer("serif")
    if composer.layout is None:
        pytest.skip("The Serif layout is not cached.")

    base_share = composer._enclosed_share("⿺", "辶")
    assert base_share is not None
    for ch in ("⻌", "⻍"):
        assert composer._enclosed_share("⿺", ch) == base_share
        placed = composer.compose(f"⿺{ch}庶")
        assert len(placed) == 2
        outer, inner = placed
        # The enclosing ⻌/⻍ spans the full glyph width rather than squashing into a left ⿰ column.
        assert outer.target[2] - outer.target[0] > 800
        # 庶 sits inside the lower-left sweep rather than beside a narrow column.
        assert inner.target[0] > outer.target[0] + 200
        assert inner.target[1] > outer.target[1] + 50
        assert inner.target[2] <= outer.target[2] + 20
