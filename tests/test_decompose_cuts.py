"""Release cuts are optional, exact-font partitions; fixtures need no local font cache."""

from __future__ import annotations

import gzip
import hashlib
import json
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock

import numpy as np
import pytest

from han_compose import compose as C
from han_compose import decompose_cuts as D

TREE = "⿰木口"
HEADER = ["font", "glyph", "char", "source", "description", "ids", "tree", "path", "text", "contours", "grain", "fit", "status"]


def rectangle(x):
    points = np.array([(x, 0), (x + 10, 0), (x + 10, 20), (x, 20)], dtype=float)
    return C.Contour([("moveTo", 1, False), *(("lineTo", 1, False),) * 3], points, points.copy())


def row(child_path, indices, **overrides):
    return {"font": "test@1", "glyph": "U+6797", "char": "林", "source": "babelstone", "description": "first",
                "ids": TREE, "tree": TREE, "path": str(child_path), "text": ("木" if str(child_path) == "0" else "口"),
                "contours": indices, "grain": "contour", "fit": "0.9", "status": "accepted"} | overrides


@pytest.fixture
def release(tmp_path):
    glyph = C.Part([rectangle(0), rectangle(30), rectangle(60)])
    font = SimpleNamespace(sha256="actual", static=False, fallbacks=[],
                           source_sha256=lambda char: "actual", own=lambda char: True,
                           glyph=lambda char: glyph)
    (tmp_path / "fonts.json").write_text(json.dumps({"format": "han-decompose/fonts@1.0", "fonts": [
        {"id": "test@1", "sha256": "actual", "instance": {"wght": 400}},
    ]}))
    outline = tmp_path / "outlines" / "test@1" / "067.json.gz"
    outline.parent.mkdir(parents=True)

    def write(rows=None, *, table=D.CUT_TABLES[0], pieces=None, count=3, selector="U+6797"):
        rows = [row(0, "0"), row(1, "1 2")] if rows is None else rows
        with gzip.open(tmp_path / table, "wt", encoding="utf-8") as stream:
            stream.write("# release=v0.1.0\n" + "\t".join(HEADER) + "\n")
            for record in rows:
                stream.write("\t".join(record.get(k, "") for k in HEADER) + "\n")
        with gzip.open(outline, "wt", encoding="utf-8") as stream:
            json.dump({"format": "han-decompose/outlines@1.0", "glyphs": {selector: {
                "contours": [[]] * count, "pieces": pieces if pieces is not None else [[i] for i in range(count)],
            }}}, stream)
        return D.DecomposeCutter.of(font, tmp_path)

    return font, glyph, write


def test_maps_exact_contours_and_frame_without_copying(release):
    _font, glyph, write = release
    cut = write().host_node("林", C.parse(TREE), ())
    assert cut.whole and cut.op == "⿰" and cut.gap == 20
    assert cut.frame == glyph.box
    assert cut.pieces[0].contours[0] is glyph.contours[0]
    assert cut.pieces[1].contours == glyph.contours[1:]


@pytest.mark.parametrize("change", [
    {"status": "refused"}, {"grain": "unknown"}, {"contours": ""},
    {"contours": "1 1"}, {"contours": "-1 2"}, {"contours": "1 3"},
    {"contours": "1"}, {"contours": "0 1 2"}, {"contours": "bad"},
    {"fit": "nan"}, {"fit": "inf"}, {"fit": "bad"},
    {"text": "日"}, {"path": "-1"}, {"path": "3"}, {"path": "0.9"},
    {"glyph": "U+6797.BAD"}, {"glyph": "U+110000"}, {"glyph": "cid:5"},
    {"char": "森"}, {"font": "other@1"},
])
def test_rejects_invalid_incomplete_or_overlapping_rows(release, change):
    _, _, write = release
    assert write([row(0, "0"), row(1, "1 2", **change)]).host_node("林", C.parse(TREE), ()) is None


