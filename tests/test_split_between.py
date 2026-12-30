CHARS = "木口日十女子土黒厂里礻乚丿㇒𠃌排扌非早好墨厘礼勹匕行彳亍道辶首月龹米"
from types import SimpleNamespace

import numpy as np
import pytest

from han_compose import compose

SEQUENCES = {"排": "⿰扌非", "早": "⿱日十", "好": "⿰女子", "墨": "⿱黒土", "厘": "⿸厂里", "礼": "⿰礻乚",
             "勹": "⿰㇒𠃌", "厂": "⿱一丿", "匕": "⿺乚丿", "行": "⿰彳亍", "道": "⿺辶首"}


def fixture(sequences=SEQUENCES):
    glyphs = {}
    for i, ch in enumerate(dict.fromkeys(CHARS)):
        points = np.array([[0, 0], [100 + i, 0], [100 + i, 100], [0, 100]], dtype=float)
        glyphs[ch] = compose.Part([compose.Contour([("moveTo", 1, False)] + [("lineTo", 1, False)] * 3, points, points.copy())])
    font = SimpleNamespace(glyph=glyphs.get, has=lambda ch: ch in glyphs,
                           own=lambda ch: ch in glyphs, stem=((4, 8), (4, 8)))
    c = compose.Composer(font, dict(sequences), hosted=False, weighted=False, reuse=False, exclude=set())
    c.__dict__["spelled"] = set()
    c.__dict__["atomic"] = set()
    return c


CASES = [("⿴排", "⿲扌{inner}非"), ("⿴墨", "⿳黒{inner}土"), ("⿸早", "⿱日⿰十{inner}"),
         ("⿸排", "⿰扌⿱非{inner}"), ("⿹好", "⿰⿱女{inner}子"), ("⿷厘", "⿸厂⿱{inner}里"), ("⿺礼", "⿰礻⿺乚{inner}"),
         ("⿺道", "⿺辶⿰首{inner}")]


@pytest.mark.parametrize("prefix,layout", CASES)
@pytest.mark.parametrize("inner", ["木", "⿱木口"])
def test_an_enclosed_part_stands_between_the_parts_of_its_enclosing_character(prefix, layout, inner):
    c = fixture()
    source = compose.parse(prefix + inner)
    assert c._respelled(source) == compose.parse(layout.format(inner=inner))
    assert compose.key(source) == prefix + inner


@pytest.mark.parametrize("text", [
    "⿹勹木",   # strokes spell a frame
    "⿸厂木",
    "⿺匕木",
    "⿵排木",   # no layout for this operator
    "⿴木口",   # no sequence
    "⿺好木",   # 子 is written round nothing
])
def test_other_enclosures_keep_their_layout(text):
    c = fixture()
    tree = compose.parse(text)
    assert c._respelled(tree) == tree


def test_a_character_written_round_others_keeps_its_room():
    c = fixture({**SEQUENCES, "\uE000": "⿹好木", "\uE001": "⿸早木", "\uE004": "⿺道木"})
    for text in ("⿹好口", "⿸早口", "⿺道口"):
        tree = compose.parse(text)
        assert c._respelled(tree) == tree
    assert c._respelled(compose.parse("⿴排口")) == compose.parse("⿲扌口非")


def test_a_right_half_that_is_a_frame_holds_the_part():
    c = fixture({**SEQUENCES, "\uE100": "⿰扌厂", "疒": "⿰冫广", "\uE101": "⿸疒木"})
    assert c._respelled(compose.parse("⿸\uE100口")) == compose.parse("⿰扌⿸厂口")
    # 疒 is a frame of its own, however it is spelled.
    whole = compose.parse("⿸疒口")
    assert c._respelled(whole) == whole


def test_a_corner_pair_is_split_though_a_character_is_written_round_it():
    """謄 is written ⿸𰮤言, and 言 stands under the right half of 𰮤 there as well."""
    c = fixture({**SEQUENCES, "\uE102": "⿸排木"})
    assert c._respelled(compose.parse("⿸排口")) == compose.parse("⿰扌⿱非口")


def test_a_spelled_out_corner_half_folds_to_its_named_arch():
    """When 𰮤 is spelled ⿰月⿻丷夫, the right half folds to 龹 so arch interlocking applies."""
    c = fixture({**SEQUENCES, "\uE103": "⿰月⿻丷夫", "龹": "⿻丷夫"})
    assert c._respelled(compose.parse("⿸\uE103米")) == compose.parse("⿰月⿱龹米")


def test_nested_walk_cycle_stays_unchanged():
    c = fixture({**SEQUENCES, "\uE005": "⿺道木"})
    tree = compose.parse("⿺\uE005口")
    assert c._respelled(tree) == tree


def test_biang_interior_cut_keeps_left_moon_stroke_and_drops_walk():
    def rect(x0, y0, x1, y1):
        pts = np.array([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], dtype=float)
        return compose.Contour([("moveTo", 1, False)] + [("lineTo", 1, False)] * 3, pts, pts.copy())

    biang = compose.Part([
        rect(20, -80, 970, 80),   # 辶 sweep
        rect(28, 45, 140, 500),   # 辶 stem
        rect(26, 595, 150, 780),  # 辶 dot
        rect(156, 95, 230, 688),  # 月 left vertical stroke (~14% of width)
        rect(220, 130, 950, 810), # rest of interior
    ])
    font = SimpleNamespace(glyph=lambda ch: biang if ch == "𰻞" else None,
                           has=lambda ch: ch == "𰻞", own=lambda ch: ch == "𰻞",
                           stem=((4, 8), (4, 8)))
    c = compose.Composer(font, {"𰻞": "⿺辶⿳穴⿲月⿱𮘎⿰長𮪉刂心"}, hosted=True, weighted=False, reuse=False, exclude=set())
    cut = c._biang_interior_cut()
    assert cut is not None
    assert len(cut.contours) == 2
    assert cut.box[0] == pytest.approx(156.0)


def test_a_numbered_pocket_and_an_undrawable_part_keep_the_character_whole():
    c = fixture({**SEQUENCES, "\uE002": "⿰木\uE003"})
    for text in ("⿴[1]排木", "⿴\uE002口"):
        tree = compose.parse(text)
        assert c._respelled(tree) == tree
