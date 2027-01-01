from __future__ import annotations

import gzip
import hashlib
import json
import shutil
import subprocess
from pathlib import Path

import numpy as np
import pytest

from han_compose import compose, compose_layout, web_export
from han_compose.compose import Contour, Part


def test_host_cache_batches_preserve_every_rank_and_failed_cut(monkeypatch) -> None:
    from types import SimpleNamespace

    entries = [(str(i), ("⿰", "木", "口"), (), 0) for i in range(133)]
    c = SimpleNamespace(_index=({("L", "木"): entries}, None),
                        font=SimpleNamespace(style=SimpleNamespace(own_hosts=False)))
    c._host_node = lambda char, tree, path: None if int(char) % 3 == 0 else char
    monkeypatch.setattr(web_export, "entry_record",
                        lambda composer, entry, rank, cut: {"h": entry[0], "r": rank, "c": cut})
    cleared = []
    monkeypatch.setattr(web_export, "_clear_host_caches", lambda composer: cleared.append(composer))
    records = web_export.hosts_for(c, "L", "木")
    assert [r["r"] for r in records] == list(range(133))
    assert [r["h"] for r in records] == [str(i) for i in range(133)]
    assert sum(r["c"] is None for r in records) == 45
    assert len(cleared) == 3


def test_a_letter_the_main_font_maps_has_a_record_with_no_sequence() -> None:
    from types import SimpleNamespace

    font = SimpleNamespace(cmap={ord("帰"): "g", ord("A"): "a", ord("!"): "b", ord("あ"): "k", ord("ʰ"): "h", ord("〇"): "zero",
                                 ord("㇕"): "hz", ord("⼀"): "radical", ord("◝"): "arc"})
    assert web_export.own_letters(font) == {"帰", "A", "あ", "ʰ", "〇", "㇕", "⼀"}


def test_fallback_cjk_includes_extension_ideographs_and_excludes_non_cjk_letters() -> None:
    from types import SimpleNamespace

    fb1 = SimpleNamespace(cmap={ord("𠉀"): "g1", ord("⺅"): "g2", ord("ا"): "ar", ord("A"): "lat"})
    fb2 = SimpleNamespace(cmap={ord("𬺢"): "g3", 0x323B0: "g4", ord("あ"): "kana"})
    font = SimpleNamespace(fallbacks=[fb1, fb2])
    assert web_export.fallback_cjk(font) == {"𠉀", "⺅", "𬺢", "\U000323B0"}


def test_every_host_glyph_and_its_ownership_are_read_before_the_workers_fork() -> None:
    from types import SimpleNamespace

    glyphs, owners = [], []
    c = SimpleNamespace(_index=({("L", "木"): [("林", (), (), 0), ("村", (), (), 0)], ("R", "木"): [("林", (), (), 1)]}, None),
                        font=SimpleNamespace(glyph=glyphs.append, open_fallbacks=lambda: glyphs.append("fallbacks")),
                        kvg=SimpleNamespace(owners=owners.append))
    web_export._load_font_caches(c)
    assert glyphs == ["fallbacks", "村", "林"] and owners == ["村", "林"]


def test_every_host_glyph_is_weighed_before_the_workers_fork() -> None:
    from types import SimpleNamespace

    weighed = []
    left = SimpleNamespace(contours=[SimpleNamespace(weigh=lambda: weighed.append("林"))])
    done = SimpleNamespace(contours=[SimpleNamespace(weigh=None)])
    c = SimpleNamespace(_index=({("L", "木"): [("林", (), (), 0), ("村", (), (), 0)]}, None),
                        font=SimpleNamespace(glyph={"林": left, "村": done}.get, open_fallbacks=lambda: None), kvg=None)
    web_export._load_font_caches(c)
    assert weighed == ["林"]


def test_an_export_freezes_the_heap_only_for_its_length(monkeypatch: pytest.MonkeyPatch) -> None:
    import gc

    before = gc.get_freeze_count()
    during = []
    monkeypatch.setattr(web_export, "_load_font_caches", lambda composer: None)
    monkeypatch.setattr(web_export, "_export", lambda composer, out, **options: during.append(gc.get_freeze_count()) or {})
    assert web_export.export(None, None) == {}
    assert during[0] > before and gc.get_freeze_count() == before

    def fail(composer, out, **options):
        raise ValueError("stopped")

    monkeypatch.setattr(web_export, "_export", fail)
    with pytest.raises(ValueError, match="stopped"):
        web_export.export(None, None)
    assert gc.get_freeze_count() == before


def test_releasing_host_geometry_keeps_what_depends_only_on_the_font() -> None:
    from types import SimpleNamespace

    names = ("_hosts", "_frames_left", "_any_overlays", "_sketches", "_templates", "_typical", "_strokes",
             "_faces", "_inks", "_ink_values", "_aspects", "_own_counts")
    c = SimpleNamespace(**{name: {"entry": object()} for name in names}, _frames=[], _expanding=set(),
                        _plain=object(), font=SimpleNamespace(_parts={"木": object()}),
                        kvg=SimpleNamespace(_owners={"林": object()}))
    web_export._clear_host_caches(c)
    assert all(not getattr(c, name) for name in names)
    assert c.font._parts and c.kvg._owners
    assert "_plain" not in vars(c)
    c._frames.append(set())
    with pytest.raises(RuntimeError, match="during composition"):
        web_export._clear_host_caches(c)


def test_a_record_and_a_host_list_live_in_the_shard_their_sha256_names() -> None:
    for key in ("亻", "葛\U000e0100", "⿰亻可"):
        h = hashlib.sha256(key.encode()).hexdigest()
        assert web_export.record_shard(key) == f"g/{h[:2]}/{h[:4]}.json"
        assert web_export.record_work(key) == f".work/g/{h[:2]}/{h}.json"
    h = hashlib.sha256("L\t亻".encode()).hexdigest()
    assert web_export.hosts_shard("L", "亻") == f"p/{h[:3]}.json"
    assert web_export.hosts_work("L", "亻") == f".work/p/{h[:2]}/{h}.json"
    assert web_export.SHARDS == {"g": 65536, "p": 4096}