def test_never_combines_readings_or_sources(release):
    _, _, write = release
    cutter = write([row(0, "0"), row(1, "1 2", description="other")])
    assert cutter.host_node("林", C.parse(TREE), ()) is None
    write([row(0, "0")])
    cutter = write([row(1, "1 2")], table=D.CUT_TABLES[1])
    assert cutter.host_node("林", C.parse(TREE), ()) is None


def test_complete_reading_beats_independently_better_siblings(release):
    _, glyph, write = release
    cutter = write([row(0, "0", fit="0.99"), row(1, "1 2", fit="0.6"),
                    row(0, "0 1", description="other", fit="0.8"),
                    row(1, "2", description="other", fit="0.9")])
    found = cutter.host_node("林", C.parse(TREE), ())
    assert found is not None and found.pieces[0].contours == glyph.contours[:2]


def test_uses_tree_paths_without_aliasing_unexpanded_ids(release):
    _, _, write = release
    expanded = "⿰⿱木木口"
    cutter = write([row(0, "0", ids=TREE, tree=expanded, text="⿱木木"),
                    row(1, "1 2", ids=TREE, tree=expanded)])
    assert cutter.host_node("林", C.parse(TREE), ()) is None
    assert cutter.host_node("林", C.parse(expanded), ()) is not None


def test_nested_node_uses_its_own_frame_and_validates_ancestors(release):
    _, glyph, write = release
    tree = "⿱日⿰木口"
    rows = [row("1.0", "1", tree=tree, text="木"), row("1.1", "2", tree=tree)]
    cut = write(rows).host_node("林", C.parse(tree), (1,))
    assert cut is not None and not cut.whole
    assert cut.frame == C.Part(glyph.contours[1:]).box
    for parent in [row(1, "0 1", tree=tree, text="⿰木口"),
                   row(1, "1 2", tree=tree, text="⿰木口", status="refused")]:
        assert write([*rows, parent]).host_node("林", C.parse(tree), (1,)) is None


@pytest.mark.parametrize("path", [(-1,), (2,), (0, 0)])
def test_bad_query_paths_fail_closed(release, path):
    _, _, write = release
    assert write().host_node("林", C.parse(TREE), path) is None


def test_ivs_is_exact_and_never_uses_base_rows(release):
    _, _, write = release
    ivs = "林\U000e0100"
    cutter = write()
    assert cutter.host_node(ivs, C.parse(TREE), ()) is None
    cutter = write([row(0, "0", glyph="U+6797.E0100"), row(1, "1 2", glyph="U+6797.E0100")],
                   selector="U+6797.E0100")
    assert cutter.host_node(ivs, C.parse(TREE), ()) is not None
    assert cutter.host_node("林", C.parse(TREE), ()) is None


def test_count_and_piece_grain_must_match_actual_font(release, tmp_path):
    font, _, write = release
    assert write(count=4).host_node("林", C.parse(TREE), ()) is None
    font.static = True
    meta = json.loads((tmp_path / "fonts.json").read_text())
    meta["fonts"][0].pop("instance")
    (tmp_path / "fonts.json").write_text(json.dumps(meta))
    assert write().host_node("林", C.parse(TREE), ()) is None
    rows = [row(0, "0", grain="piece"), row(1, "1 2", grain="piece")]
    assert write(rows, pieces=[[0, 1], [2]]).host_node("林", C.parse(TREE), ()) is None
    assert write(rows, pieces=[[0], [1, 2]]).host_node("林", C.parse(TREE), ()) is not None


def test_missing_release_fonts_or_outline_fail_closed(release, tmp_path):
    font, _, write = release
    assert D.DecomposeCutter.of(font, tmp_path / "absent") is None
    cutter = write()
    for path in (tmp_path / "outlines").rglob("*.gz"):
        path.unlink()
    with pytest.raises(ValueError, match="outlines changed"):
        cutter.host_node("林", C.parse(TREE), ())
    font.sha256 = "different-file"
    assert D.DecomposeCutter.of(font, tmp_path) is None


