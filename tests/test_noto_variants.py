"""Tests for native Noto Sans / Noto Serif IVS selector decompositions."""

from han_compose import compose
from han_compose.noto_variants import NOTO_VARIANT_SEQUENCES, noto_variant_sequence


def test_noto_variant_sequences_cover_25_selectors_for_sans_and_serif_only() -> None:
    assert len(NOTO_VARIANT_SEQUENCES) == 25
    assert noto_variant_sequence("兼\U000e0105", "sans") == "⿱丷秉"
    assert noto_variant_sequence("卻\U000e0102", "serif") == "⿰谷卩"
    assert noto_variant_sequence("邦\U000e0104", "sans") == "邦"
    assert noto_variant_sequence("呈\U000e0104", "serif") == "呈"
    for style in ("woodblock", "fangsong", "regular", "pen-writing", None):
        assert noto_variant_sequence("兼\U000e0105", style) is None


def test_python_composes_noto_ivs_selectors_natively() -> None:
    for style in ("sans", "serif"):
        composer = compose.Composer(compose.Font.of(style), compose.drawn_sequences(style))
        for ivs in ("兼\U000e0105", "卻\U000e0102", "俞\U000e0102"):
            placed = composer.compose(ivs)
            assert placed
            assert not any(ivs in (p.origin or "") for p in placed)
