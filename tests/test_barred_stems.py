"""Fitting paired stems to synthetic outlines in the body's own coordinates."""

from types import SimpleNamespace

import numpy as np
import pytest

from han_compose.compose import Composer, Contour, Part, Placed


def strip(left, right, bottom, top, rise=0):
    points = np.array([(left, bottom), (right, bottom + rise), (right, top + rise), (left, top)], float)
    return Contour([("moveTo", 1, False)] + [("lineTo", 1, False)] * 3, points, points)


def stems(name, contours):
    stem = Part([strip(0, 4, 0, 128)])
    composer = Composer(SimpleNamespace(glyph={"丨": stem}.get), {}, hosted=False)
    composer.ink = lambda char: 1
    composer.__dict__["face"] = (0, 0, 128, 128)
    fitted = (30, 40, 286, 168)
    composer._node = lambda char, box: [Placed(Part(contours), (0, 0, 128, 128), fitted)]
    _, *pair = composer._stems_between([name, "〢"], (0, 0, 320, 220))
    for p in pair:
        left, foot, right, top = p.target
        yield ((left + right) / 2 - 30) / 256, foot, top


BARS = [strip(0, 128, 4, 12, 16), strip(0, 128, 100, 108, 16)]


@pytest.mark.parametrize("name,shares", [
    ("𫜹", (.36, .67)), ("彐", (.36, .67)), ("⺕", (.31, .60)),
    ("口", (.35, .65)), ("𠮛", (.36, .64)), ("吕", (.36, .64)),
])
def test_stems_follow_the_inset_wall_and_meet_sloping_bars(name, shares):
    wall = strip(88, 96, 0, 128)
    wall.light[2:, 0] += 16
    body = [*BARS, wall, strip(0, 128, 60, 68), strip(70, 74, 44, 48)]
    for (x, foot, top), share in zip(stems(name, body), shares, strict=True):
        assert x == pytest.approx(share * .75 / .9, abs=.005)
        assert foot == pytest.approx(48 + 16 * x, abs=.6)
        assert top == pytest.approx(144 + 16 * x if name == "口" else 220, abs=.6)


@pytest.mark.parametrize("name", "二三𠄠")
def test_open_bars_keep_both_overshoots(name):
    assert list(stems(name, BARS)) == pytest.approx([(.32, 0, 220), (.68, 0, 220)])


def test_missing_bars_and_sparse_wall_keep_design():
    for (x, foot, top), share in zip(stems("口", [strip(80, 88, 62, 66)]), (.35, .65), strict=True):
        assert (x, foot, top) == pytest.approx((share, 8.8, 220))


@pytest.mark.parametrize("wall,scale", [(120, 1), (68, .8)])
def test_wall_correction_is_bounded(wall, scale):
    pair = stems("彐", [strip(wall, wall + 8, 0, 128)])
    assert [x for x, _, _ in pair] == pytest.approx([.36 * scale, .67 * scale])


def test_first_horizontal_run_skips_a_spur_and_falls_back_per_end():
    pair = stems("口", [strip(43, 47, 0, 4), strip(0, 60, 8, 16), strip(0, 60, 20, 28),
                       strip(60, 96, 0, 48), strip(72, 96, 112, 124)])
    left, right = pair
    assert left == pytest.approx((.35, 52, 220))
    assert right == pytest.approx((.65, 8.8, 158))


def test_slanted_hairlines_reach_both_stems():
    for x, foot, top in stems("口", [strip(0, 128, 4, 6, 32), strip(0, 128, 88, 90, 32)]):
        assert foot == pytest.approx(45 + 32 * x, abs=.6)
        assert top == pytest.approx(129 + 32 * x, abs=.6)


def test_stems_share_the_narrower_opening_of_stacked_boxes():
    body = [*BARS, strip(8, 16, 0, 64), strip(112, 120, 0, 64),
            strip(36, 44, 64, 128), strip(104, 112, 64, 128)]
    left, right = [x for x, _, _ in stems("吕", body)]
    assert (left + right) / 2 == pytest.approx(74 / 128, abs=0.005)
    assert 44 / 128 < left < right < 104 / 128


def test_seated_ends_trim_flares_while_free_ends_keep_them():
    # Asymmetric stem: mid-shaft x=[4, 8], wide top-right serif x=[4, 14], tapered bottom x=[5, 7].
    pts = np.array([
        (5, 0), (7, 0), (8, 24), (8, 108), (14, 128), (4, 128), (4, 24),
    ], float)
    ops = [("moveTo", 1, False)] + [("lineTo", 1, False)] * (len(pts) - 1)
    flared = Part([Contour(ops, pts, pts.copy())])

    def run(name):
        composer = Composer(SimpleNamespace(glyph={"丨": flared}.get), {}, hosted=False)
        composer.ink = lambda char: 1
        composer.__dict__["face"] = (0, 0, 128, 128)
        composer._node = lambda char, box: [Placed(Part(BARS), (0, 0, 128, 128), (30, 40, 286, 168))]
        _, *pair = composer._stems_between([name, "〢"], (0, 0, 320, 220))
        return pair

    # Closed top and bottom (口): both flares trimmed to the clean mid-shaft [4, 8].
    for p in run("口"):
        assert p.part.box[0] == pytest.approx(4.0, abs=0.1)
        assert p.part.box[2] == pytest.approx(8.0, abs=0.1)
        assert len(p.part.contours[0].light) == len(p.part.contours[0].heavy)

    # Free top, seated bottom (𫜹): bottom taper trimmed, free top serif [4, 14] preserved.
    for p in run("𫜹"):
        assert p.part.box[0] == pytest.approx(4.0, abs=0.1)
        assert p.part.box[2] == pytest.approx(14.0, abs=0.1)
        assert p.part.box[1] > 24.0
        assert len(p.part.contours[0].light) == len(p.part.contours[0].heavy)

    # Both ends free (二): full outline preserved untouched.
    for p in run("二"):
        assert p.part.box == pytest.approx((4.0, 0.0, 14.0, 128.0))


def test_trim_clamps_heavy_master_and_preserves_metadata():
    from han_compose.compose import _trim_stem_ends

    light = np.array([(4, 0), (8, 0), (8, 40), (8, 100), (4, 100), (4, 40)], float)
    heavy = np.array([(0, -10), (12, -10), (16, 20), (12, 100), (0, 100), (-4, 20)], float)
    ops = [("moveTo", 1, False)] + [("lineTo", 1, False)] * 5
    c = Contour(ops, light, heavy, width=(4.0, 5.0), foreign=True)
    trimmed = _trim_stem_ends(Part([c]), trim_bottom=True, trim_top=False)
    tc = trimmed.contours[0]
    assert tc.foreign is True
    assert tc.width == (4.0, 5.0)
    assert float(tc.heavy[:, 1].min()) >= 28.0 - 1e-6


def test_snout_two_glyph_synthesizes_protruding_middle_bar_from_ji():
    outer = strip(160, 840, 0, 680)
    middle = strip(250, 670, 280, 360)
    base = Part([outer, middle])
    font = SimpleNamespace(own=lambda ch: ch == "彐", glyph=lambda ch: base if ch == "彐" else None)
    composer = Composer(font, {}, hosted=False)
    snout = composer._snout_two_glyph()
    assert snout is not None and len(snout.contours) == 2
    bar_box = snout.contours[1].box
    assert bar_box[0] < 160.0 and bar_box[2] > 840.0
    assert snout.contours[1].heavy.shape == snout.contours[1].light.shape
    # Respects exclusion of 彐.
    composer.exclude.add("彐")
    assert composer._snout_two_glyph() is None
