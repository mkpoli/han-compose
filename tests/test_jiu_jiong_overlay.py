from types import SimpleNamespace

import numpy as np

from han_compose import compose


def rect(x0: float, y0: float, x1: float, y1: float) -> compose.Contour:
    points = np.array([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], dtype=float)
    return compose.Contour([("moveTo", 1, False)] + [("lineTo", 1, False)] * 3, points, points.copy())


def stub_composer():
    c = object.__new__(compose.Composer)
    # Minimal 冂 (left wall, right wall, top bar) and 久 (square-ish bounding box).
    jiong = compose.Part([rect(100, 0, 180, 800), rect(820, 0, 900, 800), rect(100, 720, 900, 800)])
    jiu = compose.Part([rect(100, 0, 900, 900)])
    glyphs = {"冂": jiong, "久": jiu}
    c.font = SimpleNamespace(glyph=glyphs.get)
    c.stem0 = np.array([[50.0, 50.0], [50.0, 50.0]])
    c._room = lambda op, outer, region: (region[0] + 0.18 * (region[2] - region[0]),
                                         region[1] + 0.05 * (region[3] - region[1]),
                                         region[2] - 0.18 * (region[2] - region[0]),
                                         region[3] - 0.14 * (region[3] - region[1]))

    def fake_node(node, region):
        part = glyphs[node]
        # Mimic aspect-ratio clamping for 久 in a narrow region (centered vertically).
        if node == "久" and (region[3] - region[1]) > 1.8 * (region[2] - region[0]):
            h = 1.6 * (region[2] - region[0])
            cy = (region[1] + region[3]) / 2
            target = (region[0], cy - h / 2, region[2], cy + h / 2)
        else:
            target = region
        return [compose.Placed(part, part.box, target, origin=f"glyph {node}")]

    c._node = fake_node
    return c


def test_jiu_jiong_pierce_both_orders_and_narrow_slot():
    c = stub_composer()
    for children, jiu_i, jiong_i in [(["久", "冂"], 0, 1), (["冂", "久"], 1, 0)]:
        # Wide (standalone) and narrow (left half of ⿰) regions.
        for region in [(0.0, 0.0, 1000.0, 1000.0), (50.0, 0.0, 450.0, 900.0)]:
            placed = c._jiu_jiong_pierce(children, region)
            assert placed is not None and len(placed) == 2
            jiu_box = placed[jiu_i].target
            jiong_box = placed[jiong_i].target
            # 久 protrudes above 冂's top bar and stays horizontally and bottom-wise inside 冂.
            assert jiu_box[3] > jiong_box[3] + 0.08 * (jiong_box[3] - jiong_box[1])
            assert jiu_box[0] > jiong_box[0]
            assert jiu_box[2] < jiong_box[2]
            assert jiu_box[1] > jiong_box[1]


def test_jiu_jiong_pierce_ignores_other_pairs():
    c = stub_composer()
    assert c._jiu_jiong_pierce(["久", "口"], (0.0, 0.0, 1000.0, 1000.0)) is None
    assert c._jiu_jiong_pierce(["人", "冂"], (0.0, 0.0, 1000.0, 1000.0)) is None