def test_nonmatching_variable_instance_is_not_loaded(release, tmp_path):
    font, _, _ = release
    meta = json.loads((tmp_path / "fonts.json").read_text())
    meta["fonts"][0]["instance"] = {"wght": 700}
    (tmp_path / "fonts.json").write_text(json.dumps(meta))
    assert D.DecomposeCutter.of(font, tmp_path) is None


def test_index_cache_reuses_reads_and_invalidates_changed_tables(release, tmp_path, monkeypatch):
    font, _, write = release
    original = write()
    monkeypatch.setenv("HAN_DECOMPOSE_RELEASE", str(tmp_path))
    repeated = D.DecomposeCutter.of(font)
    assert repeated.cuts is original.cuts
    updated = write([row(0, "0")])
    assert updated.cuts is not original.cuts
    assert updated.host_node("林", C.parse(TREE), ()) is None


def test_actual_font_digest_and_drawing_fallback_order(tmp_path):
    primary, fallback = tmp_path / "primary.ttf", tmp_path / "fallback.ttf"
    primary.write_bytes(b"actual primary bytes")
    fallback.write_bytes(b"actual fallback bytes")
    font = C.Font.__new__(C.Font)
    font.path, font.cmap, font.variants = primary, {ord("林"): "base"}, {(ord("林"), 0xE0100): "variant"}
    fb = C.Fallback.__new__(C.Fallback)
    fb.path, fb.cmap = fallback, {ord("口"): "fallback"}
    font.fallbacks = [fb, SimpleNamespace(sha256="unused", cmap=fb.cmap)]
    assert font.source_sha256("林") == hashlib.sha256(primary.read_bytes()).hexdigest()
    assert font.source_sha256("林\U000e0100") == font.sha256
    assert font.source_sha256("林\U000e0101") is None
    assert font.source_sha256("口") == hashlib.sha256(fallback.read_bytes()).hexdigest()
    assert font.source_sha256("口\U000e0100") is None


@pytest.fixture
def composer(release):
    font, _, write = release
    c = C.Composer(font, {})
    c.decompose = write()
    c.wrong_cuts = {}
    c._kept = Mock(return_value=True)
    c._traded = Mock(return_value=False)
    c._counted = Mock(return_value=True)
    c.kvg = SimpleNamespace(host_node=Mock(return_value=None))
    c._cut = Mock(return_value=None)
    c._cover_stack_host = Mock(return_value=None)
    return c


def test_wrong_cut_precedes_release_lookup(composer):
    composer.wrong_cuts = {"林": frozenset({TREE})}
    composer.decompose.host_node = Mock(side_effect=AssertionError("must not ask cutter"))
    assert composer._cut_host("林", C.parse(TREE), (), True) is None


@pytest.mark.parametrize("gate,value", [("_kept", False), ("_traded", True), ("_counted", False)])
def test_failed_release_gate_falls_through_to_existing_cutters(composer, gate, value):
    getattr(composer, gate).return_value = value
    assert composer._cut_host("林", C.parse(TREE), (), True) is None
    composer.kvg.host_node.assert_called_once()
    composer._cut.assert_called_once()


def test_nonstrict_cut_does_not_reenter_consensus(composer):
    composer._counted.side_effect = AssertionError("recursive consensus")
    assert composer._cut_host("林", C.parse(TREE), (), False) is not None
    composer.kvg.host_node.assert_not_called()


def test_variant_witness_gate_applies_before_peer_consensus(composer, monkeypatch):
    monkeypatch.setattr(C, "variant_witness_ok", lambda *args: False)
    assert composer._cut_host("林", C.parse(TREE), (), False) is None
    composer._counted.assert_not_called()
    composer.kvg.host_node.assert_called_once()


