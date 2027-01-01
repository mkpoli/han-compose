"""The nested enclosure from #1053 retains six independent operands."""

import numpy as np
import pytest

from han_compose import compose as C
from han_compose.vocab import cache_root

SEQUENCE = "⿴⿻弓𠃊⿴囗⿻⿰丿丿丶"
STYLES = ("sans", "serif", "woodblock", "fangsong", "regular", "pen-writing")


def connected(mask):
    pixels = set(zip(*np.nonzero(mask), strict=True))
    todo = [pixels.pop()]
    while todo:
        x, y = todo.pop()
        for point in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if point in pixels:
                pixels.remove(point)
                todo.append(point)
    return not pixels


@pytest.mark.parametrize("style", STYLES)
def test_primary_layers(style):
    face = C._bow_frames()[style]
    source = C.STYLES[style].font
    assert face["font"] == source.file and face["sha256"] == source.sha256
    parts = [C._decode_packed_part(r) for r in face["parts"]]
    assert [len(p.contours) for p in parts] == [1, 1, 2, 1, 1, 1]
    assert all(not c.foreign and not c.kindred for p in parts for c in p.contours)
    bow, foot, box, first, second, dot = [C.raster([C.Placed(p, p.box, p.box)], 512) for p in parts]
    assert (bow & foot).any()
    assert np.ptp(np.where(box)[1]) > 0.6 * np.ptp(np.where(foot)[1])
    assert np.ptp(np.where(box)[0]) > 0.4 * np.ptp(np.where(foot)[0])
    assert np.where(first)[0].min() < np.where(second)[0].min()
    for ink in (bow, bow | foot, first | second | dot):
        assert connected(ink)
    assert not (box & (bow | foot | first | second | dot)).any()
    assert (first & dot).any() and (second & dot).any()
    assert not (first & second).any()


@pytest.mark.parametrize("style", STYLES)
def test_bow_frame_without_fallbacks(style):
    source = C.STYLES[style].font
    path = C.ROOT / source.bundled if source.bundled else cache_root() / "fonts" / source.file
    if not path.exists():
        pytest.skip("primary font is not cached")
    font = C.Font(path, [], style)
    records = C._bow_frames()[style]["parts"]
    layers = C.Composer(font, {}).compose(SEQUENCE)
    assert len(layers) == 6
    assert all(layer.fixed for layer in layers)
    for record, layer in zip(records, layers, strict=True):
        assert all(font._name(ch) for ch in record["donors"])
        assert layer.target == pytest.approx(layer.part.box)
    donors = {ch for record in records for ch in record["donors"]}
    for excluded in ("弓", "𠃊", "丿", "⿻弓𠃊", "⿰丿丿", *donors):
        with pytest.raises(LookupError):
            C.Composer(font, {}, exclude={excluded}).compose(SEQUENCE)
    font.sha256 = "other"
    with pytest.raises(LookupError):
        C.Composer(font, {}).compose(SEQUENCE)
