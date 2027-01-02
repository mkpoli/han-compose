"""Native 𠂇 joints in the primary records used by the JS tests."""

import json
from types import SimpleNamespace

import numpy as np
import pytest

from han_compose import compose as C
from han_compose.hand_frames import _visible, fit_hand
from han_compose.stroke_donors import decode_record


@pytest.fixture(params=C.STYLES)
def composer(request):
    records = json.loads((C.ROOT / "js/tests/fixtures/hand-frames.json").read_text())[request.param]
    glyphs = {ch: decode_record(rec) for ch, rec in records.items() if rec["v"] == 1}
    font = SimpleNamespace(style=SimpleNamespace(name=request.param), own=glyphs.__contains__, glyph=glyphs.get)
    composer = C.Composer(font, {})
    composer.ink = lambda *_: 12
    return composer


def layer(part):
    return C.Placed(part, part.box, part.box)


def ink(parts, bounds):
    rings = [r for p in parts for r in C._rings(p.part.contours, p.contours(), steps=32)]
    return C.fill(rings, 192, bounds).astype(bool)


def assert_bar_clearance(frame, held):
    for x in range(100, 180):
        top = np.flatnonzero(held[:, x])
        bar = np.flatnonzero(frame[:, x])
        if len(top) and len(bar):
            assert top[0] - bar[-1] > 3


def test_native_joints(composer):
    glyph = composer.font.glyph
    for child, host in [("月", "有"), ("冂", "冇"), ("巾", "布"), ("工", "左"), ("口", "右"), (("⿰", "丨", "子"), "存")]:
        parts = [layer(glyph("有")), layer(glyph("用"))]
        before = _visible(parts)
        fit_hand(composer, child, parts)
        assert [p.origin for p in parts] == ["cut " + host] * (3 if host == "存" else 2)
        assert _visible(parts) == pytest.approx(before)
        original = [layer(glyph(host))]
        assert np.count_nonzero(ink(parts, before) ^ ink(original, _visible(original))) < 16


@pytest.mark.parametrize("hand", ["𠂇", "龵"])
def test_primary_family(composer, hand):
    for child in "用口日田目月冂巾工且角土木寸子":
        parts = [layer(composer.font.glyph(ch)) for ch in "有用"]
        before = _visible(parts)
        fit_hand(composer, child, parts, hand=hand)
        assert len(parts) == 2
        assert all(p.origin.startswith("cut ") for p in parts)
        assert all(not c.foreign and not c.kindred for p in parts for c in p.part.contours)
        assert _visible(parts) == pytest.approx(before)


@pytest.mark.parametrize("hand,child", [("𠂇", "且"), *(("龵", ch) for ch in "用月且日田口巾冂𠘨")])
def test_join_left_sweep_only(composer, hand, child):
    parts = [layer(composer.font.glyph(ch)) for ch in "有用"]
    bounds = _visible(parts)
    fit_hand(composer, child, parts, hand=hand)
    frame, held = (ink([p], bounds) for p in parts)
    y, x = np.nonzero(frame & held)
    assert len(x) > 8
    assert np.all(x < 96)
    # Woodblock 日 and 田 share the projecting corner of native 看.
    if child in "且巾𠘨":
        assert np.all(held[y].argmax(axis=1) >= frame[y].argmax(axis=1))
    assert_bar_clearance(frame, held)


def test_clearance(composer):
    glyph = composer.font.glyph
    for child in "用𠘨且角日土火":
        parts = [layer(glyph("有")), layer(glyph("用"))]
        fit_hand(composer, child, parts)
        assert all(composer.font.own(p.origin.removeprefix("cut ")) for p in parts)
        bounds = _visible(parts)
        frame, held = (ink([p], bounds) for p in parts)
        if child == "角":
            assert not np.any(held & frame)
        assert_bar_clearance(frame, held)


def test_exclusion(composer):
    composer.exclude = {"有"}
    parts = [layer(composer.font.glyph(ch)) for ch in "有用"]
    fit_hand(composer, "用", parts)
    assert all(not p.origin for p in parts)
