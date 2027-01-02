"""Matched OFL Fraunces Latin outlines apply only to Regular Kai in Python (matching JS)."""

from types import SimpleNamespace

import numpy as np

from han_compose import compose


def _fake_composer(style_name: str, native_k: compose.Part) -> compose.Composer:
    c = compose.Composer.__new__(compose.Composer)
    c.exclude = set()
    c.font = SimpleNamespace(
        style=SimpleNamespace(name=style_name),
        glyph=lambda ch: native_k if ch == "K" else None,
        own=lambda ch: ch == "K",
    )
    return c


def test_regular_latin_bundle_loads_and_applies_only_to_regular() -> None:
    latin = compose._regular_latin()
    assert len(latin) == 189
    for ch in ("A", "K", "R", "a", "g", "0", "É"):
        assert ch in latin
        part, os_scale = latin[ch]
        assert len(part.contours) > 0
        assert os_scale == 0.94

    pts = np.array([[0.0, 0.0], [100.0, 0.0], [100.0, 100.0], [0.0, 100.0]])
    native_k = compose.Part([compose.Contour([("moveTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False)], pts, pts)])

    reg = _fake_composer("regular", native_k)
    assert reg._leaf_glyph("K") is latin["K"][0]
    reg.exclude = {"K"}
    assert reg._leaf_glyph("K") is native_k

    for other_style in ("sans", "serif", "woodblock", "fangsong", "pen-writing"):
        other = _fake_composer(other_style, native_k)
        assert other._leaf_glyph("K") is native_k
