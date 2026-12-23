from types import SimpleNamespace

import numpy as np

from han_compose import compose as C


def composer(glyphs=None):
    glyphs = glyphs or {}
    font = SimpleNamespace(glyph=glyphs.get, has=lambda name: name in glyphs, own=lambda name: name in glyphs)
    c = C.Composer(font, {}, weighted=False)
    c.spelled, c.atomic = set(), set()
    c.layout = None
    c.ink = lambda *args: 1.0
    return c


def drawn_operands(monkeypatch, c, node):
    """The operand list `_node` lays `node` out with, through the shares a stand-in layout gives."""
    seen = []
    monkeypatch.setattr(c, '_instance', lambda *args: None)
    monkeypatch.setattr(c, '_respelled', lambda node: node)
    monkeypatch.setattr(c, '_template', lambda *args, **kwargs: None)
    monkeypatch.setattr(c, '_shares', lambda op, children, *args: seen.append(children) or [])
    c._node(node, (0, 0, 1000, 1000), regroup=False)
    return seen[0]


def square(size=100):
    points = np.array([[0, 0], [size, 0], [size, size], [0, size]], float)
    contour = C.Contour(ops=[], light=points, heavy=points)
    return C.Part([contour])


def test_a_pair_along_its_rows_axis_stands_in_cells_as_narrow_as_a_row_of_three(monkeypatch):
    c = composer()
    pair = ('⿱', '丗', '木')
    stack = ('⿱', ('⿱', '亠', '厶'), pair)
    drawn_operands(monkeypatch, c, stack)
    assert id(pair) in c._beside_rows
    assert c._narrow_row(drawn_operands(monkeypatch, c, pair))
    assert c._narrow_row(['亠', '厶', '木'])


def test_a_pair_across_its_rows_axis_or_alone_keeps_its_cells():
    c = composer()
    assert not c._narrow_row(['丗', '木'])


def test_a_pair_across_its_rows_axis_is_not_beside(monkeypatch):
    c = composer()
    pair = ('⿰', '木', '木')
    drawn_operands(monkeypatch, c, ('⿱', pair, '心'))
    assert id(pair) not in c._beside_rows
    assert not c._narrow_row(drawn_operands(monkeypatch, c, pair))


def test_a_whole_glyph_fills_a_narrow_cell_up_to_row_stretch():
    c = composer()
    part = square()
    group = [C.Placed(part, part.box, C.fitted(part.box, (0, 0, 800, 200)), origin='glyph 丗')]
    assert C.fitted(part.box, (0, 0, 800, 200)) == (240, 0, 560, 200)
    filled = c._fill_cell('丗', group, (0, 0, 800, 200), ['丗', '木'])
    assert filled[0].target == (0, 0, 800, 200)


def test_a_sparse_drawing_in_a_pair_beside_a_row_gives_way_to_the_glyph():
    glyph = square()
    c = composer({'周': glyph})
    children = ['周', '辶']
    c._beside_rows[id(children)] = children
    part = square(10)
    sparse = [C.Placed(part, part.box, (0, 0, 100, 100), origin='learned 甲'),
              C.Placed(part, part.box, (300, 300, 400, 400), origin='learned 乙')]
    filled = c._fill_cell('周', sparse, (0, 0, 400, 400), children)
    assert [p.origin for p in filled] == ['glyph 周']
    assert filled[0].target == (0, 0, 400, 400)
    full = [C.Placed(part, part.box, (0, 0, 400, 380), origin='learned 甲')]
    full.append(C.Placed(part, part.box, (0, 380, 400, 400), origin='learned 乙'))
    assert c._fill_cell('周', full, (0, 0, 400, 400), children) is full


def test_covered_counts_an_overlap_once():
    assert C._covered([(0, 0, 10, 10), (5, 5, 15, 15)]) == 175
    assert C._covered([]) == 0


def test_a_character_only_a_fallback_draws_stays_drawn_from_its_parts(monkeypatch):
    c = composer({'靇': square()})
    children = ['靇', '心']
    c._beside_rows[id(children)] = children
    monkeypatch.setattr(c, '_foreign', lambda char: True)
    part = square(10)
    sparse = [C.Placed(part, part.box, (0, 0, 100, 100), origin='learned 甲'),
              C.Placed(part, part.box, (300, 300, 400, 400), origin='learned 乙')]
    assert c._fill_cell('靇', sparse, (0, 0, 400, 400), children) is sparse


