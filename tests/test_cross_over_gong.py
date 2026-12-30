"""The two editable outlines of 𠫤 keep the bend of 厷 intact."""

from types import SimpleNamespace

from han_compose import compose as C


def test_stacked_cross_over_whole_gong():
    parts = {ch: SimpleNamespace(box=(0, 0, 700, 800)) for ch in "乂㐅厷"}
    c = object.__new__(C.Composer)
    c.font = SimpleNamespace(glyph=parts.get)
    c._split_frame = lambda *_: None
    c._learned_boxes = lambda *_: [(200, 380, 710, 800), (190, 0, 720, 460)]
    c.ink = lambda _: 1.0
    c.exclude = {"𠫤"}
    cut = SimpleNamespace(box=(0, 0, 660, 300))
    for name in (None, "爻", "希", "㣻"):
        host = (SimpleNamespace(char=name, pieces=[cut]), 0) if name else None
        c._host = lambda *args, **kwargs: host
        stack = c._learned("⿱", ["乂", "厷"], (190, 0, 720, 800))
        assert isinstance(stack, C._FittedStack)
        top, base = stack
        assert top.part is (cut if name == "㣻" else parts["乂"])
        assert base.part is parts["厷"]
        assert top.target == (211.2, 480, 698.8, 800)
        assert base.target == (190, 0, 720, 496)
