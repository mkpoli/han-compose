"""Unit tests for spine-aware static weight growth (`han_compose.spine_weight`)."""

from __future__ import annotations

import numpy as np

from han_compose import compose as C
from han_compose.spine_weight import grow_spine_aware


def _rect(x0: float, y0: float, x1: float, y1: float, cw: bool = True) -> C.Contour:
    """Closed rectangle contour; clockwise (TrueType, ink on right) by default."""
    pts = np.array(
        [[x0, y0], [x0, y1], [x1, y1], [x1, y0], [x0, y0]]
        if cw
        else [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]],
        dtype=float,
    )
    ops = [("moveTo", 1, False)] + [("lineTo", 1, False)] * 4
    return C.Contour(ops=ops, light=pts, heavy=pts.copy())


def _grow(contours: list[C.Contour], grow: float = 20.0, stem: tuple[float, float] = (60.0, 40.0)) -> list[np.ndarray]:
    by = -grow if C._ink_on_left(contours) else grow
    rings = C._rings(contours, [c.light for c in contours], steps=4)
    return grow_spine_aware(contours, rings, (by, by), stem)


def test_horizontal_bar_thickens_vertically_without_elongating() -> None:
    bar = _rect(100, 480, 900, 520, cw=True)
    heavy = _grow([bar], grow=20.0, stem=(60.0, 40.0))[0]
    # Vertical thickness increases by ~18-20 per side (40 -> ~76+).
    assert (heavy[:, 1].max() - heavy[:, 1].min()) > 74.0
    # Horizontal length does not balloon by 40 units like uniform `_grown`.
    assert (heavy[:, 0].max() - heavy[:, 0].min()) < 810.0


def test_vertical_bar_thickens_horizontally_without_elongating() -> None:
    bar = _rect(470, 100, 530, 900, cw=False)  # PostScript CCW winding (ink on left)
    heavy = _grow([bar], grow=20.0, stem=(60.0, 40.0))[0]
    assert (heavy[:, 0].max() - heavy[:, 0].min()) > 96.0
    assert (heavy[:, 1].max() - heavy[:, 1].min()) < 810.0


def test_acute_serif_wedge_has_no_miter_spike() -> None:
    """A sharp 20-degree serif triangle must not shoot out 2.86x like uniform `_grown`."""
    pts = np.array([[100.0, 500.0], [500.0, 520.0], [900.0, 500.0], [500.0, 480.0], [100.0, 500.0]])
    ops = [("moveTo", 1, False)] + [("lineTo", 1, False)] * 4
    wedge = C.Contour(ops=ops, light=pts, heavy=pts.copy())
    uniform = C._grown(pts, (20.0, 20.0))
    spine = _grow([wedge], grow=20.0, stem=(60.0, 40.0))[0]

    uniform_tip = np.linalg.norm(uniform[2] - pts[2])
    spine_tip = np.linalg.norm(spine[2] - pts[2])
    assert uniform_tip > 50.0  # uniform miter spikes out ~57 units
    assert spine_tip < 25.0  # spine-aware stays bounded


def test_tight_counter_stays_open_even_at_max_weight_growth() -> None:
    """A narrow counter (gap = 36 units) must not invert/collapse even at WEIGHT_GROWTH (3.0)."""
    outer = _rect(200, 200, 400, 800, cw=True)
    hole = _rect(282, 300, 318, 700, cw=False)
    heavy_outer, heavy_hole = _grow([outer, hole], grow=20.0, stem=(60.0, 40.0))

    w = C.WEIGHT_GROWTH
    hole_w = hole.light + (heavy_hole - hole.light) * w
    left_x = hole_w[hole.light[:, 0] < 300, 0].max()
    right_x = hole_w[hole.light[:, 0] > 300, 0].min()
    assert left_x < right_x - 1.0
    assert heavy_outer.shape == outer.light.shape


def test_small_dot_grows_less_than_full_stem() -> None:
    dot = _rect(480, 480, 530, 530, cw=True)
    stem = _rect(100, 100, 160, 800, cw=True)
    heavy_dot, heavy_stem = _grow([dot, stem], grow=20.0, stem=(60.0, 60.0))

    dot_gain = (heavy_dot[:, 0].max() - heavy_dot[:, 0].min()) - 50.0
    stem_gain = (heavy_stem[:, 0].max() - heavy_stem[:, 0].min()) - 60.0
    assert stem_gain > 36.0
    assert dot_gain < 0.65 * stem_gain


def test_duplicated_corners_and_closing_point_stay_fused() -> None:
    pts = np.array(
        [[100.0, 480.0], [100.0, 520.0], [100.0, 520.0], [900.0, 520.0], [900.0, 480.0], [100.0, 480.0]]
    )
    ops = [("moveTo", 1, False)] + [("lineTo", 1, False)] * 5
    bar = C.Contour(ops=ops, light=pts, heavy=pts.copy())
    heavy = _grow([bar], grow=20.0, stem=(60.0, 40.0))[0]
    assert np.array_equal(heavy[0], heavy[-1])
    assert np.array_equal(heavy[1], heavy[2])


