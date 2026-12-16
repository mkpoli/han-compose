"""Unit tests for overlapping-stroke `㇯` subtraction on fused contours."""

from __future__ import annotations

import numpy as np
import pytest

from han_compose import compose as C
from han_compose import overlap_subtract

pytestmark = pytest.mark.skipif(
    not overlap_subtract.available(),
    reason="optional [overlap] dependencies not installed",
)


def _rect_contour(x0: float, y0: float, x1: float, y1: float) -> C.Contour:
    """Clockwise rectangle contour (ink on right)."""
    pts = np.array([[x0, y0], [x0, y1], [x1, y1], [x1, y0]], dtype=float)
    ops = [("moveTo", 1, False)] + [("lineTo", 1, False)] * 3
    return C.Contour(ops=ops, light=pts, heavy=C._grown(pts, (20.0, 20.0)), width=(80.0, 80.0))


def _dummy_font(static: bool = True):
    class DummyFont:
        def __init__(self) -> None:
            self.static = static
            self.stem = ((80.0, 120.0), (80.0, 120.0))
            self.grow_y = 0.0

    return DummyFont()


def test_subtract_strokes_on_fused_cross_keeps_unbroken_vertical():
    """Subtracting the horizontal bar from a fused '+' (十) leaves the vertical unbroken."""
    from shapely.geometry import box
    from shapely.ops import unary_union

    horiz = box(100, 460, 900, 540)
    vert = box(460, 100, 540, 900)
    fused = unary_union([horiz, vert])
    pts = np.asarray(fused.exterior.coords[:-1], dtype=float)
    # Orient CW (ink on right)
    if np.sum(pts[:, 0] * np.roll(pts[:, 1], -1) - np.roll(pts[:, 0], -1) * pts[:, 1]) > 0:
        pts = pts[::-1]
    ops = [("moveTo", 1, False)] + [("lineTo", 1, False)] * (len(pts) - 1)
    fused_ct = C.Contour(ops=ops, light=pts, heavy=C._grown(pts, (20.0, 20.0)), width=(80.0, 80.0))

    guides = [
        np.array([[100.0, 500.0], [900.0, 500.0]]),  # 0: horizontal (drop)
        np.array([[500.0, 900.0], [500.0, 100.0]]),  # 1: vertical (keep)
    ]
    kept = overlap_subtract.subtract_strokes([fused_ct], guides, {0}, _dummy_font())
    assert kept is not None and len(kept) == 1
    out_poly = overlap_subtract._contours_to_polygon(kept)
    inter = out_poly.intersection(vert).area
    union = out_poly.area + vert.area - inter
    assert inter / union > 0.96
    # Heavy master was synthesized cleanly with matching point count.
    assert kept[0].heavy.shape == kept[0].light.shape


def test_subtract_strokes_on_fused_t_keeps_unbroken_host_bar():
    """Subtracting the vertical stem from a fused 'T' (丁) leaves the top bar unbroken."""
    from shapely.geometry import box
    from shapely.ops import unary_union

    top = box(100, 760, 900, 840)
    stem = box(460, 100, 540, 800)
    fused = unary_union([top, stem])
    pts = np.asarray(fused.exterior.coords[:-1], dtype=float)
    if np.sum(pts[:, 0] * np.roll(pts[:, 1], -1) - np.roll(pts[:, 0], -1) * pts[:, 1]) > 0:
        pts = pts[::-1]
    ops = [("moveTo", 1, False)] + [("lineTo", 1, False)] * (len(pts) - 1)
    fused_ct = C.Contour(ops=ops, light=pts, heavy=C._grown(pts, (20.0, 20.0)), width=(80.0, 80.0))

    guides = [
        np.array([[100.0, 800.0], [900.0, 800.0]]),  # 0: top bar (keep)
        np.array([[500.0, 800.0], [500.0, 100.0]]),  # 1: vertical stem (drop)
    ]
    kept = overlap_subtract.subtract_strokes([fused_ct], guides, {1}, _dummy_font())
    assert kept is not None and len(kept) == 1
    out_poly = overlap_subtract._contours_to_polygon(kept)
    inter = out_poly.intersection(top).area
    union = out_poly.area + top.area - inter
    assert inter / union > 0.96