def test_cli_loads_optional_release_and_respects_explicit_disable(release, monkeypatch, tmp_path):
    import importlib.util

    spec = importlib.util.spec_from_file_location("compose_ids_decompose_test", Path(__file__).parents[1] / "scripts/compose_ids.py")
    cli = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(cli)
    font, _, _ = release
    monkeypatch.setattr(C.Font, "of", lambda style: font)
    monkeypatch.setattr(C, "drawn_sequences", lambda style: {})
    monkeypatch.setattr(cli, "_layout_path", lambda style: tmp_path / "absent-layout")
    monkeypatch.setattr(cli, "_standalone_path", lambda style: tmp_path / "absent-alone")
    monkeypatch.delenv("COMPOSE_GUIDE", raising=False)
    load = Mock(return_value=object())
    monkeypatch.setattr(D.DecomposeCutter, "of", load)
    assert cli._composer().decompose is load.return_value
    assert cli._composer(decompose=None).decompose is None
    load.assert_called_once_with(font)


def test_variable_fonts_can_use_release_piece_grain(release):
    _, _, write = release
    rows = [row(0, "0", grain="piece"), row(1, "1 2", grain="piece")]
    assert write(rows, pieces=[[0], [1, 2]]).host_node("林", C.parse(TREE), ()) is not None
    assert write(rows, pieces=[[0, 1], [2]]).host_node("林", C.parse(TREE), ()) is None


def test_nested_partition_cannot_steal_from_another_branch(release):
    _, _, write = release
    tree = "⿰木⿱木口"
    cutter = write([row(0, "0", tree=tree), row("1.0", "0", tree=tree, text="木"),
                    row("1.1", "1", tree=tree)])
    assert cutter.host_node("林", C.parse(tree), (1,)) is None


@pytest.mark.parametrize("pieces", [[], [[0]], [[0, 1], [1, 2]], [[0, 1, 3]], [[], [0, 1, 2]]])
def test_piece_metadata_must_partition_every_contour(release, pieces):
    _, _, write = release
    cutter = write([row(0, "0", grain="piece"), row(1, "1 2", grain="piece")], pieces=pieces)
    assert cutter.host_node("林", C.parse(TREE), ()) is None


def test_lower_fit_candidate_is_tried_after_composer_gate_rejection(composer, release):
    _, glyph, write = release
    composer.decompose = write([row(0, "0", fit="0.99"), row(1, "1 2", fit="0.99"),
                                row(0, "0 1", description="other", fit="0.8"),
                                row(1, "2", description="other", fit="0.8")])
    composer._traded = lambda pieces, nodes: len(pieces[0].contours) == 1
    found = composer._cut_host("林", C.parse(TREE), (), True)
    assert found is not None and found.pieces[0].contours == glyph.contours[:2]
    composer.kvg.host_node.assert_not_called()


def test_export_notices_and_input_fingerprint(release, tmp_path):
    from han_compose import web_export as W

    _, _, write = release
    cutter = write()
    (tmp_path / "README.md").write_text("Release source notice")
    (tmp_path / "sources.json").write_text('{"sources": []}')
    (tmp_path / "LICENSES").mkdir()
    (tmp_path / "LICENSES" / "source.txt").write_text("Source licence")
    out = tmp_path / "export"
    notice = W._decompose_notice(SimpleNamespace(decompose=cutter), out)
    assert notice["sources"] == "han-decompose/sources.json"
    assert (out / "han-decompose/LICENSES/source.txt").read_text() == "Source licence"
    assert len(notice["texts"]) == 4
    assert W._decompose_notice(SimpleNamespace(decompose=None), out) is None
    # Format 2.0 releases hold no sources.json.
    (tmp_path / "sources.json").unlink()
    notice = W._decompose_notice(SimpleNamespace(decompose=cutter), tmp_path / "out2")
    assert notice["sources"] == "han-decompose/fonts.json"
    assert "han-decompose/sources.json" not in notice["texts"]
    before = cutter.fingerprint()
    updated = write([row(0, "0")])
    with pytest.raises(ValueError, match="release changed"):
        cutter.fingerprint()
    assert updated.fingerprint() != before
    assert str(tmp_path) not in json.dumps(notice)


