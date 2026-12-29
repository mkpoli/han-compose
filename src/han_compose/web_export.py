"""Everything a browser port of the composer needs to draw a sequence, written as static files.

`export` writes into one folder:

- `manifest.json`: the export's version (composer commit, style and layout file), the constants the
  composer draws with, the file scheme, the files' sizes, and the licence notices;
- `layout.json`: the learned layout's model on every character ("all", `SEEDS` networks), its
  weights quantized (`LAYOUT_DTYPES`), with the feature definition;
- `identity.json`: every character's sequence, the character each sequence describes and every
  other key that has a record, in one table, so a port finding what a description names reads no
  record for it;
- `g/<hh>/<hhhh>.json`: the records of the keys (characters and sequences) whose SHA-256 starts with
  `hhhh`, by key: a key's glyph outlines at weight 400 and the move to the style's heavy weight, its
  ink, its shape features and the layout table's statistics, its positional forms;
- `p/<hhh>.json`: the host lists of the (place, operand)s whose SHA-256 of place + TAB + operand
  starts with `hhh`, by place + TAB + operand: the pieces host characters give that operand there,
  every host `Composer._ranked`, `_instance` and the kin and facing places may weigh, each cut by the
  composer (along KanjiVG's groups where it can);
- `kin.json`: for an enclosing part no host draws in its place, the kins `Composer._kin` weighs and
  their hosts' cuts along KanjiVG, and the upper parts `_upper` cuts (`kin_table`);
- `siblings.json`: the characters `Composer._sibling_for_group` takes frames from, each cut into the
  operands of its sequence (`sibling_table`).

A record shard is named by the hash's first four hex digits (65,536 shards, a few records each) and
a host-list shard by its first three (4,096). Every file under `g/` and `p/` is gzip-compressed
JSON. A drawing reads the records of its own keys and of the hosts it cuts, so a shard holds little
beyond the record asked for.

Workers write one file per record and per host list under `.work/` (`.work/g/<hh>/<sha256>.json`,
`.work/p/<hh>/<sha256>.json`), which a stopped run resumes from; `pack` builds the shards from them.
`.work/` is never published.

With `parity`, a fixed sample of compound jōyō kanji is drawn from their sequences as a sequence no
character draws would be (each without itself and its twins, `reuse` off, the model on everything)
into `parity.json`, as reference drawings a port is checked against; every host piece those
drawings used joins the export. With `held_out`, more are drawn into `parity-held-out.json`, whose
hosts do not.

The browser engine (`js/`) reads this format and nothing else; `js/tests/parity.test.js` draws the
parity sets from an export and compares them with these drawings.
"""

from __future__ import annotations

import base64
import gzip
import hashlib
import json
import random
import subprocess
import zlib
from collections import Counter
from collections.abc import Iterable
from pathlib import Path

import numpy as np

from . import compose as C
from . import compose_layout as L
from .variant_witness import cut_completeness_ok, variant_witness_ok
from . import kanjivg_cuts as K

#: The export's own format; a change to any file's shape makes a new one. 4 is the style-aware
#: manifest without shards; 5 packs the records and host lists into shards; 6 adds the optional
#: `G.sg` stroke groups; 7 names a shard's entries by key, packs the records a few to a shard and
#: adds the identity table.
FORMAT = 7
#: A shard is named by the first hex digits of its keys' hash: this many for each folder. A drawing
#: reads a few dozen records out of some 200,000, each from another shard, so a record shard holds
#: only a few; a host list is read whole and its shard holds a dozen.
SHARD_DIGITS = {"g": 4, "p": 3}
SHARDS = {folder: 16 ** digits for folder, digits in SHARD_DIGITS.items()}
#: Every character's sequence and the character each sequence describes.
IDENTITY = "identity.json"
#: The per-key files workers write, under the output folder.
WORK = ".work"
#: The variation sequences the folder holds records for, by base character.
VARIANTS = "variants.json"
#: The kin table (`kin_table`): what drawing an enclosing part as its kin's reads beyond the host lists.
KIN = "kin.json"
SIBLINGS = "siblings.json"
#: Outline coordinates are stored as int16 in units of 1 / `QUANT` font unit.
QUANT = 4
#: Layout weights: int8 with a scale per output column when its boxes stay within `INT8_TOLERANCE`
#: font units of the float32 model's on the check sample, else float16.
LAYOUT_DTYPES = ("int8", "float16")
INT8_TOLERANCE = 1.0
#: Sequences the int8 check predicts.
CHECK_SAMPLE = 400

KANJIVG_NOTICE = "KanjiVG, Copyright (C) 2009-2013 Ulrich Apel, CC BY-SA 3.0, https://kanjivg.tagaini.net/"
#: What the manifest says of the cuts read from KanjiVG.
CUTS_NOTE = ("A host-list entry whose cut has kv 1 (p/ hosts[].c.kv) is cut along KanjiVG's component groups, as is every piece "
             "kin.json names, and a drawing that uses one adapts KanjiVG's data: it is shared alike under CC BY-SA 3.0 with this "
             "notice. The hand forms (hand) are read from KanjiVG's stroke types and carry the same licence.")


def key_hash(key: str) -> str:
    """The SHA-256 of a key's UTF-8, in hex."""
    return hashlib.sha256(key.encode("utf-8")).hexdigest()


def hosts_hash(place: str, operand: str) -> str:
    """The SHA-256 a (place, operand)'s host list is filed under: of place + TAB + operand."""
    return key_hash(f"{place}\t{operand}")


def shard_file(folder: str, h: str) -> str:
    """The shard of `folder` holding the key hashed `h`. Record shards sit in a folder of their
    first two digits, so no folder lists 65,536 files."""
    name = h[:SHARD_DIGITS[folder]]
    return f"g/{name[:2]}/{name}.json" if folder == "g" else f"p/{name}.json"


def record_shard(key: str) -> str:
    """The shard holding a key's record: `g/<hh>/<first four hex digits>.json`."""
    return shard_file("g", key_hash(key))


def hosts_shard(place: str, operand: str) -> str:
    """The shard holding a (place, operand)'s host list: `p/<first three hex digits>.json`."""
    return shard_file("p", hosts_hash(place, operand))


def hosts_key(place: str, operand: str) -> str:
    """What a host list is filed under in its shard: place + TAB + operand."""
    return f"{place}\t{operand}"


def record_work(key: str) -> str:
    """The file a worker writes a key's record to: `.work/g/<hh>/<sha256 hex>.json`."""
    h = key_hash(key)
    return f"{WORK}/g/{h[:2]}/{h}.json"


def hosts_work(place: str, operand: str) -> str:
    """The file a worker writes a (place, operand)'s host list to: `.work/p/<hh>/<sha256 hex>.json`."""
    h = hosts_hash(place, operand)
    return f"{WORK}/p/{h[:2]}/{h}.json"


def _b64(array: np.ndarray) -> str:
    return base64.b64encode(np.ascontiguousarray(array).astype(array.dtype.newbyteorder("<")).tobytes()).decode()


def _ops(ops: list[tuple[str, int, bool]]) -> str:
    """Pen commands as letters: M, L, or Q with its point count and `*` when the contour closes on an
    implied point (TrueType's all-off-curve contour), as `compose._segments` reads them."""
    out = []
    for op, n, implied in ops:
        if op == "moveTo":
            out.append("M")
        elif op == "lineTo":
            out.append("L")
        elif op == "qCurveTo":
            out.append(f"Q{n}" + ("*" if implied else ""))
        else:
            raise ValueError(f"{op} outlines are not exported.")
    return "".join(out)


def _r(values: Iterable[float], digits: int = 2) -> list[float]:
    return [round(float(v), digits) for v in values]


def part_record(part: C.Part) -> dict:
    """A part's outlines: its box, and per contour its pen commands, its points at weight 400 and
    their move to the heavy weight (`HEAVY` in the constants), int16 in 1 / `QUANT` units, little-endian, x and y interleaved (an
    outline outside int16's range is refused). A part a fallback font or a static face draws carries the stroke width measured on its glyph (`Contour.width`), and one a fallback draws is marked `f` (another design than the style's font) or `k` (the same design)."""
    contours = []
    for c in part.contours:
        light, heavy = np.round(c.light * QUANT), np.round(c.heavy * QUANT)
        if min(light.min(), heavy.min()) < -32768 or max(light.max(), heavy.max()) > 32767 or abs(heavy - light).max() > 32767:
            raise ValueError(f"An outline at {part.box} does not fit int16 at 1/{QUANT} unit.")
        light, heavy = light.astype(np.int16), heavy.astype(np.int16)
        contours.append([_ops(c.ops), _b64(light.ravel()), _b64((heavy - light).ravel())])
    out = {"b": _r(part.box), "p": contours}
    if part.contours and part.contours[0].width is not None:
        out["w"] = _r(part.contours[0].width)
    if part.contours and part.contours[0].foreign:
        out["f"] = 1
    if part.contours and part.contours[0].kindred:
        out["k"] = 1
    return out


def outline_digest(contours: list) -> str:
    """The SHA-256 of a part record's pen commands and weight-400 points (`part_record(...)["p"]`
    without the heavy deltas), as compact JSON: names a glyph by the font's own outline, whatever
    the heavy weight grown from it."""
    light = [[ops, points] for ops, points, *_ in contours]
    return hashlib.sha256(json.dumps(light, separators=(",", ":")).encode()).hexdigest()


def decode_part(record: dict) -> list[tuple[str, np.ndarray, np.ndarray]]:
    """A part record read back: per contour its commands, its light points and its heavy points."""
    out = []
    for ops, light, delta in record["p"]:
        lo = np.frombuffer(base64.b64decode(light), dtype="<i2").astype(float).reshape(-1, 2)
        d = np.frombuffer(base64.b64decode(delta), dtype="<i2").astype(float).reshape(-1, 2)
        out.append((ops, lo / QUANT, (lo + d) / QUANT))
    return out


def _version(root: Path) -> tuple[str, bool]:
    def git(*args: str) -> str:
        try:
            return subprocess.run(["git", "-C", str(root), *args], capture_output=True, text=True, check=False).stdout.strip()
        except OSError:
            # No git on PATH: the commit is unknown, which no rerun resumes.
            return ""

    commit = git("rev-parse", "--short=12", "HEAD") or "unknown"
    dirty = bool(git("status", "--porcelain", "--", "src", "scripts", "data"))
    return commit, dirty


LICENCE_URLS = {C.OFL: "https://openfontlicense.org/open-font-license-official-text/",
                "CC0 1.0": "https://creativecommons.org/publicdomain/zero/1.0/",
                C.OGL: "https://data.gov.tw/license",
                C.MIT: "https://opensource.org/licenses/MIT"}
#: The licence texts an export carries, by licence, from `data/licences/`. The MIT text is Nôm Na
#: Tống's licence file, with its copyright line.
LICENCE_TEXTS = {C.OFL: ("OFL.txt", "OFL-1.1.txt"), "CC0 1.0": ("CC0.txt", "CC0-1.0.txt"),
                 C.OGL: ("OGL.txt", "OGL-1.0.txt"), C.MIT: ("MIT.txt", "MIT-NomNaTong.txt")}


def _font_notice(path: Path, licence: str) -> dict:
    from fontTools.ttLib import TTFont

    names = TTFont(path, lazy=True)["name"]
    name = lambda i: str(names.getName(i, 3, 1, 0x409) or "")
    return {"name": name(1), "version": name(5).split(";")[0], "copyright": name(0), "trademark": name(7),
            "licence": licence, "licence_url": LICENCE_URLS[licence], "file": path.name}


def rooms(composer: C.Composer) -> dict[str, list[float]]:
    """Operator TAB enclosing part → the room that part's own characters give what they enclose, as
    shares of the enclosing part's box (`Composer._enclosed_share`): what a port moves an enclosed
    part with no host into. Only the parts enough characters are written round."""
    out = {}
    for op, outer in sorted(composer._written_round):
        share = composer._enclosed_share(op, outer)
        if share is not None:
            out[f"{op}\t{outer}"] = [round(v, 4) for v in share]
    return out


def constants(composer: C.Composer) -> dict:
    """Every module constant of `compose` the composer draws with, by name, the style's (`STEM_CURVE`,
    `HEAVY`, `GROW_Y`), and the font's stems and face: (width at 400, width at heavy) of 丨 across x
    and 一 across y."""
    out = {}
    for name in dir(C):
        if not name.isupper() or name.startswith("_") or name.endswith(("_URL", "_SHA256", "_FILE")) or name in ("STYLES", "DEFAULT_STYLE", "OFL", "OGL", "MIT"):
            continue
        value = getattr(C, name)
        if isinstance(value, (frozenset, set)):
            value = sorted(value)
        elif isinstance(value, dict):
            value = {",".join(map(str, k)) if isinstance(k, tuple) else str(k): (list(v) if isinstance(v, tuple) else v)
                     for k, v in value.items()}
        elif isinstance(value, tuple):
            value = [list(v) if isinstance(v, tuple) else v for v in value]
        elif not isinstance(value, (int, float, str)):
            continue
        out[name] = value
    style = composer.font.style
    out["STEM_CURVE"] = [list(v) for v in style.stem_curve]
    out["FACING_LEAST"] = list(style.facing_least)
    out["HEAVY"] = style.heavy
    if style.part_stems is not None:
        out["PART_STEMS"] = list(style.part_stems)
    if style.part_spread is not None:
        out["PART_SPREAD"] = list(style.part_spread)
    out["STATIC"] = bool(composer.font.static)
    out["GROW_Y"] = round(composer.font.grow_y, 3)
    out["stem"] = [_r(s, 3) for s in composer.font.stem]
    out["face"] = _r(composer.face)
    return out


# ------------------------------------------------------------------ the layout
def _quantize(weights: np.ndarray, dtype: str) -> dict:
    if dtype == "float16":
        return {"shape": list(weights.shape), "data": _b64(weights.astype(np.float16))}
    scale = np.maximum(np.abs(weights).max(axis=0), 1e-12) / 127
    q = np.clip(np.round(weights / scale), -127, 127).astype(np.int8)
    return {"shape": list(weights.shape), "data": _b64(q), "scale": _b64(scale.astype(np.float32))}


