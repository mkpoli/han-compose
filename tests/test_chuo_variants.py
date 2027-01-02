"""辶 radical variants (⻌ U+2ECC, ⻍ U+2ECD, ⻎ U+2ECE) inherit 辶's ⿺ enclosure room, use native strokes, and never collapse to ⿰."""

import sys
from pathlib import Path

import numpy as np
import pytest

from han_compose import compose
from han_compose.one_dot_walk import _walk_of, walk_dots
from han_compose.vocab import cache_root


def _fake_rect(x0: float, y0: float, x1: float, y1: float) -> compose.Contour:
    pts = np.array([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], dtype=float)
    return compose.Contour(light=pts, heavy=pts.copy(), ops=[("M", 1, False), ("L", 1, False), ("L", 1, False), ("L", 1, False)])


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
    # Unusable listed variant hosts still fall back to 辶's room (parity with JS).
    fake.__dict__["_written_round"] = {("⿺", "⻎"): ["X"]}
    fake.font = type("F", (), {"own": lambda self, c: False})()
    assert fake._enclosed_share("⿺", "⻎") == expected
    # Non-⿺ operators do not alias to 辶.
    assert fake._enclosed_share("⿰", "⻌") is None


def test_chuo_variant_glyph_synthesizes_native_strokes_for_fangsong_and_regular() -> None:
    dot = _fake_rect(150.0, 580.0, 285.0, 700.0)
    body = _fake_rect(86.0, -18.0, 920.0, 507.0)
    yin = _fake_rect(83.0, 16.0, 945.0, 699.0)
    jian_yin = _fake_rect(49.0, -63.0, 950.0, 633.0)
    jian_inner = _fake_rect(343.0, 85.0, 903.0, 801.0)
    g_chuo = compose.Part([dot, body])
    g_yin = compose.Part([yin])
    g_jian = compose.Part([jian_yin, jian_inner])
    g_foreign = compose.Part([_fake_rect(28.0, -51.0, 977.0, 827.0)])

    class _FakeFont:
        def __init__(self, style_name: str, own_variants: bool) -> None:
            self.style = type("S", (), {"name": style_name})()
            self._own_variants = own_variants

        def own(self, ch: str) -> bool:
            if ch in ("辶", "建", "廴"):
                return True
            return self._own_variants

        def glyph(self, ch: str) -> compose.Part | None:
            return {"辶": g_chuo, "建": g_jian, "廴": g_yin}.get(ch, g_foreign)

    for style_name, own_variants in (("fangsong", False), ("regular", True)):
        fake = compose.Composer.__new__(compose.Composer)
        fake.exclude = set()
        fake.font = _FakeFont(style_name, own_variants)
        p_2ecc = fake._chuo_variant_glyph("⻌")
        p_2ecd = fake._chuo_variant_glyph("⻍")
        p_2ece = fake._chuo_variant_glyph("⻎")
        assert p_2ecc is g_chuo
        assert p_2ecd is not None and len(p_2ecd.contours) == 3
        assert p_2ece is not None and len(p_2ece.contours) == 2
        # Upper dot sits above lower dot in synthesized 2-dot ⻍.
        assert p_2ecd.contours[0].box[1] > p_2ecd.contours[1].box[3]
        # Falls back cleanly to standalone 廴 when 建 is excluded.
        fake.exclude = {"建"}
        p_2ece_fb = fake._chuo_variant_glyph("⻎")
        assert p_2ece_fb is not None and len(p_2ece_fb.contours) == 2

    # Pen Writing keeps its own ⻌/⻍, and synthesizes double-bend ⻎ from ⻌ + 建/廴.
    pen_fake = compose.Composer.__new__(compose.Composer)
    pen_fake.exclude = set()
    pen_fake.font = _FakeFont("pen-writing", True)
    pen_fake.font.glyph = lambda ch: {"⻌": g_chuo, "辶": g_chuo, "建": g_jian, "廴": g_yin}.get(ch, g_foreign)
    assert pen_fake._chuo_variant_glyph("⻌") is None
    assert pen_fake._chuo_variant_glyph("⻍") is None
    p_pen_2ece = pen_fake._chuo_variant_glyph("⻎")
    assert p_pen_2ece is not None and len(p_pen_2ece.contours) == 2

    # Left-crossing overshoot peninsula on 建's 廴 contour is trimmed off cleanly.
    cross_pts = np.array([
        [220.0, 180.0],
        [120.0, 200.0],
        [80.0, 210.0],
        [150.0, 225.0],
        [235.0, 210.0],
        [260.0, 600.0],
        [950.0, -50.0],
        [50.0, -60.0],
    ], dtype=float)
    cross_ops = [("moveTo", 1, False)] + [("lineTo", 1, False)] * 7
    g_jian_cross = compose.Part([compose.Contour(light=cross_pts, heavy=cross_pts.copy(), ops=cross_ops), jian_inner])
    pen_fake.font.glyph = lambda ch: {"⻌": g_chuo, "辶": g_chuo, "建": g_jian_cross, "廴": g_yin}.get(ch, g_foreign)
    p_trimmed = pen_fake._chuo_variant_glyph("⻎")
    assert p_trimmed is not None and len(p_trimmed.contours) == 2
    assert len(p_trimmed.contours[1].ops) < len(cross_ops)

    # Native faces like Serif keep their own glyphs instead of synthesizing.
    serif_fake = compose.Composer.__new__(compose.Composer)
    serif_fake.exclude = set()
    serif_fake.font = _FakeFont("serif", True)
    for ch in ("⻌", "⻍", "⻎"):
        assert serif_fake._chuo_variant_glyph(ch) is None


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
    for ch in ("⻌", "⻍", "⻎"):
        assert composer._enclosed_share("⿺", ch) == base_share
    # With whole 遮 available, ⻌ and ⻍ reuse native 遮 with 1 or 2 dots; ⻎ composes from parts.
    one_dot = composer.compose("⿺⻌庶")
    assert len(one_dot) == 1 and one_dot[0].origin == "glyph 遮"
    one_walk = _walk_of([c.box for c in one_dot[0].part.contours])
    assert one_walk is not None and len(one_walk.dots) == 1
    two_dot = composer.compose("⿺⻍庶")
    assert len(two_dot) == 1 and two_dot[0].origin == "glyph 遮"
    assert walk_dots([c.box for c in two_dot[0].part.contours]) is not None
    assert len(composer.compose("⿺⻎庶")) == 2

    # Without the whole glyph 遮, all three variants compose as 2 parts in 辶's lower-left room.
    composer.exclude.add("遮")
    try:
        for ch in ("⻌", "⻍", "⻎"):
            placed = composer.compose(f"⿺{ch}庶")
            assert len(placed) == 2
            outer, inner = placed
            # The enclosing ⻌/⻍/⻎ spans the full glyph width rather than squashing into a left ⿰ column.
            assert outer.target[2] - outer.target[0] > 800
            # 庶 sits inside the lower-left sweep rather than beside a narrow column.
            assert inner.target[0] > outer.target[0] + 200
            assert inner.target[1] > outer.target[1] + 50
            assert inner.target[2] <= outer.target[2] + 20
            if ch == "⻌":
                walk = _walk_of([c.box for c in outer.part.contours])
                assert walk is not None and len(walk.dots) == 1
            elif ch == "⻍":
                assert walk_dots([c.box for c in outer.part.contours]) is not None
    finally:
        composer.exclude.discard("遮")
