from __future__ import annotations

import pytest

from han_compose import compose


def test_postal_tong_rewrites_to_han_strokes() -> None:
    composer = compose.Composer(compose.Font.of("sans"), compose.drawn_sequences("sans"))
    assert composer._respelled(("⿵", "冂", "〒")) == ("⿵", "冂", ("⿱", "一", "丅"))
    excluded = compose.Composer(
        compose.Font.of("sans"),
        compose.drawn_sequences("sans"),
        exclude=frozenset({"丅"}),
    )
    assert excluded._respelled(("⿵", "冂", "〒")) == ("⿵", "冂", "〒")


@pytest.mark.parametrize("style", ["sans", "serif", "woodblock", "fangsong", "regular", "pen-writing"])
def test_postal_tong_composes_in_every_style(style: str) -> None:
    composer = compose.Composer(compose.Font.of(style), compose.drawn_sequences(style))
    placed = composer.compose("⿵冂〒")
    assert placed
    assert not any("〒" in (part.origin or "") for part in placed)
    # Interior 一 and 丅 sit strictly inset inside 冂's outer box.
    frame_box = placed[0].target
    for part in placed[1:]:
        assert part.target[0] > frame_box[0] + 0.1 * (frame_box[2] - frame_box[0])
        assert part.target[2] < frame_box[2] - 0.1 * (frame_box[2] - frame_box[0])


@pytest.mark.parametrize("style", ["sans", "serif", "woodblock", "fangsong", "regular", "pen-writing"])
def test_ko_tong_uses_native_han_strokes_in_every_style(style: str) -> None:
    composer = compose.Composer(compose.Font.of(style), compose.drawn_sequences(style))
    placed = composer.compose("⿵冂⿱一コ")
    assert placed
    assert not any("コ" in (part.origin or "") for part in placed)