def _dequantize(record: dict) -> np.ndarray:
    shape = record["shape"]
    if "scale" in record:
        q = np.frombuffer(base64.b64decode(record["data"]), dtype=np.int8).astype(np.float32).reshape(shape)
        return q * np.frombuffer(base64.b64decode(record["scale"]), dtype="<f4")
    return np.frombuffer(base64.b64decode(record["data"]), dtype="<f2").astype(np.float32).reshape(shape)


def layout_runs(layout: dict) -> list[list[np.ndarray]]:
    """`layout.json`'s networks read back as (weights, bias) arrays per layer, as `LayoutModel` holds them."""
    return [[_dequantize(a) if isinstance(a, dict) else np.frombuffer(base64.b64decode(a), dtype="<f4")
             for a in run] for run in layout["seeds"]]


def predict(runs: list[list[np.ndarray]], x: np.ndarray) -> np.ndarray:
    """`LayoutModel.predict`'s forward pass over these networks, in font units."""
    out = []
    for layers in runs:
        h = x
        for k in range(0, len(layers) - 2, 2):
            h = L._gelu(h @ layers[k] + layers[k + 1])
        out.append((h @ layers[-2] + layers[-1]) * 1000)
    return np.mean(out, axis=0)


def layout_checks(composer: C.Composer, n: int = CHECK_SAMPLE, seed: int = 1) -> list[tuple[str, list[str]]]:
    """A fixed sample of drawn characters' two-operand sequences, the operator and operand keys of each."""
    pool = []
    for char, seq in sorted(composer.sequences.items()):
        if seq[0] in L.OPS and composer.font.has(char):
            try:
                tree = C.parse(seq)
            except ValueError:
                continue
            if len(tree) == 3:
                pool.append((tree[0], [C.key(k) for k in tree[1:]]))
    return random.Random(seed).sample(pool, min(n, len(pool)))


def layout_record(composer: C.Composer, checks: list[tuple[str, list[str]]], file: str = L.LAYOUT_FILE) -> dict:
    """The "all" model, quantized as int8 when its boxes on `checks` stay within `INT8_TOLERANCE`, as
    float16 otherwise and always when there are no checks."""
    model = composer.layout
    runs = model.weights["all"]
    table = model.tables["all"]
    cache: dict = {}
    X = np.array([L.features(composer, op, kids, table, cache) for op, kids in checks]) if checks else np.zeros((0, 0))
    exact = predict(runs, X) if len(X) else None
    errors = {}
    chosen = None
    for dtype in LAYOUT_DTYPES:
        record = [[_quantize(a, dtype) if a.ndim == 2 else _b64(a.astype(np.float32)) for a in layers] for layers in runs]
        if exact is not None:
            got = predict(layout_runs({"seeds": record}), X)
            errors[dtype] = {"max": round(float(np.abs(got - exact).max()), 3), "mean": round(float(np.abs(got - exact).mean()), 4)}
        if chosen is None and (dtype != "int8" or (exact is not None and errors[dtype]["max"] <= INT8_TOLERANCE)):
            chosen = (dtype, record)
    dtype, record = chosen
    return {
        "file": file, "model": "all", "dtype": dtype, "error_against_float32": errors, "checked": len(checks),
        "ops": list(L.OPS),
        "features": {
            "per_input": len(L.OPS) + 2 * (4 + 4 + 1 + 1 + L.SHAPE),
            "order": ["one-hot operator over ops"] + [
                f"operand {i}: usual box mean / 1000 (4), spread / 100 (4), log1p(count) / 5, log1p(outline count o) / 3, shape f ({L.SHAPE})"
                for i in (0, 1)],
            "usual": "the operand's u[place] in its record, else defaults[place], zero spread and count 0",
            "shape": "the operand's f and o in its record: a character's own glyph, or for a sequence the glyph of the character it describes (its e), as compose_layout.shape reads it; zeros and 0 when the record has none (a sequence no character draws, a character with a variation selector)",
            "activation": "gelu, tanh approximation, between layers; the last layer linear; mean over seeds, times 1000",
            "output": "two boxes (x0, y0, x1, y1) in font units, y up: operand 0 then operand 1",
        },
        "defaults": {p: _r(v) for p, v in sorted(table.defaults.items())},
        "seeds": record,
    }


# ------------------------------------------------------------------ hosts
def _here(tree: tuple, path: tuple) -> tuple:
    node = tree
    for step in path:
        node = node[1 + step]
    return node


def _prior(composer: C.Composer, entry: tuple) -> tuple:
    """The order hosts are tried in before a target is known: the variable font's own glyphs, then
    Japanese characters, then shallow nodes, then the index's order."""
    char, _tree, path, _i = entry
    return (not composer.font.own(char), char not in composer.japanese, len(path))


def _sibling_ink(composer: C.Composer, entry: tuple) -> float:
    _char, tree, path, i = entry
    here = _here(tree, path)
    return sum(composer.ink(n) for k, n in enumerate(here[1:]) if k != i)


PEER_MASK_ATTEMPT_LIMIT = 3 * C.TYPICAL_HOSTS


def _native_peer_masks_64(composer: C.Composer, place: str, operand: str, exclude_char: str) -> list:
    """Up to `TYPICAL_HOSTS` 64x64 masks of other native hosts for `(place, operand)`,
    cached per `(place, operand)` on `composer` and bounded in host attempts."""
    cache = getattr(composer, "_export_peer_masks_64", None)
    if cache is None:
        cache = {}
        try:
            composer._export_peer_masks_64 = cache
        except AttributeError:
            cache = None
    bucket_key = (place, operand)
    if cache is not None and bucket_key in cache:
        return [m for ch, m in cache[bucket_key] if ch != exclude_char]

    index, _ = composer._index
    entries = index.get(bucket_key, [])
    collected: list[tuple[str, object]] = []
    seen: set[str] = set()
    attempts = 0
    for ch, tree, path, idx in entries:
        if ch in seen or not composer.font.own(ch):
            continue
        if attempts >= PEER_MASK_ATTEMPT_LIMIT:
            break
        attempts += 1
        found = composer._host_node(ch, tree, path, strict=True)
        if found is None:
            continue
        m = C._square(found.pieces[idx], 64)
        if m.any():
            seen.add(ch)
            collected.append((ch, m))
            if len(collected) >= C.TYPICAL_HOSTS + 1:
                break
    if cache is not None:
        cache[bucket_key] = collected
    return [m for ch, m in collected if ch != exclude_char]


def cut_record(composer: C.Composer, entry: tuple, host: C.Host | None) -> dict | None:
    """An entry's cut: None when `_host_node` does not cut it cleanly; else the piece as the indices
    `k` of the host glyph's contours it keeps (its outlines `p` instead, should a piece hold a
    contour its glyph does not), its box `b`, the node's frame `fr`, whether the node is the whole
    character `wh`, the pieces' gap `g`, and `kv` 1 when KanjiVG's groups cut it."""
    if host is None:
        return None
    char, tree, path, i = entry
    here = _here(tree, path)
    operand = here[1 + i]
    piece = host.pieces[i]
    if isinstance(operand, str) and not variant_witness_ok(
        piece, operand, lambda ch: composer.font.glyph(ch), C._square
    ):
        return None
    if isinstance(operand, str) and len(operand) == 1 and composer.font.own(operand):
        place = C.slot(here[0], i)
        if not cut_completeness_ok(
            piece,
            operand,
            place,
            lambda ch: composer.font.glyph(ch),
            lambda p: C._square(p, 64),
            C._grown_mask,
            lambda: _native_peer_masks_64(composer, place, operand, char),
            missing_limit=C.TYPICAL_GLYPH,
            skip_places=C.COMBINING_PLACES | C.ENCLOSING_PLACES,
            overlay=C.OVERLAY,
        ):
            return None
    at = {id(c): k for k, c in enumerate(composer.font.glyph(char).contours)}
    out = {"b": _r(piece.box), "fr": _r(host.frame), "wh": int(host.whole), "g": round(float(host.gap), 2)}
    indices = [at.get(id(c)) for c in piece.contours]
    if None in indices:
        out.update(part_record(piece))
    else:
        out["k"] = indices
    kvg = composer.kvg.host_node(char, tree, path) if composer.kvg is not None else None
    if kvg is not None and [[id(c) for c in p.contours] for p in kvg.pieces] == [[id(c) for c in p.contours] for p in host.pieces]:
        out["kv"] = 1
    return out


def entry_record(composer: C.Composer, entry: tuple, rank: int, host: C.Host | None) -> dict:
    """One index entry for an operand in a place, with what `Composer._ranked` weighs it by: `r` its
    position in the index's list, `h` the host, `i` the operand's index in the node, `op` the node's
    operator and `ok` the other operands' keys (for an exact match), `si` their ink, `d` the node's
    depth, `v` whether the variable font draws the host, `j` whether Japan writes it, `hd` the hand
    the hand filter reads (when it has one), and `c` its cut (`cut_record`)."""
    char, tree, path, i = entry
    here = _here(tree, path)
    record = {"r": rank, "h": char, "i": i, "op": here[0], "ok": [C.key(n) for k, n in enumerate(here[1:]) if k != i],
              "si": round(_sibling_ink(composer, entry), 1), "d": len(path), "v": int(composer.font.own(char)),
              "j": int(char in composer.japanese), "c": cut_record(composer, entry, host)}
    hand = composer.hands.get(composer.by_sequence.get(C.key(here), char if not path else ""))
    if hand is not None:
        record["hd"] = hand
    return record


HOST_CACHE_BATCH = 64


def _load_font_caches(composer: C.Composer) -> None:
    """Open the fallbacks' glyphs and read every host's glyph, at both weights, and KanjiVG
    ownership once, before the workers fork. They depend only on the font, so the workers share
    them; cut geometry is what grows, and `_clear_host_caches` releases it."""
    composer.font.lends = False
    composer.font.open_fallbacks()
    index, _ = composer._index
    for char in sorted({entry[0] for entries in index.values() for entry in entries}):
        glyph = composer.font.glyph(char)
        if glyph is not None and glyph.contours[0].weigh is not None:
            glyph.contours[0].weigh()
        if composer.kvg is not None:
            composer.kvg.owners(char)


def _clear_host_caches(composer: C.Composer) -> None:
    """Release cut geometry only after its record holds plain values. Glyphs and KanjiVG ownership
    stay: a cut shares contour identities with its source glyph, and they are bounded by the font."""
    import gc

    if composer._frames or composer._expanding:
        raise RuntimeError("Cannot release geometry during composition.")
    for name in ("_hosts", "_frames_left", "_any_overlays", "_sketches", "_templates", "_typical", "_strokes",
                 "_faces", "_inks", "_ink_values", "_aspects", "_own_counts"):
        getattr(composer, name).clear()
    if hasattr(composer, "_export_peer_masks_64"):
        composer._export_peer_masks_64.clear()
    composer.__dict__.pop("_plain", None)
    gc.collect()


def hosts_for(composer: C.Composer, place: str, written: str) -> list[dict]:
    """Every index entry, including failed cuts, with its original rank.

    Geometry is released in batches without truncating the candidates: the drawing ranks them
    against its target before capping.
    """
    index, _ = composer._index
    entries = index.get((place, written), [])
    records = []
    for rank, entry in enumerate(entries):
        records.append(entry_record(composer, entry, rank, composer._host_node(entry[0], entry[1], entry[2])))
        if (rank + 1) % HOST_CACHE_BATCH == 0:
            _clear_host_caches(composer)
    _clear_host_caches(composer)
    return records


# ------------------------------------------------------------------ keys
def groups_for(composer: C.Composer, key: str) -> list[dict]:
    """The KanjiVG groups made of the components `key` lists (sorted, joined), for an overlay of
    those components drawn whole in another character (`kanjivg_cuts.groups_like`). Each entry: `r`
    its position among the groups of those components, `h` the character, `v` and `j` as a host
    entry has them, `gn` the group's components, `gc` for each outline the piece keeps the
    components (positions in `gn`) whose strokes it holds, `gb` the box of each component's KanjiVG
    strokes on the glyph (positions in `gn`), and `c` the piece as a host entry's cut states it:
    `k` the indices of the character's contours, `b` their box, `kv` 1."""
    records = []
    for rank, (char, group) in enumerate(K.group_index(composer.kvg).get(tuple(key), [])):
        cut = K.group_cut(composer.kvg, char, group)
        if cut is None:
            continue
        piece = C.Part([composer.font.glyph(char).contours[k] for k in cut[0]])
        records.append({"r": rank, "h": char, "v": int(composer.font.own(char)), "j": int(char in composer.japanese),
                        "gn": [g.element for g in K._named(group)], "gc": cut[1],
                        "gb": [_r(box) for box in cut[2]],
                        "c": {"b": _r(piece.box), "k": cut[0], "kv": 1}})
    return records


# ------------------------------------------------------------------ kin
def _indices(composer: C.Composer, char: str, part: C.Part) -> list[int] | None:
    """The indices of `char`'s glyph contours `part` keeps, or None should it hold one the glyph does not."""
    at = {id(c): k for k, c in enumerate(composer.font.glyph(char).contours)}
    found = [at.get(id(c)) for c in part.contours]
    return None if None in found else found


def kin_lower(composer: C.Composer, held=None) -> dict[str, dict[str, list[list]]]:
    """`Composer._kin`'s candidates, by enclosing place and lower part: the characters written over
    that part (`_by_lower`, then `_by_named_lower`, the order `_kin` weighs them in), each with its
    count of hosts in the place, those with at least `KIN_OUTER_HOSTS`. `held(place, operand)`
    answers whether the folder holds that host list; a kin without one is left out."""
    index, _ = composer._index
    out: dict[str, dict[str, list[list]]] = {}
    for place in sorted({C.slot(op, 0) for op in C.ENCLOSE}):
        for lower in sorted(set(composer._by_lower) | set(composer._by_named_lower)):
            found = [[other, n] for other, _ in composer._kin_candidates(lower)
                     if (n := len(index.get((place, other), []))) >= C.KIN_OUTER_HOSTS and (held is None or held(place, other))]
            if found:
                out.setdefault(place, {})[lower] = found
    return out


