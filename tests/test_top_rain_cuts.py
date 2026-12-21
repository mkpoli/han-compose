"""Top 雨 host cuts score against positional ⻗ and require all four rain dots."""

from han_compose import compose as C


def test_woodblock_top_rain_cuts_succeed_via_positional_rain_likeness() -> None:
    c = C.Composer(C.Font.of("woodblock"), C.drawn_sequences("woodblock"))
    found = c._host_node("震", ("⿱", "雨", "辰"), (), strict=False)
    assert found is not None
    assert len(found.pieces[0].contours) == 5
    parts = c.compose("⿱雨⿱曲𮝾")
    assert parts[0].origin != "glyph 雨"
    assert len(parts[0].part.contours) == 5


def test_regular_top_rain_rejects_incomplete_three_contour_cut() -> None:
    c = C.Composer(C.Font.of("regular"), C.drawn_sequences("regular"))
    parts = c.compose("⿱雨⿱曲𮝾")
    assert len(parts[0].part.contours) >= 5
