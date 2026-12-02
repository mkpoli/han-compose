"""Merge han-decompose lift runs (Sans + Serif, with positional cut libraries) into
`data/custom-forms.json.gz`.

Keeps all existing entries in `data/custom-forms.json.gz` (including Jigmo Serif cuts), adds every
newly lifted Sans and Serif form cut (entities, BabelStone numbered components via their entity
aliases, and zi.tools chains), and populates `hosts[style][key][place]` from han-decompose's
per-position `library/` cuts so han-compose picks position-matched cuts when composing.

    uv run scripts/import_decompose_custom_forms.py \
        --sans ~/.cache/han-decompose/runs/custom-cuts-sans \
        --serif ~/.cache/han-decompose/runs/custom-cuts-serif
"""

from __future__ import annotations

import argparse
import base64
import glob
import gzip
import json
import math
import struct
from collections import defaultdict
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "custom-forms.json.gz"
COMPONENTS = ROOT / "data" / "custom-components.json.gz"
QUANT = 4

FACE_NAMES = {
    "noto-sans-cjk-jp@2.004": "Noto Sans CJK JP",
    "plangothic-p1@2.9.5795": "Plangothic P1",
    "plangothic-p2@2.9.5795": "Plangothic P2",
    "noto-serif-cjk-jp@2.003": "Noto Serif CJK JP",
}


def _load_aliases() -> dict[str, list[str]]:
    """Map han-decompose component IDs (`chise:CDP-8958`, `bsp:2`, `x:X-00083`) to the entity /
    chain / `&X-NNNNN;` keys han-compose uses."""
    by_x: dict[str, list[str]] = defaultdict(list)
    by_comp: dict[str, list[str]] = defaultdict(list)
    if not COMPONENTS.exists():
        return by_comp
    rows = json.loads(gzip.decompress(COMPONENTS.read_bytes()))["components"]
    for row in rows:
        xid = row.get("id")
        text = row["text"]
        kind = row["kind"]
        if xid and kind in ("entity", "chain"):
            by_x[xid].append(text)
    for row in rows:
        xid = row.get("id")
        text = row["text"]
        kind = row["kind"]
        keys: list[str] = []
        if kind == "entity":
            keys.append(text)
            comp = f"chise:{text[1:-1]}"
        elif kind == "numbered":
            num = text.strip("{}")
            comp = f"bsp:{num}"
            if xid:
                keys.extend(k for k in by_x.get(xid, ()) if k.startswith("&"))
                if not keys:
                    keys.append(f"&{xid};")
        elif kind == "chain" and xid:
            keys.append(text)
            comp = f"x:{xid}"
        else:
            continue
        if xid:
            for k in by_x.get(xid, ()):
                if k not in keys:
                    keys.append(k)
        for k in keys:
            if k not in by_comp[comp]:
                by_comp[comp].append(k)
        if xid:
            x_comp = f"x:{xid}"
            for k in keys or [f"&{xid};"]:
                if k not in by_comp[x_comp]:
                    by_comp[x_comp].append(k)
    return by_comp


def _contour_points(coords_q100: list[int]) -> list[tuple[float, float]]:
    return [(coords_q100[i] / 100.0, coords_q100[i + 1] / 100.0) for i in range(0, len(coords_q100), 2)]


def _contours_box(contours: list[tuple[str, list[tuple[float, float]]]]) -> list[float]:
    xs = [x for _, pts in contours for x, _ in pts]
    ys = [y for _, pts in contours for _, y in pts]
    return [round(min(xs), 2), round(min(ys), 2), round(max(xs), 2), round(max(ys), 2)]


def _contours_ink(contours: list[tuple[str, list[tuple[float, float]]]]) -> float:
    total = 0.0
    for _, pts in contours:
        n = len(pts)
        for i in range(n):
            x0, y0 = pts[i]
            x1, y1 = pts[(i + 1) % n]
            total += math.hypot(x1 - x0, y1 - y0)
    return total


def _pack_part(contours: list[tuple[str, list[tuple[float, float]]]]) -> list[list[str]]:
    packed: list[list[str]] = []
    for ops, pts in contours:
        flat: list[int] = []
        for x, y in pts:
            flat.append(round(x * QUANT))
            flat.append(round(y * QUANT))
        raw = struct.pack(f"<{len(flat)}h", *flat)
        zeros = b"\x00" * len(raw)
        packed.append([ops, base64.b64encode(raw).decode("ascii"), base64.b64encode(zeros).decode("ascii")])
    return packed