def kin_table(composer: C.Composer, lower: dict[str, dict[str, list[list]]], log=print) -> dict:
    """What a port reads to draw an enclosing part as its kin's (`Composer._kin_outer`), `KIN`:
    `lower` (`kin_lower`); `cuts`, by place + TAB + kin, every host the kin's host list there names
    that KanjiVG and the variable font draw, with the kin's node cut along KanjiVG into its upper and
    lower piece as `[upper, lower]` indices of the host glyph's contours, or null where it does not
    cut so (the list's last entry of a host, as `_kin_outer` takes it); `upper`, by enclosing
    character written over a lower part with a kin, the part `_upper` takes for its upper part as
    `[source character, contour indices]`, absent where none cuts; and the constants they are read
    with."""
    index, _ = composer._index
    trees = {other: tree for kin in (composer._by_lower, composer._by_named_lower) for found in kin.values() for other, tree in found}
    cuts: dict[str, dict[str, list | None]] = {}
    for place, by_lower in sorted(lower.items()):
        for other in sorted({other for found in by_lower.values() for other, _ in found}):
            entries = {e[0]: e for e in index[(place, other)]}
            table = {}
            for char, entry in sorted(entries.items()):
                if char not in composer.kvg.entries or not composer.font.own(char):
                    continue
                cut = composer._kin_cut(entry, trees[other])
                pieces = [_indices(composer, char, p) for p in cut.pieces] if cut is not None else None
                table[char] = None if pieces is None or None in pieces else pieces
            cuts[hosts_key(place, other)] = table
            log(f"kin {place} {other}: {sum(v is not None for v in table.values())}/{len(table)} hosts cut")
    upper: dict[str, list] = {}
    lowers: dict[str, set[str]] = {}
    for by_lower in lower.values():
        for y, found in by_lower.items():
            lowers.setdefault(y, set()).update(other for other, _ in found)
    for char, seq in sorted(composer.sequences.items()):
        try:
            own = C.parse(seq)
        except ValueError:
            continue
        if not (isinstance(own, tuple) and own[0] == "⿱" and isinstance(own[2], str) and lowers.get(own[2], set()) - {char}):
            continue
        found = composer._upper(char, own)
        if found is not None:
            part, source = found
            indices = _indices(composer, source, part)
            if indices is not None:
                upper[char] = [source, indices]
    return {"lower": lower, "cuts": cuts, "upper": upper,
            "KIN_OUTER_HOSTS": C.KIN_OUTER_HOSTS, "KIN_TRIED": C.KIN_TRIED, "KIN_NARROW": C.KIN_NARROW}


def sibling_table(composer: C.Composer, log=print, only: set[str] | None = None) -> dict:
    """The hosts `Composer._sibling_for_group` reads, `SIBLINGS`: every character a sequence with one
    or two leaves of a sibling group (夂/夊/攵/文/攴) describes, as itself or inside an operand, cut
    without the strictness the host lists ask for, or None where a piece is not whole contours of the
    glyph. `only` limits the characters."""
    groups = [set(group) for group in composer._SIBLING_GROUPS]

    def leaves(node, group) -> int:
        return sum(isinstance(c, str) and c in group for c in node[1:]) if isinstance(node, tuple) else 0

    def spelled(node):
        if isinstance(node, str) and node in composer.sequences:
            try:
                return C.parse(composer.sequences[node])
            except ValueError:
                return node
        return node

    def credited(char, tree, path, pieces) -> bool:
        cut = composer.kvg.host_node(char, tree, path) if composer.kvg is not None else None
        return cut is not None and [[id(c) for c in p.contours] for p in cut.pieces] == [[id(c) for c in p.contours] for p in pieces]

    hosts: dict[str, dict] = {}
    for written, char in sorted(composer.by_sequence.items()):
        if len(char) != 1 or only is not None and char not in only or not composer.font.own(char):
            continue
        try:
            tree = C.parse(written)
        except ValueError:
            continue
        if not isinstance(tree, tuple):
            continue
        inner = {i: own for i, child in enumerate(tree[1:]) if isinstance(own := spelled(child), tuple)
                 and len(own) >= 3 and any(1 <= leaves(own, g) <= 2 for g in groups)}
        if not inner and not any(1 <= leaves(tree, g) <= 2 for g in groups):
            continue
        host = composer._host_node(char, tree, (), strict=False)
        if host is None or len(host.pieces) != len(tree) - 1:
            continue
        pieces = [_indices(composer, char, p) for p in host.pieces]
        subs, credits = {}, []
        for i, own in inner.items():
            whole = C._replaced(tree, (i,), own)
            sub = composer._host_node(char, whole, (i,), strict=False)
            cut = sub.pieces if sub is not None else (composer._cut(host.pieces[i], own, False, char) or (None,))[0]
            if cut is None or len(cut) != len(own) - 1:
                continue
            found = [_indices(composer, char, p) for p in cut]
            subs[str(i)] = found
            if credited(char, whole, (i,), cut):
                credits.append(i)
        # A piece with outlines of its own has no indices: the host lists answer for the character.
        whole_glyph = None not in pieces and all(None not in found for found in subs.values())
        hosts.setdefault(char, {})[written] = {
            "fr": _r(host.frame), "c": pieces, **({"in": subs} if subs else {}),
            **({"kv": 1} if credited(char, tree, (), host.pieces) else {}), **({"ikv": credits} if credits else {}),
        } if whole_glyph else None
    log(f"siblings: {len(hosts)} characters cut")
    return {"hosts": hosts}


def _publish_siblings(out: Path, manifest: dict) -> None:
    """Pack the sibling table a run left under `.work/` (`SIBLINGS`) into the folder's root and name
    it in the manifest, with KanjiVG credited for it."""
    work = out / WORK / SIBLINGS
    if not work.exists():
        return
    data = work.read_bytes()
    packed = gzip.compress(data, 9, mtime=0)
    _replace(out / SIBLINGS, packed)
    manifest["files"]["siblings"] = {"path": SIBLINGS, "bytes": len(data), "gzip": len(packed), "hosts": len(json.loads(data)["hosts"])}
    manifest.setdefault("paths", {})["siblings"] = PATHS["siblings"]
    for source in manifest.get("licences", {}).get("sources", []):
        if source.get("licence") == "CC BY-SA 3.0" and SIBLINGS not in source["fields"]:
            source["fields"].append(SIBLINGS)


def _publish_kin(out: Path, manifest: dict) -> None:
    """Copy the kin table a run left under `.work/` (`KIN`) to the folder's root and name it in the
    manifest, with KanjiVG credited for it."""
    work = out / WORK / KIN
    if not work.exists():
        return
    data = work.read_bytes()
    _replace(out / KIN, data)
    table = json.loads(data)
    manifest["files"]["kin"] = {"path": KIN, "bytes": len(data), "gzip": len(gzip.compress(data, 9, mtime=0)),
                                "kins": len(table["cuts"]), "outers": len(table["upper"])}
    manifest.setdefault("paths", {})["kin"] = PATHS["kin"]
    licences = manifest.get("licences", {})
    if "cuts" in licences:
        licences["cuts"]["note"] = CUTS_NOTE
    for source in licences.get("sources", []):
        if source.get("licence") == "CC BY-SA 3.0" and KIN not in source["fields"]:
            source["fields"].append(KIN)


def _alternatives(composer: C.Composer, char: str, places: Iterable[str]) -> dict[str, list[str]]:
    out = {}
    for place in places:
        alts = composer.alternatives(char, place)[1:]
        if alts:
            out[place] = alts
    return out


def char_record(composer: C.Composer, char: str, places: list[str], table: L.Table, shapes: dict) -> dict:
    """A character's own drawing data: glyph, sequence, ink, outline counts, shape features and
    positional forms (`alternatives` beyond itself, by place)."""
    out = key_record(composer, char, table, shapes)
    glyph = composer.font.glyph(char)
    if glyph is not None:
        out["G"] = {"v": int(composer.font.own(char)), **part_record(glyph)}
        groups = composer.kvg.groups(char) if composer.kvg is not None else None
        if groups:
            out["G"]["sg"] = groups
        # ㇯ takes KanjiVG's word for contour-grain cuts on the style's own font, and precomputed
        # overlapping-stroke cuts (`lo`) where contours are shared or an occurrence index is given.
        gone = (composer.kvg.taken(char) if composer.kvg is not None and composer.font.own(char)
                and not composer.wrong_cut(char) else None)
        if gone:
            out["G"]["ls"] = gone
        if composer.kvg is not None and not composer.wrong_cut(char):
            overlap = composer.kvg.taken_overlap(char, already=set(gone) if gone else None)
            if overlap:
                encoded: dict[str, dict | str] = {}
                for name, value in overlap.items():
                    if isinstance(value, str):
                        encoded[name] = value
                    else:
                        untouched, cut = value
                        entry: dict = {}
                        if untouched:
                            entry["u"] = untouched
                        if cut:
                            entry.update(part_record(C.Part(cut)))
                        encoded[name] = entry
                out["G"]["lo"] = encoded
    if char in composer.sequences:
        out["s"] = composer.sequences[char]
    if char in composer.atomic:
        out["at"] = 1
    if char in composer.hands:
        out["hand"] = composer.hands[char]
    alts = _alternatives(composer, char, places)
    if alts:
        out["a"] = alts
    out["nl"] = composer._outlines(char)
    return out


def key_record(composer: C.Composer, key: str, table: L.Table, shapes: dict) -> dict:
    """What the layout reads of an operand (`compose_layout.features`): its usual boxes by place, its
    outline count, its shape features, and its ink."""
    out: dict = {"ink": round(composer.ink(key if len(key) == 1 or C._selector(key[-1]) else C.parse(key)), 1)}
    o = L.outlines(composer, key)
    if o:
        out["o"] = o
        out["f"] = _r(L.shape(composer, key, shapes), 4)
    return out


#: The blocks of alphabetic scripts whose letters and digits stand as operands of their own (a ligature
#: such as ⿸广⿰KO): Latin with IPA, Greek, Cyrillic, Hangul jamo, Latin and Greek additions, kana,
#: Hangul compatibility jamo, katakana extensions, jamo extensions, Hangul syllables, the full- and
#: half-width forms, and the kana supplements.
LETTER_BLOCKS = ((0x0000, 0x02AF), (0x0370, 0x052F), (0x1100, 0x11FF), (0x1E00, 0x1FFF), (0x3040, 0x30FF),
                 (0x3130, 0x318F), (0x31F0, 0x31FF), (0xA960, 0xA97F), (0xAC00, 0xD7FF), (0xFF00, 0xFFEF),
                 (0x1B000, 0x1B16F))
#: Hangul fillers: letters by category that draw nothing.
FILLERS = frozenset({0x115F, 0x1160, 0x3164, 0xFFA0})


def letters(font: C.Font) -> set[str]:
    """Every letter (category L) and decimal digit in `LETTER_BLOCKS` the style's fonts draw, the
    Hangul fillers left out."""
    import unicodedata

    out = set()
    for lo, hi in LETTER_BLOCKS:
        for point in range(lo, hi + 1):
            char, category = chr(point), unicodedata.category(chr(point))
            if point not in FILLERS and (category == "Nd" or category[0] == "L") and font.has(char):
                out.add(char)
    return out


def variants(font: C.Font) -> set[str]:
    """Every variation sequence the style's main font draws with a glyph of its own, not its
    base character's (`Font.selected`): 者 U+8005 U+E0101, the dotted 者."""
    return {chr(point) + chr(selector) for (point, selector), name in font.variants.items()
            if name is not None and name != font.cmap.get(point)}


def variant_choices(font: C.Font) -> set[str]:
    """`variants` with one sequence for each glyph, what `VARIANTS` lists: where several selectors
    of a character draw one glyph, the first ideographic one (U+E0100 on) stands for them, else
    the first. 者 U+FE00 draws the same dotted 者 as 者 U+E0101 and is recorded but not listed."""
    glyphs: dict[tuple[int, str], int] = {}
    for (point, selector), name in sorted(font.variants.items()):
        if name is None or name == font.cmap.get(point):
            continue
        held = glyphs.get((point, name))
        if held is None or (held < 0xE0100 <= selector):
            glyphs[(point, name)] = selector
    return {chr(point) + chr(selector) for (point, _), selector in glyphs.items()}


def variant_index(keys: Iterable[str]) -> dict[str, str]:
    """`VARIANTS`' content: each base character of `keys` → its selectors, in code point order."""
    index: dict[str, str] = {}
    for key in sorted(k for k in keys if len(k) == 2 and C._selector(k[1])):
        index[key[0]] = index.get(key[0], "") + key[1]
    return index


def _write_variants(out: Path, manifest: dict, keys: Iterable[str]) -> None:
    """Write `VARIANTS` for the variation sequences among `keys`, beside those the folder already
    lists, and name it in the manifest. A folder with none has no such file."""
    path = out / VARIANTS
    held = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    index = variant_index({base + selector for base, selectors in held.items() for selector in selectors} | set(keys))
    if not index:
        return
    data = _dump(index)
    _replace(path, data)
    manifest["files"]["variants"] = {"path": VARIANTS, "bytes": len(data), "characters": len(index),
                                     "sequences": sum(len(selectors) for selectors in index.values())}
    manifest.setdefault("paths", {})["variants"] = PATHS["variants"]


def own_letters(font: C.Font) -> set[str]:
    """Every letter the style's main font maps, ideographs included, and every CJK radical and stroke
    it draws (㇕, ⼀), which Unicode files as symbols: a character with no usable sequence (帰) is
    still written, on its own and as an operand."""
    import unicodedata

    return {chr(point) for point in font.cmap
            if point == 0x3007 or unicodedata.category(chr(point))[0] == "L"
            or any(lo <= point <= hi for lo, hi in CJK_BLOCKS)}


#: CJK ideograph, radical, stroke and compatibility blocks a style's fallback fonts may supply even
#: when a character has no usable sequence in `han-ids.tsv` (𠉀, 𬺢, Extension J).
CJK_BLOCKS = ((0x2E80, 0x2FDF), (0x31C0, 0x31EF), (0x3400, 0x4DBF), (0x4E00, 0x9FFF),
              (0xF900, 0xFAFF), (0x20000, 0x3347F), (0x2F800, 0x2FA1F))


