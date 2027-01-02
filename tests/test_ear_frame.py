"""Upper-right ear enclosure (⿹耳X) lifts ㇀ when needed and seats the held part in the lower-left pocket."""

import numpy as np

from han_compose.ear_frame import (
    BOTTOM_INSET,
    POCKET_FLOOR,
    POCKET_FLOOR_FLAT,
    ear_pocket,
)


def box(x0: float, y0: float, x1: float, y1: float) -> np.ndarray:
    return np.array([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], dtype=float)


def synthetic_ear(ti_y0: float) -> list[np.ndarray]:
    """Six-stroke 耳 in [50..950] x [-80..780]: top bar, two inner bars, ㇀ at ti_y0, left stem, long right stem."""
    bar_low = max(270.0, ti_y0 + 110.0)
    bar_high = max(490.0, (bar_low + 705.0) / 2)
    return [
        box(65, 705, 938, 780),           # top bar
        box(255, bar_high, 735, bar_high + 70),
        box(255, bar_low, 735, bar_low + 70),
        box(50, ti_y0, 950, ti_y0 + 75),  # ㇀ bar
        box(220, ti_y0 + 40, 300, 730),   # left vertical stem
        box(700, -80, 780, 730),          # descending right vertical stem
    ]


def test_low_ti_ear_is_lifted_and_opens_lower_left_pocket() -> None:
    rings = synthetic_ear(24.0)  # y_rel = (24 - (-80)) / 860 ≈ 0.12, like sans
    pocket = ear_pocket(rings)
    assert pocket is not None
    assert pocket.lifted is True
    # Foot of right stem and top of top bar stay anchored.
    assert abs(pocket.move(740.0, -80.0)[1]) < 1e-6
    assert abs(pocket.move(500.0, 780.0)[1]) < 1e-6
    # ㇀ underside lifts to POCKET_FLOOR of 耳's height.
    lifted_ti = 24.0 + pocket.move(300.0, 24.0)[1]
    assert abs((lifted_ti - (-80.0)) / 860.0 - POCKET_FLOOR) < 1e-6
    # Pocket sits cleanly under lifted ㇀ and left of right stem, with slight bottom inset like native 聽.
    rx0, ry0, rx1, ry1 = pocket.room
    assert rx0 >= 50.0 and rx1 < 700.0
    assert abs(ry0 - (-80.0 + BOTTOM_INSET * 860.0)) < 1e-6
    assert ry1 < lifted_ti
    assert ry1 - ry0 > 0.30 * 860.0


def test_flat_floor_lifts_less_and_keeps_natural_ear_unmoved() -> None:
    low = ear_pocket(synthetic_ear(24.0), floor=POCKET_FLOOR_FLAT)
    assert low is not None and low.lifted is True
    lifted_ti = 24.0 + low.move(300.0, 24.0)[1]
    assert abs((lifted_ti - (-80.0)) / 860.0 - POCKET_FLOOR_FLAT) < 1e-6
    # An ear with ㇀ at y_rel ≈ 0.30 stays unmoved for flat 一, while lifting for full 王.
    natural = ear_pocket(synthetic_ear(180.0), floor=POCKET_FLOOR_FLAT)
    assert natural is not None and natural.lifted is False
    full = ear_pocket(synthetic_ear(180.0), floor=POCKET_FLOOR)
    assert full is not None and full.lifted is True


def test_high_ti_ear_keeps_contours_unmoved_and_returns_pocket() -> None:
    rings = synthetic_ear(320.0)  # y_rel = 400 / 860 ≈ 0.47 > POCKET_FLOOR
    pocket = ear_pocket(rings)
    assert pocket is not None
    assert pocket.lifted is False
    assert pocket.move(300.0, 320.0) == (0.0, 0.0)
    rx0, ry0, rx1, ry1 = pocket.room
    assert rx0 >= 50.0 and rx1 < 700.0
    assert ry1 < 320.0 and ry1 - ry0 > 0.30 * 860.0


def test_non_ear_geometry_returns_none() -> None:
    assert ear_pocket([]) is None
    # Two full-height legs (not a single descending right stem) leave no ear pocket.
    assert ear_pocket([box(50, 0, 130, 800), box(870, 0, 950, 800), box(50, 720, 950, 800)]) is None


def test_lift_spends_the_gaps_and_preserves_bar_thickness() -> None:
    bars = [(24, 99), (270, 340), (490, 560), (705, 780)]
    for floor in (POCKET_FLOOR, POCKET_FLOOR_FLAT):
        pocket = ear_pocket(synthetic_ear(24), floor)
        assert pocket

        def y(v: float) -> float:
            return v + pocket.move(500, v)[1]

        for lo, hi in bars:
            assert abs(y(hi) - y(lo) - (hi - lo)) < 1e-5
        for prev, curr in zip(bars, bars[1:]):
            assert y(curr[0]) > y(prev[1])


def test_wide_ear_spreads_the_counters_between_the_uprights() -> None:
    pocket = ear_pocket(synthetic_ear(24), stretch=2)
    assert pocket

    def x(v: float) -> float:
        return v + pocket.move(v, 430)[0]

    assert (x(50), x(950)) == (50, 950)
    assert x(700) - x(300) > 400
    assert abs((x(780) - x(700)) - (x(300) - x(220))) < 1e-5
    assert pocket.room[2] < x(700)


def test_ear_uses_primary_strokes_for_the_held_radicals() -> None:
    from han_compose import compose as C

    c = C.Composer(C.Font.of("sans"), C.drawn_sequences("sans"))
    for seq in ("⿹耳一", "⿹耳王", "⿹耳工", "⿲⿹耳工爻阝", "⿰⿹耳王惠"):
        parts = c.compose(seq)
        assert parts[0].origin.startswith("host "), seq
        assert all(not q.foreign and not q.kindred for p in parts for q in p.part.contours), seq
        ear, held = parts[:2]
        assert held.target[2] < ear.target[2]
        assert held.target[3] < (ear.target[3] + ear.target[1]) / 2


def test_incomplete_or_tight_counters_decline_the_lift() -> None:
    missing = synthetic_ear(24)
    del missing[1]
    assert ear_pocket(missing) is None
    assert ear_pocket(synthetic_ear(24), floor=0.65) is None


def test_rising_stroke_keeps_its_weight_at_both_ends() -> None:
    rings = synthetic_ear(24)
    rings[3] = np.array([(50, 24), (950, 144), (950, 219), (50, 99)], dtype=float)
    pocket = ear_pocket(rings)
    assert pocket
    for x, y in ((50, 24), (500, 84), (950, 144)):
        assert abs(pocket.move(x, y + 75)[1] - pocket.move(x, y)[1]) < 1e-4
