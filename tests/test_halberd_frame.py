"""戊 round another part takes the frame and the seat the fonts give such a part."""

import re
import sys
from pathlib import Path

import numpy as np
import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import compose_ids
from han_compose import compose as C
from han_compose.halberd_frame import HALBERD_FRAMES, aired_box, inset_box, is_dense, opened_across, room_for


def test_both_engines_cut_the_same_frames() -> None:
    text = (ROOT / "js/src/halberd-frame.js").read_text()
    rows = re.findall(r"'?([\w-]+)'?: \{ char: '(.)', digest: '(\w+)', contours: \[(.*?)\], seat: \[(.*?)\] \}", text)
    numbers = lambda row, kind: tuple(map(kind, row.split(",")))
    assert {style: (char, digest, numbers(contours, int), numbers(seat, float))
            for style, char, digest, contours, seat in rows} == {style: tuple(form) for style, form in HALBERD_FRAMES.items()}


def test_an_opened_frame_keeps_its_order_and_width() -> None:
    at = opened_across(0.63, np.linspace(0, 1, 101))
    assert at[0] == 0 and at[-1] == 1 and (np.diff(at) > 0).all()


def test_only_a_dense_part_takes_the_whole_height() -> None:
    seat, square = (0.0, 0.0, 100.0, 200.0), lambda _: (0.0, 0.0, 100.0, 100.0)
    x0, y0, x1, y1 = room_for("口", seat, square)
    assert (x0, x1) == (0, 100) and y1 - y0 == pytest.approx(115) and y0 < 200 - y1
    tall = room_for("口", seat, lambda _: (0.0, 0.0, 100.0, 140.0))
    assert (tall[3] - tall[1]) / (tall[2] - tall[0]) == pytest.approx(1.25)
    assert inset_box("口", (0, 0, 100, 200)) == pytest.approx((5, 10, 95, 190))
    assert inset_box("女", (0, 0, 100, 200)) == (0, 0, 100, 200)
    assert aired_box(("⿱", "一", "口"), seat, (0, 90, 100, 100), (0, 0, 100, 88)) == (0, 0, 100, 78)
    assert aired_box(("⿱", "一", "女"), seat, (0, 90, 100, 100), (0, 0, 100, 88)) == (0, 0, 100, 88)
    assert room_for("女", seat, square)[3] - room_for("女", seat, square)[1] == pytest.approx(140)
    dense = ("⿱", ("⿲", "糹", "言", "糹"), ("⿲", "長", "馬", "長"))
    assert is_dense(dense) and room_for(dense, seat, square) == seat


@pytest.mark.parametrize("style", ["woodblock", "fangsong", "regular", "pen-writing"])
@pytest.mark.parametrize(("seq", "least"), [("⿵戊口", 0.27), ("⿵戊女", 0.38), ("⿵戊言", 0.45)])
def test_the_part_inside_fills_the_seat_clear_of_the_frame(style: str, seq: str, least: float) -> None:
    frame, *inner = compose_ids._composer(style).compose(seq)
    assert frame.origin == f"host {HALBERD_FRAMES[style].char}"
    top, bottom = max(p.target[3] for p in inner), min(p.target[1] for p in inner)
    assert top - bottom > least * (frame.target[3] - frame.target[1])
    assert C._collision([frame], inner, (0.0, -120.0, 1000.0, 880.0), size=256) < 0.005