def fallback_cjk(font: C.Font) -> set[str]:
    """Every CJK ideograph, radical, stroke or compatibility character a style's fallback fonts
    draw, including extensions newer than Python's `unicodedata` table (𬺢, Extension J)."""
    out = set()
    for fallback in font.fallbacks:
        for point in fallback.cmap:
            if any(lo <= point <= hi for lo, hi in CJK_BLOCKS):
                out.add(chr(point))
    return out


def _leaf(key: str) -> bool:
    return len(key) == 1 or (len(key) == 2 and C._selector(key[1]))


_WORKER: C.Composer | None = None
_PLACES: list[str] = []
_SHAPES: dict = {}
#: Set before workers fork: the output folder, the injected parity hosts by (place, operand), and
#: the fields the parent adds to each record (u, e, P).
_OUT: Path | None = None
_INJECT: dict[tuple[str, str], list[dict]] = {}
_EXTRA: dict[str, dict] = {}
#: Pool renewal: a worker's composer caches every cut and glyph it has read (about 0.4 MB per index
#: entry it cuts; 訁 on the left, 1,168 entries, grows one by 470 MB), so it is replaced after this
#: many chunks (`maxtasksperchild` counts chunks).
HOST_CHUNK, HOST_CHUNKS = 1, 25
RECORD_CHUNK, RECORD_CHUNKS = 16, 100
DRAW_CHUNK, DRAW_CHUNKS = 2, 25


def _replace(target: Path, data: bytes, sync: bool = True) -> None:
    """Write `data` to `target` through a `.part` file renamed into place (synced first when
    `sync`), so a stop leaves the old file whole."""
    import os

    target.parent.mkdir(parents=True, exist_ok=True)
    partial = target.with_suffix(".part")
    with open(partial, "wb") as f:
        f.write(data)
        if sync:
            f.flush()
            os.fsync(f.fileno())
    partial.replace(target)


def _write_gzip(target: Path, value, sync: bool = True) -> tuple[int, int]:
    """Write `value` as gzip-compressed JSON (mtime 0, level 9) through `_replace`: (raw, gzip)
    bytes."""
    data = _dump(value)
    packed = gzip.compress(data, 9, mtime=0)
    _replace(target, packed, sync)
    return len(data), len(packed)


def _write(path: str, value) -> tuple[int, int]:
    """Write `value` under the output folder (`_write_gzip`)."""
    return _write_gzip(_OUT / path, value)


def _existing(path: str) -> tuple[dict, tuple[int, int]] | None:
    """A file a stopped run already wrote, read back with its sizes; a truncated or unreadable one
    is deleted and counts as missing."""
    target = _OUT / path
    if not target.exists():
        return None
    try:
        packed = target.read_bytes()
        data = gzip.decompress(packed)
        return json.loads(data), (len(data), len(packed))
    except (OSError, EOFError, ValueError, zlib.error):
        target.unlink(missing_ok=True)
        return None


def _cuts(hosts: list[dict]) -> dict[tuple, tuple | None]:
    """The entries the export itself cuts, by (h, i, r): the contour indices kept, or None for a
    piece stored as its own outlines. Pieces only a parity drawing cut (`pc`) are left out."""
    return {(h["h"], h["i"], h["r"]): (tuple(h["c"]["k"]) if "k" in h["c"] else None)
            for h in hosts if h["c"] is not None and not h.get("pc")}


def _work(task: tuple[str, ...]):
    """One unit of the export, run in a worker forked from the exporting process; it writes its own
    file and returns only what the parent counts. A file a stopped run wrote is kept."""
    kind = task[0]
    if kind == "host":
        place, written = task[1], task[2]
        path = hosts_work(place, written)
        found = _existing(path)
        if found is not None:
            return task, _cuts(found[0]["hosts"]), found[1]
        hosts = hosts_for(_WORKER, place, written)
        by_id = {(h["h"], h["i"], h["r"]): k for k, h in enumerate(hosts)}
        for record in _INJECT.get((place, written), []):
            # An entry only a parity drawing cut, under its own exclusion, takes that drawing's piece.
            k = by_id.get((record["h"], record["i"], record["r"]))
            if k is not None and hosts[k]["c"] is None and record["c"] is not None:
                hosts[k] = {**record, "pc": 1}
        if not hosts:
            return task, {}, None
        return task, _cuts(hosts), _write(path, {"place": place, "operand": written, "hosts": hosts})
    if kind == "group":
        place, written = task[1], task[2]
        path = hosts_work(place, written)
        found = _existing(path)
        if found is not None:
            return task, {h["h"] for h in found[0]["hosts"]}, found[1]
        groups = groups_for(_WORKER, written)
        # What the parent counts of a group list: the characters it draws from.
        return task, {h["h"] for h in groups}, _write(path, {"place": place, "operand": written, "hosts": groups}) if groups else None
    key = task[1]
    path = record_work(key)
    found = _existing(path)
    if found is not None:
        return task, None, found[1]
    table = _WORKER.layout.tables["all"]
    record = char_record(_WORKER, key, _PLACES, table, _SHAPES) if kind == "char" else key_record(_WORKER, key, table, _SHAPES)
    return task, None, _write(path, {"k": key, **record, **_EXTRA.get(key, {})})


def tasks(composer: C.Composer, only: set[str] | None = None) -> list[tuple[str, str, str]]:
    """Every (place, operand) the index holds: a host list each. With KanjiVG, every set of
    components it makes a group of too (`groups_for`), under `OVERLAY_GROUPS`."""
    index, _ = composer._index
    out = [("host", place, written) for place, written in sorted(index) if only is None or written in only]
    if composer.kvg is not None:
        out += [("group", C.OVERLAY_GROUPS, "".join(parts)) for parts in sorted(K.group_index(composer.kvg))
                if all(len(part) == 1 for part in parts) and (only is None or set(parts) <= only)]
    return out


# ------------------------------------------------------------------ parity
def parity_sample(composer: C.Composer, joyo: list[str], n: int, seed: int = 0) -> list[tuple[str, str]]:
    """`n` compound jōyō kanji (two or more operands under ⿰ ⿱ ⿲ ⿳ or an enclosure), drawn at random
    with a fixed seed, with their sequences. Atomic characters are left out: the composer draws them
    whole, from their glyph or from where another character holds them, never from their parts."""
    pool = []
    for char in joyo:
        seq = composer.sequences.get(char)
        if seq is None or char in composer.atomic:
            continue
        try:
            tree = C.parse(seq)
        except ValueError:
            continue
        if isinstance(tree, tuple) and (tree[0] in C.AXIS or tree[0] in C.ENCLOSE):
            pool.append((char, seq))
    return random.Random(seed).sample(pool, min(n, len(pool)))


def parity_samples(composer: C.Composer, joyo: list[str], injected: int, held_out: int) -> tuple[list, list]:
    """The injected sample (`parity_sample`, seed 0), and a held-out one of other characters (seed 2)."""
    first = parity_sample(composer, joyo, injected)
    taken = {c for c, _ in first}
    rest = [item for item in parity_sample(composer, joyo, len(joyo)) if item[0] not in taken]
    rest.sort()
    return first, random.Random(2).sample(rest, min(held_out, len(rest)))


def _used_entry(composer: C.Composer, place: str, node, host: C.Host, i: int) -> tuple[str, str, tuple, int] | None:
    """The index entry a host the composer chose came from, by its node path: the entry whose cut is
    that very host (`_host_node` returns the cut it cached for `_ranked`), with the place and the
    written form it is held under."""
    index, _ = composer._index
    places = [place] + [p for p in (C.KIN_PLACES.get(place), C.FACING_PLACES.get(place)) if p]
    for where in places:
        for written in composer.alternatives(node, where):
            for rank, entry in enumerate(index.get((where, written), [])):
                if entry[0] == host.char and entry[3] == i and composer._host_node(entry[0], entry[1], entry[2]) is host:
                    return where, written, entry, rank
    return None


def _recording(composer: C.Composer, used: list) -> None:
    """Note every host `_host` returns, with the index entry, and so the node path, it was cut from."""
    original = composer._host

    def recorded(op, index, node, siblings, box, placed=False):
        found = original(op, index, node, siblings, box, placed)
        if found is not None:
            hit = _used_entry(composer, C.slot(op, index), node, found[0], found[1])
            if hit is None:
                used.append(None)
            else:
                where, written, entry, rank = hit
                used.append((where, written, entry_record(composer, entry, rank, found[0])))
        return found

    composer._host = recorded


def redraw_parity(composer: C.Composer, folder: Path, log=print) -> dict[str, int]:
    """Draw a finished export's parity rows again with `composer`, in place: the rows a port is
    checked against, after a change to the composer that changes no record. Answers how many rows
    of each set changed. Each set's statistics are taken again, in its file and in the manifest; the
    export's other files, and the hosts its injected set joined, stay, so the statistics say nothing
    of how many of those hosts the export holds."""
    global _WORKER

    manifest_path = folder / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf8"))
    if manifest.get("style") != composer.font.style.name:
        raise ValueError(f"{folder} is a {manifest.get('style')} export; the composer draws {composer.font.style.name}.")
    _WORKER = composer
    changed = {}
    for name in ("parity.json", "parity-held-out.json"):
        path = folder / name
        if not path.exists():
            continue
        data = json.loads(path.read_text(encoding="utf8"))
        drawn = [_draw((row["c"], row["s"])) for row in data["rows"]]
        rows = [row for row, _ in drawn]
        stats = parity_stats(rows, [entry for _, used in drawn for entry in used])
        changed[name] = sum(new.get("d") != old.get("d") for new, old in zip(rows, data["rows"]))
        path.write_bytes(_parity_file(data["version"], data["set"], rows, stats))
        recorded = manifest.get("files", {}).get("parity", {}).get(data["set"])
        if recorded is not None:
            recorded["stats"] = stats
        log(f"{name}: {changed[name]} of {len(rows)} rows changed")
    manifest_path.write_bytes(_dump(manifest))
    return changed


#: Origins of parts drawn by composer paths the export does not carry.
UNEXPORTED_ORIGINS = ("teacher", "overlay", "transplant", "kin", "alone")


def _draw(item: tuple[str, str]) -> tuple[dict, list]:
    char, seq = item
    used: list = []
    composer = _WORKER
    excluded = sorted({char, *composer.twins.get(char, ())})
    # Drawn as a sequence no character draws would be: without the character and its twins, every
    # part from others, laid out by the model on everything, which is the one exported.
    saved = composer.exclude, composer.reuse, composer.layout.fold_of
    try:
        composer.exclude, composer.reuse, composer.layout.fold_of = set(excluded), False, {}
        _recording(composer, used)
        row = {"c": char, "s": seq, "x": excluded, "face": _r(composer.face)}
        try:
            placed = composer.compose(seq)
            row |= {"d": C.svg_path(placed), "origins": [p.origin for p in placed]}
            taken = C.svg_path(placed, cut=True)
            if taken:
                row["cut"] = taken
        except (LookupError, ValueError) as error:
            row |= {"d": None, "error": str(error)}
    finally:
        composer.__dict__.pop("_host", None)
        composer.exclude, composer.reuse, composer.layout.fold_of = saved
    return row, used


def parity_stats(rows: list[dict], used: list, lists: dict[tuple[str, str], dict[tuple, tuple | None]] | None = None) -> dict:
    """How a parity set was drawn: rows drawn, part origins by kind, rows using a path the export does
    not carry, and hosts used. Given the host lists: `hosts_in_export`, how many of those hosts the
    export itself cuts (a piece only a parity drawing supplied does not count), and
    `hosts_same_piece`, how many of these it cuts into the very contours the drawing used."""
    drawn = [r for r in rows if r["d"] is not None]
    kinds: dict[str, int] = {}
    for r in drawn:
        for o in r["origins"]:
            k = o.split()[0]
            kinds[k] = kinds.get(k, 0) + 1
    hosts = [u for u in used if u is not None]
    out = {"rows": len(rows), "drawn": len(drawn), "origins": dict(sorted(kinds.items())),
           "rows_using_unexported_paths": sum(any(o.split()[0] in UNEXPORTED_ORIGINS for o in r["origins"]) for r in drawn),
           "hosts_used": len(used), "hosts_unmatched": len(used) - len(hosts)}
    if lists is not None:
        held = [(lists.get((place, written), {}), (record["h"], record["i"], record["r"]), record) for place, written, record in hosts]
        present = [(cuts[ident], record) for cuts, ident, record in held if ident in cuts]
        out["hosts_in_export"] = len(present)
        out["hosts_same_piece"] = sum(k is not None and record["c"] is not None and tuple(record["c"].get("k", ())) == k
                                      for k, record in present)
    return out


# ------------------------------------------------------------------ writing
def _dump(value) -> bytes:
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), sort_keys=True).encode("utf-8")


def _same_host(a: dict, b: dict) -> bool:
    """The same index entry: host, operand index, and position in the place's list."""
    return a["h"] == b["h"] and a["i"] == b["i"] and a["r"] == b["r"]


def _pool(workers: int, chunks: int):
    """Workers forked from this process, each replaced after `chunks` chunks."""
    import multiprocessing as mp

    return mp.get_context("fork").Pool(workers, maxtasksperchild=chunks) if workers > 1 else None


def _run(pool, work: list, chunksize: int, log, label: str, every: int):
    results = pool.imap(_work, work, chunksize=chunksize) if pool else map(_work, work)
    for k, result in enumerate(results):
        if (k + 1) % every == 0:
            log(f"{label} {k + 1}/{len(work)}")
        yield result


def _parity_file(version: str, kind: str, rows: list, stats: dict) -> bytes:
    return _dump({"version": version, "set": kind, "size": 96, "stats": stats, "rows": rows})


