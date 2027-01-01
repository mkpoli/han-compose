"""Stroke placement in the editable descriptions of 更 and 乃."""

import json
import re
from types import SimpleNamespace

import numpy as np
import pytest

from han_compose import compose as C
from han_compose.web_export import decode_part


def _fixture(style):
    def rect(w, h):
        pts = np.array([[0, 0], [w, 0], [w, h], [0, h]], dtype=float)
        ops = (("moveTo", 1, False),) + (("lineTo", 1, False),) * 3
        return C.Part([C.Contour(ops=ops, light=pts, heavy=pts)])

    c = object.__new__(C.Composer)
    c.exclude = set()
    c.font = SimpleNamespace(style=SimpleNamespace(name=style), glyph=lambda ch: rect(900, 80 if ch == "一" else 900))
    c._leaf_glyph = c.font.glyph
    c._bent_sweep = lambda curve: rect(500, 900)
    c._stroke_width = lambda *_: 80
    c.ink = lambda _: 1.0
    c._node = lambda ch, box: [C.Placed(rect(900, 900), (0, 0, 900, 900), box, origin=ch)]
    return c


@pytest.mark.parametrize("style", C.SWEEP_ROOM)
def test_knee_and_hook(style):
    c = _fixture(style)
    outer, held = c._crossed_layout("⿵", ["乃", "又"], (0, 0, 1000, 1000))
    assert 100 < held.target[1] < held.target[3] < 560
    assert outer.target == (0, 0, 1000, 1000)


def test_counter_below_the_bar():
    c = _fixture("sans")
    lid, sweep, day, foot = c._crossed_layout("⿻", ["丆", ("⿱", "日", "乀")], (0, 0, 1000, 1000))
    assert foot.origin == "glyph ㇏"
    assert foot.target[3] < day.target[1] < day.target[3] < lid.target[1] < sweep.target[3]
    assert day.target[2] - day.target[0] == 730


def _exported(char):
    """TW-Kai 四 and Nôm Na Tống 乀 from export bb67056."""
    record = json.loads((C.ROOT / "js/tests/fixtures/crossed-forms.json").read_text())[char]
    commands = {"M": "moveTo", "L": "lineTo", "Q": "qCurveTo"}
    return C.Part([C.Contour([(commands[op], int(n or 1), bool(star))
                              for op, n, star in re.findall(r"([MLQ])(\d*)(\*?)", ops)], light, heavy)
                   for ops, light, heavy in decode_part(record)])


