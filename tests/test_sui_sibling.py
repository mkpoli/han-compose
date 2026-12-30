"""Tests for 夂/夊/攵/文/攴 sibling-host frame and slot replacement."""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pytest

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT / "src") not in sys.path:
    sys.path.insert(0, str(ROOT / "src"))
if str(ROOT / "scripts") not in sys.path:
    sys.path.insert(0, str(ROOT / "scripts"))

import compose_ids
from han_compose import compose as C
from han_compose import contextual_yield


@pytest.fixture(scope="module")
def sans_composer() -> C.Composer:
    return compose_ids._composer("sans")


@pytest.mark.parametrize(
    ("seq", "expected_host", "expected_leaf"),
    [
        ("⿱夊⺀", "冬", "夊"),
        ("⿱夂口", None, None),  # native 各
        ("⿱夊口", "各", "夊"),
        ("⿰正攴", "政", "攴"),
        ("⿰正夊", "政", "夊"),
        ("⿰孝攴", "教", "攴"),
        ("⿰糸夊", "紋", "夊"),
        ("⿱䜌夊", "變", "夊"),
    ],
)
def test_sui_sibling_borrows_host_frame_and_slot(
    sans_composer: C.Composer, seq: str, expected_host: str | None, expected_leaf: str | None
) -> None:
    parts = sans_composer.compose(seq)
    origins = [p.origin for p in parts]
    if expected_host is None:
        assert origins == ["glyph 各"]
    else:
        assert f"host {expected_host}" in origins
        assert len(parts) >= 2


def test_sui_sibling_respects_excluded_host() -> None:
    comp = compose_ids._composer("sans", exclude={"政"})
    parts = comp.compose("⿰正攴")
    assert all(p.origin != "host 政" for p in parts)


def test_sui_unhooked_vs_hooked_in_serif_and_crossing_in_dong() -> None:
    serif = compose_ids._composer("serif")
    plain_parts = serif.compose("夊")
    hooked_parts = serif.compose("&VR-5902-02;")
    assert len(plain_parts[0].part.contours) == 4
    assert len(hooked_parts[0].part.contours) == 5

    wen_plain = serif.compose("文")
    wen_hooked = serif.compose("&VR-5902-06;")
    assert len(wen_plain[0].part.contours) == 4
    assert len(wen_hooked[0].part.contours) == 5
    # Hooked 文 hook must stay below the horizontal bar 一 (never cross above it)
    bar_y0 = max(
        (c for c in wen_plain[0].part.contours if c.box[1] > 400),
        key=lambda c: c.box[2] - c.box[0],
    ).box[1]
    assert wen_hooked[0].part.contours[-1].box[3] <= bar_y0 + 20

    # Explicit hookless ⿱文口 in Serif strips 吝's native hook (8 -> 7 contours)
    assert len(serif.compose("吝")[0].part.contours) == 8
    assert len(serif.compose("⿱文口")[0].part.contours) == 7

    # 紋 (⿰糹夊) resolves 糹->糸 twin to borrow host 紋 at full height
    wen_sui = serif.compose("⿰糹夊")
    assert wen_sui[0].origin == "host 紋"
    assert wen_sui[1].target[3] - wen_sui[1].target[1] >= 850

    # Sans sui-hooked (&VR-5902-02;) adds a Sans hook contour (4 -> 5)
    sans = compose_ids._composer("sans")
    assert len(sans.compose("夊")[0].part.contours) == 4
    assert len(sans.compose("&VR-5902-02;")[0].part.contours) == 5
    assert len(sans.compose("⿱&VR-5902-02;⺀")[0].part.contours) == 5

    dong_plain = serif.compose("⿱夊⺀")
    assert [p.origin for p in dong_plain] == ["host 冬", "host 冬"]
    assert len(dong_plain[0].part.contours) == 4

    dong_hooked = serif.compose("⿱&VR-5902-02;⺀")
    assert [p.origin for p in dong_hooked] == ["host 冬", "host 冬"]
    assert len(dong_hooked[0].part.contours) == 5


def test_ai_and_fu_collapsed_depth2_sibling_hosts_and_serif_wen(sans_composer: C.Composer) -> None:
    serif = compose_ids._composer("serif")
    for comp in (sans_composer, serif):
        for seq in ("⿳爫冖⿱心夊", "⿳爫冖⿱心&VR-5902-02;", "⿳爫冖⿱心攵", "⿳爫冖⿱心文", "⿳爫冖⿱心攴"):
            parts = comp.compose(seq)
            origins = [p.origin for p in parts]
            assert origins[:3] == ["host 愛", "host 愛", "host 愛"], (seq, origins)
        for seq in ("⿰彳⿱𭥍夊", "⿰彳⿱𭥍文"):
            parts = comp.compose(seq)
            origins = [p.origin for p in parts]
            assert origins[:2] == ["host 復", "host 復"], (seq, origins)

    assert len(serif.compose("⿳爫冖⿱心夊")[-1].part.contours) == 4
    assert len(serif.compose("⿳爫冖⿱心&VR-5902-02;")[-1].part.contours) == 5

    for seq in ("⿱文⺀", "⿱𦣻文", "⿳爫冖⿱心文", "⿰彳⿱𭥍文", "⿱䜌文"):
        origins = [p.origin for p in serif.compose(seq)]
        assert "glyph 文" in origins, (seq, origins)
        assert not any(o in {"host 斐", "host 𭤛", "host 吝"} for o in origins), (seq, origins)

    for comp in (sans_composer, serif):
        origins = [p.origin for p in comp.compose("⿱䜌夂")]
        assert origins == ["host 變", "glyph 夂"], origins
        for seq in ("⿱𦣻夊", "⿳爫冖⿱心夊"):
            sui_part = comp.compose(seq)[-1]
            width = sui_part.target[2] - sui_part.target[0]
            assert width >= 850, (seq, width)


