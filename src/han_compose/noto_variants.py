"""Native Noto Sans / Noto Serif IDS decompositions for IVS selector leaves that otherwise fall back
to foreign Jigmo Mincho outlines, keeping native Noto strokes, terminals, and variable-font weights.
Leaves already handled natively on main (冒 E0103, 幵 E0102/E0103, 肖 E0101, 半 E0101) are omitted."""

from __future__ import annotations

NOTO_VARIANT_SEQUENCES: dict[str, str] = {
    "啇\U000e0102": "啇",
    "舀\U000e0104": "⿱爫臼",
    "兼\U000e0105": "⿱丷秉",
    "鬲\U000e0102": "鬲",
    "𦈢\U000e0103": "𦈢",
    "邦\U000e0104": "邦",
    "卽\U000e0102": "⿰皀卩",
    "俞\U000e0102": "⿳亼一⿰月刂",
    "臿\U000e0102": "臿",
    "章\U000e0102": "章",
    "𠦅\U000e0101": "⿰千干",
    "蒦\U000e0103": "蒦",
    "監\U000e0102": "監",
    "离\U000e0102": "离",
    "蔑\U000e0104": "⿳艹罒戍",
    "呈\U000e0104": "呈",
    "留\U000e0102": "留",
    "埶\U000e0102": "埶",
    "鄕\U000e0102": "鄕",
    "歲\U000e0101": "歲",
    "卻\U000e0102": "⿰谷卩",
    "將\U000e0104": "⿰爿⿱夕寸",
    "隨\U000e0102": "隨",
    "洴\U000e0102": "洴",
    "凶\U000e0102": "凶",
}


def noto_variant_sequence(key: str, style: str | None) -> str | None:
    """Native Noto IDS sequence for a selector leaf in Sans or Serif, or None."""
    if style not in ("sans", "serif"):
        return None
    return NOTO_VARIANT_SEQUENCES.get(key)
