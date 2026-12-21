CHARS = "木口日十女子土黒厂里礻乚丿㇒𠃌排扌非早好墨厘礼勹匕行彳亍道辶首"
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
         ("⿹好", "⿰⿱女{inner}子"), ("⿷厘", "⿸厂⿱{inner}里"), ("⿺礼", "⿰礻⿺乚{inner}"),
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
    "⿸排木",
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


def test_nested_walk_cycle_stays_unchanged():
    c = fixture({**SEQUENCES, "\uE005": "⿺道木"})
    tree = compose.parse("⿺\uE005口")
    assert c._respelled(tree) == tree


def test_a_numbered_pocket_and_an_undrawable_part_keep_the_character_whole():
    c = fixture({**SEQUENCES, "\uE002": "⿰木\uE003"})
    for text in ("⿴[1]排木", "⿴\uE002口"):
        tree = compose.parse(text)
        assert c._respelled(tree) == tree
