"""A cut of 言 keeps the first stroke the font gives it."""

from types import SimpleNamespace

import numpy as np

from han_compose import compose as C


def speech(first):
    contours = []
    for x0, y0, x1, y1 in (first, (0, 700, 1000, 760), (200, 0, 800, 300)):
        points = np.array([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], dtype=float)
        contours.append(C.Contour(ops=[("moveTo", 1, False)] + [("lineTo", 1, False)] * 3, light=points, heavy=points))
    return C.Part(contours)


LEVEL, SLANTING = speech((150, 930, 850, 1000)), speech((450, 850, 600, 1000))


def kept(own, written="言"):
    composer = SimpleNamespace(exclude=set(), font=SimpleNamespace(own=lambda _: True, glyph=lambda _: own))
    rows = [((0,), SimpleNamespace(char="㢇", pieces=[SLANTING]), 0), ((1,), SimpleNamespace(char="信", pieces=[LEVEL]), 0)]
    return [host.char for _, host, _ in C.Composer._complete_native(composer, rows, written, "B")]


def test_first_stroke_of_the_font():
    assert kept(LEVEL) == ["信"]
    assert kept(SLANTING) == ["㢇"]
    assert kept(LEVEL, "音") == ["㢇", "信"]
