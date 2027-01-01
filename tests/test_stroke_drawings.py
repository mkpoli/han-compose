"""The drawings kept for the stroke check last as long as their part, and never hold it or its font."""

import gc
import weakref

import numpy as np

from han_compose import compose


def square(size: float) -> compose.Part:
    points = np.array([(0, 0), (size, 0), (size, size), (0, size)], dtype=float)
    return compose.Part([compose.Contour([("moveTo", 1, False), *[("lineTo", 1, False)] * 3], points, points.copy())])


def test_a_drawing_goes_with_its_part_and_answers_for_no_other(monkeypatch) -> None:
    monkeypatch.setattr(compose, "_stroke_drawings", compose.OrderedDict())
    part = square(1000)
    drawing = compose._stroke_drawing(part, 0)
    assert compose._stroke_drawing(part, 0) is drawing
    gone = weakref.ref(part)
    stale = weakref.ref(square(1)), drawing
    del part
    gc.collect()
    assert gone() is None and not compose._stroke_drawings
    # Another part under the same id is drawn for itself.
    other = square(500)
    compose._stroke_drawings[(id(other), 0)] = stale
    assert compose._stroke_drawing(other, 0) is not drawing
