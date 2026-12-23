from han_compose.compose import parse


def test_encoded_custom_35_normalizes_to_u322c4():
    for token in ("{35}", "&X-00035;", "\U000f0023", "\uf2c3"):
        assert parse(f"⿰冫{token}") == ("⿰", "冫", "𲋄")