def test_export_resume_distinguishes_release_enabled_and_disabled(release, monkeypatch, tmp_path):
    from han_compose import vocab
    from han_compose import web_export as W

    _, _, write = release
    monkeypatch.setattr(vocab, "cache_root", lambda: tmp_path)
    c = SimpleNamespace(font=SimpleNamespace(style=C.STYLES["sans"]), layout=None, decompose=None)
    disabled = W._inputs(c)
    c.decompose = write()
    enabled = W._inputs(c)
    assert disabled["decompose_stamp"] is None
    assert enabled["decompose_stamp"] == c.decompose.fingerprint()


def test_static_piece_counts_cannot_outvote_variable_stroke_counts(monkeypatch):
    # The lost 𨬭 cut: six two-outline peers against 25 merged single-outline peers.
    c = C.Composer(SimpleNamespace(own=lambda char: char.isdigit() and int(char) < 13, static=False), {})
    tree = C.parse("⿶凵𢆉")
    parts = [C.Part([rectangle(i) for i in range(n)]) for n in [2] * 6 + [3] * 7 + [1] * 25]
    for part in parts[13:]:
        part.contours[0].width = (1, 1)
    c.__dict__["_index"] = ({("⿶0", "凵"): [(str(i), tree, (), 0) for i in range(len(parts))]}, {})
    monkeypatch.setattr(c, "_host_node", lambda char, *args, **kwargs: SimpleNamespace(pieces=[parts[int(char)]]))
    monkeypatch.setattr(c, "_own_outlines", lambda node: 3)
    monkeypatch.setattr(c, "_like_fellows", lambda *args: True)
    assert c.strokes("⿶0", "凵") == {2: 6, 3: 7, 1: 25}
    assert c._counted(parts[0], "⿶", 0, "凵", "𨬭")
    assert c.strokes("⿶0", "凵", stroke_grain=True) == {2: 6, 3: 7}
    c.exclude.add("0")
    assert c.strokes("⿶0", "凵", stroke_grain=True) == {2: 5, 3: 7}


def test_separate_stroke_rescue_needs_enough_evidence(monkeypatch):
    c = C.Composer(SimpleNamespace(), {})
    piece = C.Part([rectangle(0), rectangle(30)])
    monkeypatch.setattr(c, "_own_outlines", lambda node: 3)
    monkeypatch.setattr(c, "_like_fellows", lambda *args: True)
    monkeypatch.setattr(c, "strokes", lambda *args, stroke_grain=False: {2: 1} if stroke_grain else {1: 25, 2: 1})
    assert not c._counted(piece, "⿶", 0, "凵")
    monkeypatch.setattr(c, "strokes", lambda *args, stroke_grain=False: {3: 20, 2: 1} if stroke_grain else {3: 20, 2: 10})
    assert c._counted(piece, "⿷", 0, "匚")


