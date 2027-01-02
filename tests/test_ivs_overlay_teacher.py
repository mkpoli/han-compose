from han_compose.compose import Composer, OVERLAY, _variant_base, slot


def test_variant_base():
    assert _variant_base("屮\U000E0100") == "屮"
    assert _variant_base("山\uFE00") == "山"
    assert _variant_base("屮") is None


def test_overlays_falls_back_to_variant_base():
    composer = Composer.__new__(Composer)
    composer._reference_context = lambda: None
    composer.exclude = set()
    tree = ("⿻", "屮", "山")
    hosts = {(slot(OVERLAY, 0), "屮"): [("出", tree, (), 0)]}
    composer._index = (hosts, {})
    composer._host_node = lambda char, t, path: f"host:{char}"
    result = composer._overlays(0, "屮\U000E0100")
    assert len(result) == 1
    assert result[0][0] == "出"
    assert result[0][2] == ["屮", "山"]
