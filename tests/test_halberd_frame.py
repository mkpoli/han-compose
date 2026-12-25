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
from han_compose.halberd_frame import HALBERD_FRAMES, opened_across


def test_both_engines_cut_the_same_frames() -> None:
    text = (ROOT / "js/src/halberd-frame.js").read_text()
    rows = re.findall(r"'?([\w-]+)'?: \{ char: '(.)', digest: '(\w+)', contours: \[(.*?)\], seat: \[(.*?)\] \}", text)
    numbers = lambda row, kind: tuple(map(kind, row.split(",")))
    assert {style: (char, digest, numbers(contours, int), numbers(seat, float))
            for style, char, digest, contours, seat in rows} == {style: tuple(form) for style, form in HALBERD_FRAMES.items()}


def test_an_opened_frame_keeps_its_order_and_width() -> None:
    at = opened_across(0.63, np.linspace(0, 1, 101))
    assert at[0] == 0 and at[-1] == 1 and (np.diff(at) > 0).all()


@pytest.mark.parametrize("style", ["woodblock", "fangsong", "regular", "pen-writing"])
@pytest.mark.parametrize("seq", ["⿵戊口", "⿵戊女", "⿵戊言"])
def test_the_part_inside_fills_the_seat_clear_of_the_frame(style: str, seq: str) -> None:
    frame, *inner = compose_ids._composer(style).compose(seq)
    assert frame.origin == f"host {HALBERD_FRAMES[style].char}"
    top, bottom = max(p.target[3] for p in inner), min(p.target[1] for p in inner)
    assert top - bottom > 0.45 * (frame.target[3] - frame.target[1])
    assert C._collision([frame], inner, (0.0, -120.0, 1000.0, 880.0), size=256) < 0.005