def test_a_respelled_pair_is_marked_only_as_written_anew(monkeypatch):
    c = composer()
    pair = ('⿰', ('⿱', '口', '口'), ('⿱', '口', '口'))
    respelled = ('⿱', ('⿰', '口', '口'), ('⿰', '口', '口'))
    c._beside_rows[id(pair)] = pair
    seen = []
    monkeypatch.setattr(c, '_instance', lambda *args: None)
    monkeypatch.setattr(c, '_respelled', lambda node: respelled if node is pair else node)
    monkeypatch.setattr(c, '_template', lambda *args, **kwargs: None)
    monkeypatch.setattr(c, '_shares', lambda op, children, *args: seen.append(children) or [])
    c._node(pair, (0, 0, 1000, 1000), regroup=False)
    assert not c._narrow_row(seen[0])


def test_a_character_in_a_band_of_a_stack_of_three_flattens_only_to_cell_stretch():
    c = composer()
    part = square()
    band = (0, 0, 800, 200)
    stack, row = ['亠', '囚', '儿'], ['亻', '囚', '儿']
    banded = c._fill_cell('囚', [C.Placed(part, part.box, band, origin='glyph 囚')], band, stack, side_by_side=False)
    limit = min(C.ROW_STRETCH, max(C.STRETCH, C.CELL_STRETCH))
    assert banded[0].target == C.fitted(part.box, band, limit)
    assert banded[0].target[2] - banded[0].target[0] < 800
    columned = c._fill_cell('囚', [C.Placed(part, part.box, band, origin='glyph 囚')], band, row)
    assert columned[0].target == (0, 0, 800, 200)


def test_corner_and_dot_strokes_keep_proportions_while_axis_strokes_fill_cells():
    c = composer()
    part = square()
    tall_cell = (0, 0, 200, 800)
    wide_cell = (0, 0, 800, 200)
    # Bent/corner strokes and dots (including variant-wrapped) do not stretch past STRETCH.
    for stroke in ('𠃊', '𠃎', '」', '丶', ('〾', '丶')):
        label = stroke[1] if isinstance(stroke, tuple) else stroke
        expected = C.fitted(part.box, tall_cell)
        group = [C.Placed(part, part.box, expected, origin=f'glyph {label}')]
        filled = c._fill_cell(stroke, group, tall_cell, [stroke, '丿'])
        assert filled[0].target == expected
    # Vertical strokes fill tall columns; horizontal strokes fill wide bands.
    pie = [C.Placed(part, part.box, C.fitted(part.box, tall_cell), origin='glyph 丿')]
    assert c._fill_cell('丿', pie, tall_cell, ['丶', '丿'])[0].target == tall_cell
    bar = [C.Placed(part, part.box, C.fitted(part.box, wide_cell), origin='glyph 一')]
    assert c._fill_cell('一', bar, wide_cell, ['一', '木'])[0].target == wide_cell
    # A sparse beside fallback for a bent stroke still caps at STRETCH, not ROW_STRETCH.
    c2 = composer({'𠃎': part})
    children = ['丨', '𠃎']
    c2._beside_rows[id(children)] = children
    tiny = square(10)
    sparse = [C.Placed(tiny, tiny.box, (0, 0, 20, 20), origin='chain #(一-丨)'),
              C.Placed(tiny, tiny.box, (180, 780, 200, 800), origin='chain #(一-丨)')]
    filled = c2._fill_cell('𠃎', sparse, tall_cell, children)
    assert [p.origin for p in filled] == ['glyph 𠃎']
    assert filled[0].target == C.fitted(part.box, tall_cell, C.STRETCH)
    # A host-cut vertical stroke fills its tall column in a narrow row too.
    host_pie = [C.Placed(part, part.box, C.fitted(part.box, tall_cell), origin='host リ')]
    assert c._fill_cell('丿', host_pie, tall_cell, ['丶', '丿'])[0].target == tall_cell


def test_a_squeezed_written_pair_expands_instead_of_collapsing_to_an_atomic_wide_glyph():
    wide_crown = C.Part([C.Contour(ops=[], light=np.array([[0, 0], [800, 0], [800, 200], [0, 200]], float),
                                   heavy=np.array([[0, 0], [800, 0], [800, 200], [0, 200]], float))])
    dot = square(100)
    pie = square(100)
    c = composer({'丷': wide_crown, '丶': dot, '丿': pie})
    c.sequences = {'丷': '⿰丶丿'}
    c.by_sequence = {'⿰丶丿': '丷'}
    c.atomic = {'丷'}
    # In a tall narrow column (辨's middle), ('⿰', '丶', '丿') expands rather than squashing wide 丷.
    tall = c._node(('⿰', '丶', '丿'), (0, 0, 180, 900))
    assert [p.origin for p in tall] == ['glyph 丶', 'glyph 丿']
    # In a wide crown box, ('⿰', '丶', '丿') still uses glyph 丷.
    wide = c._node(('⿰', '丶', '丿'), (0, 0, 800, 250))
    assert [p.origin for p in wide] == ['glyph 丷']


