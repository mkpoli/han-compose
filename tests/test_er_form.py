"""A description writing 儿 draws a 儿, not the 八 that some faces put at the top of 谷 or 穴."""

import sys
from functools import lru_cache
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import pytest

from han_compose import compose
from han_compose.vocab import cache_root


@lru_cache(maxsize=2)
def _composer(style: str) -> compose.Composer:
    spec = compose.STYLES[style]
    if not (cache_root() / "fonts" / spec.font.file).exists():
        pytest.skip(f"The {style} fonts are not cached.")
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
    import compose_ids

    composer = compose_ids._composer(style)
    if composer.layout is None:
        pytest.skip(f"The {style} layout is not cached.")
    return composer


@pytest.mark.parametrize("style", ["sans", "fangsong"])
def test_the_face_tells_its_er_from_its_ba_and_reads_a_top_er(style: str) -> None:
    composer = _composer(style)
    assert composer._er_threshold is not None
    assert compose._has_top_er(compose.parse("儿"))
    assert compose._has_top_er(compose.parse("⿳儿𠆢口"))
    assert compose._has_top_er(compose.parse("⿰亻⿳儿𠆢口"))
    assert not compose._has_top_er(compose.parse("⿱宀儿"))
    assert composer._er_agrees(composer.font.glyph("儿"), "儿")
    assert not composer._er_agrees(composer.font.glyph("八"), "儿")
    assert not composer._er_agrees(composer.font.glyph("谷"), compose.parse("⿳儿𠆢口"))


def test_a_jiu_whose_inner_er_is_ba_is_no_host_for_er() -> None:
    sans = _composer("sans")
    fangsong = _composer("fangsong")
    jiu = compose.parse("⿱⿱宀儿九")
    assert sans._host_node("究", jiu, (0,)) is not None
    assert fangsong._host_node("究", jiu, (0,)) is None
    top = fangsong.compose("⿳儿𠆢口")[0]
    assert fangsong._er_agrees(top.part, "儿")


def test_a_gu_top_ba_is_no_host_for_the_er_of_a_three_stack() -> None:
    sans = _composer("sans")
    assert [p.origin for p in sans.compose("⿰亻谷")] == ["glyph 俗"]
    nested = sans.compose("⿰亻⿳儿𠆢口")
    assert all("𧯄" not in p.origin for p in nested)
    assert [p.origin for p in sans.compose("⿳八人口")] == ["glyph 谷"]


def test_a_description_that_names_a_character_still_checks_its_nested_er() -> None:
    sans = _composer("sans")
    drawn = sans.compose("⿰香⿳儿𠆢口")
    assert all("glyph 𧯄" not in part.origin for part in drawn)


def _box_part(size: int = 100) -> compose.Part:
    points = np.array([[0, 0], [size, 0], [size, size], [0, size]], float)
    return compose.Part([compose.Contour(ops=[], light=points, heavy=points)])


def _font(glyphs: dict | None = None, raising: set[str] | None = None) -> SimpleNamespace:
    glyphs, raising = glyphs or {}, raising or set()

    def glyph(char: str) -> compose.Part | None:
        if char in raising:
            raise LookupError(f"Excluded reference glyph: {char}")
        return glyphs.get(char)

    return SimpleNamespace(glyph=glyph, has=lambda char: char in glyphs,
                           own=lambda char: char in glyphs, style=None)


def test_er_check_skips_calibration_for_excluded_glyphs_and_off_scope_nodes() -> None:
    excluded = compose.Composer(_font(raising={"八"}), {}, exclude={"八"})
    assert excluded._er_threshold is None
    assert excluded._er_agrees(_box_part(), compose.parse("⿰木木"))
    off_scope = compose.Composer(_font(raising={"儿", "八"}), {})
    assert off_scope._er_agrees(_box_part(), compose.parse("⿰木木"))


def test_a_scalar_glyph_is_not_rejected_by_a_top_er_in_its_sequence() -> None:
    composer = compose.Composer(_font(), {"X": "⿳儿𠆢口"})
    composer.hosted = False
    composer._leaf_glyph = lambda char: _box_part()
    composer.stroked = lambda node: False
    composer.ink = lambda *args: 1.0
    calls = []
    composer._er_agrees = lambda part, node: calls.append(node) or False
    drawn = composer._node("X", (0, 0, 1000, 1000))
    assert calls == []
    assert [part.origin for part in drawn] == ["glyph X"]


def test_a_description_still_checks_its_top_er() -> None:
    composer = compose.Composer(_font({"X": _box_part()}), {})
    composer.hosted = False
    composer.stroked = lambda node: False
    composer.ink = lambda *args: 1.0
    calls = []
    composer.by_sequence = {"⿳儿𠆢口": "X"}
    composer._er_agrees = lambda part, node: calls.append(node) or True
    drawn = composer._node(compose.parse("⿳儿𠆢口"), (0, 0, 1000, 1000))
    assert calls == [compose.parse("⿳儿𠆢口")]
    assert [part.origin for part in drawn] == ["glyph X"]


