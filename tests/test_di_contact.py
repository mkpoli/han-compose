"""Contact in the four leaves of Zhuque 啇, using the same font records as JS."""

import json
import re
from types import SimpleNamespace

import numpy as np
import pytest

from han_compose import compose as C
from han_compose.di_contact import _bounds, fit_di_contact
from han_compose.web_export import decode_part


@pytest.fixture
def glyphs():
    records = json.loads((C.ROOT / "js/tests/fixtures/di-fangsong.json").read_text())
    commands = {"M": "moveTo", "L": "lineTo", "Q": "qCurveTo"}

    def contour(ops, light, heavy):
        return C.Contour([(commands[op], int(n or 1), bool(star))
                          for op, n, star in re.findall(r"([MLQ])(\d*)(\*?)", ops)], light, heavy)

    return {ch: C.Part([contour(*c) for c in decode_part(rec)]) for ch, rec in records.items()}


def fitted(glyphs, flag):
    glyph = glyphs["古"]
    parts = [C.Placed(glyph, glyph.box, glyph.box) for _ in range(4)]
    before = _bounds(parts)
    font = SimpleNamespace(own=glyphs.__contains__, glyph=glyphs.get)
    composer = SimpleNamespace(font=font, exclude=set(), ink=lambda *_: 0)
    fit_di_contact(composer, f"⿳亠丷⿵[@{flag}]冂古", parts)
    assert _bounds(parts) == pytest.approx(before)
    return parts


@pytest.mark.parametrize("attached,detached", [("ct", "c0"), ("c:1000", "c:0000")])
def test_zhuque_contact(glyphs, attached, detached):
    ct, c0 = (fitted(glyphs, flag) for flag in (attached, detached))
    for p, q in zip(ct[:3], c0[:3], strict=True):
        assert C.svg_path([p]) == C.svg_path([q])
    np.testing.assert_allclose(ct[3].contours()[1], c0[3].contours()[1])
    for parts, touching in ((ct, True), (c0, False)):
        assert [p.origin for p in parts] == ["cut 滴"] * 4
        for weight in (0, 0.6, 1):
            for part in parts:
                part.weight = (weight, weight)
            bounds = _bounds(parts)
            roof, stem = (C.fill(C._rings(p.part.contours, p.contours(), steps=32), 320, bounds)
                          for p in parts[2:])
            gap = min(np.flatnonzero(stem[:, x])[0] - np.flatnonzero(roof[:160, x])[-1] - 1
                      for x in range(132, 172))
            assert gap <= 0 if touching else gap > 2


def test_unverified_or_foreign_donor(glyphs):
    assert not fitted({**glyphs, "滴": glyphs["古"]}, "ct")[0].origin
    glyphs["古"].contours[0].foreign = True
    assert not fitted(glyphs, "c0")[0].origin
