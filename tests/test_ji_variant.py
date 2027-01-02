"""Native 6-face 卽 U+E0102 outlines in Python (matching JS, zero foreign fallback)."""
from pathlib import Path

import numpy as np
import pytest

from han_compose import compose as C
from han_compose import web_export
from han_compose.vocab import cache_root

JI_E0102 = "卽\U000E0102"
ALL_FACES = ("sans", "serif", "woodblock", "fangsong", "regular", "pen-writing")
ROOT = Path(__file__).resolve().parents[1]


def test_ji_variant_json_synced_across_all_six_faces():
    js_json = (ROOT / "js/src/ji-variant.json").read_text(encoding="utf-8")
    py_json = (ROOT / "src/han_compose/ji-variant.json").read_text(encoding="utf-8")
    assert js_json == py_json
    assert set(C._JI_VARIANT) == set(ALL_FACES)


@pytest.mark.parametrize("style", ALL_FACES)
def test_ji_variant_decodes_natively_without_foreign_fallback(style):
    part = C._decode_part_record(C._JI_VARIANT[style])
    assert part.contours
    assert all(not c.foreign for c in part.contours)
    assert all(c.light.shape == c.heavy.shape and len(c.light) >= 3 for c in part.contours)
    # Every decoded contour must carry valid (op, count, implied) tuples and round-trip via web_export.part_record.
    for c in part.contours:
        assert all(isinstance(t, tuple) and len(t) == 3 for t in c.ops)
    reexported = web_export.part_record(part)
    assert reexported["p"] == C._JI_VARIANT[style]["p"]


@pytest.mark.parametrize("style", ALL_FACES)
def test_white_counters_and_lower_bars_share_a_continuous_wall(style):
    part = C._decode_part_record(C._JI_VARIANT[style])
    mask = C.fill(C._rings(part.contours, [c.light for c in part.contours]), 1000, (0, -120, 1000, 880))
    # Read the five horizontal strokes through their plain middle, below the top tick.
    runs = np.flatnonzero(np.diff(mask[:, 310].astype(int)))[-10:].reshape(5, 2)
    gaps = runs[1:, 0] - runs[:-1, 1]
    assert gaps[2] > max(gaps[0], gaps[1], gaps[3]) + 8
    wall = mask[runs[0, 1]:runs[-1, 0], :250]
    assert wall.all(axis=0).sum() >= 35
    if style in ("sans", "serif", "woodblock"):
        assert np.ptp(wall.argmax(axis=1)) == 0
        samples = mask[(runs[:-1, 1] + runs[1:, 0]) // 2, :250]
        assert np.ptp(samples.sum(axis=1)) == 0


def stroke_widths(placed):
    rings = C._rings(placed.part.contours, placed.contours(), steps=8)
    return C.stems(C.fill(rings, 200, (0, -120, 1000, 880)), 5)


@pytest.mark.parametrize("style", ALL_FACES)
def test_font_supplies_ji_e0102_from_primary_font_only(style):
    cache = cache_root()
    if not (cache / "fonts" / C.STYLES[style].font.file).is_file():
        pytest.skip(f"primary font for {style} not cached locally")
    font = C.Font(C.font_file(cache, style), [], style)
    assert font.has(JI_E0102)
    assert font.own(JI_E0102)
    assert font.kindred(JI_E0102)
    assert font.source_sha256(JI_E0102) == font.sha256
    part = font.glyph(JI_E0102)
    assert part is not None
    assert all(not c.foreign for c in part.contours)
    comp = C.Composer(font, {})
    insect, narrow = comp.compose("⿰虫" + JI_E0102)
    assert stroke_widths(narrow) == pytest.approx(stroke_widths(insect), abs=6)
    if font.own("卽"):
        base, = comp.compose("卽")
        variant, = comp.compose(JI_E0102)
        assert stroke_widths(variant) == pytest.approx(stroke_widths(base), abs=3)

    for donor in C._JI_VARIANT[style]["donors"]:
        comp.exclude = {donor}
        assert comp._operand_shape(JI_E0102) is None
        assert comp.ink(JI_E0102) == comp.ink("永")
        assert comp.aspect(JI_E0102) == 1
        assert comp.crossings(JI_E0102, 1) == comp.crossings("永", 1)
        with pytest.raises(LookupError):
            comp.compose("⿰虫" + JI_E0102)
        comp.exclude.clear()
        assert comp._operand_shape(JI_E0102) is part
        assert comp.ink(JI_E0102) == comp.ink("", part)


def test_custom_font_cannot_borrow_the_configured_faces_outline():
    path = cache_root() / "fonts" / C.STYLES["sans"].font.file
    if not path.is_file():
        pytest.skip("Sans font not cached locally")
    font = C.Font(path, [], "serif")
    assert not font.has(JI_E0102)
    assert font.glyph(JI_E0102) is None