def test_a_fallback_sibling_lends_its_proportions() -> None:
    comp = compose_ids._composer("serif")
    group = C.Composer._SIBLING_GROUPS[1]
    assert not comp.font.own("𡕨")
    lid, middle, foot = comp._sibling_seats(("⿳", "亠", "吕", "夂"), comp.face, group)
    assert [p.origin for p in (lid, middle, foot)] == ["host 𡕨", "host 𡕨", "glyph 夂"]
    width = comp.face[2] - comp.face[0]
    assert min(p.target[2] - p.target[0] for p in (lid, foot)) > 0.85 * width > middle.target[2] - middle.target[0]
    # 𣊽 holds 夂 where ⿰昬⿱攴山 holds 攴.
    seats = comp._sibling_seats(("⿰", "昬", ("⿱", "攴", "山")), comp.face, group)
    assert seats is None or len(seats) == 3
    # The layout knows 鹿 on the left and 攵 on the right, and needs no sibling.
    assert comp._sibling_seats(("⿰", "鹿", "攵"), comp.face, group) is None


def test_a_row_seated_from_a_sibling_keeps_its_parts_apart() -> None:
    parts = compose_ids._composer("serif").compose("⿱冖⿰彳⿳亠吕夂")
    left, lid = parts[1], parts[2]
    assert lid.target[0] > left.target[2]


@pytest.mark.parametrize("rigid", [False, True])
def test_an_entry_stroke_that_would_bend_is_not_shortened(rigid) -> None:
    def rect(x0, y0, x1, y1):
        points = np.array([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], float)
        return C.Contour([("moveTo", 1, False)] + [("lineTo", 1, False)] * 3, points, points.copy())

    wall, hooked = C.Part([rect(100, 100, 420, 900)]), C.Part([rect(560, 100, 880, 900), rect(400, 600, 620, 690)], rigid=rigid)
    a, b = [C.Placed(wall, wall.box, wall.box, origin="glyph 口")], [C.Placed(hooked, hooked.box, hooked.box, origin="learned 叹")]
    assert C.yield_facing(a, b, *C._facing_masks(a, b), C.FACING_BOX, 16, 80) is not rigid


def test_a_bar_that_reaches_its_neighbour_is_shortened_whole() -> None:
    def contour(*points):
        points = np.array(points, float)
        return C.Contour([("moveTo", 1, False)] + [("lineTo", 1, False)] * (len(points) - 1), points, points.copy())

    def group(*contours):
        part = C.Part(list(contours))
        return [C.Placed(part, part.box, part.box, origin="glyph x")]

    stem = contour((120, 0), (200, 0), (200, 800), (120, 800))
    bar = contour((100, 300), (460, 300), (520, 320), (470, 380), (440, 330), (100, 330))
    a, b = group(stem, bar), group(contour((500, 0), (850, 0), (850, 800), (500, 800)))
    assert C.yield_facing(a, b, *C._facing_masks(a, b), C.FACING_BOX, 16, 80)
    shift = a[0].part.contours[1].light - bar.light
    assert shift[1, 0] < -20
    assert np.allclose(shift[1:5, 0], shift[1, 0]) and np.allclose(shift[[0, 5]], 0)


@pytest.mark.parametrize("seq, stem", [("⿰⿱丰丨刂", 1), ("⿰⿱罒丨禺", 1), ("⿳艹日丨", 2)])
def test_a_lone_stem_starts_under_the_ink_above_it(seq: str, stem: int) -> None:
    parts = compose_ids._composer("fangsong").compose(seq)
    above, own = C._facing_masks(parts[:stem], [parts[stem]], 1000)
    columns = own.any(0)
    assert np.flatnonzero(own.any(1))[0] > np.flatnonzero(above[:, columns].any(1))[-1]
    assert parts[stem].target[2] - parts[stem].target[0] <= 1.1 * (parts[stem].source[2] - parts[stem].source[0])


def _drawn_back(bars: list[list[tuple[float, float]]], wall: float) -> list[np.ndarray]:
    """`bars` drawn back from a wall at `wall` that they run into."""
    contours = [C.Contour([("moveTo", 1, False)] + [("lineTo", 1, False)] * (len(b) - 1),
                          np.array(b, float), np.array(b, float)) for b in bars]
    part = C.Part(contours)
    placed = C.Placed(part, part.box, part.box, origin="glyph test")
    rows = np.zeros(100)
    rows[62:72] = max(max(x for x, _ in b) for b in bars) - wall
    contextual_yield._draw_back([placed], True, rows, 1000, 10, 80)
    return [c.light for c in placed.part.contours]


