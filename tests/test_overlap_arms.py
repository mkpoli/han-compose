"""The arms `㇯` takes beyond a crossing, on the characters of the six styles where that is hard to tell.

`data/overlap-arms.tsv` names a character, what is taken out of it, and a point of its ink: ink that
`stays` is another stroke's (the ㇏ of 捧 less a 一), ink that `goes` is the stroke's own (the upper
arm of 又's ㇏). Where no rule tells them apart, `data/vocab/han-first-cuts.tsv` names the cut."""

from __future__ import annotations

import csv
import sys
from functools import cache
from pathlib import Path

import pytest

from han_compose import overlap_subtract
from han_compose.vocab import read_rows

ROOT = Path(__file__).parent
sys.path.insert(0, str(ROOT.parent / "scripts"))

with (ROOT / "data/overlap-arms.tsv").open(encoding="utf-8") as file:
    ROWS = list(csv.DictReader(file, delimiter="\t"))


@cache
def _cuts(style: str, character: str):
    import compose_ids
    from han_compose import compose
    from han_compose.vocab import cache_root

    s = compose.STYLES[style]
    fonts_dir = cache_root() / "fonts"
    for source in (s.font, *s.fallbacks):
        if source.url and not (fonts_dir / source.file).exists():
            pytest.skip(f"The {style} font {source.file} is not cached.")
    composer = compose_ids._composer(style)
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


@pytest.mark.skipif(not overlap_subtract.available(), reason="optional [overlap] dependencies not installed")
@pytest.mark.parametrize("row", read_rows("han-first-cuts.tsv"), ids="-".join)
def test_a_listed_cut_stays_as_first_made(row, monkeypatch):
    from han_compose import kanjivg_cuts

    style, character, taken, _ = row
    assert any((r["style"], r["character"], r["taken"], r["ink"]) == (style, character, taken, "stays") for r in ROWS)
    _cuts(style, character)
    import compose_ids

    cutter = compose_ids._composer(style).kvg
    name, _, k = taken.partition("@")
    listed = cutter.less_overlap(character, name, int(k) if k else None)
    monkeypatch.setattr(kanjivg_cuts.Cutter, "_first_cuts", lambda *_: set())
    free = cutter.less_overlap(character, name, int(k) if k else None)
    ink = [overlap_subtract._contours_to_polygon(part.contours) for part in (listed, free)]
    # A row that no longer changes its cut can go.
    assert ink[0].area > ink[1].area + 1
