"""Bars that run from leg to leg of their frame, and parts that start on the frame round them."""

from types import SimpleNamespace

import numpy as np
import pytest

from han_compose import compose as C

REGION = (0.0, 0.0, 1000.0, 1000.0)


def part(*rings):
    contours = []
    for ring in rings:
        points = np.array(ring, dtype=float)
        contours.append(C.Contour([("moveTo", 1, False)] + [("lineTo", 1, False)] * (len(ring) - 1), points, points, (80, 80)))
    return C.Part(contours)


def box(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


GLYPHS = {
    "一": part(box(50, 340, 950, 420)),
    "冂": part([(100, 0), (180, 0), (180, 820), (820, 820), (820, 0), (900, 0), (900, 900), (100, 900)]),
    "𠂇": part(box(300, 0, 360, 1000), box(0, 800, 1000, 860)),
}


def placed(name, target=None):
    glyph = GLYPHS[name]
    return C.Placed(glyph, glyph.box, target or glyph.box, origin=f"glyph {name}")


def composer(exclude=frozenset()):
    font = SimpleNamespace(glyph=GLYPHS.get, style=SimpleNamespace(name="sans"), width=lambda ink, axis: 80)
    stand_in = SimpleNamespace(font=font, exclude=set(exclude), ink=lambda _: 80, face=REGION)
    stand_in._node = lambda node, region: [placed(node, region)]
    stand_in._stroke_width = lambda char, axis: C.Composer._stroke_width(stand_in, char, axis)
    return stand_in


def test_three_bars_run_from_leg_to_leg_evenly():
    frame, bars = C.Composer._joined_bars(composer(), "⿵", ["冂", "三"], REGION)
    spans = [(c.light[:, 0].min(), c.light[:, 0].max()) for c in bars.part.contours]
    middles = sorted((c.light[:, 1].min() + c.light[:, 1].max()) / 2 for c in bars.part.contours)
    assert len(spans) == 3
    assert all(0 < x0 < 180 and 820 < x1 < 1000 for x0, x1 in spans)
    assert middles[1] - middles[0] == pytest.approx(middles[2] - middles[1])


@pytest.mark.parametrize("op, outer, inner, exclude", [("⿵", "冂", "二", ""), ("⿵", "門", "三", ""), ("⿵", "冂", "三", "一")])
def test_other_enclosures_are_laid_out_as_before(op, outer, inner, exclude):
    assert C.Composer._joined_bars(composer(exclude), op, [outer, inner], REGION) is None


def test_the_body_of_gu_is_found_only_with_its_bar_right_under_it():
    frame = ("⿵", "冂", "三")
    assert C._barred_body([frame, "一", "八"]) == 0
    assert C._barred_body(["匕", frame, "八"]) is None


def test_moon_starts_beside_the_sweep_and_as_low_as_in_you():
    moon_part = part(box(150, 0, 210, 700), box(540, 0, 600, 700), box(0, 0, 150, 60))
    moon = C.Placed(moon_part, moon_part.box, (400, 50, 1000, 750))
    C.Composer._seat_moon(composer(), [placed("𠂇", REGION)], moon, 60)
    left, low, right, top = moon.target
    assert (low, right, top) == (50, pytest.approx(880), pytest.approx(600))
    assert left + 0.25 * (right - left) > 360


def test_only_bare_strokes_across_each_other_are_one_shape():
    assert C._crossing_strokes(("⿻", "丿", "一"))
    assert not C._crossing_strokes(("⿻", "土", "一"))
    assert not C._crossing_strokes(("⿱", "丿", "一"))


def test_a_face_that_draws_each_stroke_of_qie_lends_its_frame_and_base():
    frame = [(200, -20), (240, -20), (240, 720), (700, 720), (700, -20), (740, -20), (740, 760), (200, 760)]
    strokes = part(box(50, -40, 950, 0), frame, box(240, 480, 700, 510), box(240, 230, 700, 260))
    stand = composer()
    stand.font.glyph = {"且": strokes}.get
    stand._stand_strokes = lambda *args: C.Composer._stand_strokes(stand, *args)
    [drawn] = C.Composer._stand_frame(stand, REGION)
    assert drawn.origin == "glyph 𠀃"
    assert [c is strokes.contours[i] for c, i in zip(drawn.part.contours, (1, 0))] == [True, True]
    # A bar that sticks out of the frame is no inner bar of 且.
    stand.font.glyph = {"且": part(box(50, -40, 950, 0), frame, box(100, 480, 800, 510))}.get
    assert C.Composer._stand_frame(stand, REGION) is None
