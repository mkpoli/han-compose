from types import SimpleNamespace

import numpy as np

from han_compose import compose


def rect(x0: float, y0: float, x1: float, y1: float) -> compose.Contour:
    points = np.array([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], dtype=float)
    return compose.Contour([("moveTo", 1, False)] + [("lineTo", 1, False)] * 3, points, points.copy())


def stub_composer():
    c = object.__new__(compose.Composer)
    ren = compose.Part([rect(100, 0, 900, 900)])
    yi = compose.Part([rect(100, 400, 900, 500)])
    glyphs = {"人": ren, "一": yi}
    c.font = SimpleNamespace(glyph=glyphs.get)
    c._node = lambda node, region: [compose.Placed(glyphs[node], glyphs[node].box, region, origin=f"glyph {node}")]
    return c


def test_ren_cong_pierce_both_orders_and_narrow_slot():
    c = stub_composer()
    stack = ("⿱", "从", "丛")
    for children, ren_first in [(["人", stack], True), ([stack, "人"], False)]:
        for region in [(0.0, 0.0, 1000.0, 1000.0), (400.0, 0.0, 950.0, 900.0)]:
            placed = c._ren_cong_pierce(children, region)
            assert placed is not None and len(placed) == 6
            ren = placed[0] if ren_first else placed[-1]
            flank = placed[1:] if ren_first else placed[:-1]
            top_l, top_r, bot_l, bot_r, bar = flank
            mid_x = (region[0] + region[2]) / 2
            # Central 人 spans the full region, extending below 丛's horizontal bar.
            assert ren.target == region
            assert ren.target[1] < bar.target[1]
            # Upper 从 and lower 丛 flank the central stem on left and right, with 从 above 丛.
            assert top_l.target[2] < mid_x < top_r.target[0]
            assert bot_l.target[2] < mid_x < bot_r.target[0]
            assert top_l.target[1] > bot_l.target[1]
            assert bot_l.target[1] > bar.target[3]
            # Horizontal bar spans across both flanking columns.
            assert bar.target[0] < top_l.target[0]
            assert bar.target[2] > top_r.target[2]


def test_ren_cong_pierce_ignores_other_pairs_and_noted_stack():
    c = stub_composer()
    region = (0.0, 0.0, 1000.0, 1000.0)
    assert c._ren_cong_pierce(["大", ("⿱", "从", "丛")], region) is None
    assert c._ren_cong_pierce(["人", ("⿱", "从", "从")], region) is None
    assert c._ren_cong_pierce(["人", compose.Noted(("⿱", "从", "丛"), "x")], region) is None
