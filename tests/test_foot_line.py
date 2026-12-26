"""A swept foot redrawn along its centre line; `js/tests/foot-line.test.js` holds the same cases."""

import math

import numpy as np
from han_compose._raster import fill

from han_compose.compose import Contour, Part, Placed, _swept_foot
from han_compose.foot_line import Spine, finer, foot_line, foot_map
from han_compose.swept_foot import SIZE, Foot, foot_of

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


def test_the_toe_of_a_straight_foot_is_drawn_out_with_its_shank():
    spine, redraw, _ = redrawn("regular")
    end = spine.line[-1, 0]

    def rate(x):
        return np.hypot(*np.diff(redraw(np.array([[x, top(x)], [x + 10, top(x + 10)]]))[0], axis=0)[0]) * COS / 10

    assert rate(end - 20) > 1.2 and rate(end + 10) > 1.2
    assert rate(950) < rate(end + 10)


def test_the_underside_of_a_straight_foot_runs_to_its_toe_without_a_dip():
    # A shank half as thick as its toe.
    lower = np.column_stack([XS, top(XS) - THICK / COS * np.minimum(1, 0.5 + np.maximum(0, XS - 500) / 500)])
    foot = np.vstack([UPPER, [1000, top(1000)], lower[::-1]])
    line = np.array([[x, top(x) - THICK / COS / 3, (x - 300) / COS] for x in (300, 1000)])
    redraw = foot_map(Spine(300, 1000, line, THICK), lambda x: 300 + (x - 300) * 0.4, 0.4, lambda x: x, foot, "regular")
    under = redraw(lower)[0]
    a, b, c = (under[k:under[:, 1].argmin() - 1 + k] for k in range(3))
    turn = (b - a)[:, 1] * (c - a)[:, 0] - (c - a)[:, 1] * (b - a)[:, 0]
    assert len(turn) and turn.max() < 1


def test_a_straight_foot_comes_as_low_as_it_was_where_its_toe_is_longer_than_its_shank():
    line = np.array([[x, top(x) - THICK / COS / 2, (x - 300) / COS] for x in (300, 600)])
    redraw = foot_map(Spine(300, 1000, line, THICK), lambda x: 300 + (x - 300) * 0.8, 0.8, lambda x: x, STROKE, "regular")
    assert abs(redraw(STROKE)[0][:, 1].min() - LOW) < 1


def test_a_straight_foot_that_begins_in_the_stem_turning_into_it_has_no_line():
    def lined(style, falls):
        # Columns 60 to 159 of the mask, from the tip: a level foot swelling to its toe.
        runs = [(120, 134 if i < 40 else 130) for i in range(100)]
        for i, by in enumerate(falls):
            runs[99 - i] = (120 - by, 130 - by)
        empty = np.zeros((160, 160), dtype=bool)
        aside = np.array([[-9.0, 0], [-5, 0], [-5, 5]])
        return foot_line([aside], Foot(60, 160, 159, runs, empty), empty, (0, 160), (1, 1), style).line

    assert lined("regular", (8, 6, 4, 2)) is not None
    assert lined("regular", (110, 70, 30)) is None
    assert lined("sans", (110, 70, 30)) is not None


def test_it_stands_at_the_same_place_whether_its_weight_is_drawn_in_or_still_to_come():
    def outline(points, share):
        heavy = points + [20, 30]
        ops = [("lineTo" if i else "moveTo", 1, False) for i in range(len(points))]
        middle = (points + heavy) / 2
        return Contour(ops, *((points, heavy) if share else (middle, middle.copy())), (60.0, 40.0))

    bar = np.array([[300, 590], [900, 590], [900, 640], [300, 640]], dtype=float)

    def swept(share):
        box = (300.0, LOW, 1000.0, 620.0)
        placed = Placed(Part([outline(ring, share) for ring in (STEM, bar, STROKE)]), box, box, (share, share), 1000, "x")
        return np.vstack([c for part in _swept_foot(placed, 650, "sans") for c in part.contours()])

    drawn, baked = swept(0.5), swept(0.0)
    assert drawn.shape == baked.shape
    assert abs(drawn - baked).max() < 0.5


def test_a_segment_only_its_heavy_outline_brings_onto_the_foot_is_cut_and_so_is_one_a_contour_opens_on():
    line, heavy = ([("M", [np.array([x, 0.0])]), ("L", [np.array([x, 90.0])])] for x in (0.0, 50.0))
    assert len(finer(line, heavy, np.ones(2), lambda points: points[:, 0] > 40)[0]) > 8
    curve = [("Q", [np.array([50.0, 60.0]), np.array([100.0, 0.0])]), ("L", [np.array([0.0, 0.0])])]
    ops, light, _ = finer(curve, curve, np.ones(2), lambda points: points[:, 0] > -1)
    assert ops[0][0] == "moveTo" and light[0].tolist() == [0, 0]


def test_it_keeps_its_own_weight_in_a_cell_half_as_wide():
    bar = np.array([[300, 590], [900, 590], [900, 640], [300, 640]], dtype=float)
    part = Part([Contour([("lineTo" if i else "moveTo", 1, False) for i in range(len(ring))], ring, ring.copy(), (60.0, 40.0))
                 for ring in (STEM, bar, STROKE)])
    placed = Placed(part, (300.0, LOW, 1000.0, 640.0), (300.0, LOW, 650.0, 640.0), (0.0, 0.0), 1000, "x")
    drawn = max((c for p in _swept_foot(placed, 475, "sans") for c in p.contours()), key=lambda c: c[:, 0].max())
    a, b = drawn, np.roll(drawn, -1, axis=0)
    for x in (600, 620, 640):
        over = (a[:, 0] <= x) != (b[:, 0] <= x)
        ys = a[over, 1] + (x - a[over, 0]) / (b[over, 0] - a[over, 0]) * (b[over, 1] - a[over, 1])
        assert abs(np.ptp(ys) - THICK) < 1


def ends_in_a_hook(ring, style):
    low = ring[:, 1].min()
    stem = np.array([[300, low], [360, low], [360, 620], [300, 620]])
    mask = fill([ring, stem], SIZE, (300, low, 1000, 620))
    return foot_line([ring, stem], foot_of(mask), mask, (300, 620), (700 / SIZE, (620 - low) / SIZE), style).line is None


def test_a_stroke_that_swells_as_it_comes_down_is_no_hook():
    # 长 in Woodblock: a hairline at its head, more than twice as thick where its end begins.
    along = np.linspace(0, 1, 71)
    x, middle, tall = 300 + 700 * along, 560 - 480 * along ** 0.8, np.interp(along, [0, 0.5, 0.67, 1], [20, 45, 110, 6])
    ring = np.vstack([np.column_stack([x, middle + tall / 2]), np.column_stack([x, middle - tall / 2])[::-1]])
    assert not ends_in_a_hook(ring, "woodblock")


def test_a_hook_lower_than_the_stroke_it_ends_is_still_one():
    # 气 in Sans: a short foot under a steep stem, whose hook turns up less high than the foot begins.
    ring = np.array([[849, 620], [871, 186], [880, 140], [893, 97], [906, 70], [928, 50], [945, 50], [954, 66], [958, 101],
                     [963, 140], [998, 112], [998, 85], [989, 39], [976, 16], [950, 0], [919, 0], [893, 12], [871, 27],
                     [818, 232], [814, 620]], float)
    assert ends_in_a_hook(ring, "sans")
