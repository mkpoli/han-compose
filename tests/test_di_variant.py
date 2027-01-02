"""The two horizontals of 啇 E0102 in the primary brush faces."""

import numpy as np
import pytest

from han_compose import compose as C
from han_compose import web_export
from han_compose.vocab import cache_root

DI = "啇\U000E0102"


def primary(style):
    path = cache_root() / "fonts" / C.STYLES[style].font.file
    if not path.is_file():
        pytest.skip(f"{style} font is not cached")
    return C.Font(path, [], style)


@pytest.mark.parametrize("style", ["regular", "woodblock", "fangsong", "pen-writing"])
def test_di_native_sources(style):
    font = primary(style)
    assert font.own(DI) and font.source_sha256(DI) == font.sha256
    glyph = font.glyph(DI)
    assert all(not (c.kindred or c.foreign) for c in glyph.contours)
    record = C._NATIVE_VARIANTS[DI][style]
    assert web_export.part_record(glyph)["p"] == record["p"]
    composer = C.Composer(font, {})
    for donor in [DI, *record["donors"]]:
        composer.exclude = {donor}
        assert composer._operand_shape(DI) is None
        with pytest.raises(LookupError):
            composer.compose("⿰扌" + DI)


def test_kai_bars():
    part = C._decode_packed_part(C._NATIVE_VARIANTS[DI]["regular"])
    assert len(part.contours) == 4
    top = max(part.contours, key=lambda c: c.box[1])
    assert np.ptp(top.light[:, 0]) / (part.box[2] - part.box[0]) == pytest.approx(422 / 812, abs=0.005)
    for master in ("light", "heavy"):
        rings = C._rings(part.contours, [getattr(c, master) for c in part.contours], steps=32)
        mask = C.fill(rings, 1000, (0, -120, 1000, 880))
        # The left terminal is one continuous stroke, with no split or stray fragment.
        assert getattr(top, master)[:, 1].min() > max(
            getattr(c, master)[:, 1].max() for c in part.contours if c is not top
        )
        underside = mask[260:150:-1, 440:571:10]
        assert underside.any(axis=0).all()
        edge = np.argmax(underside, axis=0)
        assert edge[-1] - edge[0] > 6 and np.all(np.diff(edge) >= 0)
        assert np.all(np.count_nonzero(np.diff(mask[:300, 214:330], axis=0), axis=0) == 2)


def test_kai_compounds():
    composer = C.Composer(primary("regular"), {})
    for name, host in zip("女扌攵𧾷釒", "嫡摘敵蹢鏑", strict=True):
        seq = "⿰" + (DI + name if host == "敵" else name + DI)
        parts = composer.compose(seq)
        assert len(parts) == 2
        assert parts[int(host == "敵")].origin == "cut " + host
        a, b = (C.fill(C._rings(p.part.contours, p.contours()), 512, (0, -120, 1000, 880)) for p in parts)
        assert not np.any(a & b)
        for donor in (name, host, "示", "啇", "拦", DI):
            composer.exclude = {donor}
            assert composer._di_layout(seq) is None
        composer.exclude.clear()


def test_cross_face_donor_is_refused():
    font = C.Font(primary("regular").path, [], "fangsong")
    assert not font.own(DI) and font.glyph(DI) is None
