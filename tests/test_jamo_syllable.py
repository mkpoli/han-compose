"""Hangul jamo syllable composition keeps circular initials round and vertical vowels unbloated."""

import numpy as np

from han_compose import compose


def _part(w: float, h: float) -> compose.Part:
    pts = np.array([[0.0, 0.0], [w, 0.0], [w, h], [0.0, h]], dtype=float)
    return compose.Part([compose.Contour(light=pts, heavy=pts.copy(), ops=[("M", 1, False), ("L", 1, False), ("L", 1, False), ("L", 1, False)])])


def test_jamo_syllable_bounds_below_initial_aspect_and_vertical_vowel_width() -> None:
    fake = compose.Composer.__new__(compose.Composer)
    glyphs = {
        "\u110b": _part(600.0, 600.0),  # ᄋ
        "\u119e": _part(120.0, 120.0),  # ᆞ
        "\u1105": _part(500.0, 600.0),  # ᄅ
        "\u1161": _part(260.0, 700.0),  # ᅡ (narrow vertical vowel)
    }

    def fake_node(node, region, at_root=False, regroup=True):
        p = glyphs[node]
        return [compose.Placed(p, p.box, region, native=1000.0, origin=f"glyph {node}")]

    fake._node = fake_node

    # Wide, short upper band (e.g. stacked Hangul block): ㅇ stays near-round, dot below it.
    upper = fake._jamo_syllable("\u110b\u119e", (100.0, 530.0, 900.0, 1000.0))
    ieung, dot = upper
    assert (ieung.target[2] - ieung.target[0]) / (ieung.target[3] - ieung.target[1]) <= 1.2
    assert dot.target[3] < ieung.target[1]

    # Wide, short lower band: ᅡ keeps its natural narrow aspect ratio instead of bloating.
    lower = fake._jamo_syllable("\u1105\u1161", (100.0, 0.0, 900.0, 470.0))
    rieul, a = lower
    assert a.target[0] > rieul.target[2]
    assert (a.target[2] - a.target[0]) / (a.target[3] - a.target[1]) <= 0.45
