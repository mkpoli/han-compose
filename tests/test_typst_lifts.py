"""The Typst package's `lifts` against the composer's own style lifts."""

from __future__ import annotations

import re
from pathlib import Path

from han_compose.compose import STYLES

LIB = Path(__file__).resolve().parent.parent / "typst" / "lib.typ"


def test_lifts_match_styles():
    found = re.search(r"#let lifts = \(([^)]*)\)", LIB.read_text(encoding="utf-8"))
    assert found, "lib.typ defines no lifts"
    entries = [entry.strip() for entry in found[1].split(",") if entry.strip()]
    pairs = [re.fullmatch(r'"?([a-z-]+)"?: (-?[\d.]+)', entry) for entry in entries]
    assert all(pairs), f"lifts has an entry this test cannot read: {entries}"
    lifts = {pair[1]: float(pair[2]) for pair in pairs}
    assert lifts == {name: style.y_shift for name, style in STYLES.items() if style.y_shift}
