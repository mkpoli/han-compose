"""`han_compose.stroke_donors` draws what `js/src/stroke-donors.js` draws.

`fixtures/stroke_donors.json` holds what JS `nativeStroke`, `strokeDonor` and `reconstructStroke` give for
the bundled records and quadrants of every style, for every stroke cut on synthetic host glyphs (the cut
table in the fixture carries those hosts' digests), for a digest mismatch, and for every reconstruction
and reflection on synthetic stroke glyphs."""

import json
import os
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import pytest

from han_compose import compose, stroke_donors
from han_compose.compose import Contour, Part
from han_compose.web_export import outline_digest, part_record

FIXTURE = json.loads((Path(__file__).parent / "fixtures" / "stroke_donors.json").read_text(encoding="utf-8"))
TOLERANCE = 1e-6


def part_of(contours: list[dict]) -> Part:
    return Part([Contour([(stroke_donors.COMMANDS[op], n, implied) for op, n, implied in c["ops"]],
                         np.array(c["light"], dtype=float).reshape(-1, 2),
                         np.array(c["heavy"], dtype=float).reshape(-1, 2)) for c in contours])


GLYPHS = {char: part_of(contours) for char, contours in FIXTURE["glyphs"].items()}
LETTERS = {v: k for k, v in stroke_donors.COMMANDS.items()}


def assert_same(stroke, expected):
    if expected is None:
        assert stroke is None
        return
    assert stroke is not None
    assert len(stroke.part.contours) == len(expected["contours"])
    for contour, wanted in zip(stroke.part.contours, expected["contours"]):
        assert [[LETTERS[op], n, implied] for op, n, implied in contour.ops] == wanted["ops"]
        for name in ("light", "heavy"):
            np.testing.assert_allclose(getattr(contour, name).ravel(), wanted[name], rtol=0, atol=TOLERANCE)
    np.testing.assert_allclose(stroke.part.box, expected["box"], rtol=0, atol=TOLERANCE)
    assert stroke.reverse == expected["reverse"]
    assert stroke.source == expected["source"]


@pytest.mark.parametrize("case", FIXTURE["bundled"], ids=lambda case: f"{case['style']}-{case['char']}")
def test_bundled_records_and_quadrants_match_js(case):
    assert stroke_donors.stroke_donor(case["char"], case["style"]) == case["donor"]
    assert_same(stroke_donors.native_stroke(case["char"], case["style"]), case["result"])


@pytest.mark.parametrize("case", FIXTURE["cut"], ids=lambda case: f"{case['style']}-{case['char']}")
def test_cuts_match_js(case):
    cuts = FIXTURE["cuts"]
    host = part_of(case["hostPart"]["contours"])
    assert stroke_donors.stroke_donor(case["char"], case["style"], cuts) == case["donor"] == case["host"]
    stroke = stroke_donors.native_stroke(case["char"], case["style"], lambda key: host if key == case["host"] else None, cuts)
    assert_same(stroke, case["result"])
    assert stroke.reverse == case["hostPart"]["reverse"]


def test_a_host_whose_digest_differs_or_that_is_missing_gives_no_stroke():
    for case in FIXTURE["mismatch"]:
        assert case["result"] is None
        host = part_of(case["hostPart"]["contours"]) if case["hostPart"] else None
        assert stroke_donors.native_stroke(case["char"], case["style"], lambda key, host=host: host, FIXTURE["cuts"]) is None


def test_the_real_cuts_name_a_host_and_a_digest_each():
    for style, table in stroke_donors.stroke_cuts().items():
        for char, cut in table.items():
            assert stroke_donors.stroke_donor(char, style) == cut["host"]
            assert len(cut["digest"]) == 64


@pytest.mark.parametrize("case", FIXTURE["reconstructed"], ids=lambda case: f"{case['style']}-{case['char']}-{case['without']}")
def test_reconstructions_match_js(case):
    glyph_of = lambda key: None if key == case["without"] else GLYPHS.get(key)
    assert_same(stroke_donors.reconstruct_stroke(case["char"], case["style"], glyph_of), case["result"])


CACHE = Path(os.environ.get("HAN_COMPOSE_CACHE", Path(__file__).parents[1] / "cache"))


@pytest.mark.parametrize("style", sorted(stroke_donors._records()["records"]))
def test_bundled_records_are_the_fonts_own_glyphs(style):
    """Where the pinned font is cached, its glyph for the key a record is filed under (or the alias the
    record stands for) has the record's outline digest."""
    source = compose.STYLES[style].font
    path = CACHE / "fonts" / source.file
    if not path.exists():
        pytest.skip(f"{source.file} is not cached")
    font = compose.Font(path, style=style)
    aliases = stroke_donors._records()["aliases"].get(style, {})
    mismatched = []
    for char, record in stroke_donors._records()["records"][style].items():
        glyph = font.glyph(aliases.get(char, char)) if font.own(aliases.get(char, char)) else None
        if glyph is None or outline_digest(part_record(glyph)["p"]) != outline_digest(record["p"]):
            mismatched.append(char)
    assert not mismatched, f"{style}: {mismatched}"


def woodblock(exclude=()):
    """A woodblock composer whose own font has 〇 and a bar 一, and another font a square ◝."""
    circle = stroke_donors._bundled("woodblock", "〇")
    square = np.array([[0.0, 0.0], [0.0, 100.0], [100.0, 100.0], [100.0, 0.0]])
    foreign = Part([Contour([("moveTo", 1, False)] + [("lineTo", 1, False)] * 3, square, square)])
    bar = np.array([[0.0, 0.0], [0.0, 10.0], [100.0, 10.0], [100.0, 0.0]])
    glyphs = {"〇": circle, "◝": foreign, "一": Part([Contour([("moveTo", 1, False)] + [("lineTo", 1, False)] * 3, bar, bar)])}
    font = SimpleNamespace(glyph=glyphs.get, has=lambda ch: ch in glyphs, own=lambda ch: ch in ("〇", "一"),
                           stem=((4, 8), (4, 8)), style=SimpleNamespace(name="woodblock"))
    c = compose.Composer(font, {}, hosted=False, weighted=False, reuse=False, exclude=set(exclude))
    c.__dict__["spelled"] = set()
    c.__dict__["atomic"] = set()
    return c, foreign


def drawn(char: str, exclude=()):
    c, foreign = woodblock(exclude)
    return c.compose(char), foreign


def test_a_stroke_the_face_lacks_is_cut_from_its_own_glyph_before_another_fonts():
    parts, foreign = drawn("◝")
    quarter = stroke_donors.native_stroke("◝", "woodblock", lambda key: stroke_donors._bundled("woodblock", key))
    assert [p.part for p in parts] != [foreign]
    assert len(parts) == 1 and len(parts[0].part.contours) == len(quarter.part.contours)
    assert parts[0].part.box == pytest.approx(quarter.part.box)


def test_with_its_donor_excluded_the_stroke_is_another_fonts_glyph():
    parts, foreign = drawn("◝", exclude=["〇"])
    assert [p.part for p in parts] == [foreign]


def test_a_donated_strokes_ink_follows_what_is_excluded():
    c, foreign = woodblock()
    donated = c.ink("◝")
    c.exclude = {"〇"}
    assert c.ink("◝") == pytest.approx(sum(contour.length for contour in foreign.contours))
    c.exclude = set()
    assert c.ink("◝") == pytest.approx(donated)


def test_the_reference_drawing_finds_the_winding_without_an_excluded_one():
    c, _ = woodblock(exclude=["一"])
    assert c._plain._leaf_glyph("◝") is not None
