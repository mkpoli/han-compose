"""A part set into a frame that its own strokes fill (両, 兩) stands under the frame's raised inside."""

import numpy as np

from han_compose.filled_frames import raised_inside


def box(x0: float, y0: float, x1: float, y1: float) -> np.ndarray:
    return np.array([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], dtype=float)


#: 両 in bars 80 wide: the top bar, 冂 with a hook, the middle stroke and 山 down to 200.
TOP, MIDDLE = box(0, 920, 1000, 1000), box(460, 200, 540, 1000)
FRAME = np.array([(60, 0), (140, 0), (140, 680), (860, 680), (860, 80), (720, 80), (720, 0), (940, 0), (940, 760), (60, 760)], dtype=float)
SHAN = [box(240, 160, 320, 560), box(680, 160, 760, 560), box(240, 200, 760, 280)]


def test_the_inside_is_raised_and_leaves_the_room_below_it() -> None:
    raised = raised_inside([TOP, FRAME, MIDDLE, *SHAN], True)
    assert raised is not None
    assert [raised.within(ring) for ring in SHAN] == [True] * 3
    assert [raised.within(ring) for ring in (TOP, FRAME, MIDDLE)] == [False] * 3
    # The bar under 山 keeps its thickness, and the legs, the hook and the top stay.
    assert abs(raised.rise(500, 200, True) - raised.rise(500, 280, True)) < 1e-6
    assert raised.rise(460, 200, False) > 200
    assert all(raised.rise(x, y, False) == 0 for ring in (TOP, FRAME) for x, y in ring)
    x0, y0, x1, y1 = raised.room
    assert y1 < 160 + raised.rise(240, 160, True)
    assert y1 - y0 > 0.35 * 680
    # Beside the hook, whose tip stands at 720.
    assert 140 < x0 and x1 < 720 and x1 - x0 > 0.8 * 580


def test_a_frame_that_holds_nothing_is_left_alone() -> None:
    assert raised_inside([TOP, FRAME], True) is None