def test_outlines_survive_the_round_trip_within_a_quarter_unit() -> None:
    light = np.array([[0.3, -80.6], [500.25, -80.6], [500.25, 820.1], [0.3, 820.1]])
    heavy = light + np.array([[-12.4, -9.1], [12.4, -9.1], [12.4, 9.1], [-12.4, 9.1]])
    curve = np.array([[100.0, 100.0], [200.0, 300.0], [300.0, 100.0]])
    part = Part([Contour([("moveTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False)], light, heavy),
                 Contour([("qCurveTo", 3, True)], curve, curve.copy())])
    record = web_export.part_record(part)
    assert [ops for ops, _, _ in record["p"]] == ["MLLL", "Q3*"]
    assert record["b"] == [0.3, -80.6, 500.25, 820.1] and "w" not in record
    alone = web_export.part_record(Part([Contour([("qCurveTo", 3, True)], curve, curve.copy(), width=(80.0, 75.0))]))
    assert alone["w"] == [80.0, 75.0]
    back = web_export.decode_part(json.loads(json.dumps(record)))
    for (_, lo, hi), contour in zip(back, part.contours):
        assert np.abs(lo - contour.light).max() <= 0.5 / web_export.QUANT
        assert np.abs(hi - contour.heavy).max() <= 1 / web_export.QUANT


def test_quantized_networks_predict_what_the_model_does() -> None:
    rng = np.random.default_rng(0)
    runs = [[rng.normal(0, 0.1, (12, 16)), rng.normal(0, 0.1, 16), rng.normal(0, 0.1, (16, 8)), rng.normal(0, 0.1, 8)]
            for _ in range(3)]
    x = rng.normal(0, 1, (5, 12))
    exact = web_export.predict(runs, x)
    for dtype, tolerance in (("float16", 0.5), ("int8", 5.0)):
        record = {"seeds": [[web_export._quantize(a, dtype) if a.ndim == 2 else web_export._b64(a.astype(np.float32)) for a in run]
                            for run in runs]}
        assert np.abs(web_export.predict(web_export.layout_runs(json.loads(json.dumps(record))), x) - exact).max() < tolerance


def test_a_glyphs_stroke_groups_follow_kanjivg(composer: compose.Composer) -> None:
    assert composer.kvg.groups("于") == [[0, [2]], [1, [0]], [2, [1]]]
    assert composer.kvg.groups("口") == [[0, [0]], [1, [0]], [2, [1]]]
    first, rest = composer.font.glyph("于").split([2])
    assert first.box[3] - first.box[1] < rest.box[3] - rest.box[1]


def test_a_glyph_record_carries_its_stroke_groups(exported) -> None:
    out, _, _ = exported
    with gzip.open(out / web_export.record_shard("于"), "rt", encoding="utf-8") as f:
        record = json.load(f)["于"]
    assert record["G"]["sg"] == [[0, [2]], [1, [0]], [2, [1]]]


def test_an_outline_outside_int16_is_refused() -> None:
    far = np.array([[0.0, 0.0], [9000.0, 0.0], [9000.0, 10.0]])
    with pytest.raises(ValueError):
        web_export.part_record(Part([Contour([("moveTo", 1, False), ("lineTo", 1, False), ("lineTo", 1, False)], far, far)]))


def test_without_checks_the_layout_is_never_int8() -> None:
    from types import SimpleNamespace

    rng = np.random.default_rng(1)
    runs = [[rng.normal(0, 0.1, (4, 8)), rng.normal(0, 0.1, 8)]]
    table = compose_layout.Table({}, {}, {}, {"L": np.zeros(4)})
    fake = SimpleNamespace(layout=SimpleNamespace(weights={"all": runs}, tables={"all": table}))
    assert web_export.layout_record(fake, [])["dtype"] == "float16"


@pytest.fixture(scope="module")
def composer() -> compose.Composer:
    from han_compose import kanjivg_cuts
    from han_compose.vocab import cache_root

    font = cache_root() / "fonts" / compose.STYLES["sans"].font.file
    layout = cache_root() / "compose" / compose_layout.LAYOUT_FILE
    if not font.exists() or not layout.exists():
        pytest.skip("The font or the layout model is not cached.")
    c = compose.Composer(compose.Font(font, compose.fallback_files()), compose.japanese_sequences())
    c.layout = compose_layout.LayoutModel.load(layout)
    c.kvg = kanjivg_cuts.Cutter(c)
    return c


ONLY = {"一", "亻", "可", "何", "⿰亻可", "王", "𤣩", "于"}
#: Host lists cut in the tests: whole lists are cut, so heavy operands (亻 on the left: 1,860) are left out.
PAIRS = {("L", "可"), ("R", "何"), ("⿵1", "可"), ("L", "王")}


def _wang(composer: compose.Composer) -> str:
    return next(seq for seq, char in sorted(composer.by_sequence.items()) if char == "王")


@pytest.fixture(scope="module")
def exported(composer: compose.Composer, tmp_path_factory) -> tuple[Path, Path, dict]:
    a, b = tmp_path_factory.mktemp("a"), tmp_path_factory.mktemp("b")
    only = ONLY | {_wang(composer)}
    options = {"joyo": ["何", "語", "休", "明"], "parity": 1, "held_out": 1, "only": only, "pairs": PAIRS, "log": lambda _: None}
    manifest = web_export.export(composer, a, **options)
    web_export.export(composer, b, **options)
    return a, b, manifest


def _read(out: Path, path: str) -> dict:
    return json.loads(gzip.decompress((out / path).read_bytes()))


def _record(out: Path, key: str) -> dict:
    return _read(out, web_export.record_shard(key))[key]


def _hosts(out: Path, place: str, operand: str) -> list:
    return _read(out, web_export.hosts_shard(place, operand))[web_export.hosts_key(place, operand)]


def _files(root: Path) -> dict[str, bytes]:
    return {str(p.relative_to(root)): p.read_bytes() for p in sorted(root.rglob("*")) if p.is_file()}


def test_the_export_is_the_same_byte_for_byte_each_time(exported) -> None:
    a, b, _ = exported
    assert _files(a) == _files(b)


def test_the_export_has_a_manifest_a_layout_records_and_host_lists(exported, composer: compose.Composer) -> None:
    out, _, manifest = exported
    assert json.loads((out / "manifest.json").read_text()) == manifest
    assert manifest["format"] == web_export.FORMAT
    assert manifest["version"].endswith(f"-sans-{Path(compose_layout.LAYOUT_FILE).stem}-f{web_export.FORMAT}")
    assert manifest["style"] == "sans" and manifest["constants"]["HEAVY"] == compose.STYLES["sans"].heavy
    assert [f["licence"] for f in manifest["licences"]["outlines"]["fonts"]] == ["SIL OFL 1.1"] * 3
    assert manifest["files"]["licences"] == ["OFL.txt", "MIT-hfhchan-ids.txt", "MIT-yi-bai-ids.txt"] and not (out / "CC0.txt").exists()
    assert manifest["composer"]["layout_file"] == compose_layout.LAYOUT_FILE
    assert manifest["constants"]["STRETCH"] == compose.STRETCH and manifest["constants"]["HOST_SNAP"] == compose.HOST_SNAP
    assert manifest["constants"]["SHARES"]["⿳,3"] == list(compose.SHARES[("⿳", 3)])
    assert manifest["files"]["records"]["files"] == len(list((out / "g").glob("*/*.json")))
    assert manifest["files"]["hosts"]["files"] == len(list((out / "p").glob("*.json")))
    assert manifest["pack"]["shards"] == web_export.SHARDS and manifest["pack"]["commit"]
    # Each shard holds exactly the per-key files whose hash starts with its name, under their keys, sorted.
    for folder, kind in (("g", "records"), ("p", "hosts")):
        work = sorted(p.stem for p in (out / ".work" / folder).glob("*/*.json"))
        held = []
        for f in sorted((out / folder).rglob("*.json")):
            raw = gzip.decompress(f.read_bytes())
            entries = json.loads(raw)
            assert list(entries) == sorted(entries) and all(web_export.key_hash(key).startswith(f.stem) for key in entries)
            assert len(f.stem) == web_export.SHARD_DIGITS[folder] and raw == web_export._dump(entries)
            assert str(f.relative_to(out)) == web_export.shard_file(folder, f.stem)
            held += [web_export.key_hash(key) for key in entries]
        assert sorted(held) == work and manifest["files"][kind]["entries"] == len(work)
    # A record is filed under its key and does not repeat it.
    assert all("k" not in record for f in (out / "g").rglob("*.json") for record in json.loads(gzip.decompress(f.read_bytes())).values())
    layout = json.loads((out / "layout.json").read_text())
    assert layout["dtype"] in web_export.LAYOUT_DTYPES and len(layout["seeds"]) == compose_layout.SEEDS
    assert layout["features"]["per_input"] == layout["seeds"][0][0]["shape"][0]

    record = lambda key: _record(out, key)
    assert record("⿰亻可")["e"] == "何"
    ren = record("亻")
    glyph = composer.font.glyph("亻")
    (_, light, heavy), = web_export.decode_part(ren["G"])[:1]
    assert np.abs(light - glyph.contours[0].light).max() <= 0.5 / web_export.QUANT
    assert np.abs(heavy - glyph.contours[0].heavy).max() <= 1 / web_export.QUANT
    # P names exactly the places with a host list for the key.
    listed_places: dict[str, set] = {}
    for f in (out / "p").glob("*.json"):
        for filed in json.loads(gzip.decompress(f.read_bytes())):
            place, operand = filed.split("\t")
            listed_places.setdefault(operand, set()).add(place)
    for key in ("亻", "可", "何", "王"):
        places = record(key).get("P", [])
        assert places == sorted(places) and set(places) == listed_places.get(key, set())
    assert record("可")["P"] == ["L", "⿵1"]
    # A list holds every index entry, in the index's order, each with its cut or null.
    index, _ = composer._index
    hosts = _hosts(out, "L", "可")
    assert [h["r"] for h in hosts] == list(range(len(index[("L", "可")])))
    for h in hosts:
        char, tree, path, i = index[("L", "可")][h["r"]]
        assert (h["h"], h["i"], h["d"]) == (char, i, len(path)) and {"op", "ok", "si", "v", "j", "c"} <= set(h)
        cut = composer._host_node(char, tree, path)
        assert (h["c"] is None) == (cut is None)
        if cut is not None:
            contours = composer.font.glyph(char).contours
            assert [contours[k] for k in h["c"]["k"]] == cut.pieces[i].contours
            assert h["c"]["b"] == [round(float(v), 2) for v in cut.pieces[i].box]
            assert "p" not in h["c"]
            # The host's glyph is exported, for the port to draw a chosen piece from.
            assert "G" in record(char)
    # The layout read back from its record lays out 何 as the model does.
    table = composer.layout.tables["all"]
    x = [1.0 if op == "⿰" else 0.0 for op in compose_layout.OPS]
    for i, kid in enumerate(("亻", "可")):
        r = record(kid)
        mean, spread, n = r["u"]["L" if i == 0 else "R"]
        x += [*(np.array(mean) / 1000), *(np.array(spread) / 100), np.log1p(n) / 5, np.log1p(r["o"]) / 3, *r["f"]]
    got = web_export.predict(web_export.layout_runs(layout), np.array(x))
    want = np.array([v for box in composer.layout.predict(composer, "⿰", ["亻", "可"]) for v in box])
    assert np.abs(got - want).max() < 2.0
    assert table.counts[("L", "亻")] == record("亻")["u"]["L"][2]


def test_the_manifest_carries_every_licence_notice(exported) -> None:
    _, _, manifest = exported
    licences = manifest["licences"]
    assert licences["code"]["licence"] == "MIT"
    fonts = licences["outlines"]["fonts"]
    assert licences["outlines"]["licence"] == "SIL OFL 1.1" and len(fonts) == 3
    assert fonts[0]["name"] == "Noto Sans CJK JP" and "Adobe" in fonts[0]["copyright"]
    assert {f["name"] for f in fonts[1:3]} == {"Plangothic P1", "Plangothic P2"} and all(f["licence"] == "SIL OFL 1.1" and f["copyright"] for f in fonts[1:3])
    assert licences["cuts"]["licence"] == "CC BY-SA 3.0" and "Ulrich Apel" in licences["cuts"]["attribution"]


def test_a_sequence_a_character_draws_carries_what_the_layout_reads_and_its_character_its_glyph(
        exported, composer: compose.Composer) -> None:
    out, _, _ = exported
    seq, char = _record(out, "⿰亻可"), _record(out, "何")
    assert seq["e"] == "何" and "G" in char and char["s"] == "⿰亻可"
    # The layout reads a sequence through the character it describes; its ink sums its operands.
    assert seq["o"] == compose_layout.outlines(composer, "⿰亻可") == char["o"]
    assert seq["f"] == char["f"] and any(seq["f"])
    assert seq["ink"] == round(composer.ink(compose.parse("⿰亻可")), 1)
    wang = _wang(composer)
    assert _record(out, wang)["e"] == "王" and "𤣩" in _record(out, "王")["a"]["L"] and "G" in _record(out, "王")


def test_the_licence_texts_and_every_source_ship_with_the_export(exported) -> None:
    out, _, manifest = exported
    ofl = (out / "OFL.txt").read_text()
    assert "SIL OPEN FONT LICENSE Version 1.1" in ofl and "PERMISSION & CONDITIONS" in ofl
    assert all(font["copyright"] in ofl for font in manifest["licences"]["outlines"]["fonts"])
    assert manifest["licences"]["outlines"]["texts"] == ["OFL.txt"]
    assert "'Source'" in manifest["licences"]["outlines"]["note"] and "Plangothic declares no Reserved Font Name" in manifest["licences"]["outlines"]["note"]
    assert "Henry Chan" in (out / "MIT-hfhchan-ids.txt").read_text()
    assert "Yi Bai" in (out / "MIT-yi-bai-ids.txt").read_text()
    covered = {field for source in manifest["licences"]["sources"] for field in source["fields"]}
    assert {"s", "e", "a", "at", "hand", "p/ hosts[].c.kv", "p/ hosts[].hd"} <= covered
    assert set(manifest["files"]["licences"]) == {"OFL.txt", "MIT-hfhchan-ids.txt", "MIT-yi-bai-ids.txt"}


def test_a_serif_export_names_its_style_and_ships_each_fonts_licence(tmp_path) -> None:
    from han_compose import kanjivg_cuts
    from han_compose.vocab import cache_root

    style = compose.STYLES["serif"]
    layout = cache_root() / "compose" / compose_layout.layout_file("serif")
    if not layout.exists() or not all((cache_root() / "fonts" / s.file).exists() for s in (style.font, *style.fallbacks)):
        pytest.skip("The serif fonts or the serif layout model are not cached.")
    c = compose.Composer(compose.Font.of("serif"), compose.japanese_sequences())
    c.layout = compose_layout.LayoutModel.load(layout)
    c.kvg = kanjivg_cuts.Cutter(c)
    manifest = web_export.export(c, tmp_path, only={"亻", "可", "何", "⿰亻可", "𠉀", "𬺢"}, pairs={("L", "可")}, log=lambda _: None)
    assert manifest["style"] == "serif" and manifest["composer"]["layout_file"] == "compose-layout-v4-serif.npz"
    assert manifest["weighted"] is True and manifest["heavy"] == style.heavy
    assert "-serif-compose-layout-v4-serif-f" in manifest["version"]
    assert set(manifest["composer"]["font_sha256"]) == {s.file for s in (style.font, *style.fallbacks)}
    assert manifest["files"]["licences"] == ["OFL.txt", "CC0.txt", "MIT-hfhchan-ids.txt", "MIT-yi-bai-ids.txt"]
    ofl = (tmp_path / "OFL.txt").read_text()
    assert "Noto Serif CJK JP" in ofl and "WenJin Mincho" in ofl and "Jigmo" not in ofl
    for holder in ("Tamcy", "Shanggu Fonts", "But Ko", "CMEX", "Night Koo"):
        assert holder in ofl
    assert "CC0 1.0 Universal" in (tmp_path / "CC0.txt").read_text() and "Jigmo" in (tmp_path / "CC0.txt").read_text()
    assert manifest["constants"]["GROW_Y"] > 0 and manifest["constants"]["STEM_CURVE"] == [list(v) for v in style.stem_curve]
    for ch in ("𠉀", "𬺢"):
        rec = _record(tmp_path, ch)
        assert rec["G"]["v"] == 0 and rec["G"]["p"] and rec["G"]["w"]


def test_parity_sets_are_written_apart_and_only_the_injected_one_joins_the_export(exported) -> None:
    out, _, manifest = exported
    injected = json.loads((out / "parity.json").read_text())
    held = json.loads((out / "parity-held-out.json").read_text())
    assert injected["set"] == "injected" and held["set"] == "held_out"
    assert {r["c"] for r in injected["rows"]}.isdisjoint(r["c"] for r in held["rows"])
    for row in injected["rows"] + held["rows"]:
        assert len(row["face"]) == 4 and row["c"] in row["x"]
    assert manifest["files"]["parity"]["held_out"]["hosts_injected"] is False
    assert set(manifest["not_exported"]) >= {"_template", "_transplant", "_overlays(None)"}
    assert not {"_kin_outer", "_upper"} & set(manifest["not_exported"])
    stats = manifest["files"]["parity"]["held_out"]["stats"]
    assert "hosts_in_export" in stats and "hosts_same_piece" in stats and stats["hosts_same_piece"] <= stats["hosts_in_export"]


def test_an_export_without_parity_removes_stale_parity_files(composer: compose.Composer, tmp_path: Path) -> None:
    (tmp_path / "parity.json").write_text("{}")
    (tmp_path / "parity-held-out.json").write_text("{}")
    web_export.export(composer, tmp_path, only={"王"}, pairs={("L", "王")}, log=lambda _: None)
    assert not (tmp_path / "parity.json").exists() and not (tmp_path / "parity-held-out.json").exists()


def test_a_rerun_of_the_same_version_keeps_the_files_a_stopped_run_wrote(composer: compose.Composer, tmp_path: Path) -> None:
    out, root = tmp_path / "out", tmp_path / "checkout"
    root.mkdir()
    # A commit to resume from: an unknown one never resumes.
    for args in (["init", "-q"], ["-c", "user.email=a@b", "-c", "user.name=a", "commit", "-q", "--allow-empty", "-m", "x"]):
        subprocess.run(["git", "-C", str(root), *args], check=True)
    options = {"only": {"王"}, "pairs": {("L", "王")}, "root": root, "log": lambda _: None}
    web_export.export(composer, out, **options)
    assert (out / ".complete").exists()
    before = _files(out)
    kept, lost = out / web_export.hosts_work("L", "王"), out / web_export.record_work("王")
    kept.write_bytes(gzip.compress(b'{"place":"L","operand":"\\u738b","hosts":[]}', mtime=0))
    lost.write_bytes(lost.read_bytes()[:20])  # truncated: read as missing
    web_export.export(composer, out, **options)
    after = _files(out)
    assert after[str(lost.relative_to(out))] == before[str(lost.relative_to(out))]
    assert after[web_export.record_shard("王")] == before[web_export.record_shard("王")]
    # The kept work file is what the rebuilt shard holds.
    assert _hosts(out, "L", "王") == []
    # Another key set starts afresh, and so does an unknown commit.
    web_export.export(composer, out, **{**options, "only": {"王", "可"}})
    assert _hosts(out, "L", "王")
    kept.write_bytes(gzip.compress(b'{"place":"L","operand":"\\u738b","hosts":[]}', mtime=0))
    web_export.export(composer, out, **{**options, "root": tmp_path / "not-a-checkout"})
    assert _hosts(out, "L", "王")


def test_the_identity_table_holds_every_sequence_and_the_character_each_describes(exported) -> None:
    out, _, manifest = exported
    data = (out / web_export.IDENTITY).read_bytes()
    sequences, described, plain = web_export.read_identity(json.loads(data))
    records = {key: record for f in (out / "g").rglob("*.json")
               for key, record in json.loads(gzip.decompress(f.read_bytes())).items()}
    assert sequences == {key: record["s"] for key, record in records.items() if "s" in record}
    assert described == {key: record["e"] for key, record in records.items() if "e" in record}
    assert described["⿰亻可"] == "何" and sequences["何"] == "⿰亻可"
    # Every other key with a record is listed as plain, so the table says whether a key has one.
    assert plain == {key for key, record in records.items() if "s" not in record and "e" not in record}
    assert plain and not plain & (set(sequences) | set(described))
    assert manifest["files"]["identity"] == {"path": "identity.json", "bytes": len(data), "gzip": len(gzip.compress(data, 9, mtime=0)),
                                             "characters": len(sequences), "sequences": len(described), "plain": len(plain)}


def test_the_identity_table_names_only_what_the_listing_does_not_imply() -> None:
    # 甲 and 乙 are written alike and the sequence describes 甲, so the table names it; 丙's sequence
    # describes nothing; 言 is one character describing another.
    sequences = {"甲": "⿰木口", "乙": "⿰木口", "丙": "⿱三永"}
    described = {"⿰木口": "甲", "言": "訁"}
    table = web_export.identity(sequences, described, {"木", "口"})
    assert table == {"characters": "丙\n乙\n甲", "sequences": "⿱三永\n⿰木口\n⿰木口", "e": {"⿰木口": "甲", "言": "訁"}, "plain": "口\n木", "undrawn": "丙"}
    assert web_export.read_identity(table) == (sequences, described, {"木", "口"})
    # Where the sequence describes the earlier of the two, the table says so.
    assert web_export.identity(sequences, {"⿰木口": "乙"})["e"] == {"⿰木口": "乙"}
    assert web_export.read_identity(web_export.identity({}, {})) == ({}, {}, set())
    # A table that names no character for a shared sequence: the most common one is meant.
    older = {"characters": "虔\n𪪐", "sequences": "⿸虍文\n⿸虍文", "e": {}, "plain": ""}
    assert web_export.read_identity(older)[1] == {"⿸虍文": "虔"}


def _folder(out: Path, records: dict[str, dict]) -> dict:
    """A packed folder holding `records` and nothing else: enough of one for `pack` to work on."""
    for key, record in records.items():
        web_export._write_gzip(out / web_export.record_work(key), {"k": key, **record})
    (out / ".work" / "p").mkdir(parents=True, exist_ok=True)
    version = f"abc-sans-layout-f{web_export.FORMAT}"
    (out / "manifest.json").write_text(json.dumps({"format": web_export.FORMAT, "version": version, "files": {"records": {}, "hosts": {}}}))
    return web_export.pack(out, root=out, log=lambda _: None)


def _pend(out: Path, manifest: dict, records: dict[str, dict]) -> None:
    """Leave `records` in the folder as an addition `add` wrote and did not pack."""
    shards = {}
    for key in records:
        shard = out / web_export.record_shard(key)
        data = gzip.decompress(shard.read_bytes()) if shard.exists() else b"{}"
        shards[web_export.record_shard(key)] = {"sha256": hashlib.sha256(shard.read_bytes()).hexdigest() if shard.exists() else None,
                                                "bytes": len(data) if shard.exists() else 0, "entries": len(json.loads(data))}
    for key, record in records.items():
        web_export._write_gzip(out / web_export.record_work(key), {"k": key, **record})
    (out / web_export.PENDING).write_bytes(web_export._dump({
        "shards": shards, "added": {"set": "more", "commit": "abc", "keys": len(records), "probe": 0},
        "keys": sorted(records), "variants": [], **{k: manifest["files"]["records"][k] for k in ("bytes", "entries")}}))


def test_a_packed_addition_joins_the_identity_table(tmp_path: Path) -> None:
    out = tmp_path / "out"
    manifest = _folder(out, {"甲": {"s": "⿰木口"}, "⿰木口": {"e": "甲"}, "木": {"ink": 1}})
    assert web_export.read_identity(json.loads((out / web_export.IDENTITY).read_text())) == ({"甲": "⿰木口"}, {"⿰木口": "甲"}, {"木"})
    # 乙 is written as 甲 is and sorts before it; 丙 brings a sequence of its own; 口 has neither.
    _pend(out, manifest, {"乙": {"s": "⿰木口"}, "丙": {"s": "⿱三永"}, "⿱三永": {"e": "丙"}, "口": {"ink": 2}})
    packed = web_export.pack(out, root=out, log=lambda _: None)
    sequences, described, plain = web_export.read_identity(json.loads((out / web_export.IDENTITY).read_text()))
    assert sequences == {"甲": "⿰木口", "乙": "⿰木口", "丙": "⿱三永"}
    assert described == {"⿰木口": "甲", "⿱三永": "丙"} and plain == {"木", "口"}
    assert packed["files"]["identity"] == {**packed["files"]["identity"], "characters": 3, "sequences": 2, "plain": 2}
    assert packed["files"]["records"]["entries"] == manifest["files"]["records"]["entries"] + 4
    assert _record(out, "丙") == {"s": "⿱三永"} and not (out / web_export.PENDING).exists()


def test_an_addition_left_in_a_folder_of_an_earlier_format_is_named(tmp_path: Path) -> None:
    out = tmp_path / "out"
    manifest = _folder(out, {"木": {"ink": 1}})
    _pend(out, manifest, {"口": {"ink": 2}})
    earlier = {**json.loads((out / "manifest.json").read_text()), "format": web_export.FORMAT - 1}
    (out / "manifest.json").write_text(json.dumps(earlier))
    with pytest.raises(web_export.WorkFileError, match="pack it at the commit that added it"):
        web_export.pack(out, root=out, log=lambda _: None)
    assert (out / web_export.PENDING).exists()


def test_a_flush_that_fails_stops_the_pack(tmp_path: Path, monkeypatch) -> None:
    import ctypes

    class Failing:
        def syncfs(self, fd: int) -> int:
            ctypes.set_errno(5)
            return -1

    monkeypatch.setattr(ctypes, "CDLL", lambda *args, **kwargs: Failing())
    with pytest.raises(OSError):
        web_export._sync_files(tmp_path)


def _as_format_4(out: Path) -> None:
    """Turn a fresh export into what a format-4 one left once its per-key files are under `.work/`:
    no shards, a format-4 manifest with that format's file scheme and per-file sizes, and the
    version below pack's in the manifest, parity files and stamp."""
    import shutil

    old = lambda version: version[: -len(f"-f{web_export.FORMAT}")] + "-f4"
    shutil.rmtree(out / "g")
    shutil.rmtree(out / "p")
    (out / web_export.IDENTITY).unlink()  # a format-4 folder holds no identity table: pack writes it
    (out / "p").mkdir()
    (out / "p" / "fff.json").write_bytes(b"stale")  # pack replaces each folder whole
    manifest = json.loads((out / "manifest.json").read_text())
    manifest["version"], manifest["format"] = old(manifest["version"]), 4
    manifest["paths"] = {
        "records": "g/{hh}/{sha256 hex of the key's UTF-8}.json: a character (with any variation selector) or a whole sequence",
        "hosts": "p/{hh}/{sha256 hex of UTF-8 place + TAB + operand}.json: the host list of an operand (a character or a whole sequence) in a place",
        "hh": "the hash's first two hex digits",
        "encoding": "every file under g/ and p/ is gzip-compressed JSON (mtime 0); serve it with Content-Encoding: gzip or decompress it",
        "missing": "a key or (place, operand) with no file has no record or no host the composer cuts cleanly",
        "rerun": ".export names the version, the layout, font and KanjiVG hashes, the key set and the parity sizes that wrote the folder; a rerun with the same, from a known clean commit, keeps g/ and p/ files and writes only the missing ones; anything else starts afresh. .complete is written last, after manifest.json",
    }
    manifest["record"] = {**manifest["record"], "hosts": "a p/ file: {place, operand, hosts}"}
    del manifest["pack"]
    for kind, folder in (("records", "g"), ("hosts", "p")):
        pairs = [(len(gzip.decompress(path.read_bytes())), path.stat().st_size)
                 for path in (out / ".work" / folder).glob("*/*.json")]
        kept = {k: v for k, v in manifest["files"][kind].items() if k in ("entries_cut", "pieces_with_own_outlines")}
        manifest["files"][kind] = {**web_export._summary(pairs), **kept}
    (out / "manifest.json").write_text(json.dumps(manifest))
    for name in ("parity.json", "parity-held-out.json", ".export"):
        value = json.loads((out / name).read_text())
        value["version"] = old(value["version"])
        (out / name).write_text(json.dumps(value))


def test_pack_brings_a_format_4_folder_whose_files_are_under_work_to_a_fresh_export(exported, tmp_path: Path) -> None:
    import shutil

    a, _, manifest = exported
    out = tmp_path / "out"
    shutil.copytree(a, out)
    _as_format_4(out)
    packed = web_export.pack(out, log=lambda _: None)
    assert packed == manifest and "--exclude '.work/**'" in packed["paths"]["work"]
    fresh, migrated = _files(a), _files(out)
    assert migrated == fresh
    for name in ("manifest.json", "parity.json", "parity-held-out.json", ".export"):
        assert migrated[name] == fresh[name]
    assert json.loads(migrated["parity.json"])["version"] == manifest["version"] == json.loads(migrated[".export"])["version"]


@pytest.mark.parametrize("damage", [b"\x1f\x8b\x08\x00\x00\x00\x00\x00\x00\x03\xff\xff\xff\xff", None],
                         ids=["corrupt", "truncated"])
def test_pack_names_an_unreadable_work_file_and_keeps_the_shards(exported, tmp_path: Path, damage) -> None:
    import shutil

    a, _, _ = exported
    out = tmp_path / "out"
    shutil.copytree(a, out)
    bad = min((out / ".work" / "p").glob("*/*.json"))
    bad.write_bytes(damage if damage is not None else bad.read_bytes()[:20])
    with pytest.raises(web_export.WorkFileError, match=bad.name):
        web_export.pack(out, log=lambda _: None)
    assert {k: v for k, v in _files(out).items() if k[0] in "gp"} == {k: v for k, v in _files(a).items() if k[0] in "gp"}


def test_pack_names_a_work_folder_that_is_not_there(exported, tmp_path: Path) -> None:
    import shutil

    a, _, _ = exported
    out = tmp_path / "out"
    shutil.copytree(a, out)
    shutil.rmtree(out / ".work" / "p")
    with pytest.raises(web_export.WorkFileError, match=r"\.work/p is missing"):
        web_export.pack(out, log=lambda _: None)
    assert {k: v for k, v in _files(out).items() if k[0] in "gp"} == {k: v for k, v in _files(a).items() if k[0] in "gp"}


def test_letters_are_the_alphabetic_letters_and_digits_the_fonts_draw(composer: compose.Composer) -> None:
    found = web_export.letters(composer.font)
    for char in "KOaz09ÄæΩЖあゞアーㇰ가힣ㄱᄀＫ０ｶ":
        assert char in found, char
    for char in "亻 ,.-ᅟᅠㅤﾠ⿰⬚？":
        assert char not in found, char


def _clean_root(tmp_path: Path) -> Path:
    root = tmp_path / "checkout"
    root.mkdir()
    for args in (["init", "-q"], ["-c", "user.email=a@b", "-c", "user.name=a", "commit", "-q", "--allow-empty", "-m", "x"]):
        subprocess.run(["git", "-C", str(root), *args], check=True)
    return root


def test_added_letters_rebuild_only_their_shards(composer: compose.Composer, tmp_path: Path) -> None:
    out, root = tmp_path / "out", _clean_root(tmp_path)
    # 王 has no index data of its own here (no pairs), so the folder holds a record the probe redraws.
    web_export.export(composer, out, only={"王", "何"}, pairs=set(), root=root, log=lambda _: None)
    before = _files(out)
    manifest = json.loads((out / "manifest.json").read_text())
    keys = {"K", "O", "가"}
    dry = web_export.add(composer, out, keys, "letters", root=root, dry_run=True, log=lambda _: None)
    assert dry["new"] == 3 and _files(out) == before
    added = web_export.add(composer, out, keys, "letters", root=root, log=lambda _: None)
    assert not (out / ".complete").exists() and (out / web_export.PENDING).exists()
    changed: list[str] = []
    packed = web_export.pack(out, root=root, log=lambda _: None, changed=changed)
    assert sorted(changed) == sorted({web_export.record_shard(k) for k in keys}) == added["shards"]
    assert not (out / web_export.PENDING).exists()
    after = _files(out)
    # Only the shards the letters fall in, the identity table that lists them and the manifest differ.
    assert {k for k in before.keys() | after.keys() if before.get(k) != after.get(k) and not k.startswith(".")} == {*changed, "manifest.json", web_export.IDENTITY}
    plain = lambda files: web_export.read_identity(json.loads(files[web_export.IDENTITY]))[2]
    assert plain(after) - plain(before) == keys
    assert _record(out, "K")["G"]["p"] and _record(out, "가")["G"]["p"]
    version = manifest["version"] + "+letters"
    assert packed["version"] == version
    assert json.loads((out / ".export").read_text())["version"] == version
    assert packed["added"] == [{"set": "letters", "commit": web_export._version(root)[0], "keys": 3, "probe": added["probe"], "shards": len(changed)}]
    assert packed["files"]["records"]["entries"] == manifest["files"]["records"]["entries"] + 3
    # A full pack of the same work files gives the same shards.
    import shutil

    full = tmp_path / "full"
    shutil.copytree(out, full)
    web_export.pack(full, root=root, log=lambda _: None)
    assert {k: v for k, v in _files(full).items() if k.startswith("g/")} == {k: v for k, v in after.items() if k.startswith("g/")}
    # Adding them again writes nothing and keeps the name.
    (out / ".complete").write_text(version)
    assert web_export.add(composer, out, keys, "letters", root=root, log=lambda _: None)["new"] == 0
    assert json.loads((out / "manifest.json").read_text())["version"] == version
    assert web_export.added_version(version, "letters") == version
    assert web_export.added_version(version, "digits") == version + "+digits"


def test_added_variation_sequences_are_recorded_and_listed(composer: compose.Composer, tmp_path: Path) -> None:
    out, root = tmp_path / "out", _clean_root(tmp_path)
    web_export.export(composer, out, only={"王", "何"}, pairs=set(), root=root, log=lambda _: None)
    assert not (out / web_export.VARIANTS).exists()
    found = web_export.variants(composer.font)
    assert "者\U000E0101" in found and "侮\U000E0101" in found
    # A sequence the font maps to its base character's own glyph is no variant.
    assert all(composer.font._name(key) != composer.font._name(key[0]) for key in found)
    # One sequence is listed for each glyph: U+FE00 draws the same dotted 者, recorded but not listed.
    choices = web_export.variant_choices(composer.font)
    assert "者\U0000FE00" in found - choices and composer.font._name("者\U0000FE00") == composer.font._name("者\U000E0101")
    keys = {"者\U000E0101", "侮\U000E0101", "者\U0000FE00"}
    web_export.add(composer, out, keys, "variants", root=root, log=lambda _: None)
    packed = web_export.pack(out, root=root, log=lambda _: None)
    assert packed["version"].endswith("+variants")
    index = json.loads((out / web_export.VARIANTS).read_text(encoding="utf-8"))
    assert index == {"者": "\U000E0101", "侮": "\U000E0101"}
    assert packed["files"]["variants"]["sequences"] == 2
    assert _record(out, "者\U0000FE00")["G"]["p"] == _record(out, "者\U000E0101")["G"]["p"]
    # The record is the sequence's own glyph, not the plain character's.
    plain = web_export.char_record(composer, "者", [], composer.layout.tables["all"], {})
    assert _record(out, "者\U000E0101")["G"]["p"] != plain["G"]["p"]


def test_a_full_export_lists_the_variation_sequences_it_records(composer: compose.Composer, tmp_path: Path) -> None:
    out = tmp_path / "out"
    manifest = web_export.export(composer, out, only={"王", "者", "者\U000E0101"}, pairs=set(), log=lambda _: None)
    assert json.loads((out / web_export.VARIANTS).read_text(encoding="utf-8")) == {"者": "\U000E0101"}
    assert manifest["files"]["variants"] == {"path": "variants.json", "bytes": (out / "variants.json").stat().st_size, "characters": 1, "sequences": 1}
    assert _record(out, "者\U000E0101")["G"]["p"]


def test_letters_are_not_added_from_another_font_or_a_dirty_tree(composer: compose.Composer, tmp_path: Path) -> None:
    out, root = tmp_path / "out", _clean_root(tmp_path)
    web_export.export(composer, out, only={"王"}, pairs=set(), root=root, log=lambda _: None)
    stamp = json.loads((out / ".export").read_text())
    (out / ".export").write_text(json.dumps({**stamp, "layout_sha256": "0" * 64}))
    with pytest.raises(web_export.AddError, match="layout_sha256"):
        web_export.add(composer, out, {"K"}, "letters", root=root, log=lambda _: None)
    (out / ".export").write_text(json.dumps(stamp))
    with pytest.raises(web_export.AddError, match="clean"):
        web_export.add(composer, out, {"K"}, "letters", root=tmp_path / "not-a-checkout", log=lambda _: None)
    with pytest.raises(web_export.AddError, match="index"):
        web_export.add(composer, out, {"可"}, "letters", root=root, log=lambda _: None)


def test_a_stopped_addition_carries_on_and_packs_every_shard_it_touched(composer: compose.Composer, tmp_path: Path, monkeypatch) -> None:
    out, root = tmp_path / "out", _clean_root(tmp_path)
    web_export.export(composer, out, only={"王"}, pairs=set(), root=root, log=lambda _: None)
    keys = {"K", "O", "가"}
    real, calls = web_export.char_record, []

    def stopping(c, key, *args):
        calls.append(key)
        if key in keys and len([k for k in calls if k in keys]) == 2:
            raise KeyboardInterrupt
        return real(c, key, *args)

    monkeypatch.setattr(web_export, "char_record", stopping)
    with pytest.raises(KeyboardInterrupt):
        web_export.add(composer, out, keys, "letters", root=root, log=lambda _: None)
    monkeypatch.setattr(web_export, "char_record", real)
    assert not (out / ".complete").exists() and (out / web_export.PENDING).exists()
    with pytest.raises(web_export.AddError, match="holds letters"):
        web_export.add(composer, out, keys, "digits", root=root, log=lambda _: None)
    assert web_export.add(composer, out, keys, "letters", root=root, log=lambda _: None)["new"] == 2
    changed: list[str] = []
    packed = web_export.pack(out, root=root, log=lambda _: None, changed=changed)
    assert sorted(changed) == sorted({web_export.record_shard(k) for k in keys})
    assert [(a["keys"], a["shards"]) for a in packed["added"]] == [(3, len(changed))]
    assert packed["version"].endswith(f"-f{web_export.FORMAT}+letters")
    for key in keys:
        assert _record(out, key)["G"]["p"]
    assert not (out / web_export.PENDING).exists()


def test_the_export_lists_overlay_groups_and_records_the_characters_they_draw_from(tmp_path, composer) -> None:
    out = tmp_path / "export"
    web_export.export(composer, out, only={"木", "口"}, log=lambda _: None)
    place = compose.OVERLAY_GROUPS
    shard = json.loads(gzip.decompress((out / web_export.hosts_shard(place, "口木")).read_bytes()))
    groups = shard[web_export.hosts_key(place, "口木")]
    assert groups and all(set(entry["gn"]) == {"木", "口"} and entry["c"]["kv"] == 1 for entry in groups)
    # Every character a group draws from has its glyph in the export, and the components'
    # joined names are no key: they get no record.
    for entry in groups:
        record = json.loads(gzip.decompress((out / web_export.record_shard(entry["h"])).read_bytes()))[entry["h"]]
        assert max(entry["c"]["k"]) < len(record["G"]["p"])
    key_shard = out / web_export.record_shard("口木")
    assert not key_shard.exists() or "口木" not in json.loads(gzip.decompress(key_shard.read_bytes()))
    manifest = json.loads((out / "manifest.json").read_text(encoding="utf8"))
    assert manifest["constants"]["OVERLAY_GROUPS"] == place and manifest["constants"]["OVERLAY_CROSS"] == compose.OVERLAY_CROSS
    # What the drawing takes is among what the export lists.
    taken = {p.origin.removeprefix("instance ") for p in composer.compose("⿻[x]木口")}
    assert taken <= {entry["h"] for entry in groups}


def test_a_characters_record_lists_what_kanjivg_lets_subtraction_take_out(composer) -> None:
    index, _ = composer._index
    places = sorted({place for place, _ in index})
    record = web_export.char_record(composer, "兵", places, composer.layout.tables["all"], {})
    gone = record["G"]["ls"]
    glyph = composer.font.glyph("兵")
    # 兵 has one 丶 and two ㇒: the dot is listed, by its type and by its character; the ㇒ is not.
    assert gone["丶"] == gone["㇔"] and len(gone["丶"]) == 1 and "㇒" not in gone
    # KanjiVG groups the first stroke of 斤 as 丿: that one is listed by the group's name.
    assert len(gone["丿"]) == 1 and set(gone["丿"]) < set(gone["斤"])
    kept = composer.kvg.less("兵", "丶").contours
    assert kept == [c for k, c in enumerate(glyph.contours) if k not in gone["丶"]]
    # What the drawing takes out is what the record lists.
    drawn = composer.compose("㇯兵丶")
    assert [p.origin for p in drawn] == ["glyph 兵"] and drawn[0].part.contours == kept



#: 支 (⿱十又) round 羽 in 翅, the one kin over 又 in ⿺'s enclosing place, with few hosts to cut.
KIN = ("⿺0", "支")


def _finished(composer: compose.Composer, out: Path, pairs: set[tuple[str, str]]) -> dict:
    """A finished folder holding only the host lists of `pairs` (each entry its host and rank), as
    `add_kin` and `pack` read one; its manifest."""
    out.mkdir()
    (out / ".export").write_text(json.dumps(web_export._inputs(composer)))
    shards: dict[str, dict] = {}
    for place, operand in pairs:
        entries = [{"h": e[0], "r": k} for k, e in enumerate(composer._index[0][(place, operand)])]
        shards.setdefault(web_export.hosts_shard(place, operand), {})[web_export.hosts_key(place, operand)] = entries
    for path, lists in shards.items():
        (out / path).parent.mkdir(parents=True, exist_ok=True)
        (out / path).write_bytes(gzip.compress(web_export._dump(lists)))
    (out / "g").mkdir()
    (out / web_export.IDENTITY).write_bytes(web_export._dump(web_export.identity({}, {}, set())))
    manifest = {"format": web_export.FORMAT, "version": f"0-sans-compose-layout-v4-f{web_export.FORMAT}", "style": "sans",
                "files": {"records": {"bytes": 0, "entries": 0}, "hosts": {}},
                "licences": {"cuts": {"note": ""}, "sources": [{"fields": ["hand"], "licence": "CC BY-SA 3.0"}]}}
    (out / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False))
    (out / ".complete").write_text(manifest["version"])
    return manifest


def test_the_kin_table_lists_the_kins_of_the_host_lists_held_and_their_cuts(composer: compose.Composer) -> None:
    lower = web_export.kin_lower(composer, lambda place, operand: (place, operand) == KIN)
    count = len(composer._index[0][KIN])
    assert lower == {"⿺0": {"又": [["支", count]]}} and count >= compose.KIN_OUTER_HOSTS
    table = web_export.kin_table(composer, lower, log=lambda _: None)
    assert (table["KIN_OUTER_HOSTS"], table["KIN_TRIED"], table["KIN_NARROW"]) == (compose.KIN_OUTER_HOSTS, compose.KIN_TRIED, compose.KIN_NARROW)
    cuts = table["cuts"]["⿺0\t支"]
    # Every host KanjiVG and the variable font draw, its 支 cut along KanjiVG into 十 and 又.
    assert cuts and all(h in composer.kvg.entries and composer.font.own(h) for h in cuts)
    entry = {e[0]: e for e in composer._index[0][KIN]}["翅"]
    cut = composer._kin_cut(entry, compose.parse(composer.sequences["支"]))
    at = {id(c): k for k, c in enumerate(composer.font.glyph("翅").contours)}
    assert cuts["翅"] == [[at[id(c)] for c in piece.contours] for piece in cut.pieces]
    # The upper part of each enclosing character over 又 that some host cuts.
    for char, (source, indices) in table["upper"].items():
        part, found = composer._upper(char, compose.parse(composer.sequences[char]))
        contours = composer.font.glyph(source).contours
        assert found == source and [id(contours[k]) for k in indices] == [id(c) for c in part.contours]


def test_the_kin_table_is_added_to_a_folder_exported_without_it(composer: compose.Composer, tmp_path: Path) -> None:
    out, root = tmp_path / "out", _clean_root(tmp_path)
    manifest = _finished(composer, out, {KIN})
    before = _files(out)
    assert web_export.add_kin(composer, out, root=root, dry_run=True, log=lambda _: None) == {"kins": 1, "probe": 1}
    assert _files(out) == before
    assert web_export.add_kin(composer, out, root=root, log=lambda _: None) == {"kins": 1, "probe": 1}
    assert not (out / ".complete").exists() and not (out / web_export.KIN).exists()
    # A run stopped before its table is written does not pack.
    table = (out / web_export.WORK / web_export.KIN).read_bytes()
    (out / web_export.WORK / web_export.KIN).unlink()
    with pytest.raises(web_export.WorkFileError, match="add kin again"):
        web_export.pack(out, root=root, log=lambda _: None)
    assert (out / web_export.PENDING).exists()
    (out / web_export.WORK / web_export.KIN).write_bytes(table)
    # A stopped run carries on from the table it wrote.
    assert web_export.add_kin(composer, out, root=root, log=lambda _: None)["kins"] == 1
    changed: list[str] = []
    packed = web_export.pack(out, root=root, log=lambda _: None, changed=changed)
    assert changed == [] and not (out / web_export.PENDING).exists()
    lower = web_export.kin_lower(composer, lambda place, operand: (place, operand) == KIN)
    data = web_export._dump(web_export.kin_table(composer, lower, log=lambda _: None))
    assert (out / web_export.KIN).read_bytes() == data
    assert packed["files"]["kin"] == {"path": web_export.KIN, "bytes": len(data), "gzip": len(gzip.compress(data, 9, mtime=0)),
                                      "kins": 1, "outers": len(json.loads(data)["upper"])}
    assert packed["paths"]["kin"] == web_export.PATHS["kin"] and packed["version"] == manifest["version"] + "+kin"
    assert packed["added"] == [{"set": "kin", "commit": web_export._version(root)[0], "keys": 1, "probe": 1, "shards": 0}]
    # The pieces are KanjiVG's, credited as its cuts are.
    assert packed["licences"]["sources"][0]["fields"] == ["hand", web_export.KIN] and "kin.json" in packed["licences"]["cuts"]["note"]
    after = _files(out)
    assert {k for k in before.keys() | after.keys() if before.get(k) != after.get(k) and not k.startswith(".")} == {"manifest.json", web_export.KIN}
    # A folder holding its table is left as it is.
    (out / ".complete").write_text(packed["version"])
    assert web_export.add_kin(composer, out, root=root, log=lambda _: None)["kins"] == 0


def test_the_kin_table_is_added_only_over_the_host_lists_of_the_index(composer: compose.Composer, tmp_path: Path) -> None:
    out, root = tmp_path / "out", _clean_root(tmp_path)
    _finished(composer, out, {KIN})
    shard = out / web_export.hosts_shard(*KIN)
    lists = json.loads(gzip.decompress(shard.read_bytes()))
    lists[web_export.hosts_key(*KIN)].reverse()
    shard.write_bytes(gzip.compress(web_export._dump(lists)))
    with pytest.raises(web_export.AddError, match="host list of 支"):
        web_export.add_kin(composer, out, root=root, log=lambda _: None)
    with pytest.raises(web_export.AddError, match="clean"):
        web_export.add_kin(composer, out, root=tmp_path / "not-a-checkout", log=lambda _: None)
    assert not (out / web_export.PENDING).exists()


def test_a_full_pack_publishes_the_kin_table_the_export_wrote(composer: compose.Composer, tmp_path: Path) -> None:
    out = tmp_path / "out"
    _finished(composer, out, set())
    for folder in ("g", "p"):
        (out / web_export.WORK / folder).mkdir(parents=True)
    (out / web_export.WORK / web_export.KIN).write_bytes(b'{"cuts":{},"upper":{}}')
    packed = web_export.pack(out, log=lambda _: None)
    assert (out / web_export.KIN).read_bytes() == b'{"cuts":{},"upper":{}}'
    assert packed["files"]["kin"]["kins"] == 0 and packed["paths"]["kin"] == web_export.PATHS["kin"]


def test_export_includes_sequences_for_characters_absent_from_font(tmp_path: Path) -> None:
    # A character in composer.sequences with no glyph in the font (e.g. 実 in Woodblock) still gets
    # its IDS exported into identity.json so the browser engine can compose it from its parts.
    from han_compose.vocab import cache_root

    style = compose.STYLES["woodblock"]
    font = cache_root() / "fonts" / style.font.file
    layout = cache_root() / "compose" / compose_layout.layout_file("woodblock")
    if not font.exists() or not layout.exists():
        pytest.skip("The woodblock font or layout model is not cached.")
    c = compose.Composer(compose.Font.of("woodblock"), compose.japanese_sequences())
    c.layout = compose_layout.LayoutModel.load(layout)
    assert not c.font.has("実") and c.sequences["実"] == "⿱宀⿱一夫"
    web_export.export(c, tmp_path, only={"実", "宀", "一", "夫"}, pairs=set(), workers=1, log=lambda _: None)
    rec = _record(tmp_path, "実")
    assert rec["s"] == "⿱宀⿱一夫" and "G" not in rec
    table = json.loads((tmp_path / web_export.IDENTITY).read_text())
    assert "実" in table.get("undrawn", "") and "⿱宀⿱一夫" not in table["e"]
    sequences, described, _ = web_export.read_identity(table)
    assert sequences["実"] == "⿱宀⿱一夫" and "⿱宀⿱一夫" not in described


def test_two_exports_that_draw_alike_compare_the_same_whatever_their_version(exported, tmp_path: Path) -> None:
    a, b, _ = exported
    renamed = tmp_path / "renamed"
    shutil.copytree(b, renamed)
    manifest = json.loads((renamed / "manifest.json").read_text(encoding="utf-8"))
    manifest["version"] = "0123456789ab" + manifest["version"][12:]
    manifest["composer"]["commit"] = "0123456789ab"
    (renamed / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
    report = web_export.compare(a, renamed)
    assert report["same"] and report["files"] == []
    assert report["records"]["same"] == manifest["files"]["records"]["entries"]
    assert report["hosts"]["same"] == manifest["files"]["hosts"]["entries"]


def test_a_changed_record_and_a_changed_layout_are_named(exported, tmp_path: Path) -> None:
    a, b, _ = exported
    changed = tmp_path / "changed"
    shutil.copytree(b, changed)
    shard = changed / web_export.record_shard("可")
    records = json.loads(gzip.decompress(shard.read_bytes()))
    records["可"]["ink"] += 1
    shard.write_bytes(gzip.compress(json.dumps(records).encode(), 9, mtime=0))
    (changed / "layout.json").write_text("{}", encoding="utf-8")
    report = web_export.compare(a, changed)
    assert not report["same"]
    assert report["files"] == ["layout.json"]
    assert report["records"]["changed"] == 1 and report["records"]["changed_keys"] == ["可"]
    assert report["hosts"]["changed"] == 0


def test_a_commit_the_browser_engine_keys_drawing_data_by_is_a_difference(exported, tmp_path: Path, monkeypatch) -> None:
    a, b, _ = exported
    renamed = tmp_path / "keyed"
    shutil.copytree(b, renamed)
    manifest = json.loads((renamed / "manifest.json").read_text(encoding="utf-8"))
    manifest["composer"]["commit"] = "0123456789ab"
    (renamed / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
    monkeypatch.setattr(web_export, "_commit_keyed", lambda: {"0123456789ab": {"⿰亻可": [0, 0, 900, 900]}})
    report = web_export.compare(a, renamed)
    assert not report["same"] and report["files"] == ["manifest.json"]


def test_the_host_places_a_manifest_lists_are_compared(exported, tmp_path: Path) -> None:
    a, b, _ = exported
    listed = tmp_path / "listed"
    shutil.copytree(b, listed)
    manifest = json.loads((listed / "manifest.json").read_text(encoding="utf-8"))
    manifest["files"]["hosts"]["places"] = ["L\t可"]
    (listed / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
    assert web_export.compare(a, listed)["files"] == ["manifest.json"]
