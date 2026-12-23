"""KanjiVG's stroke paths as sampled centrelines."""

from __future__ import annotations

from types import SimpleNamespace

import numpy as np

from han_compose import kanjivg_cuts
from han_compose.kanjivg_cuts import Entry, Group, sample_path


def test_line_is_sampled_evenly_from_its_start():
    points = sample_path("M0,0L11,22")
    assert points.shape == (12, 2)
    np.testing.assert_allclose(points[:, 0], np.arange(12))
    np.testing.assert_allclose(points[:, 1], 2 * np.arange(12))


def test_cubic_runs_from_its_start_to_its_end():
    points = sample_path("M10,20C10,40 50,40 50,20")
    assert points.shape == (12, 2)
    np.testing.assert_array_equal(points[0], [10, 20])
    np.testing.assert_allclose(points[-1], [50, 20])
    # Halfway along, the curve is at the mean of its ends in x and three quarters of the way to its controls in y.
    np.testing.assert_allclose(sample_path("M10,20C10,40 50,40 50,20", steps=3)[1], [30, 35])


def test_relative_commands_draw_what_absolute_ones_do():
    absolute = sample_path("M10,20C12,24 16,28 20,30S30,34 34,30L40,40")
    relative = sample_path("m10,20c2,4 6,8 10,10s10,4 14,0l6,10")
    np.testing.assert_allclose(relative, absolute)


def test_smooth_curve_mirrors_the_control_before_it():
    smooth = sample_path("M0,0C0,10 10,10 10,0S20,-10 20,0")
    spelled = sample_path("M0,0C0,10 10,10 10,0C10,-10 20,-10 20,0")
    np.testing.assert_allclose(smooth, spelled)


def test_entry_samples_its_strokes_when_first_read():
    entry = Entry(Group("一", None, [0]), ["M0,0L11,0"])
    assert "paths" not in vars(entry)
    assert [len(path) for path in entry.paths] == [12]
    assert entry.paths is entry.paths


def test_a_cutter_reads_kanjivg_when_a_cut_first_asks(monkeypatch, tmp_path):
    read = []
    entry = Entry(Group("一", None, [0]), ["M0,0L11,0"])
    monkeypatch.setattr(kanjivg_cuts, "load", lambda path: read.append(path) or {"一": entry})
    composer = SimpleNamespace(forms={"水": [("氵", "L")]}, font=SimpleNamespace(glyph=lambda char: None))
    cutter = kanjivg_cuts.Cutter(composer, tmp_path / "kanjivg.xml")
    assert read == []
    # A character with no glyph is cut nowhere, and asking is what reads the file.
    assert cutter.owners("一") is None
    assert read == [str(tmp_path / "kanjivg.xml")]
    assert cutter.entries == {"一": entry} and len(read) == 1


def test_split_reunites_kvg_part_enclosure_and_isolates_inner_operands():
    # Mirrors KanjiVG 襃 (⿴衣⿰𠀉呆): 衣 is split into part="1" (亠, strokes 0..1) and part="2" (𧘇, strokes 13..16).
    root = Group(
        "襃",
        None,
        groups=[
            Group("衣", "top", part="1", groups=[Group("亠", None, strokes=[0, 1])]),
            Group(
                None,
                "bottom",
                groups=[
                    Group(None, "left", strokes=[2, 3, 4, 5]),
                    Group("呆", "right", strokes=[6, 7, 8, 9, 10, 11, 12]),
                    Group("衣", None, part="2", strokes=[13, 14, 15, 16]),
                ],
            ),
        ],
    )
    entry = Entry(root, ["M0,0L1,1"] * 17)
    composer = SimpleNamespace(forms={}, bases={}, by_sequence={}, font=SimpleNamespace(glyph=lambda char: None))
    cutter = kanjivg_cuts.Cutter(composer)

    top_parts = cutter.split(entry, set(range(17)), ["衣", ("⿰", "𠀉", "呆")])
    assert top_parts == [{0, 1, 13, 14, 15, 16}, set(range(2, 13))]

    inner_parts = cutter.split(entry, top_parts[1], ["𠀉", "呆"])
    assert inner_parts == [{2, 3, 4, 5}, {6, 7, 8, 9, 10, 11, 12}]

    # A single orphaned kvg:part piece (part="1" without part="2") must not match as a whole component.
    assert cutter.split(entry, set(range(13)), ["衣", "𠀉", "呆"]) is None