#: Composer paths whose data the export does not carry: a port drawing through them differs from Python.
NOT_EXPORTED = {
    "_template": "teachers: a drawn character with a node of the same operator whose operands are most like the target's, cut into them; used where the learned layout does not apply (three operands, nested nodes other than ⿰ ⿱) and before shares",
    "_transplant": "a whole ⿰ ⿲ ⿱ ⿳ character assembled from each operand's host pieces at the gaps their own hosts keep, tried at the root after the learned layout",
    "_overlays(None)": "the any-overlay fallback: the first OVERLAY_ANY two-operand overlays averaged when no overlay shares an operand; overlay teachers (_overlay) too",
    "_alone, _instances": "a character taken whole from where others hold it, placed by the standalone model: used only when the character itself is excluded, which a typed sequence never is",
    "twins": "characters the font draws alike: only an excluded character's twins matter, listed per parity row in x",
    "guide": "the guide networks (COMPOSE_GUIDE), off by default",
    "rerank": "Composer.rerank, off by default",
}


#: What each field of a record and of a host list means, as the manifest states it.
RECORD = {
    "P": "the places that have a host list in p/ for this key, sorted; absent when none has one",
    "G": "the key's own glyph: v 1 when the variable font draws it (its strokes can be weighted), else a fallback's, with w its measured stroke widths; every character a sequence describes has one",
    "b": "box (x0, y0, x1, y1), font units, y up",
    "ls": "in G: what ㇯ takes out of the character by KanjiVG (kanjivg_cuts.Cutter.taken): {name: the indices of the contours that go}, a name being a component KanjiVG groups in it (or a form or base of that component) or a stroke it has just one of, by its type or the character written for it. A port draws ㇯ of the character and that name as the glyph without those contours, fitted to the region",
    "lo": "in G: precomputed overlapping-stroke ㇯ cuts (kanjivg_cuts.Cutter.taken_overlap) for shared contours and 1-based indexed occurrences (`name@k`): {key: {u?: untouched glyph contour indices, b?, p?, w?: part_record of cut contours} | alias_key}, drawn inside the host glyph's own box",
    "p": "contours: [commands, light points, move to constants.HEAVY], points int16 little-endian base64, x y interleaved, in 1/quant units",
    "commands": "M one point, L one point, Q<n> n points of a TrueType quadratic run (implied on-curve points between off-curve ones), Q<n>* when the contour closes on an implied point: it starts midway between the last and first",
    "s": "the character's sequence", "e": "the character a sequence describes (its own record holds G, a, s)", "at": "atomic: drawn whole",
    "hand": "which of 𠂇's strokes it writes first", "a": "positional forms by place, beyond itself",
    "ink": "Composer.ink: a character's outline length; for a sequence the sum over its operands",
    "nl": "outline count (Composer._outlines)",
    "o": "outline count the layout reads (compose_layout.outlines): a sequence's is that of the character it describes",
    "f": "shape features the layout reads (compose_layout.shape): a sequence's are those of the character it describes",
    "u": "layout table 'all' per place: [mean box, spread, count]",
    "hosts": "a host list in a p/ shard: every entry of Composer._index for that place and operand, in its order. Each entry: r its position there (the kin and facing places slice the list to KIN_HOSTS, _instance to INSTANCE_HOSTS), h host, i operand index, op node operator, ok other operands' keys, si their ink, d depth, v 1 when the variable font draws the host, j 1 when Japan writes it, hd the hand (丿 or 一) the hand filter compares when the host has one, and c its cut. c is null when _host_node does not cut the entry cleanly; else {k the indices of the host glyph's contours (the host's G in its record) the piece keeps, b the piece's box, fr the node's frame, wh 1 for the whole character, g the pieces' gap, kv 1 when cut along KanjiVG's groups}, with p (and w) its own outlines in place of k for a piece holding a contour its glyph does not. pc 1 marks a cut only a parity drawing made, under its own exclusion. A port ranks the whole list against the target as _ranked does (exact, alien, sibling-ink ratio, depth), takes its caps (32 of the variable font's and 32 of the fallbacks' for a part placed in the em, 16 each otherwise) before cutting, so an entry with c null still takes a place, and draws a chosen entry's piece from its host's G",
    "groups": "a list in a p/ shard under the place constants.OVERLAY_GROUPS and an operand that is the components of an overlay, each one character, sorted by code point and joined: the KanjiVG groups made of exactly those components, for an overlay drawn whole from another character (kanjivg_cuts.groups_like). Each entry: r its position, h the character, v and j as in a host entry, c its cut (k, b, kv), gn the group's components in its own order, gc for each contour of k the positions in gn of the components whose strokes it holds, gb for each component in gn the box of its KanjiVG strokes on the glyph. A port keeps an entry only where its two operands cross (kanjivg_cuts.across, constants.OVERLAY_CROSS) and takes the one needing the least stretch, if within STRETCH",
    "parity rows":"c character, s sequence, x characters excluded while drawing it (it and its twins), face the em face under that exclusion, d SVG path (y down from ascent) or null with error, origins per part",
}

#: The file scheme, as the manifest states it.
PATHS = {
    "records": "g/{hh}/{hhhh}.json: {key: record}, the records of every key (a character with any variation selector, or a whole sequence) whose SHA-256 (of its UTF-8, in hex) starts with hhhh; hh is that hash's first two digits",
    "hosts": "p/{hhh}.json: {place + TAB + operand: host list}, the host lists of every operand (a character or a whole sequence) in a place whose SHA-256 of UTF-8 place + TAB + operand starts with hhh",
    "shards": "a record shard is named by the hash's first four hex digits (at most 65,536, a few records each: a drawing reads a few dozen records, each from another shard), a host-list shard by its first three (at most 4,096)",
    "identity": "identity.json: {characters, sequences, e, plain}. characters and sequences are two lists joined by newlines, in step: each character and its sequence (s in its record). A sequence describes the character listed with it, except where e says otherwise: {sequence: the character it describes, or null for none}; e names the character of every sequence that several share. plain lists, joined by newlines, every other key with a record: one with no s and no e. It holds every key of the records with its s and e, so what a description names, and whether a key has a record at all, is found without reading one",
    "encoding": "every file under g/ and p/ is gzip-compressed JSON (mtime 0, keys sorted); serve it with Content-Encoding: gzip or decompress it",
    "missing": "a key or (place, operand) absent from its shard, or whose shard is absent, has no record or no host the composer cuts cleanly",
    "work": ".work/g/{hh}/{sha256}.json and .work/p/{hh}/{sha256}.json are the per-key files the export's workers write and pack builds the shards and identity.json from: a record with its key (k), a host list as {place, operand, hosts}. .work/ must never be uploaded: each of its files is one more object written (rclone copy --exclude '.work/**')",
    "variants": "variants.json: {character: its variation selectors}, the variation sequences the main font draws with a glyph of its own, one for each glyph (the first ideographic selector where several draw it), each with a record under the character and its selector; a sequence left out for sharing a glyph has its record too. Absent where the font has none",
    "siblings": "siblings.json, gzip-compressed like g/ and p/: {hosts: {character: {sequence: {fr, c, in, kv, ikv} | null}}}, the characters a sequence differing only in its 夂/夊/攵/文/攴 or 巳/己/已/㔾 leaves takes its frame and other parts from (Composer._sibling_for_group). fr: the frame; c: each operand's piece as indices of the character's glyph contours; in: by operand index, that operand's own pieces where the leaf stands inside it; kv 1 when KanjiVG's groups cut the operands; ikv: the operands whose own pieces they cut; null where a piece is not whole contours of the glyph, for the host lists to answer. Absent from a folder exported before it: export-web --add siblings writes it",
    "kin": "kin.json: {lower, cuts, upper, KIN_OUTER_HOSTS, KIN_TRIED, KIN_NARROW}, for an enclosing part no host draws in its place, drawn as a kin's: a character written over the same lower part (Composer._kin, _kin_outer). lower: {place: {lower part: [[kin, its host count there], …]}}, the kins with at least KIN_OUTER_HOSTS hosts, in the order they are weighed; the most hosts wins, the first of equals, the enclosing character itself never. cuts: {place + TAB + kin: {host: [upper, lower] | null}}, every host of the kin's list there that KanjiVG and the variable font draw, its kin node cut along KanjiVG into two pieces as indices of the host glyph's contours, null where it does not cut so. A port tries the hosts it ranks first for the enclosed part; when none is ranked, it takes the cut whose upper piece covers the share of the kin nearest the middle of the cuts listed. At most KIN_TRIED are tried. upper: {enclosing character: [source, contour indices]}, its upper part as the first character holding it on the left draws it, cut along KanjiVG; drawn in the kin's upper piece's room, narrowed to clear the enclosed part's box when the cut spans less than KIN_NARROW of the enclosing box and the enclosure leaves a side opening (⿺, ⿸); else the upper operand is drawn there. A drawing excluding a host recounts its kins from the host lists; one excluding an upper part's source draws the upper operand instead. Absent from a folder exported before it: export-web --add kin writes it",
    "added": "manifest added lists records written into a finished folder afterwards (export-web --add): the set, the commit that wrote them, how many, how many of the folder's records it redrew and matched first (probe), and how many shards changed. The folder's version gains +<set>, since files are served immutable by URL and new bytes need a new name",
    "rerun": ".export names the version, the layout, font and KanjiVG hashes, the key set and the parity sizes that wrote the folder; a rerun with the same, from a known clean commit, keeps the .work/ files and writes only the missing ones, then packs every shard afresh; anything else starts afresh. .complete is written last, after manifest.json and the shards",
}

#: What the outline data of each style's export is under.
OUTLINE_NOTES = {
    "sans": "Glyph outlines (G in g/ records) and the pieces host-list entries name by their contours' indices (c.k, or c.p where a piece holds its own outlines) are the fonts' outline data under the SIL Open Font License 1.1, whose full text with each font's copyright line is OFL.txt. Noto Sans CJK JP reserves the font name 'Source'; Plangothic declares no Reserved Font Name.",
    "serif": "Glyph outlines (G in g/ records) and the pieces host-list entries name by their contours' indices (c.k, or c.p where a piece holds its own outlines) are the fonts' outline data. Noto Serif CJK JP's and WenJin Mincho's are under the SIL Open Font License 1.1, whose full text with each font's copyright line is OFL.txt; Noto Serif CJK JP's copyright line names no Reserved Font Name and WenJin Mincho reserves 'WenJin Mincho', '文津宋体', '文津宋體', '文津明朝', '문진(文津) 명조' (carrying upstream Source Han Serif 'Source' notices). Jigmo's are dedicated to the public domain under CC0 1.0 (CC0.txt), drawn from GlyphWiki by its contributors.",
    "woodblock": "Glyph outlines (G in g/ records) and the pieces host-list entries name by their contours' indices (c.k, or c.p where a piece holds its own outlines) are the fonts' outline data. Nôm Na Tống's are under the MIT License, whose full text with its copyright lines is MIT.txt.",
    "fangsong": "Glyph outlines (G in g/ records) and the pieces host-list entries name by their contours' indices (c.k, or c.p where a piece holds its own outlines) are the fonts' outline data. Zhuque Fangsong's, whose Latin, Cyrillic and Greek glyphs are Alegreya's, and Jujak Batang's Hangul companion outlines are under the SIL Open Font License 1.1, whose full text with both copyright lines is OFL.txt; neither names a Reserved Font Name. Jigmo's (a record's G with v 0) are dedicated to the public domain under CC0 1.0 (CC0.txt), drawn from GlyphWiki by its contributors.",
    "regular": "Glyph outlines (G in g/ records) and the pieces host-list entries name by their contours' indices (c.k, or c.p where a piece holds its own outlines) are the fonts' outline data. TW-Kai's, from 數位發展部's CNS11643中文標準交換碼全字庫 (fonts version 11510.1, https://www.cns11643.gov.tw), are under the Open Government Data License 1.0, whose full text is OGL.txt.",
    "pen-writing": "Glyph outlines (G in g/ records) and the pieces host-list entries name by their contours' indices (c.k, or c.p where a piece holds its own outlines) are the fonts' outline data. Kureedo Full's, including the LXGW WenKai Light outlines it carries for code points Klee One lacks, and GenZui Sans's are under the SIL Open Font License 1.1, whose full text with each font's copyright line and reserved names is OFL.txt. GenZui Sans declares no Reserved Font Name.",
}


def export(composer: C.Composer, out: Path, **options) -> dict:
    """`_export` over a heap frozen for its length: the font caches stay out of every collection,
    in this process and in the workers, and so out of their copied pages. The heap is released after,
    so a caller's next composer does not sit beside this one."""
    import gc

    _load_font_caches(composer)
    gc.collect()
    gc.freeze()
    try:
        return _export(composer, out, **options)
    finally:
        gc.unfreeze()


