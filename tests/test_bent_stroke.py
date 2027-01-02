"""The pen for one stroke with several bends, against the outlines `js/src/bent-stroke.js` draws."""

import json
import re
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import pytest

from han_compose import compose as C
from han_compose.bent_stroke import THREE, bent_part, bent_room, bent_seat, bent_stroke

FIXTURE = json.loads((Path(__file__).parents[1] / "js/tests/fixtures/bent-strokes.json").read_text(encoding="utf-8"))
OPS = {"moveTo": "M", "lineTo": "L", "curveTo": "C"}


@pytest.mark.parametrize("text", FIXTURE["family"])
def test_reads_a_chain_as_js_does(text):
    bent, expected = bent_stroke(text), FIXTURE["family"][text]
    assert (None if bent is None else {"kind": bent.kind, "wave": bent.wave, "first": bent.first, "bends": bent.bends}) == expected


@pytest.mark.parametrize("outline", FIXTURE["outlines"], ids=lambda o: f"{o['chain']} {o['style']}")
def test_draws_the_outline_js_draws(outline):
    bent = bent_stroke(outline["chain"])
    stem, bar = FIXTURE["waveStems"][outline["style"]] if bent.lying_wave else (None, FIXTURE["width"])
    contours = bent_part(bent, outline["style"], FIXTURE["box"], bar, outline["fall"], stem).contours
    assert "".join(OPS[op] for c in contours for op, _, _ in c.ops) == outline["ops"]
    np.testing.assert_allclose(np.concatenate([c.light.ravel() for c in contours]), outline["light"], atol=0.02)
    np.testing.assert_allclose(np.concatenate([c.heavy.ravel() for c in contours]), outline["heavy"], atol=0.02)


def test_seats_a_dot_inside_the_upper_bowl():
    region = (0, 0, 700, 800)
    room, seat = bent_room(bent_stroke(THREE), region), bent_seat(region)
    assert room[0] < seat[0] < seat[2] < (room[0] + room[2]) / 2
    assert (room[1] + room[3]) / 2 < seat[1] < seat[3] < room[3]


def lower(*boxes):
    contours = []
    for x0, y0, x1, y1 in boxes:
        points = np.array([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], dtype=float)
        contours.append(C.Contour(ops=[("moveTo", 1, False)] + [("lineTo", 1, False)] * 3, light=points, heavy=points))
    part = C.Part(contours)
    return C.Placed(part, part.box, part.box, origin="glyph 康")


@pytest.mark.parametrize("boxes, lands", [
    ([(150, 600, 850, 660), (460, 0, 540, 600)], True),
    ([(150, 600, 850, 660), (460, 0, 540, 600), (470, 660, 530, 720)], False),
    ([(150, 540, 850, 600), (460, 0, 540, 540), (750, 650, 780, 720)], False),
    ([(150, 540, 850, 600), (460, 0, 540, 540), (780, 600, 830, 660)], True),
    ([(150, 660, 480, 720), (150, 300, 220, 660), (480, 660, 850, 720), (640, 0, 700, 720)], False)])
def test_the_last_fall_lands_on_a_bar_that_is_the_top_of_its_part(boxes, lands):
    stem = ((67, 135), (62, 113))
    bent, under = bent_stroke("#(-◟-◞◜◝-◟-◞◜◝)"), lower(*boxes)
    wave = bent_part(bent, "sans", (100, 720, 900, 900), stem[0])
    groups = [[C.Placed(wave, wave.box, wave.box, origin="chain, pen")], [under]]
    composer = SimpleNamespace(font=SimpleNamespace(stem=stem, style=SimpleNamespace(name="sans")), _spaced=[])
    C.Composer._fit_under_wave(composer, groups, bent)
    gap = (C._ink_box(groups[0])[1] - C._ink_box(groups[1])[3]) / stem[0][0]
    assert gap < 0.1 if lands else gap > 0.6


@pytest.mark.parametrize("style", list(C.STYLES))
def test_wave_spans_short_bar_and_lands_on_its_right_end(style):
    stem = ((67, 135), (62, 113))
    bent = bent_stroke("#(-◟-◞◜◝-◟-◞◜◝)")
    under = lower((250, 600, 750, 660), (100, 220, 900, 280), (460, 0, 540, 600))
    wave = bent_part(bent, style, (100, 720, 900, 900), stem[0])
    groups = [[C.Placed(wave, wave.box, wave.box, origin="chain, pen")], [under]]
    composer = SimpleNamespace(font=SimpleNamespace(stem=stem, style=SimpleNamespace(name=style)), _spaced=[])
    C.Composer._fit_under_wave(composer, groups, bent)
    x0, _, x1, _ = C._ink_box(groups[0])
    assert x1 - x0 > 0.7 * 800
    overlap = C.raster(groups[0], 512) & C.raster(groups[1], 512)
    assert overlap.any()
    assert np.nonzero(overlap)[1].min() > 0.6 * 512


def test_short_left_bar_keeps_bends_behind_landing():
    bent = bent_stroke("#(-◟-◞◜◝-◟-◞◜◝)")
    part = bent_part(bent, "sans", (100, 650, 804, 900), (67, 135), (456, 580))
    assert part.box[2] < 510


