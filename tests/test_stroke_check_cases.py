"""Sans cuts whose strokes were read by eye, held against the stroke check's verdicts."""

from functools import lru_cache

import pytest

from han_compose import compose
from han_compose.vocab import cache_root


@lru_cache(maxsize=1)
def _composer() -> compose.Composer:
    s = compose.STYLES["sans"]
    if not all((cache_root() / "fonts" / source.file).exists() for source in (s.font, *s.fallbacks)):
        pytest.skip("The sans fonts are not cached.")
    return compose.Composer(compose.Font.of("sans"), compose.drawn_sequences("sans"))


def _kept(place: str, operand: str, host: str) -> bool:
    composer = _composer()
    hosts, _ = composer._index
    entry = next((e for e in hosts.get((place, operand), []) if e[0] == host), None)
    if entry is None:
        pytest.skip(f"{host} holds no {operand} in {place} in this index.")
    found = composer._host_node(host, entry[1], entry[2], strict=False)
    assert found is not None
    return composer._strokes_kept(found.pieces[entry[3]], place, operand)


def _missed(reason: str):
    return pytest.mark.xfail(reason=reason, strict=True)


LONE = "fewer than four other cuts: held to the glyph within two squared strokes"
FALSE_ALARM = "a fine cut the check rejects"


@pytest.mark.parametrize(("place", "operand", "host"), [
    ("T", "債", "𲛴"),  # 貝's left foot drawn into 女
    ("B", "门", "𮦅"),
    ("⿺1", "眞", "𮨰"),
    ("⿸1", "𰀂", "谑"),
    ("B", "夨", "𩫀"),
    ("L", "奭", "𮎞"),
    ("⿸1", "虫", "𲀌"),  # cut as 隹
    ("T", "亦", "𣷖"),  # cut as 夾
    ("⿸1", "益", "𤸸"),  # lost its head
    ("⿸1", "過", "𤻌"),
    pytest.param("B", "叅", "𩯑", marks=_missed(LONE)),
    pytest.param("B", "夆", "𪔞", marks=_missed(LONE)),
])
def test_a_broken_cut_is_left_out(place, operand, host):
    assert not _kept(place, operand, host)


@pytest.mark.parametrize(("place", "operand", "host"), [
    ("R", "債", "𡢻"),
    pytest.param("R", "肅", "橚", marks=_missed(FALSE_ALARM)),
    pytest.param("R", "肅", "蟰", marks=_missed(FALSE_ALARM)),
    pytest.param("R", "肅", "㩋", marks=_missed(FALSE_ALARM)),
    pytest.param("R", "肅", "䊥", marks=_missed(FALSE_ALARM)),
    pytest.param("M", "𠮛", "睘", marks=_missed(FALSE_ALARM)),
    pytest.param("M", "𠮛", "𩱩", marks=_missed(FALSE_ALARM)),
    pytest.param("M", "𠮛", "𱧾", marks=_missed(FALSE_ALARM)),
    pytest.param("M", "𠮛", "𱫱", marks=_missed(FALSE_ALARM)),
    pytest.param("⿸1", "𰀂", "疟", marks=_missed(FALSE_ALARM)),
    pytest.param("T", "亦", "帟", marks=_missed(FALSE_ALARM)),
    pytest.param("T", "眉", "𮚯", marks=_missed(FALSE_ALARM)),
])
def test_a_whole_cut_is_kept(place, operand, host):
    assert _kept(place, operand, host)