def _export(composer: C.Composer, out: Path, joyo: list[str] | None = None, parity: int = 0, held_out: int = 0,
            only: set[str] | None = None, pairs: set[tuple[str, str]] | None = None, workers: int = 1,
            root: Path | None = None, log=print) -> dict:
    """Write the export into `out` and return its manifest. `only` limits it to those keys, and
    `pairs` its host lists to those (place, operand)s (tests).
    Workers write each record and host list under `.work/` as they finish; a rerun of the same
    version into the same folder keeps those files and writes only the rest. `pack` then builds the
    shards from them."""
    global _WORKER, _PLACES, _OUT, _INJECT, _EXTRA
    import shutil

    from .vocab import ROOT, VOCAB

    root = root or ROOT
    commit, dirty = _version(root)
    style = composer.font.style
    layout_file = L.layout_file(style.name)
    version = f"{commit}{'+dirty' if dirty else ''}-{style.name}-{Path(layout_file).stem}-f{FORMAT}"
    sources = (style.font, *style.fallbacks)
    inputs = _inputs(composer)
    out.mkdir(parents=True, exist_ok=True)
    complete = out / ".complete"
    complete.unlink(missing_ok=True)
    # Files of another version, other inputs, another key set, a dirty tree or an unknown commit are
    # never kept: the folder starts afresh, manifest and layout and parity included.
    # An addition left unpacked belongs to the folder as it was: a full export starts it over.
    (out / PENDING).unlink(missing_ok=True)
    marker = out / ".export"
    stamp = json.dumps({"version": version, **inputs, "only": sorted(only) if only is not None else None,
                        "pairs": sorted(pairs) if pairs is not None else None,
                        "parity": parity, "held_out": held_out}, ensure_ascii=False, sort_keys=True)
    if dirty or commit == "unknown" or not marker.exists() or marker.read_text(encoding="utf-8") != stamp:
        for folder in (WORK, "g", "p", "han-decompose"):
            if (out / folder).exists():
                shutil.rmtree(out / folder)
        for name in ("manifest.json", "layout.json", IDENTITY, KIN, SIBLINGS, "parity.json", "parity-held-out.json", *(name for name, _ in LICENCE_TEXTS.values()), "MIT-hfhchan-ids.txt", "MIT-yi-bai-ids.txt"):
            (out / name).unlink(missing_ok=True)
    for name, wanted in (("parity.json", parity), ("parity-held-out.json", held_out)):
        if not wanted:
            (out / name).unlink(missing_ok=True)
    marker.write_text(stamp, encoding="utf-8")
    _WORKER, _OUT = composer, out
    index, _ = composer._index
    _ = composer.japanese, composer.usage, composer.by_sequence, composer.twins
    _PLACES = sorted({p for p, _ in index})
    # The table and the networks the workers lay out with, read before they fork.
    table, _ = composer.layout.tables["all"], composer.layout.weights["all"]

    # Parity drawings first: the hosts the injected set uses join the export; the held-out set's do not.
    sets = {"injected": ([], []), "held_out": ([], [])}
    if parity or held_out:
        injected, held = parity_samples(composer, joyo or [], parity, held_out)
        sample = [("injected", item) for item in injected] + [("held_out", item) for item in held]
        pool = _pool(workers, DRAW_CHUNKS)
        items = [item for _, item in sample]
        results = pool.imap(_draw, items, chunksize=DRAW_CHUNK) if pool else map(_draw, items)
        for k, ((kind, _), (row, used)) in enumerate(zip(sample, results)):
            sets[kind][0].append(row)
            sets[kind][1].extend(used)
            if (k + 1) % 50 == 0:
                log(f"parity {k + 1}/{len(sample)}")
        if pool:
            pool.close()
            pool.join()
    _INJECT = {}
    for place, written, record in (u for u in sets["injected"][1] if u is not None):
        if only is None or written in only:
            held_hosts = _INJECT.setdefault((place, written), [])
            if not any(_same_host(record, h) for h in held_hosts):
                held_hosts.append(record)

    # Host lists, written by the workers; the parent keeps each list's entries and sizes.
    work = [t for t in tasks(composer, only) if pairs is None or (t[1], t[2]) in pairs]
    work += [("host", place, written) for place, written in sorted(_INJECT) if (place, written) not in composer._index[0]]
    log(f"{len(work)} (place, operand) pairs to cut")
    lists: dict[tuple[str, str], dict[tuple, tuple | None]] = {}
    sizes: dict[str, list[tuple[int, int]]] = {"records": [], "hosts": []}
    pool = _pool(workers, HOST_CHUNKS)
    grouped: set[str] = set()
    for (kind, place, written), cuts, size in _run(pool, work, HOST_CHUNK, log, "hosts", 2000):
        if size is None:
            continue
        sizes["hosts"].append(size)
        if kind == "group":
            # A group list's operand is a set of components, no key: it has no record and no place.
            grouped |= cuts
        else:
            lists[(place, written)] = cuts
    split = sum(1 for cuts in lists.values() for k in cuts.values() if k is None)
    if pool:
        pool.close()
        pool.join()
    # The kin table, from the host lists the folder holds; a rerun keeps the one written.
    if composer.kvg is not None and not (out / WORK / KIN).exists():
        _replace(out / WORK / KIN, _dump(kin_table(composer, kin_lower(composer, lambda place, operand: (place, operand) in lists), log)))

    if not (out / WORK / SIBLINGS).exists():
        _replace(out / WORK / SIBLINGS, _dump(sibling_table(composer, log, only)))

    # Records: every operand the index holds, every character a sequence describes, every
    # character with a known IDS sequence (so styles without fallback fonts can still compose
    # unmapped characters like 実 or 𤍾 from their parts), every positional form, the parity
    # drawings' leaves, every sequence the font draws, every variation sequence the main font
    # draws with a glyph of its own (`variants`), every operand of the layout table, every operand
    # with a host list, every letter the fonts draw (`letters`), every letter the main font maps
    # (`own_letters`), and every CJK character a fallback font draws (`fallback_cjk`).
    chars = ({w for _, w in composer.operands if _leaf(w)} | set(composer.sequences)
             | letters(composer.font) | own_letters(composer.font) | fallback_cjk(composer.font))
    chars |= variants(composer.font)
    chars |= {form for forms in composer.forms.values() for form, _ in forms}
    chars |= {written for _, written in _INJECT if _leaf(written)}
    for rows, _ in sets.values():
        for row in rows:
            chars.update(c for c in row["s"] if not C._selector(c) and c not in C.BINARY | C.TERNARY | C.UNARY)
    chars = {c for c in chars if composer.font.has(c) or c in composer.sequences}
    seqs = set(composer.by_sequence)
    kids = {kid for _, kid in table.counts}
    listed = {written for _, written in lists}
    if only is not None:
        chars &= only
        seqs &= only
        kids &= only
    # Every host a list cuts: a port draws a chosen entry's piece from its host's glyph.
    chars |= {h for cuts in lists.values() for h, _, _ in cuts} | grouped
    _EXTRA = {}
    for (place, kid) in sorted(table.counts):
        if kid in kids:
            mean, spread, count = table.usual(place, kid)
            _EXTRA.setdefault(kid, {}).setdefault("u", {})[place] = [_r(mean, 1), _r(spread, 2), int(count)]
    for seq in sorted(seqs):
        _EXTRA.setdefault(seq, {})["e"] = composer.by_sequence[seq]
    for place, written in sorted(lists):
        _EXTRA.setdefault(written, {}).setdefault("P", []).append(place)
    others = sorted((seqs | kids | listed) - chars)
    units = [("char", c) for c in sorted(chars)] + [("key", k) for k in others]
    log(f"{len(chars)} characters and {len(others)} other keys to record")
    pool = _pool(workers, RECORD_CHUNKS)
    for _task, _, size in _run(pool, units, RECORD_CHUNK, log, "records", 10000):
        sizes["records"].append(size)
    if pool:
        pool.close()
        pool.join()
    log("files written")

    stats = {kind: parity_stats(rows, used, lists) for kind, (rows, used) in sets.items() if rows}
    for kind, name in (("injected", "parity.json"), ("held_out", "parity-held-out.json")):
        if sets[kind][0]:
            (out / name).write_bytes(_parity_file(version, kind, sets[kind][0], stats[kind]))

    layout = layout_record(composer, layout_checks(composer), layout_file)
    layout_bytes = _dump(layout)
    (out / "layout.json").write_bytes(layout_bytes)

    fonts = [{**_font_notice(C._fetched(source, None), source.licence), "also": source.also} for source in sources]
    licence_dir = VOCAB.parent / "licences"
    texts = []
    for licence, (name, text) in LICENCE_TEXTS.items():
        held = [f for f in fonts if f["licence"] == licence]
        if held:
            notices = "".join(f"{f['name']}: {f['copyright'] or f['version']}\n" + (f"{f['also']}\n" if f["also"] else "") for f in held)
            (out / name).write_text(notices + "\n" + (licence_dir / text).read_text(encoding="utf-8"), encoding="utf-8")
            texts.append(name)
    (out / "MIT-hfhchan-ids.txt").write_text((licence_dir / "hfhchan-ids-MIT.txt").read_text(encoding="utf-8"), encoding="utf-8")
    (out / "MIT-yi-bai-ids.txt").write_text((licence_dir / "yi-bai-ids-MIT.txt").read_text(encoding="utf-8"), encoding="utf-8")

    layout_gz = len(gzip.compress(layout_bytes, 9, mtime=0))
    parity_files = {kind: {"path": name, "rows": len(sets[kind][0]), "hosts_injected": kind == "injected", "stats": stats[kind]}
                    for kind, name in (("injected", "parity.json"), ("held_out", "parity-held-out.json")) if sets[kind][0]}
    manifest = {
        "format": FORMAT,
        "version": version,
        "composer": {"repository": "https://github.com/mkpoli/han-compose", "commit": commit, "dirty": dirty,
                     "style": style.name, "layout_file": layout_file, **inputs},
        "style": style.name,
        "em": C.EM, "ascent": C.ASCENT, "heavy": style.heavy, "weighted": bool(composer.weighted), "quant": QUANT,
        "constants": constants(composer),
        "constants_note": "tuple keys are joined with a comma: SHARES[('⿳', 3)] is SHARES['⿳,3']",
        "spelled": sorted(composer.spelled),
        "rooms": rooms(composer),
        "not_exported": NOT_EXPORTED,
        "paths": PATHS,
        "record": RECORD,
        "files": {
            "layout": {"path": "layout.json", "bytes": len(layout_bytes), "gzip": layout_gz, "dtype": layout["dtype"]},
            "records": _summary(sizes["records"]),
            "hosts": {**_summary(sizes["hosts"]), "entries_cut": sum(len(c) for c in lists.values()),
                      "pieces_with_own_outlines": split},
            **({"parity": parity_files} if parity_files else {}),
            "licences": [*texts, "MIT-hfhchan-ids.txt", "MIT-yi-bai-ids.txt"],
        },
        "licences": {
            "code": {"licence": "MIT", "note": "han-compose's code, and a port of it"},
            "outlines": {"licence": " and ".join(sorted({f["licence"] for f in fonts})), "texts": texts,
                         "note": OUTLINE_NOTES[style.name], "fonts": fonts},
            "cuts": {"licence": "CC BY-SA 3.0", "attribution": KANJIVG_NOTICE, "url": "https://creativecommons.org/licenses/by-sa/3.0/",
                     "note": CUTS_NOTE},
            "sources": [
                {"fields": ["s", "e"], "name": "ids-input (ids-project.tsv, zi-tools-rows.tsv.gz lv0)",
                 "attribution": "ids-input; Copyright (c) 2021 Yi Bai (yi-bai/ids)",
                 "url": "https://github.com/mkpoli/ids-input", "licence": "MIT", "text": "MIT-yi-bai-ids.txt",
                 "note": "built from ids-input curated descriptions and zi.tools lv0 with Unihan IRG source region tags"},
                {"fields": ["s", "e", "spelled"], "name": "data/vocab/han-ids-drawn.tsv", "author": "han-compose",
                 "licence": "MIT", "note": "editorial sequences replacing the source's where its operands are not the shapes the glyph draws"},
                {"fields": ["a"], "name": "CJKVI Variants Database, radical-variants.txt", "author": "川幡太一",
                 "url": "https://github.com/cjkvi/cjkvi-variants/blob/e4f1da248c9737a243f9930b5dc497cef5d5ae16/radical-variants.txt",
                 "licence": "public domain"},
                {"fields": ["at"], "name": "hfhchan/ids v1.0.2 (ids-20240112.txt)", "attribution": "Copyright (c) 2021 Henry Chan, hfhchan/ids",
                 "url": "https://github.com/hfhchan/ids", "licence": "MIT", "text": "MIT-hfhchan-ids.txt",
                 "note": "only the list of characters it leaves undecomposed"},
                {"fields": ["p/ hosts[].c.kv", "hand", "p/ hosts[].hd", "G.ls", "G.lo"], "name": "KanjiVG r20260714", "attribution": KANJIVG_NOTICE, "licence": "CC BY-SA 3.0"},
            ],
        },
    }
    if (notice := _decompose_notice(composer, out)) is not None:
        manifest["licences"]["sources"].append(notice)
        manifest["files"]["licences"].extend(notice["texts"])
    (out / VARIANTS).unlink(missing_ok=True)
    _write_variants(out, manifest, chars & variant_choices(composer.font))
    _write_manifest(out, manifest)
    manifest = pack(out, root, log)
    complete.write_text(manifest["version"], encoding="utf-8")
    return manifest


#: Where `add` lists the shards its records fall in, for `pack` to rebuild alone.
PENDING = f"{WORK}/pending.json"
#: Characters `add` redraws to show this commit writes the records the folder's own commit wrote.
PROBE = 40


class AddError(ValueError):
    """A folder `add` cannot write into, or a commit whose records differ from the folder's."""


def _inputs(composer: C.Composer) -> dict:
    from . import kanjivg_cuts
    from .vocab import cache_root

    style = composer.font.style
    layout_path = getattr(composer.layout, "path", None) or (cache_root() / "compose" / L.layout_file(style.name))
    return {"layout_sha256": hashlib.sha256(Path(layout_path).read_bytes()).hexdigest() if Path(layout_path).exists() else None,
            "font_sha256": {source.file: source.sha256 for source in (style.font, *style.fallbacks)},
            "kanjivg_sha256": {kanjivg_cuts.KANJIVG_FILE: kanjivg_cuts.KANJIVG_SHA256},
            "decompose_stamp": composer.decompose.fingerprint() if getattr(composer, "decompose", None) else None}