def _form_g(contours: list[tuple[str, list[tuple[float, float]]]]) -> list[list[list[Any]]]:
    return [[[ops, [round(v, 2) for pt in pts for v in pt]] for ops, pts in contours]]


def _shape_features(contours: list[tuple[str, list[tuple[float, float]]]], box: list[float], ink: float) -> list[float]:
    # 71 floats: [1.0, b/1000 (4), log(ink)/10, log(w/h), 8x8 occupancy grid (64)]
    w = max(box[2] - box[0], 1.0)
    h = max(box[3] - box[1], 1.0)
    grid = [0.0] * 64
    for _, pts in contours:
        for x, y in pts:
            ci = min(7, max(0, int((x - box[0]) / w * 8)))
            ri = min(7, max(0, int((box[3] - y) / h * 8)))
            grid[ri * 8 + ci] = min(1.0, grid[ri * 8 + ci] + 0.25)
    feats = [
        1.0,
        box[0] / 1000.0,
        box[1] / 1000.0,
        box[2] / 1000.0,
        box[3] / 1000.0,
        math.log(max(ink, 1.0)) / 10.0,
        math.log(w / h),
        *grid,
    ]
    return [round(v, 4) for v in feats]


def _load_decompose_run(run_dir: Path) -> tuple[dict[str, dict[str, Any]], dict[str, dict[str, list[str]]], dict[str, dict[str, Any]], dict[str, dict[str, Any]]]:
    forms: dict[str, dict[str, Any]] = {}
    for p in sorted(glob.glob(str(run_dir / "forms" / "*.json.gz"))):
        d = json.loads(gzip.decompress(Path(p).read_bytes()))
        for comp, styles in d.get("forms", {}).items():
            for entry in styles.values():
                forms.setdefault(comp, entry)

    library: dict[str, dict[str, list[str]]] = defaultdict(lambda: defaultdict(list))
    for p in sorted(glob.glob(str(run_dir / "library" / "*.json.gz"))):
        d = json.loads(gzip.decompress(Path(p).read_bytes()))
        for comp, styles in d.get("library", {}).items():
            for by_place in styles.values():
                for place, cut_ids in by_place.items():
                    for cid in cut_ids:
                        if cid not in library[comp][place]:
                            library[comp][place].append(cid)

    cuts_by_id: dict[str, dict[str, Any]] = {}
    for p in sorted(glob.glob(str(run_dir / "cuts" / "*" / "*.json.gz"))):
        d = json.loads(gzip.decompress(Path(p).read_bytes()))
        for reading in d.get("readings", []):
            for cut in reading.get("cuts", []):
                cuts_by_id[cut["id"]] = {**cut, "_reading": reading}

    outlines_by_glyph: dict[str, dict[str, Any]] = {}
    for p in sorted(glob.glob(str(run_dir / "outlines" / "*" / "*.json.gz"))):
        d = json.loads(gzip.decompress(Path(p).read_bytes()))
        font = d["font"]
        for sel, rec in d.get("glyphs", {}).items():
            outlines_by_glyph[f"{font}/{sel}"] = rec

    return forms, library, cuts_by_id, outlines_by_glyph


def _extract_contours(cut_id: str, cuts_by_id: dict[str, dict[str, Any]], outlines_by_glyph: dict[str, dict[str, Any]]) -> tuple[list[tuple[str, list[tuple[float, float]]]], str, str, dict[str, Any]] | None:
    cut = cuts_by_id.get(cut_id)
    if not cut:
        return None
    glyph_id = cut_id.split("~", 1)[0]
    font, sel = glyph_id.split("/", 1)
    if not sel.startswith("U+"):
        return None
    host_char = chr(int(sel[2:].split(".")[0], 16))
    rec = outlines_by_glyph.get(glyph_id)
    if not rec:
        return None
    all_contours = rec["contours"]
    selected = []
    for idx in cut["contours"]:
        if 0 <= idx < len(all_contours):
            ops, coords = all_contours[idx]
            selected.append((ops, _contour_points(coords)))
    if not selected:
        return None
    return selected, host_char, font, cut


