"""Tests that chevron roofs (人, 入, 𠆢, 八) under ⿵ lay out as stacks at root and when nested."""

from __future__ import annotations

import numpy as np
from han_compose import compose


def _rect_part(rects: list[tuple[float, float, float, float]]) -> compose.Part:
    contours = []
    for x0, y0, x1, y1 in rects:
        pts = np.array([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], dtype=float)
        ops = [("moveTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False)]
        contours.append(compose.Contour(ops, pts, pts.copy(), (60.0, 60.0)))
    return compose.Part(contours)


class _StubFont:
    style = compose.STYLES["sans"]
    static = True
    stem = ((60.0, 60.0), (60.0, 60.0))

    def __init__(self) -> None:
        self._glyphs = {
            "人": _rect_part([(470, 500, 530, 820), (160, 0, 500, 540), (500, 0, 840, 540)]),
            "十": _rect_part([(470, 100, 530, 740), (150, 380, 850, 440)]),
            "一": _rect_part([(150, 380, 850, 440)]),
            "冂": _rect_part([(100, 0, 160, 800), (840, 0, 900, 800), (100, 740, 900, 800)]),
            "口": _rect_part([(180, 80, 820, 140), (180, 680, 820, 740), (180, 80, 240, 740), (760, 80, 820, 740)]),
        }

    def glyph(self, ch: str) -> compose.Part | None:
        return self._glyphs.get(ch)

    def own(self, ch: str) -> bool:
        return ch in self._glyphs

    def has(self, ch: str) -> bool:
        return ch in self._glyphs


def test_roof_outer_under_surround_stacks_at_root_and_nested() -> None:
    font = _StubFont()
    c_root_roof = compose.Composer(font, {}, hosted=False)
    c_root_stack = compose.Composer(font, {}, hosted=False)
    r_roof = c_root_roof.compose("⿵人十")
    r_stack = c_root_stack.compose("⿱人十")
    assert [p.target for p in r_roof] == [p.target for p in r_stack]

    c_nest_roof = compose.Composer(font, {}, hosted=False)
    c_nest_stack = compose.Composer(font, {}, hosted=False)
    n_roof = c_nest_roof.compose("⿳一⿵人十口")
    n_stack = c_nest_stack.compose("⿳一⿱人十口")
    assert [p.target for p in n_roof] == [p.target for p in n_stack]
    # 十 sits cleanly below 人 rather than crushed between its legs.
    assert n_roof[2].target[3] <= n_roof[1].target[1] + 5


def test_true_enclosure_frame_remains_enclosure() -> None:
    font = _StubFont()
    enc = compose.Composer(font, {}, hosted=False).compose("⿵冂一")
    stk = compose.Composer(font, {}, hosted=False).compose("⿱冂一")
    assert [p.target for p in enc] != [p.target for p in stk]
    assert enc[1].target[3] < enc[0].target[3]
    assert enc[1].target[1] > enc[0].target[1]
