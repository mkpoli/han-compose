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