def add(composer: C.Composer, out: Path, keys: Iterable[str], name: str, root: Path | None = None,
        dry_run: bool = False, log=print) -> dict:
    """Write records for `keys` (characters, each with any variation selector) into a finished
    export, so that a folder already published need not be exported again for them. Only keys with
    no record yet are written, under `.work/`. `PENDING` is written first, with each shard they
    fall in as it was before and the addition's set (`name`), commit and count, so `pack` rebuilds
    those shards alone and records the addition in the manifest's `added`; a stopped run is run
    again with the same set and commit and carries on.

    The records must be those the folder's own commit would have written: the fonts, layout and
    KanjiVG must hash as the folder's stamp records, the checkout must be clean, and `PROBE`
    characters the folder already holds are recorded again and must come out the same, else
    `AddError`. A key whose record would carry what the parent export adds (host lists, layout
    table statistics, a sequence's character) is refused too: those come from the index, which
    adding records never changes. `dry_run` checks everything and writes nothing. Returns
    `{"keys", "new", "shards", "probe"}`: the keys asked for, those written, the shards they
    fall in, and how many characters the probe redrew."""
    global _OUT

    commit, manifest, pending = _addable(composer, out, name, root)
    index, _ = composer._index
    places = sorted({p for p, _ in index})
    table = composer.layout.tables["all"]
    shapes: dict = {}
    _OUT = out
    # The probe: characters the folder holds, recorded again by this commit.
    candidates = sorted(set(composer.by_sequence.values()))
    random.Random(0).shuffle(candidates)
    probe = []
    for char in candidates:
        if len(probe) == PROBE:
            break
        if (out / record_work(char)).exists():
            probe.append(char)
    if not probe:
        raise AddError(f"{out} holds no character to check this commit's records against")
    for char in probe:
        mine = {"k": char, **char_record(composer, char, places, table, shapes)}
        theirs = {k: v for k, v in _read_work(out / record_work(char)).items() if k not in ("u", "e", "P")}
        if theirs != mine:
            raise AddError(f"{char}'s record differs from the folder's: this commit does not write the records it holds")
    wanted = sorted(set(keys))
    kids = {kid for _, kid in table.counts}
    new = [key for key in wanted if not (out / record_work(key)).exists()]
    for key in new:
        if not _leaf(key) or not composer.font.has(key):
            raise AddError(f"{key!r} is not a character the fonts draw")
        if key in kids or any((place, key) in index for place in places) or key in composer.by_sequence:
            raise AddError(f"{key} has data from the index; only a full export records it")
    shards = sorted({record_shard(key) for key in new})
    log(f"{len(wanted)} keys, {len(new)} without a record, in {len(shards)} shards (probe of {len(probe)} matched)")
    if dry_run or not new:
        return {"keys": len(wanted), "new": len(new), "shards": shards, "probe": len(probe)}
    # Each shard as it is before, written down before any record: pack counts a shard changed
    # against these, and a stopped run keeps those it already noted.
    pending = pending or {"shards": {}, "added": {"set": name, "commit": commit, "keys": 0, "probe": len(probe)},
                          **{k: manifest["files"]["records"][k] for k in ("bytes", "entries")}}
    before = pending["shards"]
    for shard in shards:
        if shard in before:
            continue
        packed = (out / shard).read_bytes() if (out / shard).exists() else None
        data = gzip.decompress(packed) if packed is not None else b"{}"
        before[shard] = {"sha256": hashlib.sha256(packed).hexdigest() if packed is not None else None,
                         "bytes": len(data) if packed is not None else 0, "entries": len(json.loads(data))}
    pending["keys"] = sorted(set(pending.get("keys", [])) | set(new))
    pending["variants"] = sorted(set(pending.get("variants", [])) | (set(new) & variant_choices(composer.font)))
    pending["added"]["keys"] = len(pending["keys"])
    (out / ".complete").unlink(missing_ok=True)
    _replace(out / PENDING, _dump(pending))
    for k, key in enumerate(new):
        _write(record_work(key), {"k": key, **char_record(composer, key, places, table, shapes)})
        if (k + 1) % 2000 == 0:
            log(f"added {k + 1}/{len(new)}")
    return {"keys": len(wanted), "new": len(new), "shards": shards, "probe": len(probe)}


def _addable(composer: C.Composer, out: Path, name: str, root: Path | None, release: bool = True) -> tuple[str, dict, dict | None]:
    """The checks before anything is added to the finished export in `out` (`add`, `add_kin`, `add_siblings`): a
    known, clean commit, a finished folder or one whose `PENDING` addition is this set from this
    commit, the folder's fonts, layout and KanjiVG, its format and style. Returns the commit, the
    manifest and the pending addition, if any. `release` False lets the han-decompose release differ,
    for an addition that checks the glyphs its cuts index itself, where the folder was made
    without one."""
    from .vocab import ROOT

    composer.font.lends = False
    commit, dirty = _version(root or ROOT)
    if dirty or commit == "unknown":
        raise AddError("records are added only from a known, clean commit")
    marker, manifest_path = out / ".export", out / "manifest.json"
    pending = json.loads((out / PENDING).read_text(encoding="utf-8")) if (out / PENDING).exists() else None
    if pending is None and not (out / ".complete").exists() or not marker.exists() or not manifest_path.exists():
        raise AddError(f"{out} is not a finished export")
    if pending is not None and (pending["added"]["set"], pending["added"]["commit"]) != (name, commit):
        raise AddError(f"{out / PENDING} holds {pending['added']['set']} from {pending['added']['commit']}: run export-web-pack first")
    stamp = json.loads(marker.read_text(encoding="utf-8"))
    inputs = _inputs(composer)
    for field, value in inputs.items():
        if field == "decompose_stamp" and not release and stamp.get(field) is None:
            continue
        if stamp.get(field) != value:
            raise AddError(f"{field} differs from the folder's: {stamp.get(field)} against {value}")
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    if manifest.get("format") != FORMAT:
        raise AddError(f"the folder is format {manifest.get('format')}: export-web-pack brings it to {FORMAT} first")
    if manifest.get("style") != composer.font.style.name:
        raise AddError(f"the folder is the {manifest.get('style')} style, the composer {composer.font.style.name}")
    return commit, manifest, pending


def _folder_hosts(out: Path):
    """The host lists the folder's `p/` shards hold, by (place, operand): None where it holds none."""
    shards: dict[str, dict] = {}

    def read(place: str, operand: str) -> list | None:
        path = hosts_shard(place, operand)
        if path not in shards:
            shards[path] = json.loads(gzip.decompress((out / path).read_bytes())) if (out / path).exists() else {}
        return shards[path].get(hosts_key(place, operand))
    return read


def add_kin(composer: C.Composer, out: Path, root: Path | None = None, dry_run: bool = False, log=print) -> dict:
    """Write the kin table (`KIN`) into a finished export made without it, as `add` writes records:
    under the checks of `_addable`, with `PENDING` written first, the table to `.work/`, and
    `export-web-pack` publishing it, adding it to the manifest's `added` and giving the version
    `+kin`; a stopped run carries on from the table it wrote. The table names hosts by their place
    in the folder's host lists and contours by their index in its glyphs: the probe is every host
    list it reads, which must list the hosts the composer's index lists, in its order, else
    `AddError`. Needs no `.work/` of the folder. `dry_run` checks everything and writes nothing.
    A folder that holds its table is left as it is. Returns `{"kins", "probe"}`: the kins the table
    cuts and the host lists the probe compared."""
    commit, manifest, pending = _addable(composer, out, "kin", root)
    if pending is None and "kin" in manifest["files"]:
        log("the folder holds its kin table")
        return {"kins": 0, "probe": 0}
    if composer.kvg is None:
        raise AddError("the kin table is cut along KanjiVG, and the composer has no KanjiVG")
    index, _ = composer._index
    lists = _folder_hosts(out)
    lower = kin_lower(composer, lambda place, operand: lists(place, operand) is not None)
    kins = sorted({(place, other) for place, by_lower in lower.items() for found in by_lower.values() for other, _ in found})
    for place, other in kins:
        if [(h["h"], h["r"]) for h in lists(place, other)] != [(e[0], k) for k, e in enumerate(index[(place, other)])]:
            raise AddError(f"the folder's host list of {other} in {place} is not the index's: this commit does not write the lists it holds")
    log(f"{len(kins)} kins, their host lists as the folder holds them")
    if dry_run:
        return {"kins": len(kins), "probe": len(kins)}
    pending = pending or {"shards": {}, "added": {"set": "kin", "commit": commit, "keys": len(kins), "probe": len(kins)},
                          **{k: manifest["files"]["records"][k] for k in ("bytes", "entries")}}
    # The pending addition first: a run stopped between the two still finds the folder addable.
    _replace(out / PENDING, _dump(pending))
    (out / ".complete").unlink(missing_ok=True)
    if not (out / WORK / KIN).exists():
        _replace(out / WORK / KIN, _dump(kin_table(composer, lower, log)))
    return {"kins": len(kins), "probe": len(kins)}


def add_siblings(composer: C.Composer, out: Path, root: Path | None = None, dry_run: bool = False, log=print) -> dict:
    """Write the sibling table (`SIBLINGS`) into a finished export made without it, under the checks
    of `_addable`, for `export-web-pack` to publish with the version `+siblings`. The table names
    contours by their index: a host whose glyph the folder records otherwise, or not at all, is left
    to the host lists. A folder made with a han-decompose release takes only that release, whose
    credits it holds. Returns `{"hosts", "left"}`: the characters the table holds and those left out."""
    commit, manifest, pending = _addable(composer, out, "siblings", root, release=False)
    if pending is None and "siblings" in manifest["files"]:
        log("the folder holds its sibling table")
        return {"hosts": 0, "left": 0}
    table = sibling_table(composer, log)
    shards: dict[str, dict] = {}

    def recorded(char: str):
        path = record_shard(char)
        if path not in shards:
            shards[path] = json.loads(gzip.decompress((out / path).read_bytes())) if (out / path).exists() else {}
        return shards[path].get(char, {}).get("G", {}).get("p")

    left = [char for char in table["hosts"] if recorded(char) != part_record(composer.font.glyph(char))["p"]]
    for char in left:
        table["hosts"][char] = dict.fromkeys(table["hosts"][char])
    log(f"{len(table['hosts']) - len(left)} hosts, {len(left)} left out: {''.join(left[:40])}")
    result = {"hosts": len(table["hosts"]) - len(left), "left": len(left)}
    if dry_run:
        return result
    pending = pending or {"shards": {}, "added": {"set": "siblings", "commit": commit, "keys": result["hosts"], "probe": result["hosts"] + len(left)},
                          **{k: manifest["files"]["records"][k] for k in ("bytes", "entries")}}
    if (notice := _decompose_notice(composer, out)) is not None:
        pending["source"] = {**notice, "fields": [SIBLINGS]}
    _replace(out / PENDING, _dump(pending))
    (out / ".complete").unlink(missing_ok=True)
    _replace(out / WORK / SIBLINGS, _dump(table))
    return result


def _decompose_notice(composer: C.Composer, out: Path) -> dict | None:
    """Ship the release's own attributions and licence texts with its cuts. A format 2.0 release names
    its fonts in `fonts.json` alone and holds no `sources.json`."""
    import re
    import shutil

    cutter = getattr(composer, "decompose", None)
    if cutter is None:
        return None
    root = cutter.release_dir
    credits = "sources.json" if (root / "sources.json").exists() else "fonts.json"
    paths = [root / name for name in dict.fromkeys(("README.md", "fonts.json", credits))]
    paths.extend(sorted((root / "LICENSES").glob("*.txt")))
    texts = []
    for path in paths:
        relative = Path("han-decompose") / path.relative_to(root)
        target = out / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(path, target)
        texts.append(relative.as_posix())
    tag = root.name if re.fullmatch(r"v\d+\.\d+\.\d+", root.name) else "v0.1.0"
    return {"fields": ["p/ hosts[].c", "parity"], "name": f"han-decompose {tag}",
            "url": f"https://github.com/mkpoli/han-decompose/releases/tag/{tag}",
            "sources": f"han-decompose/{credits}", "texts": texts}


def _write_manifest(out: Path, manifest: dict) -> None:
    _replace(out / "manifest.json", json.dumps(manifest, ensure_ascii=False, indent=1, sort_keys=True).encode("utf-8"))


def _summary(rows: list[tuple[int, int]]) -> dict:
    raw, gz = np.array([r[0] for r in rows] or [0]), np.array([r[1] for r in rows] or [0])
    return {"files": len(rows), "bytes": int(raw.sum()), "gzip": int(gz.sum()), "median_gzip": int(np.median(gz)),
            "p95_gzip": int(np.percentile(gz, 95)), "max_gzip": int(gz.max())}


class WorkFileError(ValueError):
    """A per-key file under `.work/` that cannot be read back."""


