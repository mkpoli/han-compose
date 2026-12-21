"""`han_compose.stroke_chain.chain_form` draws what `js/src/stroke-chain.js` draws.

`fixtures/stroke_chain_form.json` holds synthetic stroke glyphs (light and heavy points, with lines and
quadratic curves) and the outlines `chainForm` made of them in JS, for chains that exercise bars,
arcs, crossings, closed loops, historical graphs, 丶's sweep and ㇝'s rising entry."""

import json
from pathlib import Path

import numpy as np
import pytest

from han_compose.compose import Contour, Part
from han_compose.stroke_chain import chain_form

FIXTURE = json.loads((Path(__file__).parent / "fixtures" / "stroke_chain_form.json").read_text(encoding="utf-8"))
COMMANDS = {"M": "moveTo", "L": "lineTo", "Q": "qCurveTo", "C": "curveTo"}
LETTERS = {v: k for k, v in COMMANDS.items()}
TOLERANCE = 1e-6


def part_of(contours: list[dict]) -> Part:
    return Part([Contour([(COMMANDS[op], n, implied) for op, n, implied in c["ops"]],
                         np.array(c["light"], dtype=float).reshape(-1, 2),
                         np.array(c["heavy"], dtype=float).reshape(-1, 2)) for c in contours])


GLYPHS = {char: part_of(contours) for char, contours in FIXTURE["glyphs"].items()}


@pytest.mark.parametrize("case", FIXTURE["cases"], ids=lambda case: case["text"])
def test_chain_form_matches_js(case):
    form = chain_form(case["text"], GLYPHS.get)
    expected = case["result"]
    if expected is None:
        assert form is None
        return
    assert form is not None
    assert len(form["parts"]) == len(expected["parts"])
    for part, want in zip(form["parts"], expected["parts"]):
        assert len(part.contours) == len(want["contours"])
        for contour, wanted in zip(part.contours, want["contours"]):
            assert [[LETTERS[op], n, implied] for op, n, implied in contour.ops] == wanted["ops"]
            for name in ("light", "heavy"):
                np.testing.assert_allclose(getattr(contour, name).ravel(), wanted[name], rtol=0, atol=TOLERANCE)
    np.testing.assert_allclose(form["frame"], expected["frame"], rtol=0, atol=TOLERANCE)
    assert form["ink"] == pytest.approx(expected["ink"], rel=0, abs=TOLERANCE)


def composer(exclude=()):
    from types import SimpleNamespace

    from han_compose import compose

    font = SimpleNamespace(glyph=GLYPHS.get, has=lambda ch: ch in GLYPHS, own=lambda ch: ch in GLYPHS,
                           stem=((4, 8), (4, 8)))
    c = compose.Composer(font, {}, hosted=False, weighted=False, reuse=False, exclude=set(exclude))
    c.__dict__["spelled"] = set()
    c.__dict__["atomic"] = set()
    return c


CHAIN = "#(-丿𠃍乙)"


def test_a_chain_no_host_draws_is_joined_from_strokes():
    parts = composer().compose(CHAIN)
    expected = next(case["result"] for case in FIXTURE["cases"] if case["text"] == CHAIN)
    assert [p.origin for p in parts] == [f"chain {CHAIN}"] * len(expected["parts"])
    corrected = composer().compose("#(PHPHwg)")
    assert {p.origin for p in corrected} == {"chain #(PHPHwg), reference #(丿乙)"}


@pytest.mark.parametrize("excluded", ["丿", "乙", CHAIN])
def test_an_excluded_stroke_or_chain_is_not_joined(excluded):
    with pytest.raises(LookupError):
        composer(exclude=[excluded]).compose(CHAIN)
