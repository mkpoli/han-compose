from types import SimpleNamespace

from han_compose import compose

REGION = (100.0, 0.0, 900.0, 1000.0)


def arms(text, excluded=(), missing=None):
    composer = compose.Composer.__new__(compose.Composer)
    composer.exclude = set(excluded)
    composer.font = SimpleNamespace(glyph=lambda ch: None if ch == missing else ch)
    composer._node = lambda ch, box: [(ch, box)]
    return composer._crossed_arms(list(compose.parse(text)[1:]), REGION)


def test_each_arm_has_a_bracket_of_its_own():
    parts = arms("⿻屮⿱⿻⿰コ匚一冂")
    at = dict(parts)
    assert "".join(ch for ch, _ in parts) == "凵丨コ匚一冂"
    assert (at["丨"][1], at["丨"][3], at["一"][0], at["一"][2]) == (0, 1000, 100, 900)
    # Up, down, left and right of the middle, none reaching into its neighbour's corner.
    assert at["凵"][1] > at["コ"][3]
    assert at["冂"][3] < at["匚"][1]
    assert at["コ"][2] < at["凵"][0]
    assert at["匚"][0] > at["冂"][2]


def test_other_crossings_and_a_missing_part_are_left_to_the_general_overlay():
    assert arms("⿻屮冂") is None
    assert arms("⿻屮⿱⿰コ匚冂") is None
    assert arms("⿻屮⿱⿻⿰コ匚一冂", {"屮"}) is None
    for ch in "丨一凵冂コ匚":
        assert arms("⿻屮⿱⿻⿰コ匚一冂", missing=ch) is None
