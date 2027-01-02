"""A part against the bar of a corner is lowered to the gap the font has there."""

import json
from types import SimpleNamespace

import numpy as np
import pytest

from han_compose import compose as C
from han_compose.hand_frames import fit_hand


def rectangle(x0, y0, x1, y1):
    points = np.array([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], float)
    return C.Contour([("moveTo", 1, False)] + [("lineTo", 1, False)] * 3, points, points.copy())


EM = (0, 0, 1000, 1000)
BAR, SWEEP = rectangle(0, 700, 1000, 760), rectangle(0, 0, 200, 1000)
CORNER, SQUARE = C.Part([BAR, SWEEP]), C.Part([rectangle(*EM)])
WHOLE = C.Part([BAR, SWEEP, rectangle(400, 0, 900, 500)])


def lowered(top, child="口", origin="learned 右", region=EM):
    """The box of a part whose top is at `top`, after the rule."""
    host = SimpleNamespace(char="右", pieces=[CORNER])
    composer = SimpleNamespace(font=SimpleNamespace(glyph=lambda _: WHOLE), sequences={"右": "⿸𠂇口"},
                               _ranked=lambda *_: [((), host, 0)], face=EM)
    inner = C.Placed(SQUARE, EM, C.mapped((400, 0, 900, top), EM, region), origin="glyph")
    C.Composer._clear_of_bar(composer, ["𠂇", child], [[C.Placed(CORNER, EM, region, origin=origin)], [inner]],
                               region, region, True)
    return tuple(C.mapped(inner.target, region, EM))


@pytest.mark.parametrize(("top", "child"), [(690, "口"), (640, "口"), (700, "石"), (740, "石")])
def test_lowers_a_part_against_the_bar_to_the_gap_of_the_font(top, child):
    box = lowered(top, child)
    assert box[:3] == (400, 0, 900)
    assert abs(box[3] - 500) < (45 if top > 700 else 10)


def test_leaves_a_part_clear_of_the_bar_and_one_under_a_frame_drawn_from_parts():
    assert lowered(590)[3] == 590
    assert lowered(670, "石")[3] == 670
    assert lowered(690, origin="glyph 𠂇")[3] == 690


def test_scales_the_gap_for_a_corner_drawn_in_part_of_the_em():
    half = (0, 0, 500, 500)
    assert lowered(590, region=half)[3] == pytest.approx(590)
    assert abs(lowered(690, region=half)[3] - 500) < 10


def test_takes_a_falling_stroke_for_no_bar():
    size = np.arange(256)
    rows, columns = np.meshgrid(size, size, indexing="ij")
    held = (columns >= 100) & (columns < 230) & (rows >= 80)
    fall = abs(columns - (180 - 0.6 * rows)) < 12
    level = (rows >= 60) & (rows < 70)
    assert C._bar_gap(fall, held) is None
    assert C._bar_gap(level, held) == 10


def test_tells_a_level_top_from_a_tip():
    rows, columns = np.meshgrid(np.arange(256), np.arange(256), indexing="ij")
    level = (columns >= 100) & (columns < 230) & (rows >= 80)
    assert C._level_top(level)
    assert not C._level_top((level & (rows >= 150)) | (level & (columns >= 160) & (columns < 175)))
    assert not C._level_top(np.zeros((256, 256), bool))


@pytest.mark.parametrize("style", C.STYLES)
def test_native_hand_clearance_and_size(style):
    records = json.loads((C.ROOT / "js/tests/fixtures/hand-frames.json").read_text())[style]
    glyphs = {char: C._decode_packed_part(record) for char, record in records.items()}
    font = SimpleNamespace(style=SimpleNamespace(name=style), own=glyphs.__contains__, glyph=glyphs.get)
    composer = C.Composer(font, {})
    composer.ink = lambda *_: 12

    def rings(p):
        return C._rings(p.part.contours, p.contours(), steps=32)

    for hand, host, native in [("𠂇", "右", "口"), ("龵", "看", "目")]:
        for box in "口日田目":
            parts = [C.Placed(CORNER, EM, EM, weight=(0.5, 0.6), origin="learned 友"),
                     C.Placed(SQUARE, EM, (350, 0, 880, 690), origin="glyph")]
            fit_hand(composer, box, parts, hand=hand)
            assert parts[0].origin == f"cut {host}"
            points = np.concatenate([r for p in parts for r in rings(p)])
            assert (*points.min(axis=0), *points.max(axis=0)) == pytest.approx(EM)
            frame, held = (C.fill(rings(p), 128, EM).astype(bool) for p in parts)
            assert C._bar_gap(frame, held) >= 3
            if box == native:
                glyph = glyphs[host]
                original = rings(C.Placed(glyph, glyph.box, glyph.box))
                points = np.concatenate(original)
                bounds = (*points.min(axis=0), *points.max(axis=0))
                reference = C.fill(original, 128, bounds)
                assert np.count_nonzero(reference != (frame | held)) < 100


def test_changed_outline_leaves_ordinary_clearance_available():
    font = SimpleNamespace(style=SimpleNamespace(name="regular"), own=lambda _: True, glyph=lambda _: WHOLE)
    parts = [C.Placed(CORNER, EM, EM, origin="learned 右"), C.Placed(SQUARE, EM, EM)]
    fit_hand(C.Composer(font, {}), "口", parts)
    assert parts[0].part is CORNER
