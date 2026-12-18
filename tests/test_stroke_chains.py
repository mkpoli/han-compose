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


ISLAND = "#(一-𠃍丨b𠃌)"


def square(x, width=100):
    points = np.array([[x, 0], [x + width, 0], [x + width, 100], [x, 100]], dtype=float)
    return compose.Contour([("moveTo", 1, False)] + [("lineTo", 1, False)] * 3, points, points + 1)


def hosted(monkeypatch, faces=None, extra=(), exclude=()):
    """A composer whose 島 has three contours, and a host cut naming two of them."""
    from han_compose.web_export import outline_digest, part_record

    island = compose.Part([square(0), square(200), square(400)])
    digest = outline_digest(part_record(island)["p"])
    cuts = {ISLAND: {"host": "島", "faces": faces or {"sans": ["島", digest, [0, 2]]}, **dict(extra)}}
    monkeypatch.setattr(compose, "_host_chain_cuts", lambda: cuts)
    c = fixture("木", exclude=exclude)
    glyph = c.font.glyph
    c.font.glyph = lambda ch: island if ch == "島" else glyph(ch)
    return c


def test_a_bare_chain_is_cut_from_its_host(monkeypatch):
    for sequence in (ISLAND, f"⿰木{ISLAND}"):
        parts = hosted(monkeypatch).compose(sequence)
        cut = next(p for p in parts if p.origin == f"chain {ISLAND}, cut from 島")
        assert [c.box for c in cut.part.contours] == [(0, 0, 100, 100), (400, 0, 500, 100)]


@pytest.mark.parametrize("options", [
    {"faces": {"sans": ["島", "another outline", [0, 2]]}},
    {"exclude": ["島"]},
    {"exclude": ["𠃍"]},
    {"extra": {"strokeSpans": {}}},
])
def test_no_cut_from_another_outline_an_excluded_host_or_stroke_or_an_unported_fitting(monkeypatch, options):
    with pytest.raises(LookupError):
        hosted(monkeypatch, **options).compose(ISLAND)


def test_runs_of_segments_are_joined_into_one_contour():
    first, second = square(0), square(200)
    joined = compose.reconnected([first, second], [[0, 1, 3], [1, 2, 3]])
    assert [op for op, _, _ in joined.ops] == ["moveTo", "lineTo", "lineTo", "lineTo", "lineTo"]
    assert joined.light.tolist() == [[100, 0], [100, 100], [0, 100], [300, 100], [200, 100]]
    assert joined.heavy.tolist() == (joined.light + 1).tolist()


def test_an_excluded_stroke_of_the_corrected_spelling_keeps_a_chain_out():
    # #(PHPHwg) is drawn as #(丿乙): excluding 乙 excludes it.
    assert fixture(exclude=["乙"])._excludes_leaf("#(PHPHwg)")
    assert not fixture()._excludes_leaf("#(PHPHwg)")
