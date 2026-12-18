from types import SimpleNamespace

import numpy as np
import pytest

from han_compose import compose

WU = "⿱丿⿹⿷#(一-𠃍丨b𠃌)一灬"


def fixture(chars="烏口木丿一灬𠃌", exclude=()):
    glyphs = {}
    for i, ch in enumerate(chars):
        points = np.array([[0, 0], [100 + i, 0], [100 + i, 100], [0, 100]], dtype=float)
        glyphs[ch] = compose.Part([compose.Contour([("moveTo", 1, False)] + [("lineTo", 1, False)] * 3, points, points.copy())])
    font = SimpleNamespace(glyph=glyphs.get, has=lambda ch: ch in glyphs,
                           own=lambda ch: ch in glyphs, stem=((4, 8), (4, 8)))
    c = compose.Composer(font, {}, hosted=False, weighted=False, reuse=False, exclude=set(exclude))
    c.__dict__["spelled"] = set()
    c.__dict__["atomic"] = set()
    return c


@pytest.mark.parametrize("text,tree", [
    (WU, ("⿱", "丿", ("⿹", ("⿷", "#(一-𠃍丨b𠃌)", "一"), "灬"))),
    ("⿰木#(HSg)", ("⿰", "木", "𠃌")),
    ("⿰木#(HSg)\ufe00", ("⿰", "木", "𠃌\ufe00")),
    ("⿰木#(-𠃌㇉)", ("⿰", "木", "#(-𠃌㇉)")),
])
def test_a_chain_is_one_component(text, tree):
    assert compose.parse(text) == tree
    assert compose.key(compose.parse(text)) == text.replace("#(HSg)", "𠃌")


def test_unclosed_chain_is_not_one():
    with pytest.raises(ValueError):
        compose.parse("⿰木#(HSg")


def test_attested_description_draws_its_native_glyph():
    assert compose.recorded_chain_char(WU) == "烏"
    assert compose.recorded_chain_char("⿱ノ⿹⿷#(一-𠃍丨b𠃌)一灬") is None
    for sequence, origin in ((WU, f"chain {WU}, glyph 烏"), (f"⿰口{WU}", f"chain {WU}, glyph 烏")):
        assert origin in [p.origin for p in fixture().compose(sequence)]


@pytest.mark.parametrize("excluded", ["烏", "丿", "灬", "𠃍", WU])
def test_an_excluded_glyph_part_or_stroke_keeps_the_native_glyph_out(excluded):
    try:
        origins = [p.origin for p in fixture(exclude=[excluded]).compose(WU)]
    except LookupError:
        return
    assert not any(o.endswith("glyph 烏") for o in origins)