def merge_style(data: dict[str, Any], style: str, run_dir: Path, aliases: dict[str, list[str]]) -> tuple[int, int]:
    forms_in, library_in, cuts_by_id, outlines_by_glyph = _load_decompose_run(run_dir)
    out_forms = data["forms"].setdefault(style, {})
    out_hosts = data["hosts"].setdefault(style, {})
    added_forms = 0
    added_host_keys = 0

    for comp, form_meta in sorted(forms_in.items()):
        keys = aliases.get(comp, [])
        if not keys:
            continue
        extracted = _extract_contours(form_meta["cut"], cuts_by_id, outlines_by_glyph)
        if not extracted:
            continue
        contours, host_char, font, _ = extracted
        box = _contours_box(contours)
        ink = _contours_ink(contours)

        # Build positional host entries from han-decompose's library
        place_entries: dict[str, list[dict[str, Any]]] = {}
        for place, cut_ids in sorted(library_in.get(comp, {}).items()):
            rows = []
            seen_hosts: set[str] = set()
            for rank, cid in enumerate(cut_ids):
                got = _extract_contours(cid, cuts_by_id, outlines_by_glyph)
                if not got:
                    continue
                c_contours, c_host, c_font, c_cut = got
                if c_host in seen_hosts:
                    continue
                seen_hosts.add(c_host)
                c_box = _contours_box(c_contours)
                frame = c_cut.get("frame") or outlines_by_glyph[cid.split("~", 1)[0]]["box"]
                c_reading = c_cut["_reading"]
                op = c_reading["text"][0] if c_reading.get("text") else "⿰"
                path = c_cut.get("path") or [0]
                side = path[-1] if isinstance(path, list) and path else 0
                rows.append({
                    "r": len(rows),
                    "h": c_host,
                    "i": side,
                    "op": op,
                    "ok": [],
                    "si": round(_contours_ink(c_contours), 1),
                    "d": 0,
                    "v": 0,
                    "j": 0,
                    "c": {"b": c_box, "fr": frame, "wh": 1, "g": 0.0, "p": _pack_part(c_contours)},
                })
            if rows:
                place_entries[place] = rows

        usual: dict[str, Any] = {}
        for place, rows in place_entries.items():
            boxes = [r["c"]["b"] for r in rows]
            n = len(boxes)
            mean = [round(sum(b[i] for b in boxes) / n, 2) for i in range(4)]
            spread = [round(math.sqrt(max(sum(b[i] ** 2 for b in boxes) / n - mean[i] ** 2, 0.0)), 2) for i in range(4)]
            usual[place] = [mean, spread, n]

        form_entry = {
            "g": _form_g(contours),
            "record": {
                "ink": round(ink, 1),
                "o": len(contours),
                "f": _shape_features(contours, box, ink),
                "u": usual,
                "P": sorted(place_entries),
            },
            "from": host_char,
            "face": FACE_NAMES.get(font, font),
        }

        for key in keys:
            if key not in out_forms:
                out_forms[key] = form_entry
                added_forms += 1
            if place_entries:
                existing_places = out_hosts.get(key)
                if not existing_places:
                    out_hosts[key] = place_entries
                    added_host_keys += 1
                    # Keep form's record.u / record.P aligned with hosts
                    if key in out_forms and "record" in out_forms[key]:
                        out_forms[key]["record"]["u"] = usual
                        out_forms[key]["record"]["P"] = sorted(place_entries)
                else:
                    # Merge any newly discovered places into existing host map
                    changed = False
                    for place, rows in place_entries.items():
                        if place not in existing_places:
                            existing_places[place] = rows
                            changed = True
                    if changed and key in out_forms and "record" in out_forms[key]:
                        rec_u = out_forms[key]["record"].setdefault("u", {})
                        for place, val in usual.items():
                            rec_u.setdefault(place, val)
                        out_forms[key]["record"]["P"] = sorted(existing_places)

    return added_forms, added_host_keys


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--sans", type=Path, required=True)
    parser.add_argument("--serif", type=Path, required=True)
    args = parser.parse_args()

    data = json.loads(gzip.decompress(OUT.read_bytes()))
    aliases = _load_aliases()
    for style, run_dir in (("sans", args.sans), ("serif", args.serif)):
        before_f, before_h = len(data["forms"].get(style, {})), len(data["hosts"].get(style, {}))
        add_f, add_h = merge_style(data, style, run_dir, aliases)
        after_f, after_h = len(data["forms"].get(style, {})), len(data["hosts"].get(style, {}))
        print(f"{style}: forms {before_f} -> {after_f} (+{add_f}), host-libraries {before_h} -> {after_h} (+{add_h})")

    OUT.write_bytes(gzip.compress(json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8"), 9, mtime=0))
    print(f"Wrote {OUT} ({OUT.stat().st_size / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
