from types import SimpleNamespace
from han_compose.compose import Composer


def _box_part(box: tuple[float, float, float, float]):
    return SimpleNamespace(box=box, contours=[])


def test_hookless_bi_uses_falling_top_and_compact_width():
    composer = Composer.__new__(Composer)
    glyphs = {
        "𠃊": _box_part((100.0, 100.0, 880.0, 820.0)),
        "㇒": _box_part((180.0, 400.0, 860.0, 760.0)),
        "丿": _box_part((240.0, 120.0, 780.0, 850.0)),
    }
    cut_fall = _box_part((90.0, 690.0, 890.0, 830.0))
    composer.exclude = set()
    composer._leaf_glyph = lambda ch: glyphs.get(ch)
    composer._cut_stroke = lambda key: cut_fall if key == "㇒T" else None
    composer.ink = lambda ch: 10.0

    # Wide flat top slot (as atop 眞): caps width at 1.85 * h and centers horizontally.
    wide = composer._hookless_bi(["𠃊", "㇒"], (0.0, 700.0, 1000.0, 950.0))
    assert wide is not None and len(wide) == 2
    outer_box, inner_box = wide[0].target, wide[1].target
    assert abs((outer_box[2] - outer_box[0]) - 1.85 * 250.0) < 1e-6
    assert outer_box[0] > 0.0
    assert wide[1].origin == "stroke ㇒T"
    assert inner_box[1] > outer_box[1] + 0.40 * 250.0

    # Falls back to glyph ㇒ when cut stroke is unavailable.
    composer._cut_stroke = lambda key: None
    fallback = composer._hookless_bi(["𠃊", "丿"], (0.0, 0.0, 1000.0, 1000.0))
    assert fallback is not None
    assert fallback[1].origin == "glyph ㇒"
    assert fallback[0].target == (0.0, 0.0, 1000.0, 1000.0)


def test_hookless_bi_respects_excluded_outer_and_inner():
    composer = Composer.__new__(Composer)
    composer.exclude = {"𠃊"}
    assert composer._hookless_bi(["𠃊", "㇒"], (0.0, 0.0, 1000.0, 1000.0)) is None
    composer.exclude = {"丿"}
    assert composer._hookless_bi(["𠃊", "丿"], (0.0, 0.0, 1000.0, 1000.0)) is None
