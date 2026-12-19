"""The name a stored drawing is filed under keeps compatibility ideographs."""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import compose_ids


def test_a_compatibility_ideograph_is_kept() -> None:
    # 䕃 U+4543 U+E0103 (MJ004167): the split grass head 艹 U+FA5E, which NFC makes 艹 U+8279.
    split = "⿱\uFA5E隂\U000E0100"
    assert compose_ids.drawing_key(split) == split
    assert compose_ids.drawing_key("⿱\u8279隂\U000E0100") != split


def test_the_rest_is_composed() -> None:
    assert compose_ids.drawing_key("か\u3099\uFA66") == "が\uFA66"
    assert compose_ids.drawing_key("⿰亻哥") == "⿰亻哥"