def test_format_2_piece_and_subpiece_outline_cuts(tmp_path):
    """Format 2.0 shards supply both contour-index piece cuts and reconstructed subpiece outlines."""
    rel = tmp_path / "run"
    (rel / "cuts" / "wenjin@2").mkdir(parents=True)
    (rel / "outlines" / "wenjin@2").mkdir(parents=True)
    (rel / "fonts.json").write_text(json.dumps({
        "format": "han-decompose/fonts@2.0",
        "fonts": [{"id": "wenjin@2", "sha256": "wenjin-sha", "grain": "piece"}],
    }), encoding="utf-8")

    # Contour-based piece cut for 明 (U+660E) + subpiece reconstructed outline cut for 林 (U+6797).
    outline_a = [["MLLL", [0, 0, 40000, 0, 40000, 80000, 0, 80000]]]
    outline_b = [["MLLL", [50000, 0, 90000, 0, 90000, 80000, 50000, 80000]]]
    for block, glyph_entries, readings in (
        (
            "066",
            {"U+660E": {"contours": [[], []], "pieces": [[0], [1]]}},
            [{
                "complete": True,
                "glyph": "wenjin@2/U+660E",
                "layer": [],
                "method": {"grain": "piece"},
                "text": "⿰日月",
                "tree": "⿰日月",
                "cuts": [
                    {"path": [0], "contours": [0], "status": "accepted", "evidence": {"fit": 0.85}},
                    {"path": [1], "contours": [1], "status": "accepted", "evidence": {"fit": 0.82}},
                ],
            }],
        ),
        (
            "067",
            {"U+6797": {"contours": [[]], "pieces": [[0]]}},
            [{
                "complete": True,
                "glyph": "wenjin@2/U+6797",
                "layer": [],
                "method": {"grain": "subpiece"},
                "text": "⿰木木",
                "tree": "⿰木木",
                "cuts": [
                    {"path": [0], "contours": [0], "outline": outline_a, "status": "accepted", "evidence": {"fit": 0.80}},
                    {"path": [1], "contours": [0], "outline": outline_b, "status": "accepted", "evidence": {"fit": 0.78}},
                ],
            }],
        ),
    ):
        (rel / "outlines" / "wenjin@2" / f"{block}.json.gz").write_bytes(gzip.compress(json.dumps({
            "format": "han-decompose/outlines@2.0",
            "glyphs": glyph_entries,
        }).encode()))
        (rel / "cuts" / "wenjin@2" / f"{block}.json.gz").write_bytes(gzip.compress(json.dumps({
            "format": "han-decompose/cuts@2.0",
            "font": "wenjin@2",
            "readings": readings,
        }).encode()))

    c0 = C.Contour([("moveTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False)],
                   np.array([[0.0, 0.0], [400.0, 0.0], [400.0, 800.0], [0.0, 800.0]]),
                   np.array([[0.0, 0.0], [400.0, 0.0], [400.0, 800.0], [0.0, 800.0]]), None)
    c1 = C.Contour([("moveTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False)],
                   np.array([[500.0, 0.0], [900.0, 0.0], [900.0, 800.0], [500.0, 800.0]]),
                   np.array([[500.0, 0.0], [900.0, 0.0], [900.0, 800.0], [500.0, 800.0]]), None)
    glyphs = {"明": C.Part([c0, c1]), "林": C.Part([c0])}
    font = SimpleNamespace(
        sha256="main-sha",
        static=False,
        shift=np.array([0.0, 0.0]),
        fallbacks=[SimpleNamespace(sha256="wenjin-sha")],
        source_sha256=lambda ch: "wenjin-sha" if ch in glyphs else None,
        own=lambda ch: False,
        glyph=lambda ch: glyphs.get(ch),
    )

    cutter = D.DecomposeCutter.of(font, release_dir=rel)
    assert cutter is not None

    h_piece = cutter.host_node("明", C.parse("⿰日月"), ())
    assert h_piece is not None and len(h_piece.pieces) == 2
    assert h_piece.pieces[0].contours == [c0] and h_piece.pieces[1].contours == [c1]

    h_sub = cutter.host_node("林", C.parse("⿰木木"), ())
    assert h_sub is not None and len(h_sub.pieces) == 2
    assert h_sub.pieces[0].box == (0.0, 0.0, 400.0, 800.0)
    assert h_sub.pieces[1].box == (500.0, 0.0, 900.0, 800.0)


def test_default_release_picks_highest_semver(tmp_path, monkeypatch):
    monkeypatch.setattr(D, "RELEASE_ROOT", tmp_path)
    monkeypatch.setattr(D, "DEFAULT_RELEASE", tmp_path / "v0.1.0")
    for ver in ("v0.1.0", "v0.2.0", "v0.10.0"):
        d = tmp_path / ver
        d.mkdir()
        (d / "fonts.json").write_text("{}")
    assert D.default_release() == tmp_path / "v0.10.0"


def test_a_neighbours_tip_left_on_a_cut_is_removed():
    """TW-Kai's 槬 cut through 大 gives 木 the left end of 大's bar; 忄's own severed dot stays."""
    def box(x0, y0, x1, y1):
        pts = np.array([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], dtype=float)
        return C.Contour([("moveTo", 1, False), *[("lineTo", 1, False)] * 3], pts, pts, None)

    tree, body, tip, bar = C.parse("⿰木大"), box(0, 0, 320, 800), box(310, 560, 410, 600), box(410, 560, 900, 600)
    glyph = C.Part([body, box(310, 560, 900, 600)])
    count = {"木": 1, "大": 1, "忄": 2}.get
    cut = [C.Part([body, tip]), C.Part([bar])]

    def kept(tree):
        return [len(piece.contours) for piece in D.without_stray_tips(cut, tree, glyph, count)]

    assert kept(tree) == [1, 1]
    assert kept(C.parse("⿰忄大")) == [2, 1]
    assert D.without_stray_tips(cut, tree, glyph, count)[0].contours[0] is body

    # A second tip behind the first goes too; the same outline on the side away from 大 stays.
    near, far = box(320, 560, 360, 600), box(350, 560, 410, 600)
    assert len(D.without_stray_tips([C.Part([body, near, far]), cut[1]], tree, glyph, count)[0].contours) == 1
    outer = box(-60, 560, 10, 600)
    assert len(D.without_stray_tips([C.Part([body, outer]), cut[1]], tree, glyph, count)[0].contours) == 2
    # The counter of 口 is no ink, so a stroke of 16% of its ink is no tip.
    ring, hole = box(0, 0, 600, 600), box(40, 40, 560, 560)
    hole.light = hole.light[::-1]
    stroke = C.Part([ring, hole, box(590, 400, 800, 470)])
    assert len(D.without_stray_tips([stroke, cut[1]], C.parse("⿰口大"), glyph, {"口": 2, "大": 1}.get)[0].contours) == 3
    # The inner 口 of 回 is ink again.
    inner, core = box(100, 100, 500, 500), box(140, 140, 460, 460)
    core.light = core.light[::-1]
    double = C.Part([ring, hole, inner, core, box(590, 280, 650, 320)])
    joined = C.Part([ring, hole, inner, core, box(590, 280, 900, 320)])
    parts = D.without_stray_tips([double, C.Part([box(650, 280, 900, 320)])], C.parse("⿰回大"), joined, {"回": 4, "大": 1}.get)
    assert [len(piece.contours) for piece in parts] == [4, 1]

    # Stacked, the upper piece meets its neighbour at its foot: y runs upwards.
    upper, lower = box(0, 400, 800, 800), box(100, 0, 700, 330)
    foot, head = box(380, 330, 420, 410), box(380, 790, 420, 860)
    stack, joined = C.parse("⿱木大"), C.Part([upper, box(100, 0, 700, 410)])
    assert len(D.without_stray_tips([C.Part([upper, foot]), C.Part([lower])], stack, joined, count)[0].contours) == 1
    assert len(D.without_stray_tips([C.Part([upper, head]), C.Part([lower])], stack, joined, count)[0].contours) == 2


def test_outline_counts_come_from_the_design_of_the_host():
    """TW-Kai is one design in several files; a glyph of another design tells nothing of its outlines."""
    files = {"木": "kai", "𣘺": "kai-b", "鿰": "other", "大": None}
    font = SimpleNamespace(source_sha256=files.get, glyph=lambda char: SimpleNamespace(contours=[1, 2]))
    cutter = D.DecomposeCutter(font, None, {}, designs={"kai": "tw-kai", "kai-b": "tw-kai", "other": "jigmo"})
    assert cutter._outlines("木", "𣘺") == 2
    assert cutter._outlines("鿰", "𣘺") == 0
    assert cutter._outlines("大", "大") == 0
