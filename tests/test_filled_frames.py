"""A part set into a frame that its own strokes fill (両, 兩) stands under the frame's raised inside."""

import numpy as np

from han_compose.filled_frames import held_box, raised_inside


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
    # The bar under 山 keeps its thickness, and the top and the left leg stay.
    assert abs(raised.move(500, 200, True)[1] - raised.move(500, 280, True)[1]) < 1e-6
    assert raised.move(460, 200, False)[1] > 200
    for x, y in ((0, 920), (1000, 1000), (60, 0), (140, 0), (140, 680), (860, 680), (940, 760)):
        assert raised.move(x, y, False) == (0, 0)
    # The room spans the legs and holds over two fifths of the height.
    x0, y0, x1, y1 = raised.room
    assert y1 < 160 + raised.move(240, 160, True)[1]
    assert (y1 - y0) / 680 > 0.42
    assert abs((x0 - 140) - (860 - x1)) < 1e-6 and x1 - x0 > 0.88 * 720


def test_a_high_hook_is_made_small_and_the_room_stands_above_it() -> None:
    high = np.array([(60, 0), (140, 0), (140, 680), (860, 680), (860, 80), (800, 80), (700, 240), (720, 0), (940, 0), (940, 760), (60, 760)], dtype=float)
    raised = raised_inside([TOP, high, MIDDLE, *SHAN], True)
    assert raised is not None
    right, up = raised.move(700, 240, False)
    assert 240 + up < min(0.17 * 680, raised.room[1])
    assert right > 0
    assert raised.move(940, 0, False) == (0, 0)


def test_the_held_part_is_widened_about_the_middle_of_its_room() -> None:
    assert held_box((300, 0, 500, 200), (100, 0, 900, 200)) == (348, 0, 652, 200)
    assert held_box((300, 0, 500, 200), (380, 0, 620, 200)) == (380, 0, 620, 200)
    assert held_box((480, 0, 520, 200), (100, 0, 900, 200)) == (480, 0, 520, 200)


def test_a_frame_that_holds_nothing_is_left_alone() -> None:
    assert raised_inside([TOP, FRAME], True) is None


def test_the_room_stays_below_the_lowest_raised_inside_stroke_on_a_slanted_frame() -> None:
    def slant(ring: np.ndarray, only_high: bool = False) -> np.ndarray:
        out = ring.copy()
        mask = out[:, 1] >= 680 if only_high else np.ones(len(out), dtype=bool)
        out[mask, 1] += 0.2 * (out[mask, 0] - 500)
        return out

    slanted_frame = slant(FRAME, only_high=True)
    slanted_shan = [slant(ring) for ring in SHAN]
    raised = raised_inside([TOP, slanted_frame, MIDDLE, *slanted_shan], True)
    assert raised is not None
    for ring in slanted_shan:
        for x, y in ring.tolist():
            assert y + raised.move(x, y, True)[1] > raised.room[3]
