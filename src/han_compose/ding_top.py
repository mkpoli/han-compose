"""丆 over a part with a level bar at the top (皿 回 巳 且 旦 罒 𥃬 𦉷, and 日 囬 貝 𦉫): one component with the short sweep of
百 and 面. `js/src/ding-top-forms.json`, which `js/scripts/build-ding-top.mjs` writes and the JavaScript
composer reads too, holds it drawn in every face."""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

SOURCE = Path(__file__).resolve().parents[2] / "js" / "src"


@lru_cache(maxsize=1)
def forms() -> dict[str, dict[str, dict]]:
    """Each face's components by description: `box`, where one stands alone in the em, and `parts`,
    the outlines of 丆 and of the part below."""
    return json.loads((SOURCE / "ding-top-forms.json").read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def face() -> tuple[float, ...]:
    """The face the boxes of `forms` are measured in."""
    return tuple(json.loads((SOURCE / "constants.json").read_text(encoding="utf-8"))["face"])


@lru_cache(maxsize=None)
def named(style: str) -> dict[str, str]:
    """The characters that are such a component and that the face has no glyph of, by character."""
    return {form["name"]: text for text, form in forms().get(style, {}).items() if "name" in form}


@lru_cache(maxsize=1)
def topped() -> frozenset[str]:
    return frozenset(text[2] for text in forms()["sans"])


#: The characters that keep the glyph a face draws them with.
KEPT = frozenset("百面頁而靣")


def _pair(rows, i: int) -> bool:
    return i + 1 < len(rows) and rows[i] == "丆" and isinstance(rows[i + 1], str) and rows[i + 1] in topped()


def _is_stack(node) -> bool:
    return type(node) is tuple and node[0] in ("⿱", "⿳")


def _rows(node, named) -> list:
    """The rows of a nested stack from the top down. A joined component is one row, and so is a
    character's own description that holds one (𪟊 in ⿱一⿳丆且分)."""
    if not _is_stack(node) or (len(node) == 3 and _pair(node, 1)):
        return [node]
    rows = [row for child in node[1:] for row in _rows(child, named)]
    return [node] if named(node) and any(_pair(rows, i) or _is_stack(row) for i, row in enumerate(rows)) else rows


def _stack(rows: list):
    if len(rows) < 3:
        return rows[0] if len(rows) == 1 else ("⿱", *rows)
    return ("⿳", *rows) if len(rows) == 3 else ("⿱", rows[0], _stack(rows[1:]))


def join(node, renoded, named=lambda node: False):
    """`node` with 丆 and such a part standing next to each other in a stack made one operand, however
    the stack is nested: ⿳宀丆皿 and ⿱⿱宀丆皿 as ⿱宀⿱丆皿. A description `named` as a character's own
    stays as it is."""
    if not isinstance(node, tuple) or named(node):
        return node
    node = renoded(node, (join(child, renoded, named) for child in node[1:]))
    if not _is_stack(node):
        return node
    rows = [row for child in node[1:] for row in _rows(child, named)]
    if len(rows) == 2 or not any(_pair(rows, i) for i in range(len(rows))):
        return node
    joined, i = [], 0
    while i < len(rows):
        paired = _pair(rows, i)
        joined.append(("⿱", rows[i], rows[i + 1]) if paired else rows[i])
        i += 2 if paired else 1
    return _stack(joined)
