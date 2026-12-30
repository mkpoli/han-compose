"""丆 over a part with a level bar at the top is one component, however its stack is nested."""

import pytest

from han_compose import ding_top
from han_compose.compose import key, parse, renoded


@pytest.mark.parametrize(("text", "expected"), [
    ("⿳宀丆皿", "⿱宀⿱丆皿"), ("⿱⿱宀丆皿", "⿱宀⿱丆皿"), ("⿱⿱宀⿱丆皿一", "⿱⿱宀⿱丆皿一"), ("⿱丆⿱皿一", "⿱⿱丆皿一"),
    ("⿰木⿱⿱宀丆皿", "⿰木⿱宀⿱丆皿"), ("⿳⿱一⿱丆皿丆皿", "⿱⿱一⿱丆皿⿱丆皿"), ("⿳⿱一⿳丆且分丆皿", "⿱⿱一⿳丆且分⿱丆皿"), ("⿳丆⿱皿丆日", "⿱⿱丆皿⿱丆日"), ("⿱一⿳丆且分", "⿱一⿳丆且分"), ("⿱丆皿", "⿱丆皿"), ("⿳宀丆木", "⿳宀丆木"), ("⿱⿱宀丆日", "⿱宀⿱丆日"), ("⿰亻⿱⿳丆且八儿", "⿰亻⿱⿳丆且八儿"),
])
def test_joined(text: str, expected: str) -> None:
    assert key(ding_top.join(parse(text), renoded, lambda node: key(node) in ("⿰亻⿱⿳丆且八儿", "⿳丆且分", "⿱一⿱丆皿", "⿱一⿳丆且分"))) == expected


def test_every_face_draws_every_component() -> None:
    faces = ding_top.forms()
    assert set(faces) == {"sans", "serif", "woodblock", "fangsong", "regular", "pen-writing"}
    assert all({text[2] for text in forms} == ding_top.topped() for forms in faces.values())
