"""Unnumbered lower branch on the same six export outlines as the JS tests."""

import json
import re
from types import SimpleNamespace

import pytest

from han_compose import compose as C
from han_compose.web_export import decode_part

FIXTURES = C.ROOT / "js/tests/fixtures"
FACES = json.loads((FIXTURES / "pig-branches.json").read_text())
FACES["regular-without-fallback"] = {"豕": {"G": json.loads((FIXTURES / "regular-pig.json").read_text())}}


def composer(face):
    names = {"M": "moveTo", "L": "lineTo", "Q": "qCurveTo"}
    glyphs = {}
    for key, record in FACES[face].items():
        if "G" in record:
            glyphs[key] = C.Part([C.Contour([(names[op], int(n or 1), bool(star))
                                            for op, n, star in re.findall(r"([MLQ])(\d*)(\*?)", ops)], light, heavy)
                                  for ops, light, heavy in decode_part(record["G"])])
    font = SimpleNamespace(glyph=glyphs.get, has=glyphs.__contains__, own=glyphs.__contains__, stem=((40, 80), (40, 80)))
    return C.Composer(font, {}, hosted=True, weighted=False, reuse=False)


@pytest.mark.parametrize("face", FACES)
def test_cut_removes_lower_left_only(face):
    c = composer(face)
    original = c.compose("𧰧")
    body, = c.compose("㇯𧰧㇒")
    assert not body.cut and body.source == original[0].source
    before, after = C.raster(original, 512), C.raster([body], 512)
    y, x = (before & ~after).nonzero()
    assert len(x) > 400
    assert x.min() < 112 and x.max() > 200
    assert y.max() > 360 and y.min() > 140
    assert (after & ~before).sum() < 5
    assert C.svg_path(original) == C.svg_path(c.compose("𧰧"))


def test_changed_outline_and_exclusions_fall_through():
    c = composer("sans")
    c.exclude.add("𧰧")
    assert c._pig_branch(c.face, True) is None
    c.exclude.clear()
    c.font.glyph("𧰧").contours[0].light[0, 0] += 10
    assert c._pig_branch(c.face, True) is None


def test_fangsong_keeps_its_own_brushwork_with_a_foreign_fallback():
    c = composer("fangsong")
    c.font.style = SimpleNamespace(name="fangsong")
    expected = [C.svg_path(c.compose(s)) for s in ("𧰧", "㇯𧰧㇒")]
    foreign = composer("sans").font.glyph("𧰧")
    glyph = c.font.glyph
    c.font.glyph = lambda ch: foreign if ch == "𧰧" else glyph(ch)
    assert [C.svg_path(c.compose(s)) for s in ("𧰧", "㇯𧰧㇒")] == expected
