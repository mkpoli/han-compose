"""Regression tests for ⿻一止 crossing layout across all six faces (including ⿱畾⿱㇒⿻一止)."""

from han_compose import compose as C


def test_yi_zhi_crossing_in_regular_kai_and_under_lei() -> None:
    for style in ("sans", "serif", "woodblock", "fangsong", "regular", "pen-writing"):
        font = C.Font.of(style)
        c = C.Composer(font, C.drawn_sequences(style))
        for seq in ("⿻一止", "⿱畾⿱㇒⿻一止"):
            parts = c.compose(seq)
            origins = [p.origin for p in parts]
            assert "glyph 正" not in origins, f"{style} {seq} folded to 正 instead of crossing ⿻一止"
            bar = next(p for p in parts if p.origin == "glyph 一")
            stop = next(p for p in parts if p.origin == "glyph 止")
            stop_h = stop.target[3] - stop.target[1]
            bar_cy = (bar.target[1] + bar.target[3]) / 2.0
            from_top = (stop.target[3] - bar_cy) / stop_h
            # 一 crosses ~1/3 of the way down 止's stem.
            assert 0.28 <= from_top <= 0.38, f"{style} {seq}: from_top={from_top:.3f}"
            # 一 spans wider than 止 (especially under 畾 where 止 is centered in a wide band).
            bar_w = bar.target[2] - bar.target[0]
            stop_w = stop.target[2] - stop.target[0]
            assert bar_w >= stop_w * 0.95, f"{style} {seq}: bar_w={bar_w:.1f} < stop_w={stop_w:.1f}"
            if seq == "⿱畾⿱㇒⿻一止":
                assert bar_w >= stop_w * 1.15, f"{style} {seq}: bar_w={bar_w:.1f} too narrow vs stop_w={stop_w:.1f}"


def test_yi_zhi_alias_exclusion_and_degenerate_region() -> None:
    font = C.Font.of("regular")
    c = C.Composer(font, C.drawn_sequences("regular"))
    # Stroke alias ⿻㇐止 uses the same crossing layout.
    parts = c.compose("⿻㇐止")
    assert {p.origin for p in parts} == {"glyph ㇐", "glyph 止"}
    # Degenerate zero-width / zero-height regions return None safely without division by zero.
    assert c._yi_zhi_crossing("一", (100.0, 100.0, 100.0, 500.0)) is None
    assert c._yi_zhi_crossing("一", (100.0, 100.0, 500.0, 100.0)) is None
    # Excluding the sequence disables the crossing.
    c.exclude = {"⿻㇐止"}
    assert c._yi_zhi_crossing("㇐", (0.0, 0.0, 1000.0, 1000.0)) is None

