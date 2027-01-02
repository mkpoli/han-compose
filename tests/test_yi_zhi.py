"""Regression tests for ⿻一止 crossing layout across all six faces (including ⿱畾⿱㇒⿻一止)."""

import numpy as np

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
            # The standalone crossing and the narrower base in the prints both fit under 一.
            bar_w = bar.target[2] - bar.target[0]
            stop_w = stop.target[2] - stop.target[0]
            assert bar_w >= stop_w * 0.95, f"{style} {seq}: bar_w={bar_w:.1f} < stop_w={stop_w:.1f}"
            assert stop_w >= bar_w * 0.70, f"{style} {seq}: stop_w={stop_w:.1f} too narrow vs bar_w={bar_w:.1f}"
            if seq == "⿱畾⿱㇒⿻一止":
                fields, slash, bar, stop = parts
                assert fields.origin == "host 疊" and slash.origin == "host 采"
                assert all(not c.foreign and not c.kindred for p in parts for c in p.part.contours)
                assert fields.target[1] > slash.target[3]
                rings = [C._rings(p.part.contours, p.contours(), steps=32) for p in parts]
                pts = np.vstack([r for group in rings for r in group])
                box = (*pts.min(axis=0), *pts.max(axis=0))
                ink = C.fill(rings[3], 384, box)
                stem = np.flatnonzero(ink[263])
                assert stem.size and abs((stem[0] + stem[-1]) / 2 - 192) < 7
                section = ink[260:306, 165:220]
                assert section.any(axis=1).all()
                padded = np.pad(section, ((0, 0), (1, 1)))
                assert np.all(np.count_nonzero(np.diff(padded, axis=1), axis=1) == 2)
                assert np.count_nonzero(ink[350:, 261]) >= 6
                assert np.any(C.fill(rings[1], 384, box) & ink)
                sw, sh = slash.target[2] - slash.target[0], slash.target[3] - slash.target[1]
                assert 0.30 * bar_w <= sw <= 0.52 * bar_w, f"{style}: ㇒ width {sw:.1f} not 1/3-1/2 of bar {bar_w:.1f}"
                assert 1.8 <= sw / max(sh, 1.0) <= 3.8, f"{style}: ㇒ aspect out of range ({sw:.1f}x{sh:.1f})"
                assert slash.target[1] <= stop.target[3], f"{style}: ㇒ does not reach 止 stem top"


def test_yi_zhi_alias_exclusion_and_degenerate_region() -> None:
    font = C.Font.of("regular")
    c = C.Composer(font, C.drawn_sequences("regular"))
    # Stroke alias ⿻㇐止 uses the same crossing layout.
    parts = c.compose("⿻㇐止")
    assert {p.origin for p in parts} == {"glyph ㇐", "glyph 止"}
    c.exclude = {"木"}
    c.weighted = False
    parts = c.compose("⿱畾⿱㇒⿻一止")
    assert parts[0].origin == "host 疊"
    assert all(p.weight == (0, 0) for p in parts)
    # Degenerate zero-width / zero-height regions return None safely without division by zero.
    assert c._yi_zhi_crossing("一", (100.0, 100.0, 100.0, 500.0)) is None
    assert c._yi_zhi_crossing("一", (100.0, 100.0, 500.0, 100.0)) is None
    # Excluding the sequence disables the crossing.
    c.exclude = {"⿻㇐止"}
    assert c._yi_zhi_crossing("㇐", (0.0, 0.0, 1000.0, 1000.0)) is None
