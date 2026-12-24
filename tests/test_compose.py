from __future__ import annotations

import numpy as np
import pytest

from han_compose import compose
from han_compose.compose import Contour, Part, Placed


def square(x0: float, y0: float, x1: float, y1: float, clockwise: bool = False) -> Contour:
    points = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    if clockwise:
        points = points[::-1]
    light = np.array(points, dtype=float)
    ops = [("moveTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False)]
    return Contour(ops, light, light.copy())


def test_a_sequence_parses_into_its_operators_and_operands() -> None:
    assert compose.parse("⿰亻⿱亠女") == ("⿰", "亻", ("⿱", "亠", "女"))
    assert compose.parse("⿲木木木") == ("⿲", "木", "木", "木")
    assert compose.parse("⿰葛\U000e0100木".replace("\U000e0100", "︀")) == ("⿰", "葛︀", "木")
    assert compose.key(compose.parse("⿰亻⿱亠女")) == "⿰亻⿱亠女"
    for broken in ("⿰亻", "⿰亻哥人"):
        with pytest.raises(ValueError):
            compose.parse(broken)


def test_a_sequence_is_read_once_and_reading_leaves_nothing_to_collect() -> None:
    import gc

    assert compose.parse("⿰亻⿱亠女") is compose.parse("⿰亻⿱亠女")
    # A sequence that does not parse is refused each time it is read.
    for _ in range(2):
        with pytest.raises(ValueError):
            compose.parse("⿰亻")
    # The composer reads every sequence it knows: a reading that left a reference cycle behind
    # would have the collector run thousands of times over a drawing.
    gc.collect()
    was = gc.isenabled()
    gc.disable()
    try:
        for index in range(2000):
            compose.parse.__wrapped__(f"⿰亻⿱亠{chr(0x4E00 + index)}")
        assert gc.collect() == 0
    finally:
        if was:
            gc.enable()


def test_a_host_is_cut_where_no_outline_crosses() -> None:
    left, right = square(0, 0, 300, 800), square(400, 0, 900, 800)
    pieces = compose.split(Part([right, left]), 0, 2)
    assert [p.contours for p in pieces] == [[left], [right]]
    # Stacked operands come top first.
    top, bottom = square(0, 500, 900, 800), square(0, 0, 900, 400)
    assert [p.contours for p in compose.split(Part([bottom, top]), 1, 2)] == [[top], [bottom]]
    # A stroke running through both halves leaves no clean cut; one reaching a little under the
    # neighbour goes with the side that holds most of it.
    across = square(0, 350, 900, 450)
    assert compose.split(Part([left, right, across]), 0, 2) is None
    reach = square(0, 0, 500, 60)
    pieces = compose.split(Part([left, right, reach]), 0, 2)
    assert pieces is not None and any(c is reach for c in pieces[0].contours)


def test_a_counter_stays_with_the_outline_around_it() -> None:
    box, counter, other = square(0, 0, 300, 300), square(100, 100, 200, 200, clockwise=True), square(400, 0, 700, 300)
    pieces = compose.split(Part([counter, box, other]), 0, 2)
    assert [sorted(map(id, p.contours)) for p in pieces] == [sorted([id(box), id(counter)]), [id(other)]]


def test_contours_with_the_same_box_are_one_unit() -> None:
    a, b = square(0, 0, 300, 300), square(0, 0, 300, 300, clockwise=True)
    other = square(400, 0, 700, 300)
    pieces = compose.split(Part([a, b, other]), 0, 2)
    assert [len(p.contours) for p in pieces] == [2, 1]


def test_a_stroke_inside_another_strokes_box_is_a_shape_of_its_own() -> None:
    # The strokes inside 図's 冂 wind as 冂 does: they lie in its box without being its counter.
    frame, stroke = square(0, 0, 900, 900), square(300, 300, 600, 600)
    assert sorted(len(u) for u in compose._units([frame, stroke])) == [1, 1]


def test_an_outline_inside_a_counter_is_a_shape_of_its_own() -> None:
    # 回: the inner 口 sits in the outer one's counter and keeps its own counter.
    outer, hole = square(0, 0, 900, 900), square(100, 100, 800, 800, clockwise=True)
    inner, inner_hole = square(300, 300, 600, 600), square(350, 350, 550, 550, clockwise=True)
    units = compose._units([outer, hole, inner, inner_hole])
    assert sorted(sorted(map(id, u)) for u in units) == sorted([sorted([id(outer), id(hole)]), sorted([id(inner), id(inner_hole)])])


def test_a_region_tag_of_any_form_is_read_off_a_sequence() -> None:
    for tagged in ("⿻臼丨(G[B])", "⿰亻可(GHTJKPV)", "⿱艹化(UTC2003)"):
        assert compose.REGIONS.match(tagged).group(1) == tagged.split("(")[0]


def test_an_enclosed_operand_is_the_outline_deepest_inside_the_closed_sides() -> None:
    # ⿸: a 厂-like frame closing the left and the top, and a block inside it.
    frame = [square(0, 0, 100, 900), square(0, 800, 900, 900)]
    inner = square(300, 0, 800, 600)
    ways = compose.enclosures(Part([*frame, inner]), "⿸")
    outer, enclosed = ways[0]
    assert enclosed.contours == [inner]
    assert sorted(map(id, outer.contours)) == sorted(map(id, frame))


def test_an_enclosed_operand_hanging_under_the_enclosing_one_is_offered_whole() -> None:
    # Modeled on 厴 (⿸厭甲): 甲's frame reaches nearer the left edge than a stroke of 猒 lies from
    # the top, so depth from the nearest closed side takes that stroke before the frame.
    cliff = [square(0, 0, 60, 900), square(0, 840, 900, 900)]
    above = square(400, 300, 520, 560)
    frame, bar = square(250, 0, 880, 280), square(300, 100, 830, 150)
    whole = Part([*cliff, above, frame, bar])
    assert not any({id(c) for c in inner.contours} == {id(frame), id(bar)} for _, inner in compose.enclosures(whole, "⿸"))
    ways = compose.side_enclosures(whole, "⿸")
    assert any({id(c) for c in inner.contours} == {id(frame), id(bar)}
               and {id(c) for c in outer.contours} == {id(c) for c in (*cliff, above)} for outer, inner in ways)


def test_a_box_is_carried_into_a_region_in_proportion() -> None:
    assert compose.mapped((25, 25, 75, 50), (0, 0, 100, 100), (100, 100, 300, 500)) == (150, 200, 250, 300)


def test_overlapping_outlines_fill_by_the_nonzero_rule() -> None:
    a, b = square(0, 0, 600, 600), square(400, 400, 1000, 1000)
    rings = compose._rings([a, b], [a.light, b.light])
    mask = compose.fill(rings, 10, (0, 0, 1000, 1000))
    assert mask[5, 5] and mask[4, 4]  # where the squares overlap, still ink
    assert not mask[0, 0] and not mask[9, 9]
    # A counter wound the other way is a hole.
    ring = square(0, 0, 1000, 1000)
    hole = square(300, 300, 700, 700, clockwise=True)
    mask = compose.fill(compose._rings([ring, hole], [ring.light, hole.light]), 10, (0, 0, 1000, 1000))
    assert not mask[5, 5] and mask[1, 1]


def test_a_contour_of_only_off_curve_points_starts_between_its_last_and_first() -> None:
    points = np.array([(0, 0), (100, 0), (100, 100), (0, 100)], dtype=float)
    segments = compose._segments([("qCurveTo", 4, True)], points)
    assert segments[0][0] == "M" and tuple(segments[0][1][0]) == (0, 50)
    assert segments[-1][1][1].tolist() == [0, 50]


def test_a_part_is_thickened_along_an_axis_by_its_weight() -> None:
    heavy = np.array([(-10, 0), (110, 0), (110, 100), (-10, 100)], dtype=float)
    part = Part([Contour(square(0, 0, 100, 100).ops, square(0, 0, 100, 100).light, heavy)])
    (points,) = Placed(part, part.box, part.box, (0.5, 0.0)).contours()
    assert points[:, 0].min() == -5 and points[:, 0].max() == 105
    assert points[:, 1].min() == 0 and points[:, 1].max() == 100


def test_stroke_width_is_the_usual_short_run() -> None:
    mask = np.zeros((100, 100), bool)
    mask[10:90, 20:28] = True  # a stem 8 px wide
    mask[40:46, 10:90] = True  # a bar 6 px thick
    across_x, across_y = compose.stems(mask, 1.0)
    assert across_x == pytest.approx(8, abs=0.5) and across_y == pytest.approx(6, abs=0.5)


def test_stroke_width_falls_as_a_character_fills_up() -> None:
    from types import SimpleNamespace

    font = SimpleNamespace(style=compose.STYLES["sans"])
    width = lambda density, axis: compose.Font.width(font, density, axis)
    for axis in (0, 1):
        assert width(5000, axis) > width(20000, axis)
    # Horizontal strokes thin faster than vertical ones.
    assert width(20000, 1) < width(20000, 0)


def test_a_part_keeps_its_proportions_within_the_stretch_allowed() -> None:
    assert compose.fitted((0, 0, 100, 100), (0, 0, 400, 100)) == (120.0, 0, 280.0, 100)
    assert compose.fitted((0, 0, 100, 100), (0, 0, 150, 100)) == (0, 0, 150, 100)


@pytest.fixture(scope="module")
def composer() -> compose.Composer:
    from han_compose.vocab import cache_root

    name = compose.STYLES["sans"].font.file
    path = cache_root() / "fonts" / name
    if not path.exists():
        pytest.skip(f"{name} is not cached; `scripts/compose_ids.py draw` fetches it.")
    return compose.Composer(compose.Font(path), compose.japanese_sequences())


def test_an_encoded_character_is_redrawn_close_to_its_glyph_without_itself(composer: compose.Composer) -> None:
    glyph = composer.font.glyph("何")
    composer.exclude = {"何"}
    try:
        drawn = compose.raster(composer.compose("⿰亻可"), 96)
    finally:
        composer.exclude = set()
    real = compose.raster([Placed(glyph, glyph.box, glyph.box)], 96)
    assert (drawn & real).sum() / (drawn | real).sum() > 0.5


def test_a_variation_sequence_draws_the_glyph_the_font_maps_it_to(composer: compose.Composer) -> None:
    font = composer.font
    assert font.has("葛\U000e0100") and font.glyph("葛\U000e0100").box != font.glyph("葛").box
    assert not font.has("葛\U000e01ef")
    assert len(composer.compose("⿰葛\U000e0100木")) == 2


def test_characters_whose_sequences_name_each_other_end_in_lookup_error(composer: compose.Composer) -> None:
    looped = compose.Composer(composer.font, {"\U000f0000": "⿰\U000f0001木", "\U000f0001": "⿱\U000f0000口"})
    with pytest.raises(LookupError):
        looped.compose("⿰\U000f0000口")
    with pytest.raises(LookupError):
        compose.Composer(composer.font, {"\U000f0000": "⿰木"}).compose("⿱\U000f0000口")


def test_an_operand_is_found_in_its_positional_form(composer: compose.Composer) -> None:
    assert composer.alternatives("王", "L")[:2] == ["王", "𤣩"]
    assert "氵" in composer.alternatives("水", "L") and "氵" not in composer.alternatives("水", "R")
    assert "甡" in composer.alternatives(compose.parse("⿰生生"), "T")
    # 氺 is 水 at the bottom: on the left it stays itself.
    assert "氵" not in composer.alternatives("氺", "L")


def test_a_cut_that_keeps_a_scrap_of_the_component_is_known(composer: compose.Composer) -> None:
    own = composer.font.glyph("戈")
    smallest = min(own.contours, key=lambda c: len(c.light))
    assert len(own.contours) > 1
    assert composer._fragment("戈", compose.Part([smallest]))
    assert not composer._fragment("戈", own)


def test_strokes_come_out_at_the_width_of_a_real_glyph(composer: compose.Composer) -> None:
    ratios = []
    for char in "何謌林話縫":
        glyph = composer.font.glyph(char)
        composer.exclude = {char}
        try:
            drawn = compose.raster(composer.compose(composer.sequences[char]), 400)
        finally:
            composer.exclude = set()
        made = compose.stems(drawn, compose.EM / 400)
        true = compose.stems(compose.raster([Placed(glyph, glyph.box, glyph.box)], 400), compose.EM / 400)
        ratios.append((made[0] / true[0], made[1] / true[1]))
    assert np.median(np.array(ratios), axis=0) == pytest.approx([1.0, 1.0], abs=0.08)


def test_every_part_comes_from_a_drawn_character(composer: compose.Composer) -> None:
    placed = composer.compose("⿰亻哥")
    assert all(p.origin.split()[0] in ("transplant", "teacher", "host", "instance", "glyph") for p in placed)
    assert any(p.origin.split()[0] in ("transplant", "teacher") for p in placed)


def test_a_character_unicode_lacks_is_drawn_from_its_parts(composer: compose.Composer) -> None:
    placed = composer.compose("⿰亻哥")
    assert len(placed) == 2
    left, right = (p.target for p in placed)
    assert left[0] + left[2] < right[0] + right[2]  # 亻 stands left of 哥
    assert right[2] - right[0] > 1.5 * (left[2] - left[0])
    assert compose.svg_path(placed).startswith("M")
    # A sequence that describes an encoded character draws that character whole (⿻𰀉人 is 束); one
    # that does not, with operands drawn across each other, is not laid out.
    assert [p.part for p in composer.compose("⿻𰀉人")] == [composer.font.glyph("束")]
    assert "⿻乙口" not in composer.by_sequence
    # Overlaid operands no character draws together are stacked, the first on top.
    # 乙 may come from a character drawing it flat in a stack (㐊 is ⿱士乙).
    top, bottom = composer.compose("⿻乙口")
    source = top.origin.split()[1]
    assert source == "乙" or "乙" in composer.sequences[source]
    assert (top.target[1] + top.target[3]) / 2 > (bottom.target[1] + bottom.target[3]) / 2


def test_an_enclosure_is_cut_from_a_character_drawing_its_inner_part_interlocked(composer: compose.Composer) -> None:
    # 図 draws ⺀ in the arms of 㐅; a stacked sketch of ⿱⺀㐅 looks unlike it, but 囗 is unmistakable.
    tree = compose.parse("⿴囗⿱⺀㐅")
    host = composer._host_node("図", tree, ())
    assert host is not None
    assert len(host.pieces[1].contours) == composer._outlines(tree[2])


def test_a_part_drawn_flat_on_top_keeps_its_own_strokes(composer: compose.Composer) -> None:
    # 嵩 draws 山 4.8 times as flat as 山 alone; 高's 亠 lies right under it and stays with 高.
    host = composer._host_node("嵩", compose.parse("⿱山高"), ())
    assert host is not None
    assert [len(piece.contours) for piece in host.pieces] == [2, 8]


def test_an_enclosed_part_under_the_enclosing_one_keeps_its_frame(composer: compose.Composer) -> None:
    # 厴 hangs 甲 under 猒; its 冂 goes with it.
    host = composer._host_node("厴", compose.parse("⿸厭甲"), ())
    assert host is not None
    assert len(host.pieces[1].contours) == 4
    assert composer.likeness(host.pieces[1], "甲") > 0.7


def test_a_character_written_differently_by_region_has_each_form_japans_first() -> None:
    forms = compose.regional_sequences()
    assert forms["侮"][0] == ("⿰亻毎", "J")
    assert ("⿰亻每", "GHTKP") in forms["侮"]
    # Another analysis of the same shape is not a form of its own.
    assert "主" not in forms


def test_a_drawn_spelling_keeps_naming_its_character_under_the_source_spelling(composer: compose.Composer) -> None:
    assert composer.by_sequence["⿰⿱⿱士冖王殳"] == "㲄"
    assert composer.by_sequence["⿸尾水"] == "㞙"


def test_the_sequence_table_is_read_once_for_japans_sequences_and_characters(monkeypatch: pytest.MonkeyPatch) -> None:
    read = []

    def rows(name: str) -> list[list[str]]:
        read.append(name)
        if name == "han-ids.tsv":
            return [["U+4FAE", "侮", "⿰亻每(GHTKP) ⿰亻毎(J)"], ["U+4E3B", "主", "⿱丶王(GHTJKP) ⿱亠土(X)"],
                    ["U+3400", "㐀", "⿱⿰丨丨一"], ["U+4E00", "一", "一(GHTJKP)"], ["U+20000", "𠀀", "⿱{1}一(G)"]]
        if name == "han-ids-drawn.tsv":
            return [["㐀", "⿱卄一", "", ""], ["主", "主", "", ""], ["丼", "⿴井丶", "", ""]]
        return []

    monkeypatch.setattr(compose, "read_rows", rows)
    compose._japanese.cache_clear()
    try:
        sequences = compose.japanese_sequences()
        assert list(sequences.items()) == [("侮", "⿰亻毎"), ("㐀", "⿱卄一"), ("丼", "⿴井丶")]
        assert compose.japanese_characters() == {"侮", "主", "一"}
        # Each caller has a table of its own to change.
        sequences.clear()
        compose.japanese_characters().clear()
        assert len(compose.japanese_sequences()) == 3 and len(compose.japanese_characters()) == 3
        assert read.count("han-ids.tsv") == 1
    finally:
        compose._japanese.cache_clear()


def test_a_variation_sequence_with_a_glyph_of_its_own_is_listed(composer: compose.Composer) -> None:
    selected = composer.font.selected("侮")
    assert "侮\U000E0101" in selected
    assert composer.font.glyph("侮\U000E0101") is not None
    assert all(composer.font._name(s) != composer.font._name("侮") for s in selected)


def test_crossings_count_the_strokes_a_line_meets() -> None:
    left, right = square(0, 0, 100, 800), square(300, 0, 400, 800)
    bars = Part([left, right])
    # Along a row both bars stand in the way; down a column only one does.
    assert compose._crossings(bars, 0) == 2
    assert compose._crossings(bars, 1) == 1


def test_a_sequence_no_glyph_stands_for_is_unknown(composer: compose.Composer) -> None:
    assert composer._unknown(compose.parse("⿰\U000f0000木"))
    assert not composer._unknown("木")
    assert not composer._unknown(compose.parse("⿰木木"))


def test_the_export_carries_both_share_fits(composer: compose.Composer) -> None:
    from han_compose import web_export

    constants = web_export.constants(composer)
    assert len(constants["SHARES"]["⿰,2"]) == 4
    assert len(constants["SHARES_OLD"]["⿳,3"]) == 2


def _rings_by_segment(contour: compose.Contour, steps: int) -> np.ndarray:
    """What `_rings` must give: each of `_segments`' segments sampled in turn."""
    ring, last = [], None
    for kind, seg in compose._segments(contour.ops, contour.light):
        if kind in "ML":
            last = seg[0]
            ring.append(last)
        else:
            off, on = seg
            t = compose._steps(steps)
            ring.extend((1 - t) ** 2 * last + 2 * (1 - t) * t * off + t ** 2 * on)
            last = on
    return np.array(ring)


def test_a_ring_holds_exactly_the_samples_of_its_segments() -> None:
    points = np.array([[0.1, 0.2], [100.3, 7.7], [33.3, 90.1], [-5.5, 41.9], [12.7, 3.1], [80.9, 60.3]])
    shapes = {
        "lines": ([("moveTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False)], points[:3]),
        "a curve with implied points": ([("moveTo", 1, False), ("qCurveTo", 4, False), ("lineTo", 1, False)], points),
        "only implied points": ([("qCurveTo", 5, True)], points[:5]),
    }
    for steps in (2, 6, 8):
        for ops, pts in shapes.values():
            contour = compose.Contour(ops, pts, pts)
            ring = compose._rings([contour], [pts], steps=steps)[0]
            assert ring.tobytes() == _rings_by_segment(contour, steps).tobytes()


def test_a_ring_refuses_outlines_it_cannot_read() -> None:
    points = np.zeros((3, 2))
    with pytest.raises(ValueError, match="arcTo outlines are not read"):
        compose._rings([compose.Contour([("arcTo", 3, False)], points, points)], [points])


def test_a_description_under_a_cover_is_no_instance(composer: compose.Composer) -> None:
    saved = composer.exclude
    composer.exclude = {"宵"}
    try:
        origins = [p.origin for p in composer.compose("⿱宀肖")]
    finally:
        composer.exclude = saved
    assert not any(origin.startswith("instance") for origin in origins)


def test_a_child_under_a_cover_is_drawn_from_its_own_glyph(composer: compose.Composer) -> None:
    from han_compose import compose_layout
    from han_compose.vocab import cache_root

    path = cache_root() / "compose" / "compose-layout-v4.npz"
    if not path.exists():
        pytest.skip("The layout model is not cached; `learn` builds it.")
    saved = composer.exclude, composer.layout
    composer.exclude, composer.layout = {"宵"}, compose_layout.LayoutModel.load(path)
    try:
        origins = [p.origin for p in composer.compose("⿱宀肖")]
    finally:
        composer.exclude, composer.layout = saved
    assert origins[-1] == "glyph 肖"


def test_a_row_of_the_same_part_is_no_instance(composer: compose.Composer) -> None:
    saved = composer.exclude
    composer.exclude = {"双"}
    try:
        origins = [p.origin for p in composer.compose("⿰又又")]
    finally:
        composer.exclude = saved
    assert not any(origin.startswith("instance") for origin in origins)


def test_an_entity_is_one_component_kept_as_written() -> None:
    assert compose.parse("⿰&HC-u91d1-full;皮") == ("⿰", "&HC-u91d1-full;", "皮")
    assert compose.full_form("&HC-u91d1-full;") == "金"
    assert compose.full_form("&CDP-8BD0;") is None and compose.full_form("金") is None
    # An ampersand that opens no entity is a component of its own.
    assert compose.parse("⿰&皮") == ("⿰", "&", "皮")


def test_a_component_written_in_full_is_its_own_glyph_where_the_plain_one_takes_its_positional_form(composer: compose.Composer) -> None:
    plain = composer.compose("⿰金皮")
    full = composer.compose("⿰&HC-u91d1-full;皮")
    assert not plain[0].origin.startswith("glyph")
    assert full[0].origin == "glyph &HC-u91d1-full;"
    assert full[0].part.contours == composer.font.glyph("金").contours


def test_a_spelled_out_operand_holds_its_characters_ink(composer: compose.Composer) -> None:
    # 媽 holds less outline than 女 and 馬 standing alone: the description is measured as the character.
    assert composer.ink(compose.parse("⿰女馬")) == composer.ink("媽")
    assert composer.ink(compose.parse("⿰女馬")) < composer.ink("女") + composer.ink("馬")
    # 亗 fuses contours that 山 and 二 keep apart, so _outlines must count the contracted glyph.
    assert composer._outlines(compose.parse("⿱山二")) == composer._outlines("亗")
    assert composer._outlines(compose.parse("⿱山二")) != composer._outlines("山") + composer._outlines("二")


def test_the_export_lists_the_room_of_each_enclosing_part(composer: compose.Composer) -> None:
    from han_compose import web_export

    listed = web_export.rooms(composer)
    assert listed and all(len(key.split("\t")) == 2 and len(share) == 4 for key, share in listed.items())
    op, outer = next(iter(listed)).split("\t")
    assert listed[f"{op}\t{outer}"] == [round(v, 4) for v in composer._enclosed_share(op, outer)]


def test_an_enclosed_sequence_is_cut_by_one_side_only_beside_a_whole_enclosing_part(monkeypatch) -> None:
    from types import SimpleNamespace

    c = compose.Composer(SimpleNamespace(glyph=lambda _: None), {})
    c.__dict__["by_sequence"] = {"⿱覀女": "要", "⿵丨亅": "門"}
    monkeypatch.setattr(c, "_own_outlines", {"要": 2, "門": 1, "甲": 2}.get)
    one, two = Part([square(0, 0, 9, 9)]), Part([square(0, 0, 9, 9), square(0, 20, 9, 29)])
    assert c._drawn_whole(two, ("⿱", "覀", "女")) and c._drawn_whole(two, "甲")
    assert c._drawn_whole(one, ("⿵", "丨", "亅")) and not c._drawn_whole(two, ("⿵", "丨", "亅"))
    # A sequence no character is described by has no count to go by.
    assert not c._drawn_whole(one, ("⿰", "丨", "𫜹"))
