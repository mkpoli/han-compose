"""A side-by-side pair over a part with one middle stem is seated either side of the stem."""
from types import SimpleNamespace

import numpy as np
import pytest

from han_compose import compose

STEM, LEFT, RIGHT = "\ue000", "\ue001", "\ue002"
T = [(450, 0, 550, 1000), (0, 900, 1000, 1000)]
INVERTED_T = [(450, 0, 550, 1000), (0, 0, 1000, 100)]
BARE = [(450, 0, 550, 1000)]
SQUARE = [(0, 0, 400, 60), (0, 340, 400, 400), (0, 0, 60, 400), (340, 0, 400, 400)]
WIDE = [(0, 0, 600, 60), (0, 140, 600, 200), (270, 0, 330, 200)]


def rectangle(box):
    x0, y0, x1, y1 = box
    points = np.array([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], dtype=float)
    return compose.Contour([("moveTo", 1, False)] + [("lineTo", 1, False)] * 3, points, points.copy())


def composer(stem, left=SQUARE, right=WIDE):
    glyphs = {char: compose.Part([rectangle(b) for b in boxes])
              for char, boxes in ((STEM, stem), (LEFT, left), (RIGHT, right))}
    font = SimpleNamespace(glyph=glyphs.get, own=lambda _: True, has=lambda ch: ch in glyphs,
                           stem=((40, 80), (40, 80)))
    c = compose.Composer(font, {}, hosted=False, weighted=True, reuse=False)
    c._faces[None] = ((0, 0, 1000, 1000), set())
    c.__dict__["spelled"] = set()
    c.__dict__["atomic"] = set()
    return c


@pytest.mark.parametrize("stem, shape", [
    (T, "T"),
    (INVERTED_T, "⊥"),
    (BARE, "|"),
    ([(450, 0, 550, 1000), (0, 450, 1000, 550)], "T"),  # 十: more room under the bar
    ([(250, 0, 350, 1000), (650, 0, 750, 1000), (0, 600, 1000, 700)], None),  # 廾: two legs
    ([(0, 0, 100, 800), (450, 0, 550, 1000), (900, 0, 1000, 800), (0, 0, 1000, 100)], None),  # 山
    ([(0, 0, 100, 1000), (0, 900, 1000, 1000)], None),  # a corner
])
def test_shape_of_the_space_beside_a_stem(stem, shape):
    c = composer(stem)
    found = c._stem_rooms(STEM, c.face)
    assert (found and found[0]) == shape


@pytest.mark.parametrize("stem, seated", [
    (T, ("⿸", ("⿹", STEM, LEFT), RIGHT)),
    (INVERTED_T, ("⿺", ("⿽", STEM, LEFT), RIGHT)),
    (BARE, ("⿲", LEFT, STEM, RIGHT)),
])
@pytest.mark.parametrize("region", [(0, 0, 1000, 1000), (100, 200, 500, 800)])
def test_overlay_draws_as_the_halves_seated(stem, seated, region):
    c = composer(stem)
    pair = ("⿰", LEFT, RIGHT)
    expected = [p.target for p in c._node(seated, region)]
    assert [p.target for p in c._node(("⿻", STEM, pair), region)] == expected
    assert [p.target for p in c._node(("⿻", pair, STEM), region)] == expected


@pytest.mark.parametrize("stem, op", [(T, "⿸"), (INVERTED_T, "⿺")])
def test_halves_stand_in_the_rooms_beside_the_stem(stem, op):
    c = composer(stem)
    parts = c._node(("⿻", STEM, ("⿰", LEFT, RIGHT)), c.face)
    outer, left, right = parts[:1], parts[1:2], parts[2:]
    assert [p.origin for p in outer] == [f"glyph {STEM}"]
    for side in (left, right):
        assert compose._collision(outer, side, c.face, size=256) == 0
        assert all(p.scale[0] == pytest.approx(p.scale[1]) for p in side)
    assert compose._ink_box(left)[2] < 450 and compose._ink_box(right)[0] > 550
    bar = 900 if op == "⿸" else 100
    for side in (left, right):
        box = compose._ink_box(side)
        assert (box[3] < bar) if op == "⿸" else (box[1] > bar)


def test_the_same_part_twice_stands_level():
    c = composer(T, left=SQUARE, right=SQUARE)
    parts = c._node(("⿻", STEM, ("⿰", LEFT, LEFT)), c.face)
    left, right = compose._ink_box(parts[1:2]), compose._ink_box(parts[2:])
    assert left[1] == pytest.approx(right[1]) and left[3] == pytest.approx(right[3])


def test_a_modified_overlay_is_not_seated():
    c = composer(T)
    node = compose.Noted(("⿻", STEM, ("⿰", LEFT, RIGHT)), "[1:]")
    assert c._stem_split("⿻", list(node[1:]), c.face) is not None
    assert [p.target for p in c._node(node, c.face)] != [p.target for p in c._node(("⿸", ("⿹", STEM, LEFT), RIGHT), c.face)]


def test_an_overlay_of_other_operands_is_not_seated():
    c = composer(T)
    assert c._stem_split("⿻", [STEM, ("⿱", LEFT, RIGHT)], c.face) is None
    assert c._stem_split("⿻", [STEM, LEFT], c.face) is None
    assert c._stem_split("⿸", [("⿺", STEM, LEFT), RIGHT], c.face) is None
