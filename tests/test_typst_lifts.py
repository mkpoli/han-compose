"""The Typst package's `lifts` against the composer's own style lifts."""

from __future__ import annotations

import re
from pathlib import Path

from han_compose.compose import STYLES

LIB = Path(__file__).resolve().parent.parent / "typst" / "lib.typ"


def test_lifts_match_styles():
    found = re.search(r"#let lifts = \(([^)]*)\)", LIB.read_text(encoding="utf-8"))
    assert found, "lib.typ defines no lifts"
    pairs = re.findall(r'"?([a-z-]+)"?: ([\d.]+)', found[1])
    lifts = {name: float(value) for name, value in pairs}
    assert lifts == {name: style.y_shift for name, style in STYLES.items() if style.y_shift}
