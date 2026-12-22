import json
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import pytest

from han_compose.stroke_donors import decode_record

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
    c.exclude = set()
    c.ink = lambda ch: 100.0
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
            # Central 人 spans the full width and leaves a crisp breath under 亠, extending below 丛's bar.
            assert ren.target == compose.mapped((0.0, 0.0, 1.0, 0.94), (0.0, 0.0, 1.0, 1.0), region)
            assert ren.target[1] < bar.target[1]
            # Upper 从 and lower 丛 flank the central stem on left and right, with 从 above 丛.
            assert top_l.target[2] < mid_x < top_r.target[0]
            assert bot_l.target[2] < mid_x < bot_r.target[0]
            assert top_l.target[1] > bot_l.target[1]
            assert bot_l.target[1] >= bar.target[3]
            # Horizontal bar spans across both flanking columns.
            assert bar.target[0] < top_l.target[0]
            assert bar.target[2] > top_r.target[2]


DONORS = json.loads((Path(__file__).parents[1] / "js/tests/fixtures/ren-cong-donors.json").read_text())


def native_composer(style):
    c = stub_composer()
    glyphs = {ch: decode_record(record) for ch, record in DONORS[style].items()}
    c.font = SimpleNamespace(glyph=glyphs.get, style=SimpleNamespace(name=style))
    return c


@pytest.mark.parametrize("style", DONORS)
def test_native_spine_flanks_and_bar_in_both_slots(style):
    c = native_composer(style)
    donor = "火" if style == "fangsong" else "爽"
    fire, san = c.font.glyph(donor), c.font.glyph("傘")
    originals = [(ct.light.copy(), ct.heavy.copy()) for p in (fire, san) for ct in p.contours]
    spine = c._ren_cong_spine()[0]
    # Removing the top bar must retain the complete stem and sweeping feet.
    bounds = compose.Part(fire.contours).box
    feet = np.concatenate([ct.light for ct in fire.contours])
    feet = feet[feet[:, 1] < (bounds[1] + bounds[3]) / 2]
    assert spine.box == pytest.approx((feet[:, 0].min(), bounds[1], feet[:, 0].max(), bounds[3]), abs=0.01)
    pieces, bar, _ = c._ren_cong_flanks()
    assert len(pieces) == 4
    assert [len(p.contours) for p in pieces] == [2 if style in ("sans", "serif") else 1] * 4
    assert all(any(ct is native for native in san.contours) for p in pieces for ct in p.contours)
    assert bar is not None and len(bar.contours) == 1
    assert bar.box[3] - bar.box[1] < 0.15 * (san.box[3] - san.box[1])
    for region in [(0., 0., 1000., 1000.), (400., 0., 950., 900.)]:
        placed = c._ren_cong_pierce(["人", ("⿱", "从", "丛")], region)
        assert len(placed) == 6
        assert [p.origin for p in placed] == [f"pierce {donor}"] + ["flank 傘"] * 4 + ["bar 傘"]
        assert all(p.fixed for p in placed)
        # All four native miniatures keep the same scale, including their different widths.
        scales = np.array([p.scale for p in placed[1:5]])
        assert np.allclose(scales, scales[0])
        assert placed[0].target == compose.mapped((0.0, 0.0, 1.0, 0.94), (0.0, 0.0, 1.0, 1.0), region)
        masks = [compose.fill(compose._rings(p.part.contours, p.contours()), 500, region).astype(bool)
                 for p in placed]
        assert all(not np.any(masks[0] & mask) for mask in masks[1:5])
        assert placed[5].target[1] > region[1] + 0.25 * (region[3] - region[1])
        reverse = c._ren_cong_pierce([("⿱", "从", "丛"), "人"], region)
        assert [p.target for p in reverse] == [p.target for p in placed[1:] + placed[:1]]
        for p in placed:
            for ct in p.part.contours:
                assert ct.light.shape == ct.heavy.shape
                assert np.isfinite(ct.heavy).all()
    for ct, (light, heavy) in zip([ct for p in (fire, san) for ct in p.contours], originals):
        assert np.array_equal(ct.light, light)
        assert np.array_equal(ct.heavy, heavy)


@pytest.mark.parametrize("style", ["woodblock", "regular"])
def test_surgical_cut_rejects_changed_outline(style):
    c = native_composer(style)
    fire = c.font.glyph("爽")
    # The recorded boundary runs must not be applied to a replacement font.
    changed = compose.Part([compose.replace(ct, light=ct.light + [20, 0]) for ct in fire.contours])
    assert c._ren_cong_cut(changed, "spine") is None


@pytest.mark.parametrize("excluded", ["爽", "傘"])
def test_native_donors_respect_exclusion(excluded):
    c = native_composer("regular")
    c.exclude.add(excluded)
    parts = c._ren_cong_pierce(["人", ("⿱", "从", "丛")], (0., 0., 1000., 1000.))
    assert parts
    assert all(excluded not in p.origin for p in parts)


def test_ren_cong_pierce_ignores_other_pairs_and_noted_stack():
    c = stub_composer()
    region = (0.0, 0.0, 1000.0, 1000.0)
    assert c._ren_cong_pierce(["大", ("⿱", "从", "丛")], region) is None
    assert c._ren_cong_pierce(["人", ("⿱", "从", "从")], region) is None
    assert c._ren_cong_pierce(["人", compose.Noted(("⿱", "从", "丛"), "x")], region) is None
