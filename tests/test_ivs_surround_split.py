from han_compose.compose import Composer, _variant_base


def test_variant_base():
    assert _variant_base("衣\U000E0101") == "衣"
    assert _variant_base("王\uFE00") == "王"
    assert _variant_base("衣") is None
    assert _variant_base("⿰亻木") is None


def test_respelled_splits_ivs_surrounds():
    composer = Composer.__new__(Composer)
    composer._requested_enclosure = lambda node: node
    composer._door_form = lambda op, node: None
    composer._split_between = lambda node: node
    composer._written_round = {}
    composer.sequences = {}
    assert composer._respelled(("⿴", "衣\U000E0101", "𦥑")) == ("⿳", "亠", "𦥑", "𧘇")
    assert composer._respelled(("⿴", "行\U000E0100", "口")) == ("⿲", "彳", "口", "亍")
    assert composer._respelled(("⿴", "林\U000E0100", "夕")) == ("⿲", "木", "夕", "木")
