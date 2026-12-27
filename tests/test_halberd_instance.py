import numpy as np

from han_compose import compose as C


def _square(x0=0, y0=0, x1=100, y1=100):
    pts = np.array([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], dtype=float)
    ops = [("moveTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False)]
    return C.Part([C.Contour(ops, pts, pts.copy())])


class _FakeHost:
    def __init__(self, piece):
        self.pieces = [None, piece]


def _make_composer(hosts_by_slot):
    comp = object.__new__(C.Composer)
    comp.font = None
    comp.hosted = True
    comp.exclude = set()
    comp.by_sequence = {}
    comp._places = {"⿱口䒑": [("⿹1", "⿱口䒑")]}
    comp._index = (hosts_by_slot, {})
    comp._outlines = lambda node: 1
    comp.stroked = lambda node: False
    comp._host_node = lambda ch, tree, path: _FakeHost(_square())
    comp._stretch = lambda a, b: 1.0
    comp.ink = lambda ch: 1.0
    return comp


def test_instance_skips_halberd_enclosed_hosts_and_keeps_other_ur_enclosures():
    halberd_tree = ("⿰", "釒", ("⿹", "𢦏", ("⿱", "口", "䒑")))
    wrap_tree = ("⿹", "勹", ("⿱", "口", "䒑"))

    only_halberd = _make_composer({("⿹1", "⿱口䒑"): [("鐡", halberd_tree, (1,), 1)]})
    assert only_halberd._instance(("⿱", "口", "䒑"), (0, 0, 100, 100)) is None

    with_wrap = _make_composer({
        ("⿹1", "⿱口䒑"): [
            ("鐡", halberd_tree, (1,), 1),
            ("句", wrap_tree, (), 1),
        ],
    })
    placed = with_wrap._instance(("⿱", "口", "䒑"), (0, 0, 100, 100))
    assert placed is not None
    assert placed.origin == "instance 句"
