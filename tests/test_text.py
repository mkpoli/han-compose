"""A text of characters and sequences set as one drawing (`han_compose.text`), as `js/tests/text.test.js` tests it."""

from __future__ import annotations

import re
import struct
import zlib

import pytest

from han_compose import compose as C
from han_compose import text as T


class _Setter(T.Setter):
    """Draws every character as a square, but for private-use ones, which it lacks."""

    def __init__(self, composer):
        self.glyphs, self.missing = {}, []

    def _plain(self, char):
        return None if ord(char) >= 0xF0000 else T.Glyph(char, "M100 100L900 100L900 900L100 900Z")

    _described = _plain


@pytest.fixture
def set_text(monkeypatch):
    monkeypatch.setattr(T, "Setter", _Setter)
    return lambda text, **options: T.set_text(None, text, **{"size": 100, "margin": 0, **options})


def _at(drawing):
    return [[round(v, 3) for v in matrix] for _, matrix in drawing.placed]


def test_units():
    assert T.units("清⿰日⿳ㄇㄧㄥ，⿻[2]木口葛\U000e0100a") == ["清", "⿰日⿳ㄇㄧㄥ", "，", "⿻[2]木口", "葛\U000e0100", "a"]
    assert T.units("⿰木{53}⿻[x]木口⿰[2]") == ["⿰木{53}", "⿻[x]木口", "⿰[2", "]"]
    assert T.units("⿰#(HSg)\ufe00木e\u0301か\u3099") == ["⿰#(HSg)\ufe00木", "\u00e9", "が"]
    assert T.units("⿰木か\u3099") == ["⿰木か\u3099"]
    assert len(T.units("⿰" * 3000)) == 3000
    assert not T._is_narrow("\u1100\u1161") and not T._is_narrow("#(-丨𠃍-一z)") and T._is_narrow("\u00e9")
    assert T.units("⿰日") == ["⿰", "日"]
    assert T.units("⿰&CDP-8B7C;#(木)口") == ["⿰&CDP-8B7C;#(木)", "口"]


def test_lines_and_columns(set_text):
    across, down = set_text("木木\n木"), set_text("木木\n木", vertical=True)
    assert (across.width, across.height) == (200, 250)
    assert [m[4:] for m in _at(across)] == [[0, 0], [100, 0], [0, 150]]
    assert (down.width, down.height) == (250, 200)
    assert [m[4:] for m in _at(down)] == [[150, 0], [150, 100], [0, 0]]


def test_wrap_and_gloss(set_text):
    assert set_text("木木，木", wrap=2).width == 300
    assert all(m[5] == 0 for m in _at(set_text("「木」", wrap=1)))
    carried = _at(set_text("木「木", wrap=2))
    assert carried[1][5] > carried[0][5]
    base, over = _at(set_text("{木|木}"))
    assert over[0] / base[0] == pytest.approx(0.45) and over[5] < base[5]
    column, beside = _at(set_text("{木|木}", vertical=True))
    assert beside[4] > column[4]


def test_a_style_with_tall_characters_opens_its_columns(set_text, monkeypatch):
    monkeypatch.setattr(_Setter, "tall", 0.08)
    column = set_text("木木", vertical=True, wrap=2)
    assert (column.width, column.height) == (100, 216)
    assert [m[4:] for m in _at(column)] == [[0, 4], [0, 112]]
    assert set_text("木木").width == 200


def test_missing_is_framed_and_named_once(set_text):
    drawing = set_text("木\U000f0000\U000f0000")
    assert drawing.missing == ["\U000f0000"] and drawing.width == 300
    assert len(re.findall(re.escape(T.MISSING), drawing.svg())) == 2


def test_png(set_text):
    data = set_text("木").png()
    assert data[:4] == b"\x89PNG" and struct.unpack(">II", data[16:24]) == (100, 100)
    length = struct.unpack(">I", data[33:37])[0]
    rows = zlib.decompress(data[41:41 + length])
    assert len(rows) == 100 * 301 and rows[1] == 255 and rows[50 * 301 + 1 + 150] == 0


def test_refuses_a_colour_or_a_size_it_cannot_use(set_text):
    with pytest.raises(ValueError):
        set_text("木", ink='red"/>')
    with pytest.raises(ValueError):
        set_text("木", size=0)


def test_grown_path():
    assert T.grown_path("M0 0L100 0L100 100L0 100Z", 10) == "M-10.0 -10.0L110.0 -10.0L110.0 110.0L-10.0 110.0Z"
    assert T.grown_path("M0 0L0 100L100 100L100 0Z", -10) == "M10.0 10.0L10.0 90.0L90.0 90.0L90.0 10.0Z"
