"""Synthesizing 𮝾 from native 辰 plus an undistorted vertical bridge 丨 when a face lacks 𮝾."""

from han_compose import compose as C


def test_missing_2e77e_synthesizes_from_native_chen_and_gun() -> None:
    font = C.Font.of("regular")
    if font.has("𮝾"):
        return
    c = C.Composer(font, C.drawn_sequences("regular"))
    parts = c.compose("𮝾")
    assert [p.origin for p in parts] == ["glyph 𮝾"]
    assert c.ink("𮝾") > c.ink("辰")
    assert c._outlines("𮝾") > c._outlines("辰")

    # Preserves 丨's natural horizontal stem width (no transverse scaling).
    gun = font.glyph("丨")
    native = c._native_2e77e()
    assert gun is not None and native is not None
    added = native.contours[-len(gun.contours):]
    gun_w = gun.box[2] - gun.box[0]
    added_w = max(cont.box[2] for cont in added) - min(cont.box[0] for cont in added)
    assert abs(added_w - gun_w) < 1e-6


def test_native_2e77e_leaves_faces_with_glyph_untouched() -> None:
    font = C.Font.of("sans")
    assert font.has("𮝾")
    c = C.Composer(font, C.drawn_sequences("sans"))
    assert c._native_2e77e() is None
    assert [p.origin for p in c.compose("𮝾")] == ["glyph 𮝾"]


def test_embedded_2e77e_bridges_b_slot_chen_host_for_native_proportions() -> None:
    font = C.Font.of("pen-writing")
    if font.has("𮝾"):
        return
    c = C.Composer(font, C.drawn_sequences("pen-writing"))
    parts = c.compose("⿱雨⿱曲𮝾")
    bottom = parts[-1]
    assert bottom.origin.startswith("host ")
    assert bottom.target[2] - bottom.target[0] > 650