def test_boat_frame_uses_native_outline_and_drops_only_inner_dots():
    def rect(x0, y0, x1, y1, reverse=False):
        pts = np.array([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], dtype=float)
        if reverse:
            pts = pts[::-1].copy()
        ops = [("moveTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False)]
        return C.Contour(ops, pts, pts.copy(), (80.0, 80.0))

    donor = C.Part([
        rect(240, 650, 780, 720),  # top bar
        rect(50, 330, 950, 400),   # crossing bar
        rect(40, -80, 280, 720),   # left curved wall
        rect(580, -80, 820, 720),  # right hook wall
        rect(410, 690, 550, 840),  # head tick
        rect(420, 430, 560, 600),  # upper inner dot (dropped)
        rect(450, 50, 540, 290),   # lower inner dot (dropped)
    ])
    res = C._boat_frame(donor)
    assert res is not None
    frame, cavity = res
    assert len(frame.contours) == 5
    # Centered horizontally between inner walls [280, 580] -> mid 430.
    assert cavity == (360.0, 50.0, 500.0, 600.0)

    # Fused lower inner-dot peninsula on a counter-hole hull (pen-writing pattern) is excised cleanly.
    hull_pts = np.array([
        [674, 343], [750, -88], [950, 343], [950, 816], [42, 816], [42, -88], [341, 327],
        [466, 333], [475, 90], [520, 90], [521, 318], [499, 335],
    ], dtype=float)
    hull_ops = [("moveTo", 1, False), *[("lineTo", 1, False) for _ in range(len(hull_pts) - 1)]]
    pen_donor = C.Part([
        C.Contour(hull_ops, hull_pts, hull_pts.copy(), (80.0, 80.0), foreign=True),
        rect(343, 372, 676, 621, reverse=True),  # upper counter hole (opposite sign)
        rect(413, 414, 599, 565),                # upper inner dot (dropped)
    ])
    pen_res = C._boat_frame(pen_donor)
    assert pen_res is not None
    pen_frame, pen_cav = pen_res
    assert len(pen_frame.contours) == 2
    assert len(pen_frame.contours[0].ops) == 7
    assert pen_frame.contours[0].foreign is True
    assert abs((pen_cav[0] + pen_cav[2]) / 2 - (343 + 676) / 2) < 1e-6
    assert pen_cav[1] == 90.0


def test_boat_frame_keeps_native_extent_without_shared_frame_squash():
    def rect(x0, y0, x1, y1):
        pts = np.array([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], dtype=float)
        ops = [("moveTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False)]
        return C.Contour(ops, pts, pts.copy(), (80.0, 80.0))

    boat_donor = C.Part([
        rect(240, 650, 780, 720), rect(50, 330, 950, 400),
        rect(40, -80, 280, 720), rect(580, -80, 820, 720),
        rect(410, 690, 550, 840), rect(420, 430, 560, 600), rect(450, 50, 540, 290),
    ])
    c = _fixture("fangsong")
    c._shared_off = False
    c._shared_frames = set()
    c._columns, c._spaced, c._sweeps = [], [], []
    base_glyph = c.font.glyph
    c.font.glyph = lambda ch: boat_donor if ch == "舟" else base_glyph(ch)
    parts = c._crossed_parts("⿱", ["丿", ("⿻", ("⿵", "冂", "丿"), "一")], (0.0, 0.0, 1000.0, 1000.0))
    assert parts is not None
    assert parts[0].origin == "glyph 舟"
    assert id(parts[0]) not in c._shared_frames
    assert not parts[0].crossed_frame


def test_woodblock_free_fall_keeps_tip_and_other_outlines():
    stroke = _exported("乀")
    fall = C._free_fall(stroke)
    assert fall.box[0] > stroke.box[0] + 200
    assert fall.box[1:3] == stroke.box[1:3]
    assert len(stroke.contours[0].ops) == 15
    assert C._free_fall(fall) is fall
    assert not C._free_fall(C.Part([])).contours


def test_regular_four_stays_clear_of_the_rising_floor():
    c = _fixture("regular")
    frame = _exported("四")
    c.font.glyph = lambda _: frame
    outer, held = c._short_legs("土", frame.box)
    left, bottom, right, top = frame.box
    old = frame.contours[1].light
    high = bottom + 0.26 * (top - bottom)
    floor = (old[:, 1] < high) & (old[:, 0] > (left + right) / 2)
    assert floor.sum() > 3
    np.testing.assert_array_equal(outer.part.contours[1].light[floor], old[floor])
    assert held.target[1] > high


def test_inner_strokes_follow_density():
    c = _fixture("sans")
    _, many = c._crossed_layout("⿵", ["乃", "多"], (0, 0, 1000, 1000))
    _, simple = c._crossed_layout("⿵", ["乃", "又"], (0, 0, 1000, 1000))
    assert many.lighter < simple.lighter < 1


def test_explicit_contacts_bypass_the_crossing_template(monkeypatch):
    font = SimpleNamespace(glyph=lambda _: None, has=lambda _: False, own=lambda _: False, stem=((40, 80), (40, 80)))
    c = C.Composer(font, {}, hosted=True, weighted=False, reuse=False)
    monkeypatch.setattr(c, "_crossed_parts", lambda *args: ["crossed"])
    monkeypatch.setattr(c, "_overlay", lambda *args, **kwargs: ["overlay"])
    plain, _ = C.described("⿻⺌⿵冂㸚")
    explicit, _ = C.described("⿻[@c0]⺌⿵冂㸚")
    assert c._node_parts(plain, c.face) == ["crossed"]
    assert c._node_parts(explicit, c.face) == ["overlay"]
