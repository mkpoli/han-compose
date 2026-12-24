from han_compose.flat_doors import flat_door_agrees, holds_flat_door


def test_parts_drawn_with_a_flat_door():
    assert holds_flat_door("sans", "⿰扌扇")
    assert holds_flat_door("sans", "⿰扌⿸戸羽")
    assert not holds_flat_door("sans", "⿰扌⿸户羽")
    assert not holds_flat_door("sans", "⿰扌扇\U000e0101")


def test_flat_door_comes_only_from_a_glyph_that_draws_it():
    assert not flat_door_agrees("sans", "⿰扌扇", "搧")
    assert flat_door_agrees("sans", "⿰氵戻", "涙")
    assert flat_door_agrees("fangsong", "⿰扌扇", "搧")
