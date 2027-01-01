from dataclasses import replace
from itertools import pairwise
from types import SimpleNamespace

import numpy as np
import pytest

from han_compose import compose as C
from han_compose.dense_strokes import _bounds, dense_layout
from han_compose.vocab import cache_root

GRID = "⿴囗⿳⿲木木木⿲木木木⿲木木木"
COLUMNS = "⿲月⿳⿲糹言糹⿲長馬長心戈"


def bars(widths):
    """Horizontal strokes whose heavy master closes the spaces between them."""
    ops = [("moveTo", 1, False)] + [("lineTo", 1, False)] * 3
    contours = []
    for i, width in enumerate(widths):
        y = i * 150
        points = np.array([[0, y], [900, y], [900, y + width], [0, y + width]], dtype=float)
        heavy = points + [[0, -45], [0, -45], [0, 45], [0, 45]]
        contours.append(C.Contour(ops, points, heavy, width=(90, 90)))
    part = C.Part(contours)
    return C.Placed(part, part.box, (0, 0, 200, 200))


def test_growth_stops_before_gaps_close_or_a_hairline_inverts():
    font = SimpleNamespace(style=C.STYLES["sans"], stem=((90, 180), (90, 180)))
    composer = C.Composer(font, {})
    crowded = bars([90] * 6)
    hairline = bars([6, 90, 90, 90, 90, 90])
    normal = replace(crowded)
    composer._balance([normal])
    assert normal.weight[1] > 1
    composer._balance([crowded, hairline], dense=True)
    assert crowded.weight[1] == 0
    assert 0 < crowded.weight[0] < 1
    for p in (crowded, hairline):
        shapes = p.contours()
        assert all(a[:, 1].max() < b[:, 1].min() for a, b in pairwise(shapes))
        assert np.ptp(shapes[0][:, 1]) >= np.ptp(p.part.contours[0].light[:, 1]) * p.scale[1] - 1e-6


@pytest.mark.parametrize("sequence", ["⿴囗木", "⿲木木木", "⿳⿲糹言糹⿲長馬長心",
                                       "⿱⬚⿳⿲糹言糹⿲長馬長心", "⿳⿲見見見⿲見見見⿲見見⬚", "⿰月⿱⿲糹言糹⿲長馬長",
                                       GRID.replace("木", "一"), GRID.replace("⿲", "⿻⿰")])
def test_ordinary_parts_strokes_and_overlays_keep_their_layout(sequence):
    composer = C.Composer(SimpleNamespace(), {})
    assert dense_layout(composer, C.parse(sequence), [bars([60] * 3)]) is None


def test_compose_keeps_the_original_extent_and_respects_known_wholes(monkeypatch):
    part = bars([60] * 6).part
    font = SimpleNamespace(style=C.STYLES["sans"], stem=((90, 180), (90, 180)),
                           glyph=lambda ch: part, has=lambda ch: True, own=lambda ch: True)
    composer = C.Composer(font, {})
    # Stand in for a layout whose hosts each supply several leaves.
    def layout(*args, **kwargs):
        if isinstance(args[0], str):
            return [C.Placed(part, part.box, part.box)]
        return [C.Placed(part, part.box, (x, 30, x + 400, 810)) for x in (50, 530)]

    monkeypatch.setattr(composer, "_node", layout)
    composer.by_sequence = {COLUMNS: "甲"}
    original = composer.compose(COLUMNS)
    assert len(original) == 2
    composer.by_sequence = {}
    revised = composer.compose(COLUMNS)
    assert len(revised) == 9
    assert _bounds(revised) == pytest.approx(_bounds(original))
    composer.exclude.add("甲")
    assert C.svg_path(composer.compose(COLUMNS)) == C.svg_path(original)


@pytest.mark.parametrize("style", C.STYLES)
def test_dense_outlines_in_each_face(style):
    path = cache_root() / "fonts" / C.STYLES[style].font.file
    if not path.is_file():
        pytest.skip("native font is not cached")
    font = C.Font(path, style=style)
    composer = C.Composer(font, {})
    frame = font.glyph("囗")
    ordinary = [C.Placed(frame, frame.box, (96, -30, 900, 815))]
    if style == "serif":
        sui = dense_layout(composer, C.parse("⿳⿲木夊木⿲木木木⿲木木木"), ordinary)
        assert len(sui[1].part.contours) == len(composer.compose("夊")[0].part.contours) == 4
    before = _bounds(ordinary)
    grid = dense_layout(composer, C.parse(GRID), ordinary)
    assert len(grid) == 10
    assert _bounds(grid) == pytest.approx(before)
    cells = [_bounds([p]) for p in grid[1:]]
    assert len({C.svg_path([replace(p, target=grid[1].target)]) for p in grid[1:]}) == 1
    for i, box in enumerate(cells):
        if i % 3:
            assert cells[i - 1][2] < box[0]
        if i >= 3:
            assert box[3] < cells[i - 3][1]
    assert not (C.raster(grid[:1], 512) & C.raster(grid[1:], 512)).any()

    parts = dense_layout(composer, C.parse(COLUMNS), ordinary)
    assert _bounds(parts) == pytest.approx(before)
    moon, upper, lower, heart, spear = [_bounds(group) for group in
                                      (parts[:1], parts[1:4], parts[4:7], parts[7:8], parts[8:])]
    assert moon[2] < min(upper[0], lower[0], heart[0])
    assert max(upper[2], lower[2], heart[2]) < spear[0]
    assert upper[1] > lower[3] > lower[1] > heart[3]
    assert lower[2] - lower[0] > (before[2] - before[0]) / 2
    horse = parts[5]
    assert horse.part is font.glyph("馬")
    mask = C.fill(C._rings(horse.part.contours, horse.contours()), 192, _bounds([horse]))
    for lines, minimum in ((mask, 5), (mask.T, 6)):
        runs = lines[:, 0] + (lines[:, 1:] & ~lines[:, :-1]).sum(axis=1)
        assert runs.max() >= minimum
