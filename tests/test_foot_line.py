"""A swept foot redrawn along its centre line; `js/tests/foot-line.test.js` holds the same cases."""

import math

import numpy as np
from han_compose._raster import fill

from han_compose.foot_line import foot_line, foot_map
from han_compose.swept_foot import SIZE, foot_of

# A stroke 60 thick falling at 35° from a stem to the lower right corner of the em, its end cut square.
THICK, SLOPE, COS = 60, math.tan(math.radians(35)), math.cos(math.radians(35))
XS = np.linspace(300, 1000 - THICK * COS * SLOPE, 71)


def top(x):
    return 560 - (x - 300) * SLOPE


UPPER = np.column_stack([XS, top(XS)])
STROKE = np.vstack([UPPER, [1000, top(1000)], (UPPER - [0, THICK / COS])[::-1]])
LOW = STROKE[:, 1].min()
STEM = np.array([[300, LOW], [360, LOW], [360, 620], [300, 620]])


def redrawn(style):
    mask = fill([STROKE, STEM], SIZE, (300, LOW, 1000, 620))
    spine = foot_line([STROKE, STEM], foot_of(mask), mask, (300, 620), (700 / SIZE, (620 - LOW) / SIZE), style)
    points = STROKE[STROKE[:, 0] > spine.turn]
    return spine, foot_map(spine, lambda x: x * 0.5, 0.5, lambda x: x * 0.5, points, style), points


def test_the_foot_keeps_its_weight_and_its_reach_and_runs_out_level():
    spine, redraw, points = redrawn("sans")
    drawn, _ = redraw(points)
    assert abs(drawn[:, 0].max() - 1000) < 0.5
    assert drawn[:, 1].min() > LOW
    x = np.arange(spine.turn + 2.5 * THICK, 930, 20)
    # The two points across the stroke from each other.
    above, _ = redraw(np.column_stack([x, top(x)]))
    below, _ = redraw(np.column_stack([x - THICK * SLOPE * COS, top(x) - THICK * COS]))
    assert (abs(np.hypot(*(above - below).T) - THICK) < 2).all()
    # Bent evenly from its own slope to level at the tip.
    x = np.array([500, 600, 700, 800, 900, 940])
    run = redraw(np.column_stack([x + 20, top(x + 20)]))[0] - redraw(np.column_stack([x, top(x)]))[0]
    slopes = run[:, 1] / run[:, 0]
    assert (np.diff(slopes) > 0).all()
    assert abs(slopes[-1]) < 0.06


def test_it_runs_straight_to_its_toe_in_a_face_that_draws_one():
    _, redraw, _ = redrawn("regular")
    (ax, ay), (bx, by) = redraw(np.array([[800, top(800)], [900, top(900)]]))[0]
    assert (by - ay) / (bx - ax) < -0.1
