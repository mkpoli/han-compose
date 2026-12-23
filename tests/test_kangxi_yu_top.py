"""Tests for top-position Kangxi 羽 (羽󠄀, 羽︀, 羽) native cuts and weight parity with ⿱羽夾."""

from __future__ import annotations

import pytest

from han_compose import compose


@pytest.mark.parametrize("style", ["sans", "serif"])
def test_kangxi_yu_top_cut_uses_native_host_in_sans_and_serif(style: str) -> None:
    composer = compose.Composer(compose.Font.of(style), compose.drawn_sequences(style))
    target = (80.0, 458.0, 890.0, 800.0)
    for ch in ("羽\U000e0100", "羽\ufe00", "\ufa1e"):
        found = composer._host("⿱", 0, ch, ["夾"], target, placed=True)
        assert found is not None
        host, idx = found
        assert host.char in ("翣", "羿")
        piece = host.pieces[idx]
        assert piece.box[2] - piece.box[0] > 750
        assert piece.box[3] - piece.box[1] < 460


@pytest.mark.parametrize("style", ["sans", "serif"])
def test_kangxi_yu_jia_matches_plain_yu_jia_width_and_weight(style: str) -> None:
    composer = compose.Composer(compose.Font.of(style), compose.drawn_sequences(style))
    ivs = composer.compose("⿱羽\U000e0100夾")
    composer.exclude = {"翜"}
    plain = composer.compose("⿱羽夾")
    assert len(ivs) == 2 and len(plain) == 2
    assert not ivs[0].origin.startswith("glyph ")
    ivs_w = ivs[0].target[2] - ivs[0].target[0]
    plain_w = plain[0].target[2] - plain[0].target[0]
    assert abs(ivs_w - plain_w) < 40
    # Horizontal stem weight stays close to the lower 夾 operand rather than being thinned by squeezing.
    top_stem = composer.font._measured(
        [compose.Contour(ct.ops, pt, pt) for ct, pt in zip(ivs[0].part.contours, ivs[0].contours())]
    )
    bot_stem = composer.font._measured(
        [compose.Contour(ct.ops, pt, pt) for ct, pt in zip(ivs[1].part.contours, ivs[1].contours())]
    )
    assert top_stem[1] >= bot_stem[1] * 0.90


@pytest.mark.parametrize("style", ["woodblock", "fangsong", "regular", "pen-writing"])
def test_yu_and_kangxi_yu_differentiate_on_brush_faces(style: str) -> None:
    composer = compose.Composer(compose.Font.of(style), compose.drawn_sequences(style))
    plain_alone = compose.svg(composer.compose("羽"))
    ivs_alone = compose.svg(composer.compose("羽\U000e0100"))
    compat_alone = compose.svg(composer.compose("\ufa1e"))
    assert plain_alone != ivs_alone
    assert ivs_alone == compat_alone

    ivs_top = compose.svg(composer.compose("⿱羽\U000e0100夾"))
    plain_top = compose.svg(composer.compose("⿱羽夾"))
    assert ivs_top != plain_top
    assert compose.svg(composer.compose("⿱羽立")) != compose.svg(composer.compose("⿱羽\U000e0100立"))
    assert compose.svg(composer.compose("⿱羽廾")) != compose.svg(composer.compose("⿱羽\U000e0100廾"))
    for plain_seq, ivs_seq in (
        ("⿰羽令", "⿰羽\U000e0100令"),
        ("⿰令羽", "⿰令羽\U000e0100"),
        ("⿱非羽", "⿱非羽\U000e0100"),
    ):
        assert compose.svg(composer.compose(plain_seq)) != compose.svg(composer.compose(ivs_seq))


def test_kangxi_yu_respects_hosted_false_and_preserves_other_leaf_ink() -> None:
    composer = compose.Composer(compose.Font.of("sans"), compose.drawn_sequences("sans"), hosted=False)
    assert composer._host("⿱", 0, "羽\U000e0100", ["夾"], (80.0, 458.0, 890.0, 800.0)) is None
    stroke = composer._node("◝", composer.face, at_root=True)[0]
    assert stroke.native < 4000

