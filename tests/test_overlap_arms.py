"""The arms `㇯` takes beyond a crossing, on the characters of the six styles where that is hard to tell.

`data/overlap-arms.tsv` names a character, what is taken out of it, and a point of its ink: ink that
`stays` is another stroke's (the ㇏ of 捧 less a 一), ink that `goes` is the stroke's own (the upper
arm of 又's ㇏). `lost` marks another stroke's ink that is still taken."""

from __future__ import annotations

import csv
import sys
from functools import cache
from pathlib import Path

import pytest

from han_compose import overlap_subtract

ROOT = Path(__file__).parent
sys.path.insert(0, str(ROOT.parent / "scripts"))

with (ROOT / "data/overlap-arms.tsv").open(encoding="utf-8") as file:
    ROWS = list(csv.DictReader(file, delimiter="\t"))


@cache
def _cuts(style: str, character: str):
    import compose_ids

    try:
        composer = compose_ids._composer(style)
    except (FileNotFoundError, OSError) as error:
        pytest.skip(f"no font of {style}: {error}")
    own = composer.kvg.taken(character) if composer.font.own(character) else None
    return composer.font.glyph(character), composer.kvg.taken_overlap(character, already=set(own) if own else None)


@pytest.mark.skipif(not overlap_subtract.available(), reason="optional [overlap] dependencies not installed")
@pytest.mark.parametrize("row", ROWS, ids=lambda r: f"{r['style']}-{r['character']}-{r['taken']}")
def test_an_arm_is_the_taken_strokes_own(row):
    from shapely.geometry import Point

    glyph, cuts = _cuts(row["style"], row["character"])
    cut = cuts[row["taken"]]
    untouched, shared = cuts[cut] if isinstance(cut, str) else cut
    kept = overlap_subtract._contours_to_polygon([glyph.contours[k] for k in untouched] + shared)
    point = Point(float(row["x"]), float(row["y"]))
    assert overlap_subtract._contours_to_polygon(glyph.contours).contains(point)
    assert kept.contains(point) == (row["ink"] == "stays")