@pytest.mark.parametrize("text, depth", [
    ("#(-◟-◞◜◝-◟-◞)", 1 / 6), ("#(-◟-◞◜◝-◟-◞◜◝)", 0.26), ("#(◜◝-◟-◞)", 0.31), ("#(◜◝-◟-◞◜◝)", 0.24),
])
def test_wave_foot_reserves_the_depth_of_its_own_turns(text, depth):
    stem = ((86, 130), (32, 52))
    composer = SimpleNamespace(font=SimpleNamespace(stem=stem, style=SimpleNamespace(name="sans")),
                               _measuring_bends=False)
    composer._fit_above_wave = C.Composer._fit_above_wave.__get__(composer)
    upper = lower((50, 390, 950, 900))
    wave = lower((50, 0, 950, 390))
    wave.origin = "chain, pen"
    groups = [[upper], [wave]]
    C.Composer._under_cover(composer, "⿱", [("⿰", "力", "乚"), text], groups, (50, 0, 950, 900))
    x0, y0, x1, y1 = C._ink_box(groups[1])
    assert (y1 - y0) / (x1 - x0) == pytest.approx(depth, abs=0.02)
    top = C._ink_box(groups[0])
    assert top[1] > y1 and top[3] - top[1] > (0.75 if depth == 1 / 6 else 0.64) * 900
    expected = bent_part(bent_stroke(text), "sans", (81.5, 0, 918.5, 837 * depth), stem[1])
    np.testing.assert_allclose(groups[1][0].part.contours[0].light, expected.contours[0].light, atol=1e-8)
    np.testing.assert_allclose(groups[1][0].part.contours[0].heavy, expected.contours[0].heavy, atol=1e-8)


def test_sharp_zigzag_keeps_its_swing():
    room = bent_room(bent_stroke("#(DTDT)"), (0, 0, 900, 900))
    assert room == pytest.approx((0, 299.25, 900, 600.75))


def test_two_waves_keep_independent_depths_after_ordinary_chain_measurement():
    stem = ((86, 130), (32, 52))
    composer = SimpleNamespace(font=SimpleNamespace(stem=stem, style=SimpleNamespace(name="sans")),
                               _measuring_bends=False)
    composer._fit_above_wave = C.Composer._fit_above_wave.__get__(composer)
    children = ["#(-◟-◞◜◝-◟-◞◜◝)", "#(-◟-◞◜◝-◟-◞)"]
    groups = [[lower((50, 450, 950, 900))], [lower((50, 0, 950, 450))]]
    for group in groups:
        group[0].origin = "chain, pen"
    C.Composer._under_cover(composer, "⿱", children, groups, (50, 0, 950, 900))
    parts = [g[0] for g in groups]
    C.Composer._keep_bent_extent(composer, "⿱" + "".join(children), parts, ("⿱", *children))
    top, bottom = (C._ink_box([p]) for p in parts)
    assert (top[3] - top[1]) / (top[2] - top[0]) == pytest.approx(0.26, abs=0.02)
    assert (bottom[3] - bottom[1]) / (bottom[2] - bottom[0]) == pytest.approx(1 / 6, abs=0.02)
    assert 0 < top[1] - bottom[3] < 100


@pytest.mark.parametrize("style", ["serif", "woodblock"])
def test_wave_presses_on_descent_and_lifts_to_a_bar_on_the_rise(style):
    stem, bar = (62, 102), (24, 64)
    c, = bent_part(bent_stroke("#(-◟-◞◜◝-◟-◞◜◝)"), style, FIXTURE["box"], bar, upright=stem).contours
    for i, points in enumerate((c.light, c.heavy)):
        # Eight cubic segments per leg, six per cap. Pair the edges at each leg's midpoint.
        def width(leg):
            a = (leg * 8 + 4) * 3
            return np.linalg.norm(points[a] - points[-1 - 6 * 3 - a])

        assert width(2) == pytest.approx(stem[i], rel=0.03)
        assert width(1) == pytest.approx(bar[i], rel=0.1)


@pytest.mark.parametrize("style", FIXTURE["waveStems"])
def test_vertical_cuts_through_four_bends_have_no_holes_at_either_weight(style):
    frame = (0, 0, 800, 900)
    bent = bent_stroke("#(-◟-◞◜◝-◟-◞◜◝)")
    stem, bar = FIXTURE["waveStems"][style]
    contours = bent_part(bent, style, bent_room(bent, frame), bar, upright=stem).contours
    for master in ("light", "heavy"):
        mask = C.fill(C._rings(contours, [getattr(c, master) for c in contours]), 512, frame)
        runs = (np.diff(mask.astype(int), axis=0) > 0).sum(axis=0)
        assert runs.max() == 1


@pytest.mark.parametrize("style", C.STYLES)
def test_lying_wave_svg_stays_in_the_em(style):
    composer = C.Composer(C.Font.of(style), C.drawn_sequences(style))
    foot = "#(-◟-◞◜◝-◟-◞)"
    wave = "#(-◟-◞◜◝-◟-◞◜◝)"
    for sequence in (f"⿱⿰力乚{foot}", f"⿱{wave}平", f"⿱平{wave}", "⿱#(◜◝-◟-◞◜◝)福", foot):
        parts = composer.compose(sequence)
        assert any(p.origin.endswith(", pen") for p in parts), sequence
        # Include the Bézier controls, which can extend beyond the visible curve.
        coords = [float(n) for n in re.findall(r"-?[\d.]+", C.svg_path(parts))]
        assert 0 < min(coords) <= max(coords) < C.EM, (sequence, min(coords), max(coords))
