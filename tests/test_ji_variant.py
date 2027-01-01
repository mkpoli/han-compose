"""Native 6-face 卽 U+E0102 outlines in Python (matching JS, zero foreign fallback)."""
from pathlib import Path

import pytest

from han_compose import compose as C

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
    from han_compose import web_export
    reexported = web_export.part_record(part)
    assert len(reexported["p"]) == len(C._JI_VARIANT[style]["p"])


@pytest.mark.parametrize("style", ALL_FACES)
def test_font_supplies_ji_e0102_from_primary_font_only(style):
    cache = Path.home() / "projects/Philology/han-compose/cache"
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
    # Donor exclusion parity with JS: excluding 丨 excludes synthesized 卽 E0102 in Composer.
    comp = C.Composer(font, {}, exclude={"丨"})
    assert comp._operand_shape(JI_E0102) is None
