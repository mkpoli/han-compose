"""A standardized variation sequence in a description is read as its compatibility ideograph."""

from han_compose import compose


def test_a_sequence_names_its_compatibility_ideograph() -> None:
    assert compose.compatibility_ideograph("艹\ufe01") == "\ufa5e"
    assert compose.compatibility_ideograph("勺\ufe00") == "\ufa77"
    assert compose.compatibility_ideograph("勺\ufe01") == "\U0002f828"
    assert compose.compatibility_ideograph("說\ufe02") is None
    assert compose.compatibility_ideograph("勺\U000e0100") is None


def test_a_description_reads_it_as_that_code_point() -> None:
    assert compose.parse("⿰禾勺\ufe01") == ("⿰", "禾", "\U0002f828")
    assert compose.parse("⿱艹\ufe01隂\U000e0100") == ("⿱", "\ufa5e", "隂\U000e0100")