def test_bezier_curves_do_not_self_hit_control_polygon() -> None:
    """An unsplit quadratic or cubic curved stem must grow just like a subdivided one."""
    # Gently arched horizontal stroke (40 units thick) with a single quadratic top and bottom.
    q_pts = np.array(
        [[100.0, 460.0], [100.0, 500.0], [500.0, 540.0], [900.0, 500.0], [900.0, 460.0], [500.0, 500.0], [100.0, 460.0]]
    )
    q_ops = [("moveTo", 1, False), ("lineTo", 1, False), ("qCurveTo", 2, False), ("lineTo", 1, False), ("qCurveTo", 2, False)]
    q_bar = C.Contour(ops=q_ops, light=q_pts, heavy=q_pts.copy())
    q_heavy = _grow([q_bar], grow=20.0, stem=(60.0, 40.0))[0]
    assert q_heavy[2, 1] - q_pts[2, 1] > 14.0

    # Cubic version of the same arched horizontal stroke.
    c_pts = np.array(
        [
            [100.0, 460.0],
            [100.0, 500.0],
            [360.0, 530.0],
            [640.0, 530.0],
            [900.0, 500.0],
            [900.0, 460.0],
            [640.0, 490.0],
            [360.0, 490.0],
            [100.0, 460.0],
        ]
    )
    c_ops = [("moveTo", 1, False), ("lineTo", 1, False), ("curveTo", 3, False), ("lineTo", 1, False), ("curveTo", 3, False)]
    c_bar = C.Contour(ops=c_ops, light=c_pts, heavy=c_pts.copy())
    c_heavy = _grow([c_bar], grow=20.0, stem=(60.0, 40.0))[0]
    assert c_heavy[2, 1] - c_pts[2, 1] > 14.0


def test_narrow_gap_and_thin_stem_never_invert() -> None:
    """A 1-unit gap must not overlap at w=1.0, and a 1-unit stem must not invert at w=-0.6."""
    left = _rect(100, 100, 160, 900, cw=True)
    right = _rect(161, 100, 221, 900, cw=True)
    hl, hr = _grow([left, right], grow=20.0, stem=(60.0, 40.0))
    assert hl[:, 0].max() < hr[:, 0].min()

    thin = _rect(500, 100, 501, 900, cw=True)
    ht = _grow([thin], grow=20.0, stem=(60.0, 40.0))[0]
    thinned = thin.light - 0.6 * (ht - thin.light)
    assert thinned[2, 0] > thinned[1, 0]


def test_t_junction_outer_wall_does_not_dent_and_concave_fillet_does_not_invert() -> None:
    """A crossbar meeting a dense vertical wall must not dent the opposite smooth outer wall,
    and a short concave fillet must not reverse direction at high anisotropic weight (1.8, 0)."""
    # Right vertical stem (x=600..660, y=100..900) with a horizontal bar extending left at y=470..530,
    # sampled densely along the right outer wall (like TW-Kai brush contours).
    right_y = np.linspace(100.0, 900.0, 17)
    right_wall = np.column_stack([np.full_like(right_y, 660.0), right_y])
    # Counter-clockwise? Keep CW (ink on right): go up left side, across top, down right wall, across bottom.
    pts = np.vstack(
        [
            [[600.0, 100.0], [600.0, 460.0], [588.0, 470.0], [200.0, 470.0], [200.0, 530.0], [588.0, 530.0], [600.0, 540.0], [600.0, 900.0]],
            right_wall[::-1],
            [[600.0, 100.0]],
        ]
    )
    ops = [("moveTo", 1, False)] + [("lineTo", 1, False)] * (len(pts) - 1)
    ct = C.Contour(ops=ops, light=pts, heavy=pts.copy())
    heavy = _grow([ct], grow=20.0, stem=(60.0, 60.0))[0]

    # Outer right wall (x==660) should stay uniformly grown without a dent opposite y=500.
    outer_dx = heavy[pts[:, 0] == 660.0, 0] - 660.0
    assert outer_dx.min() > 14.0
    assert (outer_dx.max() - outer_dx.min()) < 3.0

    # At anisotropic w=(1.8, 0), no edge should reverse direction.
    w18 = pts + (heavy - pts) * np.array([1.8, 0.0])
    v0 = np.diff(pts, axis=0)
    v1 = np.diff(w18, axis=0)
    l0 = np.hypot(v0[:, 0], v0[:, 1])
    l1 = np.hypot(v1[:, 0], v1[:, 1])
    ok = (l0 > 1.0) & (l1 > 1.0)
    dots = (v0[ok, 0] * v1[ok, 0] + v0[ok, 1] * v1[ok, 1]) / (l0[ok] * l1[ok])
    assert bool(np.all(dots > 0.0))