def _sync_dir(path: Path) -> None:
    import os

    fd = os.open(path, os.O_RDONLY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def _sync_files(path: Path) -> None:
    """Flush every file of the filesystem holding `path` to disk: `syncfs`, or a sync of every
    filesystem where the C library has none. A flush that fails raises `OSError`, so the folder
    being built never takes the place of the one before it."""
    import ctypes
    import os

    syncfs = getattr(ctypes.CDLL(None, use_errno=True), "syncfs", None)
    if syncfs is None:
        os.sync()
        return
    fd = os.open(path, os.O_RDONLY)
    try:
        if syncfs(fd) != 0:
            error = ctypes.get_errno()
            raise OSError(error, f"{path}: {os.strerror(error)}")
    finally:
        os.close(fd)


def _read_work(path: Path):
    try:
        return json.loads(gzip.decompress(path.read_bytes()))
    except (OSError, EOFError, ValueError, zlib.error) as error:
        raise WorkFileError(f"{path}: unreadable work file ({error}); delete it and rerun export-web to write it again") from error


def pack(out: Path, root: Path | None = None, log=print, changed: list[str] | None = None) -> dict:
    """Build `g/` and `p/` shards in `out` from the per-key files under `.work/`, and bring the folder
    to this format: `manifest.json` gets `paths`, `record`, the per-shard `files` summaries,
    `format`, the version's format suffix and `pack` (the commit pack ran at, the shard count);
    the parity files and `.export` get the manifest's version. Each folder's shards are built and
    synced beside it and replace it whole, so an unreadable work file or a work folder that is not
    there (`WorkFileError`) stops the pack before the manifest. Returns the manifest.

    After `add`, only the shards `PENDING` lists are rebuilt (`_pack_pending`), and `changed`
    receives those whose bytes differ."""
    import re
    import shutil

    from .vocab import ROOT

    manifest = json.loads((out / "manifest.json").read_text(encoding="utf-8"))
    commit, dirty = _version(root or ROOT)
    version = re.sub(r"-f\d+(?=(\+[\w-]+)*$)", f"-f{FORMAT}", manifest["version"])
    # A work folder that was never moved, or was moved elsewhere, would otherwise pack as empty. An
    # addition rebuilds only the record shards it lists, and none for the kin table.
    pending = json.loads((out / PENDING).read_text(encoding="utf-8")) if (out / PENDING).exists() else None
    rebuilt = ("g", "p") if pending is None else ("g",) if pending["shards"] else ()
    for folder, kind in (("g", "records"), ("p", "hosts")):
        summary = manifest["files"].get(kind, {})
        expected = summary.get("entries", summary.get("files"))
        if folder in rebuilt and expected and not (out / WORK / folder).is_dir():
            raise WorkFileError(f"{out / WORK / folder} is missing, but the manifest records {expected}")
    if pending is not None:
        if pending["added"]["set"] == "kin" and not (out / WORK / KIN).exists():
            raise WorkFileError(f"{out / WORK / KIN} is missing: run export-web --add kin again")
        if pending["added"]["set"] == "siblings" and not (out / WORK / SIBLINGS).exists():
            raise WorkFileError(f"{out / WORK / SIBLINGS} is missing: run export-web --add siblings again")
        return _pack_pending(out, manifest, log, changed if changed is not None else [])
    described: dict[str, str] = {}
    sequences: dict[str, str] = {}
    plain: set[str] = set()
    for folder in ("g", "p"):
        files: dict[str, list[Path]] = {}
        for path in (out / WORK / folder).glob("*/*.json"):
            files.setdefault(path.stem[:SHARD_DIGITS[folder]], []).append(path)
        building = out / f".pack-{folder}"
        if building.exists():
            shutil.rmtree(building)
        building.mkdir()
        sizes = []
        for k, shard in enumerate(sorted(files)):
            entries = dict(_entry(folder, _read_work(path)) for path in files[shard])
            if folder == "g":
                _note_identity(entries, sequences, described, plain)
            sizes.append(_write_gzip(building / shard_file(folder, shard).split("/", 1)[1], entries, sync=False))
            if (k + 1) % 4000 == 0:
                log(f"pack {folder} {k + 1}/{len(files)}")
        # Thousands of small files: one sync for all of them, before the folder takes its place.
        _sync_files(building)
        if (out / folder).exists():
            shutil.rmtree(out / folder)
        building.rename(out / folder)
        kind = "records" if folder == "g" else "hosts"
        manifest["files"][kind] = {**manifest["files"].get(kind, {}), **_summary(sizes),
                                   "entries": sum(len(v) for v in files.values())}
    manifest["files"]["identity"] = _write_identity(out, sequences, described, plain)
    _publish_kin(out, manifest)
    _publish_siblings(out, manifest)
    _stamp_version(out, version)
    manifest["format"] = FORMAT
    manifest["version"] = version
    manifest["paths"] = PATHS
    manifest["record"] = RECORD
    manifest["pack"] = {"commit": f"{commit}{'+dirty' if dirty else ''}", "shards": SHARDS}
    _write_manifest(out, manifest)
    _sync_dir(out)
    return manifest


def _entry(folder: str, value: dict) -> tuple[str, dict | list]:
    """A work file's value as its shard holds it: a record under its key, without the key; a host
    list's entries under place + TAB + operand."""
    if folder == "g":
        return value["k"], {name: field for name, field in value.items() if name != "k"}
    return hosts_key(value["place"], value["operand"]), value["hosts"]


def _note_identity(records: dict[str, dict], sequences: dict[str, str], described: dict[str, str], plain: set[str]) -> None:
    """Take each record into the identity tables: its sequence (`s`), the character it describes
    (`e`), or, with neither, its key among the plain ones."""
    for key, record in records.items():
        if "s" in record:
            sequences[key] = record["s"]
        if "e" in record:
            described[key] = record["e"]
        if "s" in record or "e" in record:
            plain.discard(key)
        else:
            plain.add(key)


def identity(sequences: dict[str, str], described: dict[str, str], plain: Iterable[str] = ()) -> dict:
    """The identity table of an export: every character with its sequence (`sequences`) as two
    lists in step, joined by newlines, what each sequence describes (`described`), and the keys
    that have a record and neither (`plain`), joined by newlines. A reader takes a sequence to
    describe the drawn character listed with it (skipping any listed in `undrawn`, whose font
    lacks a glyph); `e` holds what differs from that, a sequence's own character or null for none,
    and the character of every sequence that several share."""
    characters = sorted(sequences)
    undrawn = [c for c in characters if sequences[c] not in described]
    undrawn_set = set(undrawn)
    implied = {sequences[character]: character for character in characters if character not in undrawn_set}
    drawn = [sequences[character] for character in characters if character not in undrawn_set]
    shared = {sequence for sequence, count in Counter(drawn).items() if count > 1}
    differs = {sequence: described.get(sequence) for sequence in sorted(set(implied) | set(described))
               if sequence in shared or implied.get(sequence) != described.get(sequence)}
    out = {"characters": "\n".join(characters), "sequences": "\n".join(sequences[c] for c in characters), "e": differs,
           "plain": "\n".join(sorted(plain))}
    if undrawn:
        out["undrawn"] = "\n".join(undrawn)
    return out


def read_identity(table: dict) -> tuple[dict[str, str], dict[str, str], set[str]]:
    """`identity` read back: (sequences, described, plain)."""
    characters = table["characters"].split("\n") if table["characters"] else []
    sequences = dict(zip(characters, table["sequences"].split("\n")))
    undrawn = set(table["undrawn"].split("\n")) if table.get("undrawn") else set()
    described: dict[str, str] = {}
    for character, sequence in sequences.items():
        if character not in undrawn and (sequence not in described
                                         or C.common_rank(character) < C.common_rank(described[sequence])):
            described[sequence] = character
    for sequence, character in table["e"].items():
        if character is None:
            described.pop(sequence, None)
        else:
            described[sequence] = character
    return sequences, described, set(table["plain"].split("\n")) if table["plain"] else set()


def _write_identity(out: Path, sequences: dict[str, str], described: dict[str, str], plain: set[str]) -> dict:
    """Write `IDENTITY` and answer its entry in the manifest's `files`."""
    for key in (*sequences, *sequences.values(), *described, *described.values(), *plain):
        if "\n" in key:
            raise ValueError(f"{key!r} holds a newline, which the identity table separates entries with")
    data = _dump(identity(sequences, described, plain))
    _replace(out / IDENTITY, data)
    return {"path": IDENTITY, "bytes": len(data), "gzip": len(gzip.compress(data, 9, mtime=0)),
            "characters": len(sequences), "sequences": len(described), "plain": len(plain)}


def _stamp_version(out: Path, version: str) -> None:
    """Name `version` in the parity files and `.export`, as the manifest names it."""
    for name in ("parity.json", "parity-held-out.json"):
        if (out / name).exists():
            parity = json.loads((out / name).read_text(encoding="utf-8"))
            parity["version"] = version
            _replace(out / name, _dump(parity))
    marker = out / ".export"
    if marker.exists():
        stamp = json.loads(marker.read_text(encoding="utf-8"))
        stamp["version"] = version
        _replace(marker, json.dumps(stamp, ensure_ascii=False, sort_keys=True).encode("utf-8"))


def added_version(version: str, name: str) -> str:
    """The version of a folder `version` once the set `name` is added: `<version>+<name>`, the
    same when it already ends so. Files are served immutable by URL, so new bytes need a new name."""
    return version if version.endswith(f"+{name}") else f"{version}+{name}"


def _pack_pending(out: Path, manifest: dict, log, changed: list[str]) -> dict:
    """Rebuild the record shards `PENDING` lists from their work files, each replaced on its own,
    note in `changed` those whose bytes differ from what they were before `add` (so a stopped run
    rerun counts the same), bring the records' summary up to date (gzip figures from every shard's
    size, raw bytes and entries against `PENDING`'s figures from before) and add the addition, with
    `shards` the count changed, to the manifest's `added` (once, should a run stop after the manifest). The version gains `+<set>`
    (`added_version`), in the manifest, the parity files and `.export`."""
    pending = json.loads((out / PENDING).read_text(encoding="utf-8"))
    # An addition is packed into the shards of the format it was written for. One left unpacked in
    # a folder of an earlier format has no identity table to add to, and its shards are not these.
    if manifest.get("format") != FORMAT or not (out / IDENTITY).exists():
        raise WorkFileError(f"{out / PENDING} holds an addition to a format {manifest.get('format')} folder: "
                            f"pack it at the commit that added it, then pack again to bring the folder to format {FORMAT}")
    summary = dict(manifest["files"]["records"])
    sequences, described, plain = read_identity(json.loads((out / IDENTITY).read_text(encoding="utf-8")))
    raw = entries = 0
    for k, (shard, before) in enumerate(sorted(pending["shards"].items())):
        h = Path(shard).stem
        records = dict(_entry("g", _read_work(path)) for path in sorted((out / WORK / "g" / h[:2]).glob(f"{h}*.json")))
        _note_identity(records, sequences, described, plain)
        data = _dump(records)
        packed = gzip.compress(data, 9, mtime=0)
        target = out / shard
        if not target.exists() or target.read_bytes() != packed:
            _replace(target, packed)
        if hashlib.sha256(packed).hexdigest() != before["sha256"]:
            changed.append(shard)
        raw += len(data) - before["bytes"]
        entries += len(records) - before["entries"]
        if (k + 1) % 500 == 0:
            log(f"pack {k + 1}/{len(pending['shards'])}")
    for folder in sorted({(out / shard).parent for shard in pending["shards"]}):
        _sync_dir(folder)
    _sync_dir(out / "g")
    held = sorted(path.stat().st_size for path in (out / "g").glob("*/*.json"))
    gz = np.array(held or [0])
    summary.update({"files": len(held), "gzip": int(gz.sum()), "median_gzip": int(np.median(gz)),
                    "p95_gzip": int(np.percentile(gz, 95)), "max_gzip": int(gz.max()),
                    "bytes": pending["bytes"] + raw, "entries": pending["entries"] + entries})
    manifest["files"]["records"] = summary
    manifest["files"]["identity"] = _write_identity(out, sequences, described, plain)
    # A stopped addition packs the records it wrote: only those are listed.
    _write_variants(out, manifest, [key for key in pending.get("variants", []) if (out / record_work(key)).exists()])
    _publish_kin(out, manifest)
    _publish_siblings(out, manifest)
    if source := pending.get("source"):
        sources = manifest.setdefault("licences", {}).setdefault("sources", [])
        known = next((s for s in sources if s.get("url") == source["url"]), None)
        if known is None:
            sources.append(source)
        elif SIBLINGS not in known["fields"]:
            known["fields"].append(SIBLINGS)
    entry = {**pending["added"], "shards": len(changed)}
    if manifest.get("added", [None])[-1] != entry:
        manifest.setdefault("added", []).append(entry)
    manifest["version"] = added_version(manifest["version"], pending["added"]["set"])
    _stamp_version(out, manifest["version"])
    _write_manifest(out, manifest)
    (out / PENDING).unlink()
    _sync_dir(out)
    log(f"{len(changed)} of {len(pending['shards'])} shards changed")
    return manifest


#: What names the export that wrote a folder rather than what it draws: left out when two folders are compared.
_NAMING = {"version", "pack"}
#: The browser engine's table of ink boxes by export commit (`js/src/chain-ink.js`): the one place a
#: port draws by the commit an export names.
COMMIT_KEYED = "js/src/chain-ink-metrics.json"


def _commit_keyed() -> dict:
    from .vocab import ROOT

    path = ROOT / COMMIT_KEYED
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
#: The keys `compare` lists of each kind, at most.
COMPARE_SAMPLE = 20


def _drawn(name: str, data: bytes):
    """A top-level file as it bears on drawing: JSON without what names its export, text as bytes."""
    if not name.endswith(".json"):
        return data
    value = json.loads(gzip.decompress(data) if data[:2] == b"\x1f\x8b" else data)
    if isinstance(value, dict):
        value = {k: v for k, v in value.items() if k not in _NAMING}
        if name == "manifest.json":
            # The commit stands in for what the browser engine keys by it.
            composer = value.get("composer", {})
            value["composer"] = {k: v for k, v in composer.items() if k not in ("commit", "dirty")}
            value["composer"]["keyed"] = _commit_keyed().get(composer.get("commit"))
    return value


def compare(old: Path, new: Path) -> dict:
    """What differs between two packed exports of one style: the top-level files read as drawing data
    (the version and the commit left out, but what `COMMIT_KEYED` holds for the commit kept), and
    every record and host list by key. A shard whose bytes are the same in both is not decoded.
    `same` is true when nothing a port reads differs, so `new` need not be published in place of
    `old`."""
    files = sorted({p.name for folder in (old, new) for p in folder.iterdir() if p.is_file() and not p.name.startswith(".")})
    differ = []
    for name in files:
        a, b = old / name, new / name
        if not a.exists() or not b.exists() or _drawn(name, a.read_bytes()) != _drawn(name, b.read_bytes()):
            differ.append(name)
    report: dict = {"files": differ}
    manifest = json.loads((new / "manifest.json").read_text(encoding="utf-8"))["files"]
    for folder, kind in (("g", "records"), ("p", "hosts")):
        counts = {"same": 0, "changed": 0, "added": 0, "removed": 0}
        keys: dict[str, list[str]] = {"changed": [], "added": [], "removed": []}
        shards = sorted({str(p.relative_to(root)) for root in (old, new) for p in (root / folder).rglob("*.json")})
        for shard in shards:
            a, b = old / shard, new / shard
            raw = (a.read_bytes() if a.exists() else None, b.read_bytes() if b.exists() else None)
            if raw[0] == raw[1]:
                continue
            before, after = (json.loads(gzip.decompress(r)) if r is not None else {} for r in raw)
            for key in sorted(before.keys() | after.keys()):
                kind_ = "added" if key not in before else "removed" if key not in after else None if before[key] == after[key] else "changed"
                if kind_ is not None:
                    counts[kind_] += 1
                    if len(keys[kind_]) < COMPARE_SAMPLE:
                        keys[kind_].append(key)
        # Every key of the new export that is neither changed nor added is the same, decoded or not.
        counts["same"] = manifest[kind]["entries"] - counts["changed"] - counts["added"]
        report[kind] = {**counts, **{f"{k}_keys": v for k, v in keys.items() if v}}
    report["same"] = not differ and all(report[k][c] == 0 for k in ("records", "hosts") for c in ("changed", "added", "removed"))
    return report
