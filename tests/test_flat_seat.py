"""A part in the low opening under a corner is cut from the foot of a stack."""

from types import SimpleNamespace

import numpy as np
import pytest

from han_compose import compose as C

LOW = (200, 0, 900, 350)


def part(*boxes):
    contours = []
    for x0, y0, x1, y1 in boxes:
        points = np.array([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], dtype=float)
        contours.append(C.Contour(ops=[("moveTo", 1, False)] + [("lineTo", 1, False)] * 3, light=points, heavy=points))
    return C.Part(contours)


TREE = part((0, 220, 800, 270), (370, 0, 430, 400))
SUN = part((0, 0, 60, 400), (740, 0, 800, 400), (0, 340, 800, 400), (0, 0, 800, 60))


def flat(piece, room, child="木"):
    asked = []

    def host(*args):
        asked.append(args)
        return None if piece is None else (SimpleNamespace(char="集", pieces=[None, piece]), 1)

    composer = SimpleNamespace(
        _host=host, _stretch=C.Composer._stretch, ink=lambda _: 80,
        _place=lambda part, target, native, origin: SimpleNamespace(target=target, origin=origin))
    return C.Composer._flat_cut(composer, child, "鹿", room), asked


def test_a_low_opening_takes_the_foot_of_a_stack():
    drawn, asked = flat(TREE, LOW)
    assert asked[0][:4] == ("⿱", 1, "木", ["鹿"])
    assert [p.origin for p in drawn] == ["learned 集"]
    assert drawn[0].target[2] - drawn[0].target[0] > 600


@pytest.mark.parametrize("piece, room, child", [
    (TREE, (200, 0, 900, 700), "木"), (TREE, LOW, ("⿰", "木", "木")), (SUN, LOW, "日"), (None, LOW, "木")])
def test_other_parts_are_drawn_as_before(piece, room, child):
    assert flat(piece, room, child)[0] is None


@pytest.mark.parametrize("frame, spelled, whole", [
    ("鹿", "⿸广⿱⿱〢コ比", True), ("戶", "⿸𠂆コ", True), ("尾", "⿸尸毛", False)])
def test_a_frame_with_pieces_that_are_no_characters_stays_whole(frame, spelled, whole):
    composer = SimpleNamespace(sequences={frame: spelled}, exclude=set(), _written_round={}, _split_between=lambda node, outer: node,
                               _requested_enclosure=lambda node: node, _door_form=lambda *_: None)
    node = ("⿸", frame, "口")
    out = C.Composer._respelled(composer, node)
    assert (out == node) is whole
    assert whole or out == ("⿸", "尸", ("⿱", "毛", "口"))