def test_a_bar_that_ends_far_from_the_neighbour_stays() -> None:
    wing, reaching = [(100, 300), (280, 300), (280, 340), (100, 340)], [(300, 300), (560, 300), (560, 340), (300, 340)]
    left, right = _drawn_back([wing, reaching], 520)
    assert left.tolist() == [list(p) for p in wing] and right[:, 0].max() < 530


def test_a_clear_bar_inside_the_influence_zone_stays() -> None:
    def rect(x0, y0, x1, y1):
        pts = np.array([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], float)
        return C.Contour([("moveTo", 1, False)] + [("lineTo", 1, False)] * 3, pts, pts.copy())

    stem = rect(120, 0, 200, 800)
    clear_bar = rect(100, 300, 450, 340)
    reaching_bar = rect(480, 300, 560, 340)
    a_part = C.Part([stem, clear_bar, reaching_bar])
    b_part = C.Part([rect(520, 0, 850, 800)])
    a = [C.Placed(a_part, a_part.box, a_part.box, origin="glyph a")]
    b = [C.Placed(b_part, b_part.box, b_part.box, origin="glyph b")]
    assert C.yield_facing(a, b, *C._facing_masks(a, b), C.FACING_BOX, 16, 80)
    assert np.allclose(a[0].part.contours[1].light, clear_bar.light)
    assert a[0].part.contours[2].light[:, 0].max() < 520


def test_a_shortened_bar_does_not_fold_over_itself() -> None:
    bar = _drawn_back([[(100, 300), (405, 300), (415, 300), (520, 300), (520, 360), (100, 360)]], 460)[0]
    assert (np.diff(bar[:4, 0]) >= 0).all() and bar[3, 0] < 480


def _signed_area(points) -> float:
    x, y = points[:, 0], points[:, 1]
    return float(np.sum(x * np.roll(y, -1) - y * np.roll(x, -1)))


@pytest.mark.parametrize("seq", ["&VR-5902-02;", "&VR-5902-06;", "⿱&VR-5902-02;⺀", "⿱&VR-5902-02;口", "⿱𦣻&VR-5902-02;"])
def test_sans_hook_joins_its_stroke_and_stays_in_the_slot(sans_composer: C.Composer, seq: str) -> None:
    plain = sans_composer.compose(seq.replace("&VR-5902-02;", "夊").replace("&VR-5902-06;", "文"))
    hooked = sans_composer.compose(seq)
    leaf = max(hooked, key=lambda p: len(p.part.contours) - len(plain[hooked.index(p)].part.contours))
    base = plain[hooked.index(leaf)]
    assert len(leaf.part.contours) == len(base.part.contours) + 1
    # An oppositely wound tick would cut a white notch out of the stroke it overlaps.
    for master in ("light", "heavy"):
        assert len({_signed_area(getattr(c, master)) > 0 for c in leaf.part.contours}) == 1
    assert leaf.part.box[0] >= base.part.box[0] - 1


def test_hooked_wen_starts_below_its_bar(sans_composer: C.Composer) -> None:
    for comp in (sans_composer, compose_ids._composer("serif")):
        contours = comp.compose("&VR-5902-06;")[0].part.contours
        bar = max((c for c in contours if c.box[1] > 400), key=lambda c: c.box[2] - c.box[0])
        na = max(contours, key=lambda c: (c.box[2], -c.box[1]))
        assert na.box[3] < bar.box[1]


def test_side_slot_forms_keep_the_width_of_the_slot() -> None:
    for comp in (compose_ids._composer("sans"), compose_ids._composer("serif")):
        for left in "糹正":
            slot = comp.compose(f"⿰{left}夂")[1].target
            assert comp.compose(f"⿰{left}夊")[1].target == pytest.approx(slot, abs=1)
            hooked = comp.compose(f"⿰{left}&VR-5902-02;")[1].target
            assert hooked[2] - hooked[0] >= 0.89 * (slot[2] - slot[0])


@pytest.mark.parametrize("face", ["sans", "serif"])
@pytest.mark.parametrize("leaf", ["夊", "&VR-5902-02;"])
def test_head_of_sui_clears_the_foot_above_it(face: str, leaf: str) -> None:
    top, sui = compose_ids._composer(face).compose(f"⿱𦣻{leaf}")
    assert top.origin == sui.origin == "host 夏"
    na = max(sui.part.contours, key=lambda c: c.box[2])
    for master in ("light", "heavy"):
        pts = getattr(na, master)
        x0, y1 = pts[:, 0].min(), pts[:, 1].max()
        assert y1 < C.Composer._underside(top.part, master, x0, x0 + 40)
    if face == "serif" and leaf != "夊":
        hook = sui.part.contours[-1].light
        x0, x1, y1 = hook[:, 0].min(), hook[:, 0].max(), hook[:, 1].max()
        assert y1 < C.Composer._underside(top.part, "light", x0, x1)
