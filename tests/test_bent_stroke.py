"""The pen for one stroke with several bends, against the outlines `js/src/bent-stroke.js` draws."""

import json
from pathlib import Path

import numpy as np
import pytest

from han_compose.bent_stroke import THREE, bent_part, bent_room, bent_seat, bent_stroke

FIXTURE = json.loads((Path(__file__).parents[1] / "js/tests/fixtures/bent-strokes.json").read_text(encoding="utf-8"))
OPS = {"moveTo": "M", "lineTo": "L", "curveTo": "C"}


@pytest.mark.parametrize("text", FIXTURE["family"])
def test_reads_a_chain_as_js_does(text):
    bent, expected = bent_stroke(text), FIXTURE["family"][text]
    assert (None if bent is None else {"kind": bent.kind, "wave": bent.wave, "first": bent.first, "bends": bent.bends}) == expected


@pytest.mark.parametrize("outline", FIXTURE["outlines"], ids=lambda o: f"{o['chain']} {o['style']}")
def test_draws_the_outline_js_draws(outline):
    contours = bent_part(bent_stroke(outline["chain"]), outline["style"], FIXTURE["box"], FIXTURE["width"], outline["fall"]).contours
    assert "".join(OPS[op] for c in contours for op, _, _ in c.ops) == outline["ops"]
    np.testing.assert_allclose(np.concatenate([c.light.ravel() for c in contours]), outline["light"], atol=0.02)
    np.testing.assert_allclose(np.concatenate([c.heavy.ravel() for c in contours]), outline["heavy"], atol=0.02)


def test_seats_a_dot_inside_the_upper_bowl():
    region = (0, 0, 700, 800)
    room, seat = bent_room(bent_stroke(THREE), region), bent_seat(region)
    assert room[0] < seat[0] < seat[2] < (room[0] + room[2]) / 2
    assert (room[1] + room[3]) / 2 < seat[1] < seat[3] < room[3]
