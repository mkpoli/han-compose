import numpy as np

from han_compose import compose as C


def box(x0, y0, x1, y1):
    points = np.array([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], dtype=float)
    ops = [("moveTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False)]
    return C.Contour(ops, points, points.copy())


def placed(*contours):
    part = C.Part(list(contours))
    return C.Placed(part, part.box, part.box)


def test_a_bar_under_a_cover_is_narrowed_and_centred():
    cover = placed(box(100, 500, 900, 700))
    bar, stem, foot = box(50, 400, 950, 480), box(480, 80, 520, 400), box(50, 0, 950, 80)
    lower = placed(bar, stem, foot)

    C._fit_under_cover("⿱", ["宀", "X"], [[cover], [lower]])

    xs = [p[:, 0] for p in lower.contours()]
    width = max(x.max() for x in xs) - min(x.min() for x in xs)
    bar_points = lower.contours()[0]
    assert bar_points[:, 0].max() - bar_points[:, 0].min() == C.COVER_BAR * 800
    assert (bar_points[:, 0].max() + bar_points[:, 0].min()) / 2 == 500
    assert width == 900  # the stem below keeps the part's full extent


def test_a_middle_cover_in_a_stack_fits_the_part_below_it():
    top = placed(box(100, 800, 900, 950))
    cover = placed(box(100, 500, 900, 700))
    lower = placed(box(50, 400, 950, 480), box(480, 0, 520, 400))

    C._fit_under_cover("⿳", ["X", "冖", "Y"], [[top], [cover], [lower]])

    bar_points = lower.contours()[0]
    assert bar_points[:, 0].max() - bar_points[:, 0].min() == C.COVER_BAR * 800
    assert (bar_points[:, 0].max() + bar_points[:, 0].min()) / 2 == 500


def test_a_part_under_a_non_cover_keeps_its_bar():
    above = placed(box(100, 500, 900, 700))
    lower = placed(box(50, 400, 950, 480), box(480, 0, 520, 400))

    C._fit_under_cover("⿱", ["木", "X"], [[above], [lower]])

    assert lower.contours()[0][:, 0].min() == 50
    assert lower.contours()[0][:, 0].max() == 950


def test_a_mid_height_bar_under_a_cover_is_kept():
    cover = placed(box(100, 500, 900, 700))
    lower = placed(box(50, 200, 950, 280), box(480, 0, 520, 480))

    C._fit_under_cover("⿱", ["宀", "X"], [[cover], [lower]])

    assert lower.contours()[0][:, 0].min() == 50
    assert lower.contours()[0][:, 0].max() == 950


def test_the_first_lower_bar_of_宇_is_narrowed():
    cover = placed(box(80, 700, 842, 900))
    lower = placed(box(135, 564, 873, 636), box(57, 336, 944, 408), box(475, 408, 525, 636))

    C._fit_under_cover("⿱", ["宀", "于"], [[cover], [lower]])

    bar = lower.contours()[0]
    width = bar[:, 0].max() - bar[:, 0].min()
    assert round(width, 2) == round(0.72 * 762, 2)
    assert round((bar[:, 0].max() + bar[:, 0].min()) / 2, 2) == 461


def test_hollow_box_contour_with_counters_is_not_narrowed_as_bar():
    cover = placed(box(76, 500, 924, 807))
    outer = box(107, 333, 895, 467)
    counters = [box(179, 368, 342, 431), box(411, 368, 580, 431), box(649, 368, 820, 431)]
    body = box(42, -79, 958, 320)
    lower = placed(outer, *counters, body)

    C._fit_under_cover("⿱", ["冖", "羅"], [[cover], [lower]])

    drawn_outer = lower.contours()[0]
    assert drawn_outer[:, 0].min() == 107
    assert drawn_outer[:, 0].max() == 895


def test_a_wide_counter_of_a_hollow_box_is_not_narrowed_either():
    cover = placed(box(100, 500, 900, 700))
    outer, counter, body = box(50, 400, 950, 480), box(100, 410, 900, 470), box(50, 0, 950, 300)
    lower = placed(outer, counter, body)

    C._fit_under_cover("⿱", ["冖", "羅"], [[cover], [lower]])

    drawn_outer, drawn_counter, _ = lower.contours()
    assert (drawn_outer[:, 0].min(), drawn_outer[:, 0].max()) == (50, 950)
    assert (drawn_counter[:, 0].min(), drawn_counter[:, 0].max()) == (100, 900)


def test_a_bar_under_rain_keeps_its_full_width():
    cover = placed(box(76, 500, 924, 807))
    bar, body = box(50, 400, 950, 460), box(50, 0, 950, 380)
    lower = placed(bar, body)

    C._fit_under_cover("⿱", ["雨", "亞"], [[cover], [lower]])

    drawn_bar = lower.contours()[0]
    assert (drawn_bar[:, 0].min(), drawn_bar[:, 0].max()) == (50, 950)
