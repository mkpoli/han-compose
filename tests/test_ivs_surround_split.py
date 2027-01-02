from han_compose.compose import Composer, _variant_base, parse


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
    assert composer._respelled(("⿴", "㗊\U000E0100", "口")) == ("⿳", "吅", "口", "吅")
    assert composer._respelled(("⿴", "𨺅\U000E0100", "口")) == ("⿲", "𨸏", "口", ("⿾", "𨸏"))
    assert composer._respelled(("⿴", "\uFA08", "口")) == ("⿲", "彳", "口", "亍")


def test_base_surround_normalizes_split_variants():
    composer = Composer.__new__(Composer)
    composer._requested_enclosure = lambda node: node
    composer._door_form = lambda op, node: None
    composer._split_between = lambda node: node
    composer._written_round = {}
    composer.sequences = {}
    assert composer._base_surround(("⿴", "衣\U000E0101", "𦥑")) == ("⿴", "衣", "𦥑")
    assert composer._base_surround(("⿴", "\uFA08", "圭")) == ("⿴", "行", "圭")
    assert composer._base_surround(("⿴", "衣", "𦥑")) is None
    assert composer._base_surround(("⿴", "囗\U000E0100", "木")) is None
    assert composer._base_surround(parse("⿴[@c0]衣\U000E0101𦥑")) is None