def test_a_palindromic_row_keeps_equal_outer_shares(monkeypatch):
    c = composer()
    seen = []
    monkeypatch.setattr(c, '_instance', lambda *args: None)
    monkeypatch.setattr(c, '_respelled', lambda node: node)
    monkeypatch.setattr(c, '_template', lambda *args, **kwargs: None)
    monkeypatch.setattr(c, '_shares', lambda op, children, *args: seen.append((op, children)) or [])
    c._node(('⿲', '辛', ('⿰', '丶', '丿'), '辛'), (0, 0, 1000, 1000))
    assert len(seen) == 1
    assert seen[0][0] == '⿲'


def test_a_known_body_can_share_a_row_with_both_operands_of_the_opposite_pair(monkeypatch):
    c = composer({'甲': square()})
    c.by_sequence = {'⿱口木': '甲'}
    seen = []
    monkeypatch.setattr(c, '_instance', lambda *args: None)
    monkeypatch.setattr(c, '_respelled', lambda node: node)
    monkeypatch.setattr(c, '_template', lambda *args, **kwargs: None)
    monkeypatch.setattr(c, '_shares', lambda op, children, *args: seen.append((op, children)) or [])
    tree = ('⿳', '口', '木', ('⿱', '日', '月'))
    c._node(tree, (0, 0, 1000, 1000))
    assert ('⿳', [('⿱', '口', '木'), '日', '月']) in seen
    seen.clear()
    c.exclude = {'甲'}
    c._node(tree, (0, 0, 1000, 1000))
    assert ('⿳', [('⿱', '口', '木'), '日', '月']) not in seen


def test_native_body_host_is_preferred_only_when_it_fits(monkeypatch):
    c = composer({'甲': square()})
    native = C.Host('甲', [square()], (0, 0, 100, 100), 0)
    foreign = C.Host('乙', [square()], (0, 0, 100, 100), 0)
    monkeypatch.setattr(c, '_ranked', lambda *args: [((True, 0), foreign, 0), ((True, 1), native, 0)])
    assert c._host('⿱', 0, ('⿱', '口', '木'), ['日'], (0, 0, 100, 100))[0] is native
    assert c._host('⿱', 0, ('⿱', '口', '木'), ['日'], (0, 0, 1000, 100))[0] is foreign


def test_dot_cross_axis_size_is_independent_of_the_parent_rows_width():
    c = composer()
    c._faces[None] = ((0, 0, 1000, 1000), frozenset())
    dot = (100, 300, 140, 420)
    cell = (0, 0, 100, 1000)
    for width in (200, 400, 1000):
        assert c._dot_box(dot, (0, 0, width, 1000), cell, 0) == (30, 300, 70, 420)
    # A genuinely narrow cell still shrinks the dot to fit.
    box = c._dot_box(dot, (0, 0, 200, 1000), (0, 0, 20, 1000), 0)
    assert box[2] - box[0] == 20
    assert box[3] - box[1] == 60


def outlined(points):
    points = np.array(points, float)
    return C.Part([C.Contour([('moveTo', 1, False)] + [('lineTo', 1, False)] * (len(points) - 1), points, points.copy())])


def test_corner_start_is_preserved_and_arm_meets_upright_ink():
    corner = outlined([(0, 0), (100, 0), (100, 10), (10, 10), (10, 100), (0, 100)])
    stem = outlined([(70, 0), (80, 0), (80, 100), (70, 100)])
    c = composer({'𠃊': corner, '丨': stem})
    c._faces[None] = ((0, 0, 100, 100), frozenset())
    children = ['𠃊', '丨']
    c._beside_rows[id(children)] = children
    groups = [[C.Placed(corner, corner.box, (0, 34, 20, 66), origin='glyph 𠃊')],
              [C.Placed(stem, stem.box, stem.box, origin='glyph 丨')]]
    c._anchor_corners(children, groups, (0, 0, 100, 100), 0)
    assert groups[0][0].target == (0, 56, 20, 100)
    assert c._join_corner_strokes(children, groups, (0, 0, 100, 100))
    assert groups[0][0].target == (0, 56, 75, 100)
    # The corresponding mirrored corner extends left, without moving its outer edge.
    other = outlined([(90, 0), (20, 0), (20, 10), (80, 10), (80, 100), (90, 100)])
    left_stem = C.Placed(stem, stem.box, (0, 0, 10, 100))
    groups = [[left_stem], [C.Placed(other, other.box, other.box)]]
    assert c._join_corner_strokes(['丨', '𠃎'], groups, (0, 0, 100, 100))
    assert groups[1][0].target == (5, 0, 90, 100)