def test_regular_kai_uses_compact_top_er_donors_instead_of_tiger_er() -> None:
    regular = _composer("regular")
    # 宂 writes the same compact 儿 under 宀.
    top_donors = {char for char, *_ in compose._TOP_ER_DONORS} | {"宂"}
    for seq in ("⿰亻⿳儿𠆢口", "⿳儿𠆢口", "⿰香⿳儿𠆢口"):
        parts = regular.compose(seq)
        er_part = parts[1] if seq.startswith("⿰") else parts[0]
        donor = er_part.origin.split()[-1]
        assert donor in top_donors, f"{seq} picked {er_part.origin}"


def test_cut_top_er_donor_selects_two_right_side_contours() -> None:
    def rect(x0: float, y0: float, x1: float, y1: float) -> compose.Contour:
        pts = np.array([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], float)
        return compose.Contour(ops=[], light=pts, heavy=pts)

    # ⿰氵㕣-shaped glyph: left radical, lower-right 口, upper-right 儿 (two contours).
    top_glyph = compose.Part([
        rect(50, 0, 300, 750),
        rect(400, 0, 850, 300),
        rect(420, 420, 560, 720),
        rect(620, 420, 880, 720),
    ])
    cut_top = compose._cut_top_er_donor(top_glyph, "top")
    assert cut_top is not None and len(cut_top.contours) == 2

    # ⿰釒⿳𠬦儿夊-shaped glyph: left radical, top 𠬦, middle 儿 (two contours), bottom 夊.
    mid_glyph = compose.Part([
        rect(50, 0, 400, 750),
        rect(450, 520, 880, 780),
        rect(460, 290, 620, 460),
        rect(650, 300, 880, 460),
        rect(420, 0, 900, 240),
    ])
    cut_mid = compose._cut_top_er_donor(mid_glyph, "mid")
    assert cut_mid is not None and len(cut_mid.contours) == 2


def test_er_curved_rejects_sharp_straight_l_corner() -> None:
    pie_pts = np.array([[580, 800], [520, 650], [440, 505], [510, 505], [590, 650], [650, 800]], float)
    pie_ops = [("moveTo", 1, False), ("qCurveTo", 2, False), ("lineTo", 1, False), ("qCurveTo", 2, False)]
    straight_pts = np.array([[731, 802], [799, 802], [799, 571], [945, 571], [945, 505], [731, 505]], float)
    straight_ops = [("moveTo", 1, False)] + [("lineTo", 1, False)] * 5
    straight_er = compose.Part([
        compose.Contour(ops=pie_ops, light=pie_pts, heavy=pie_pts),
        compose.Contour(ops=straight_ops, light=straight_pts, heavy=straight_pts),
    ])
    curved_pts = np.array([[731, 802], [799, 802], [799, 571], [850, 571], [945, 571], [945, 505], [731, 505]], float)
    curved_ops = [
        ("moveTo", 1, False), ("lineTo", 1, False), ("qCurveTo", 2, False),
        ("lineTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False),
    ]
    curved_er = compose.Part([
        compose.Contour(ops=pie_ops, light=pie_pts, heavy=pie_pts),
        compose.Contour(ops=curved_ops, light=curved_pts, heavy=curved_pts),
    ])
    ba_right_pts = np.array([[740, 802], [800, 802], [935, 505], [915, 505]], float)
    ba_right_ops = [("moveTo", 1, False)] + [("lineTo", 1, False)] * 3
    ba_part = compose.Part([
        compose.Contour(ops=pie_ops, light=pie_pts, heavy=pie_pts),
        compose.Contour(ops=ba_right_ops, light=ba_right_pts, heavy=ba_right_pts),
    ])
    assert compose._er_curved(straight_er, straight_er.box) is False
    assert compose._er_curved(curved_er, curved_er.box) is True

    composer = compose.Composer(_font({"儿": curved_er, "八": ba_part}), {})
    assert composer._er_expects_curve is True
    assert not composer._er_agrees(straight_er, "儿")
    assert composer._er_agrees(curved_er, "儿")
    move_only = compose.Contour(ops=[("moveTo", 1, False)], light=np.array([[944.0, 650.0]]), heavy=np.array([[944.0, 650.0]]))
    curved_with_move_only = compose.Part([*curved_er.contours, move_only])
    assert compose._er_curved(curved_with_move_only, curved_with_move_only.box) is True
    assert composer._er_agrees(curved_with_move_only, "儿")
