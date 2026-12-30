"""Unit tests for the internal benchmark-only `kage-serif` face."""

from __future__ import annotations

from han_compose.compose import STYLES, Composer, parse
from han_compose.kage_serif import (
    BENCHMARK_STYLES,
    KAGE_SERIF_STYLE,
    KageSerifFont,
    kage_name_to_char,
    polygons_to_part,
)


def _rect_stroke(x0: float, y0: float, x1: float, y1: float) -> dict:
    return {"type": 1, "polygons": [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]}


def _fixture_records() -> dict[str, list[dict]]:
    return {
        "丨": [_rect_stroke(94, 15, 106, 185)],
        "一": [_rect_stroke(15, 96, 185, 104)],
        "木": [
            _rect_stroke(25, 62, 175, 68),
            _rect_stroke(95, 15, 105, 185),
            _rect_stroke(95, 68, 35, 165),
            _rect_stroke(105, 68, 165, 165),
        ],
        "口": [
            _rect_stroke(35, 35, 165, 42),
            _rect_stroke(35, 158, 165, 165),
            _rect_stroke(35, 35, 44, 165),
            _rect_stroke(156, 35, 165, 165),
        ],
        "日": [
            _rect_stroke(40, 25, 160, 32),
            _rect_stroke(40, 96, 160, 103),
            _rect_stroke(40, 168, 160, 175),
            _rect_stroke(40, 25, 49, 175),
            _rect_stroke(151, 25, 160, 175),
        ],
        "林": [
            _rect_stroke(12, 62, 92, 68),
            _rect_stroke(48, 15, 58, 185),
            _rect_stroke(108, 62, 188, 68),
            _rect_stroke(142, 15, 152, 185),
        ],
    }


def test_kage_serif_excluded_from_public_styles() -> None:
    assert "kage-serif" in BENCHMARK_STYLES
    assert "kage-serif" not in STYLES
    assert KAGE_SERIF_STYLE.name == "kage-serif"


def test_kage_name_to_char() -> None:
    assert kage_name_to_char("u6728") == "木"
    assert kage_name_to_char("u20000") == "𠀀"
    assert kage_name_to_char("u6728-ue0100") == "木\U000e0100"
    assert kage_name_to_char("u6728-g") is None
    assert kage_name_to_char("cdp-89c5") is None


def test_polygons_to_part_maps_kage_200_to_1000_em() -> None:
    part = polygons_to_part([_rect_stroke(20, 20, 180, 180)])
    assert part is not None
    x0, y0, x1, y1 = part.box
    assert round(x0) == 100
    assert round(x1) == 900
    assert round(y0) == -20
    assert round(y1) == 780


def test_kage_serif_font_composes_without_target_glyph() -> None:
    font = KageSerifFont(_fixture_records())
    assert font.own("木") and font.has("林")
    assert not font.has("水")
    composer = Composer(font, {"林": "⿰木木"}, exclude={"林"}, hosted=False)
    placed = composer.compose(parse("⿰木木"))
    assert len(placed) == 2
    assert placed[0].target[2] <= placed[1].target[0] + 60
