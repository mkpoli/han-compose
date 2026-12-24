"""戸, the door with a flat top, in the faces that draw it in some characters and 戶 or 户 in the rest.

`js/src/flat-doors.json`, which the JavaScript composer reads too, lists the characters whose own
glyph draws 戸 in each such face, as `js/src/flat-doors.js` describes."""

from __future__ import annotations

import json
import re
from functools import lru_cache
from pathlib import Path

FLAT = Path(__file__).resolve().parents[2] / "js" / "src" / "flat-doors.json"
#: A character as it stands: one with a variation selector is drawn as its sequence.
PLAIN = re.compile("&[^;]+;|.[\ufe00-\ufe0f\U000e0100-\U000e01ef]|(.)")


@lru_cache(maxsize=1)
def _flat() -> dict[str, frozenset[str]]:
    return {style: frozenset(chars) for style, chars in json.loads(FLAT.read_text(encoding="utf-8")).items()}


def holds_flat_door(style: str, key: str) -> bool:
    """Whether the description `key` holds a part `style` draws with 戸."""
    chars = _flat().get(style)
    return chars is not None and any(m[1] in chars for m in PLAIN.finditer(key) if m[1])


def flat_door_agrees(style: str, key: str, char: str) -> bool:
    """Whether `char`'s glyph can stand for, or lend a part to, the description `key`."""
    return not holds_flat_door(style, key) or char in _flat()[style]
