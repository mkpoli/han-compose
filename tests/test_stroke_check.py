"""A piece that lost a stroke, or took one, is told from one drawn whole, on a stroke's own scale."""
import numpy as np
from han_compose._raster import fill

from han_compose import compose, stroke_check

W = 60  # stroke width, font units


def rect(x0, y0, x1, y1):
    points = np.array([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], dtype=float)
    return compose.Contour([("moveTo", 1, False)] + [("lineTo", 1, False)] * 3, points, points.copy())


def shell(y0=300, y1=900, squeeze=1.0):
    """A 貝-like frame with two inner bars, drawn between y0 and y1 with strokes `W` thick."""
    h = (y1 - y0) * squeeze
    top = y0 + h
    bars = [y0 + h * f for f in (1 / 3, 2 / 3)]
    return [rect(100, y0, 100 + W, top), rect(440, y0, 440 + W, top), rect(100, top - W, 500, top),
            rect(100, y0, 500, y0 + W)] + [rect(100 + W, b, 440, b + W) for b in bars]


def feet(y0=300):
    return [rect(150, y0 - 150, 230, y0 - 20), rect(370, y0 - 150, 450, y0 - 20)]


def drawing(part, key):
    rings = compose._rings(part.contours, [c.light for c in part.contours], steps=2)
    return stroke_check.Drawing(stroke_check.framed(rings, part.box, stroke_check.keyed_aspect(key), fill))


def defects(piece, reference):
    key = stroke_check.aspect_key(compose._aspect_of(piece))
    return stroke_check.defects(drawing(piece, key), drawing(reference, key))


def test_a_whole_piece_agrees():
    whole = compose.Part(shell() + feet())
    assert defects(whole, whole) == (0.0, 0.0)


def test_a_lost_foot_is_missing_though_it_is_little_of_the_ink():
    whole = compose.Part(shell() + feet())
    footless = compose.Part(shell() + feet()[1:])
    ink = lambda part: float(compose._square(part, 96).sum())
    assert 1 - ink(footless) / ink(whole) < compose.TYPICAL_MISSING
    missing, extra = defects(footless, whole)
    assert missing > stroke_check.LIMIT and extra <= stroke_check.LIMIT


def test_a_dot_taken_from_the_neighbour_is_extra():
    whole = compose.Part(shell() + feet())
    dotted = compose.Part(shell() + feet() + [rect(260, 160, 330, 240)])
    missing, extra = defects(dotted, whole)
    assert extra > stroke_check.LIMIT and missing <= stroke_check.LIMIT


def test_a_part_squeezed_into_half_its_height_keeps_its_strokes():
    whole = compose.Part(shell() + feet())
    squeezed = compose.Part(shell(300, 900, 0.5) + [rect(150, 230, 230, 290), rect(370, 230, 450, 290)])
    missing, extra = defects(squeezed, whole)
    assert missing <= stroke_check.LIMIT and extra <= stroke_check.LIMIT


def test_peers_vouch_for_a_form_unlike_the_glyph():
    whole = compose.Part(shell() + feet())
    form = compose.Part(shell())
    others = [compose.Part(shell()) for _ in range(4)]
    rule = (compose.TYPICAL_FEW, compose.TYPICAL_AGREE, compose.TYPICAL_SHARE)
    assert stroke_check.kept(form, whole, others, drawing, compose._aspect_of(form), *rule)
    assert stroke_check.kept(form, whole, others[:1], drawing, compose._aspect_of(form), *rule)
    assert not stroke_check.kept(form, whole, [], drawing, compose._aspect_of(form), *rule)
    assert stroke_check.kept(form, None, [], drawing, compose._aspect_of(form), *rule)
    footless = compose.Part(shell() + feet()[1:])
    assert not stroke_check.kept(footless, whole, [whole, whole], drawing, compose._aspect_of(footless), *rule)
    half = compose.Part(shell()[:3])
    assert not stroke_check.kept(half, whole, [half, half], drawing, compose._aspect_of(half), *rule)


def test_a_lone_cut_may_run_a_stroke_further_than_the_glyph():
    """A glyph is drawn for no place: a lone cut whose bar runs on to the frame still matches it, a
    cut with company is held to the cuts beside it."""
    whole = compose.Part(shell() + feet())
    short = compose.Part(shell()[:5] + [rect(160, 700, 260, 760)] + feet())
    rule = (compose.TYPICAL_FEW, compose.TYPICAL_AGREE, compose.TYPICAL_SHARE)
    assert stroke_check.LIMIT < defects(whole, short)[1] <= stroke_check.GLYPH_LIMIT
    assert stroke_check.kept(whole, short, [], drawing, compose._aspect_of(whole), *rule)
    assert not stroke_check.kept(whole, short, [short] * 4, drawing, compose._aspect_of(whole), *rule)


def test_a_bolder_piece_is_measured_at_the_narrower_stroke():
    """A bolder piece cannot hide a patch the glyph's stroke width shows."""
    whole, short = compose.Part(shell() + feet()), compose.Part(shell()[:5] + [rect(160, 700, 260, 760)] + feet())
    key = stroke_check.aspect_key(compose._aspect_of(whole))
    bold, fine = stroke_check.Drawing(drawing(whole, key).mask, 40), stroke_check.Drawing(drawing(short, key).mask, 4)
    assert stroke_check.pair_width(bold, fine) == 4
    assert stroke_check.defects(bold, fine)[1] > stroke_check.GLYPH_LIMIT
    assert not stroke_check.agrees(bold, fine, stroke_check.GLYPH_LIMIT)


