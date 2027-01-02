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
from han_compose.halberd_frame import HALBERD_FRAMES, aired_box, inset_box, is_dense, is_flat, opened_across, room_for


def test_both_engines_cut_the_same_frames() -> None:
    text = (ROOT / "js/src/halberd-frame.js").read_text()
    rows = re.findall(r"'?([\w-]+)'?: \{ char: '(.)', digest: '(\w+)', contours: \[(.*?)\], seat: \[(.*?)\], bar: ([\d.]+) \}", text)
    numbers = lambda row, kind: tuple(map(kind, row.split(",")))
    assert {style: (char, digest, numbers(contours, int), numbers(seat, float), float(bar))
            for style, char, digest, contours, seat, bar in rows} == {style: tuple(form) for style, form in HALBERD_FRAMES.items()}


def test_an_opened_frame_keeps_its_order_and_width() -> None:
    at = opened_across(0.63, np.linspace(0, 1, 101))
    assert at[0] == 0 and at[-1] == 1 and (np.diff(at) > 0).all()


def test_a_simple_part_stands_halfway_up_the_opening() -> None:
    seat, opening = (0.0, 0.0, 100.0, 200.0), (-20.0, 230.0)

    def height(part: object, tall: float = 100.0) -> float:
        _, foot, _, head = room_for(part, seat, opening, lambda _: (0.0, 0.0, 100.0, tall))
        assert 230 - head == pytest.approx(foot + 20)
        return head - foot

    assert height("口") == pytest.approx(115) and height("口", 140) == pytest.approx(125)
    assert height("女") == pytest.approx(140) and height("吴", 300) == pytest.approx(205)
    assert is_flat((0, 0, 100, 100), seat) and not is_flat((0, 0, 100, 150), seat)
    dense = ("⿱", ("⿲", "糹", "言", "糹"), ("⿲", "長", "馬", "長"))
    assert is_dense(dense) and room_for(dense, seat, opening, lambda _: None) == seat


def test_a_box_draws_in_from_the_strokes_and_the_part_over_it() -> None:
    seat = (0.0, 0.0, 100.0, 200.0)
    assert inset_box("口", (0, 0, 100, 200)) == pytest.approx((5, 10, 95, 190))
    assert inset_box("女", (0, 0, 100, 200)) == (0, 0, 100, 200)
    assert aired_box(("⿱", "一", "口"), seat, (0, 90, 100, 100), (0, 0, 100, 88)) == (0, 0, 100, 78)
    assert aired_box(("⿱", "一", "女"), seat, (0, 90, 100, 100), (0, 0, 100, 88)) == (0, 0, 100, 88)


@pytest.mark.parametrize("style", HALBERD_FRAMES)
@pytest.mark.parametrize("seq", ["⿵戊吴", "⿵戊口", "⿵戊女", "⿵戍口"])
def test_the_white_over_and_under_the_part_is_about_equal(style: str, seq: str) -> None:
    form = HALBERD_FRAMES[style]
    frame, *inner = compose_ids._composer(style).compose(seq)
    assert frame.origin == f"host {form.char}"
    _, foot, _, head = frame.target
    opening = form.bar * (head - foot)
    over = (foot + opening - max(p.target[3] for p in inner)) / opening
    under = (min(p.target[1] for p in inner) - foot) / opening
    assert 0.05 < over < (0.32 if seq == "⿵戊口" else 0.2)
    assert abs(over - under) < 0.12  # The sweep under the Fangsong frame holds a wide foot up.


@pytest.mark.parametrize("style", ["woodblock", "fangsong", "regular", "pen-writing"])
@pytest.mark.parametrize(("seq", "least"), [("⿵戊口", 0.27), ("⿵戊女", 0.38), ("⿵戊言", 0.45)])
def test_the_part_inside_fills_the_seat_clear_of_the_frame(style: str, seq: str, least: float) -> None:
    frame, *inner = compose_ids._composer(style).compose(seq)
    assert frame.origin == f"host {HALBERD_FRAMES[style].char}"
    top, bottom = max(p.target[3] for p in inner), min(p.target[1] for p in inner)
    assert top - bottom > least * (frame.target[3] - frame.target[1])
    assert C._collision([frame], inner, (0.0, -120.0, 1000.0, 880.0), size=256) < 0.005


def test_two_parts_inside_the_frame_keep_their_place_in_the_last_spacing() -> None:
    comp = compose_ids._composer("serif")
    drawn = {id(p) for p in comp.compose("⿵戊⿱山大")}
    spaced = [p for _, *pair in comp._spaced for group in pair for p in group] + [p for row in comp._columns for group in row for p in group]
    assert spaced and all(id(p) in drawn for p in spaced)