def test_corner_does_not_join_an_upright_that_stops_above_its_arm():
    corner = outlined([(0, 0), (40, 0), (40, 10), (10, 10), (10, 100), (0, 100)])
    stem = outlined([(70, 30), (80, 30), (80, 100), (70, 100)])
    groups = [[C.Placed(corner, corner.box, corner.box)], [C.Placed(stem, stem.box, stem.box)]]
    assert not composer()._join_corner_strokes(['𠃊', '丨'], groups, (0, 0, 100, 100))
    assert groups[0][0].target == corner.box


def test_a_falling_stroke_uses_only_unoccupied_space_below_a_mark(monkeypatch):
    c = composer()
    children = ['丶', '丿']
    c._beside_rows[id(children)] = children
    falling = outlined([(0, 0), (8, 0), (80, 100), (72, 100)])
    mark = outlined([(0, 0), (10, 0), (10, 30), (0, 30)])
    monkeypatch.setattr(c, '_host', lambda *args, **kwargs: None)
    spaced = []
    monkeypatch.setattr(c, '_space', lambda *args: spaced.append(True))
    for mark_box, expected in [((5, 45, 15, 75), (0, 0, 100, 100)),
                               ((40, 45, 55, 75), (52, 0, 100, 100))]:
        def row(child, box, children, side_by_side=True):
            part = mark if child == '丶' else falling
            return [C.Placed(part, part.box, mark_box if child == '丶' else (52, 0, 100, 100))]
        monkeypatch.setattr(c, '_row', row)
        result = c._shares('⿰', children, (0, 0, 100, 100))
        assert result[1].target == expected
    assert len(spaced) == 1


def test_compound_stroke_rows_use_the_face_without_synthetic_layout_feedback(monkeypatch):
    c = composer()
    c.layout = SimpleNamespace(ops=['⿰'])
    monkeypatch.setattr(c, '_instance', lambda *args: None)
    monkeypatch.setattr(c, '_respelled', lambda node: node)
    shared, learned = [], []
    monkeypatch.setattr(c, '_shares', lambda op, children, region, *args: shared.append(region) or [])
    monkeypatch.setattr(c, '_learned', lambda *args: learned.append(True) or [])
    face = (30, -80, 960, 840)
    c._node(('⿰', ('〾', ('⿰', '𠃊', '丿')), ('⿰', '丨', '𠃎')), face, at_root=True)
    assert shared == [face]
    assert not learned
    for tree in [('⿰', '𠃊', '丨'), ('⿰', ('⿰', '𠃊', '丿'), '木'),
                 ('⿰', ('⿱', '𠃊', '丿'), ('⿰', '丨', '𠃎'))]:
        c._node(tree, face, at_root=True)
    assert len(learned) == 3


def test_ternary_stack_compact_foot_reads_four_tuple_host_index(monkeypatch):
    foot = square(200)
    tall = square(600)
    c = composer({'A': tall, 'B': tall, '八': foot})
    monkeypatch.setattr(C.Composer, 'face', property(lambda self: (0.0, 0.0, 1000.0, 1000.0)))
    c.hosted = True
    # _index[0] maps (place, char) to 4-tuples (char, tree, path, piece_index).
    hosts = [
        (f'H{i}', ('⿱', 'X', '八'), (), 1)
        for i in range(4)
    ]
    c.__dict__['_index'] = ({('B', '八'): hosts}, {})
    monkeypatch.setattr(
        c,
        '_host_node',
        lambda ch, tree, path: C.Host(ch, [tall, foot], (0.0, 0.0, 1000.0, 1000.0), 0.0, whole=True, op='⿱'),
    )
    boxes = []
    monkeypatch.setattr(c, '_host', lambda *args: None)
    monkeypatch.setattr(c, '_row', lambda child, box, *rest: boxes.append((child, box)) or [])
    monkeypatch.setattr(c, '_space', lambda *args: None)
    c._shares('⿳', ['A', 'B', '八'], (0.0, 0.0, 1000.0, 1000.0), at_root=True)
    assert len(boxes) == 3
    foot_box = boxes[2][1]
    assert foot_box[3] - foot_box[1] < 250.0