def test_a_piece_knows_its_own_cut_among_its_fellows():
    """The piece's own host, cut the same, is told by the boxes of its outlines."""
    whole = compose.Part(shell() + feet())
    assert compose._stroke_sign(whole) == compose._stroke_sign(compose.Part(shell() + feet()))
    assert compose._stroke_sign(whole) != compose._stroke_sign(compose.Part(shell() + feet()[1:]))


def test_a_piece_has_no_vote_from_another_cut_of_its_own_host(monkeypatch):
    """A host holding the operand twice gives its first piece to the fellows; the second piece of
    that host is weighed without it."""
    from types import SimpleNamespace

    c = compose.Composer(SimpleNamespace(own=lambda _: False), {}, weighted=True)
    whole, bare = shell() + feet(), shell()
    near = shell() + [rect(150, 152, 230, 280), rect(370, 150, 450, 280)]
    cuts = {"甲": whole, "庚": whole, "辛": whole, **{h: bare for h in "乙丙丁戊己"}}
    tree = ("⿱", "貝", "貝")
    c.__dict__["_index"] = ({("B", "貝"): [(h, tree, (), 1) for h in cuts]}, {})
    monkeypatch.setattr(c, "_host_node", lambda h, *_, **__: SimpleNamespace(pieces=[None, compose.Part(cuts[h])]))
    piece = compose.Part(near)
    assert compose._stroke_sign(piece) != compose._stroke_sign(compose.Part(whole))
    assert c._strokes_kept(piece, "B", "貝")
    assert not c._strokes_kept(piece, "B", "貝", "甲")


def cover(head, *, leg=0, extra=(), left=100):
    """A 虍-like surround `head` high in a box 1000 high: a roof, a leg down its left, and a bar and a
    stem that hang from the roof, with `extra` strokes."""
    top = 900
    return compose.Part([rect(left, top - W, 900, top), rect(left, -100 + leg, left + W, top),
                         rect(300, top - head, 850, top - head + W), rect(500, top - head, 500 + W, top), *extra])


RULE = (compose.TYPICAL_FEW, compose.TYPICAL_AGREE, compose.TYPICAL_SHARE)


def refolded(part, key, moves):
    rings = stroke_check.folded(compose._rings(part.contours, [c.light for c in part.contours], steps=2), part.box, moves)
    return stroke_check.Drawing(stroke_check.framed(rings, part.box, stroke_check.keyed_aspect(key), fill))


def surround_kept(piece, others, place="⿸0"):
    return stroke_check.kept(piece, None, others, drawing, compose._aspect_of(piece), *RULE,
                             stroke_check.HOLLOWS.get(place), refolded)


def test_a_surround_with_a_lower_head_agrees_with_its_fellows():
    others = [cover(350) for _ in range(5)]
    assert not surround_kept(cover(500), others, "⿰0")
    assert surround_kept(cover(500), others)
    assert surround_kept(cover(270), others)


def test_a_surround_that_lost_or_took_a_stroke_is_still_left_out():
    others = [cover(350) for _ in range(5)]
    lost = cover(500)
    lost = compose.Part(lost.contours[:2] + lost.contours[3:])
    assert not surround_kept(lost, others)
    # 虖 cut with the bar of 乎: a stroke across the foot of the hollow.
    assert not surround_kept(cover(500, extra=[rect(250, 0, 900, W)]), others)


def test_a_surround_that_lost_its_dot_is_not_taken_for_one_with_a_flat_head():
    roof, leg, dot = rect(100, 740, 900, 800), rect(100, -100, 160, 800), rect(470, 800, 530, 890)
    others = [compose.Part([roof, leg, dot]) for _ in range(5)]
    assert surround_kept(compose.Part([roof, leg, dot]), others)
    assert not surround_kept(compose.Part([roof, leg]), others)


def test_hollow_keeps_valid_opening_over_narrow_larger_strip():
    m = np.zeros((64, 64), bool)
    m[:16, :] = True
    m[16:56, :54] = True
    m[56:, :1] = True
    assert stroke_check.hollow(m, (2, 2)) == (54 / 64, 16 / 64, 1.0, 1.0)


def test_folded_splits_diagonal_edges_at_fold_knots():
    ring_a = np.array([(100.0, 100.0), (200.0, 100.0), (900.0, 900.0), (800.0, 900.0)])
    ring_b = np.array([(100.0, 100.0), (200.0, 100.0), (550.0, 500.0), (900.0, 900.0), (800.0, 900.0), (450.0, 500.0)])
    box = (100.0, 100.0, 900.0, 900.0)
    moves = (([0.0, 0.4, 1.0], [0.0, 0.55, 1.0]), ([0.0, 0.4, 1.0], [0.0, 0.55, 1.0]))
    mask_a = stroke_check.framed(stroke_check.folded([ring_a], box, moves), box, 1.0, fill)
    mask_b = stroke_check.framed(stroke_check.folded([ring_b], box, moves), box, 1.0, fill)
    assert np.array_equal(mask_a, mask_b)


def test_the_hollow_of_a_surround():
    mask = drawing(cover(500), 0).mask
    left, top, right, bottom = stroke_check.hollow(mask, stroke_check.HOLLOWS["⿸0"])
    assert abs(left - W / 800) < 0.03 and abs(top - 0.5) < 0.03 and (right, bottom) == (1.0, 1.0)
    assert stroke_check.hollow(np.ones((64, 64), bool), (2, 2)) is None
    assert stroke_check.hollow(np.zeros((64, 64), bool), (2, 2)) is None
