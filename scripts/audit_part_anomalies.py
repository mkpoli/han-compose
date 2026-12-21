"""Mathematical anomaly audit for cut Han component parts across (place, operand) buckets.

Measures every accepted strict=True native host cut in one or more styles using four
scale-normalized, measurable signals:
  1. 64x64 dilated asymmetric coverage vs standalone operand (ref_missing64, ref_extra64, ref_iou64)
  2. 64x64 dilated asymmetric coverage vs same-bucket peers (peer_missing_min, peer_extra_min, peer_iou_med)
  3. Contour-count deficit vs standalone own_outlines and bucket mode (unmerged native contours)
  4. Outline-length (ink) ratio vs bucket median

Usage:
    uv run python scripts/audit_part_anomalies.py --styles sans serif --out report.json
"""
from __future__ import annotations

import argparse
import json
import time
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np

from han_compose import compose as C


def audit_style(style: str) -> dict:
    """Run a single-pass library-wide anomaly audit over all native host nodes in `style`."""
    t0 = time.time()
    comp = C.Composer(C.Font.of(style), C.drawn_sequences(style))
    hosts, _ = comp._index

    unique_nodes: dict[tuple[str, str, tuple], tuple[str, tuple, tuple]] = {}
    for entries in hosts.values():
        for ch, tree, path, _idx in entries:
            if not comp.font.own(ch):
                continue
            k = (ch, C.key(tree), path)
            if k not in unique_nodes:
                unique_nodes[k] = (ch, tree, path)

    items = list(unique_nodes.values())
    print(f"[{style}] Cutting {len(items)} unique native host nodes (loaded in {time.time() - t0:.1f}s)...", flush=True)

    ref_cache: dict[str, tuple[np.ndarray, np.ndarray, int, int | None, float] | None] = {}

    def get_ref(op: str):
        if op in ref_cache:
            return ref_cache[op]
        if not (isinstance(op, str) and len(op) == 1 and comp.font.own(op)):
            ref_cache[op] = None
            return None
        g = comp.font.glyph(op)
        if g is None:
            ref_cache[op] = None
            return None
        m = C._square(g, 64)
        s = int(m.sum())
        if s == 0:
            ref_cache[op] = None
            return None
        val = (m, C._grown_mask(m, 2), s, comp._own_outlines(op), comp.ink(op, g))
        ref_cache[op] = val
        return val

    buckets: dict[tuple[str, str], list[dict]] = defaultdict(list)
    seen_bucket_cut: set[tuple[str, str, str, str, tuple, int]] = set()
    accepted_nodes = 0
    accepted_pieces = 0
    t1 = time.time()

    for n_i, (ch, tree, path) in enumerate(items, 1):
        host = comp._host_node(ch, tree, path, strict=True)
        if host is not None:
            accepted_nodes += 1
            node = tree
            for step in path:
                node = node[1 + step]
            op_code = node[0]
            for idx, (piece, operand) in enumerate(zip(host.pieces, node[1:])):
                if not isinstance(operand, str) or len(operand) != 1:
                    continue
                place = C.slot(op_code, idx)
                cut_key = (place, operand, ch, C.key(tree), path, idx)
                if cut_key in seen_bucket_cut:
                    continue
                ref = get_ref(operand)
                if ref is None:
                    continue
                m64 = C._square(piece, 64)
                m_sum = int(m64.sum())
                if m_sum == 0:
                    continue
                seen_bucket_cut.add(cut_key)
                accepted_pieces += 1
                ref_m, ref_g, ref_sum, _own_cnt, _ref_ink = ref
                g64 = C._grown_mask(m64, 2)
                ref_missing = float((ref_m & ~g64).sum()) / ref_sum
                ref_extra = float((m64 & ~ref_g).sum()) / m_sum
                ref_iou = float((m64 & ref_m).sum()) / max(int((m64 | ref_m).sum()), 1)
                unmerged = bool(piece.contours and not piece.contours[0].measured)
                buckets[(place, operand)].append({
                    "ch": ch,
                    "seq": C.key(tree),
                    "path": list(path),
                    "op": op_code,
                    "cnt": len(piece.contours),
                    "unmerged": unmerged,
                    "m64_bits": np.packbits(m64.ravel()),
                    "g64_bits": np.packbits(g64.ravel()),
                    "m_sum": m_sum,
                    "ref_missing": ref_missing,
                    "ref_extra": ref_extra,
                    "ref_iou": ref_iou,
                    "ink": comp.ink("", piece),
                })

        if n_i % 2000 == 0:
            comp._hosts.clear()
        if n_i % 10000 == 0 or n_i == len(items):
            print(
                f"  [{style}] {n_i}/{len(items)}: accepted_nodes={accepted_nodes}, "
                f"pieces={accepted_pieces}, buckets={len(buckets)} ({time.time() - t1:.1f}s)",
                flush=True,
            )

    anomalies = []
    for (place, operand), cuts in buckets.items():
        ref = get_ref(operand)
        assert ref is not None
        _, _, _, own_cnt, ref_ink = ref
        unmerged_cnts = Counter(c["cnt"] for c in cuts if c["unmerged"])
        mode_cnt = unmerged_cnts.most_common(1)[0][0] if unmerged_cnts else own_cnt
        median_ink = float(np.median([c["ink"] for c in cuts])) if cuts else ref_ink

        peer_sample = []
        seen_peer_ch: set[str] = set()
        for p in cuts:
            if p["ch"] in seen_peer_ch:
                continue
            seen_peer_ch.add(p["ch"])
            peer_sample.append(p)
            if len(peer_sample) >= 16:
                break
        peer_m = [np.unpackbits(p["m64_bits"]).astype(bool) for p in peer_sample]
        peer_g = [np.unpackbits(p["g64_bits"]).astype(bool) for p in peer_sample]
        peer_sum = [p["m_sum"] for p in peer_sample]
        peer_ch = [p["ch"] for p in peer_sample]

        for c in cuts:
            cm = np.unpackbits(c["m64_bits"]).astype(bool)
            cg = np.unpackbits(c["g64_bits"]).astype(bool)
            cs = c["m_sum"]
            p_miss = []
            p_extra = []
            p_iou = []
            for pm, pg, ps, pch in zip(peer_m, peer_g, peer_sum, peer_ch):
                if pch == c["ch"]:
                    continue
                p_miss.append(float((pm & ~cg).sum()) / ps)
                p_extra.append(float((cm & ~pg).sum()) / cs)
                p_iou.append(float((cm & pm).sum()) / max(int((cm | pm).sum()), 1))

            if p_miss:
                peer_missing_min = min(p_miss)
                peer_extra_min = min(p_extra)
                peer_iou_med = float(np.median(p_iou))
            else:
                peer_missing_min = c["ref_missing"]
                peer_extra_min = c["ref_extra"]
                peer_iou_med = c["ref_iou"]

            reasons = []
            if p_miss and peer_missing_min >= 0.16:
                reasons.append("peer_missing64")
            elif not p_miss and c["ref_missing"] >= 0.22 and place not in C.COMBINING_PLACES:
                reasons.append("ref_missing64")
            if p_miss and peer_extra_min >= 0.16:
                reasons.append("peer_extra64")
            elif not p_miss and c["ref_extra"] >= 0.22 and place not in C.COMBINING_PLACES:
                reasons.append("ref_extra64")
            if c["unmerged"] and mode_cnt is not None and c["cnt"] < mode_cnt and c["ref_missing"] >= 0.12:
                reasons.append("contour_deficit")
            ink_ratio = c["ink"] / max(median_ink, 1.0)
            if p_miss and ink_ratio < 0.62 and peer_missing_min >= 0.10:
                reasons.append("ink_deficit")

            if reasons:
                anomalies.append({
                    "place": place,
                    "operand": operand,
                    "host": c["ch"],
                    "cp": f"U+{ord(c['ch']):04X}",
                    "seq": c["seq"],
                    "path": c["path"],
                    "op": c["op"],
                    "unmerged": c["unmerged"],
                    "cnt": c["cnt"],
                    "mode_cnt": mode_cnt,
                    "own_cnt": own_cnt,
                    "n_peers": len(p_miss),
                    "ref_missing64": round(c["ref_missing"], 4),
                    "ref_extra64": round(c["ref_extra"], 4),
                    "ref_iou64": round(c["ref_iou"], 4),
                    "peer_missing_min": round(peer_missing_min, 4),
                    "peer_extra_min": round(peer_extra_min, 4),
                    "peer_iou_med": round(peer_iou_med, 4),
                    "ink_ratio": round(ink_ratio, 3),
                    "reasons": reasons,
                })

    anomalies.sort(key=lambda r: -max(r["peer_missing_min"], r["peer_extra_min"]))
    isolated_truncated = [
        a for a in anomalies
        if a["unmerged"]
        and a["own_cnt"] is not None
        and a["cnt"] < a["own_cnt"]
        and a["place"] not in C.COMBINING_PLACES
        and a["place"] not in C.ENCLOSING_PLACES
        and not a["place"].startswith(C.OVERLAY)
        and ((a["ref_missing64"] > C.TYPICAL_GLYPH and a["ref_extra64"] > 0.15) or a["ref_missing64"] > 0.25)
        and (a["n_peers"] == 0 or a["peer_missing_min"] > 0.15)
    ]
    stats = {
        "style": style,
        "elapsed_s": round(time.time() - t0, 1),
        "nodes_total": len(items),
        "accepted_nodes": accepted_nodes,
        "accepted_pieces": accepted_pieces,
        "buckets": len(buckets),
        "anomalies": len(anomalies),
        "isolated_truncated": len(isolated_truncated),
        "by_reason": dict(Counter(r for a in anomalies for r in a["reasons"])),
    }
    print(f"[{style}] Done in {stats['elapsed_s']}s: {stats}", flush=True)
    return {"stats": stats, "isolated_truncated": isolated_truncated, "anomalies": anomalies}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--styles", nargs="+", default=list(C.STYLES), choices=list(C.STYLES))
    parser.add_argument("--out", type=Path, default=None, help="Optional JSON path for full report")
    args = parser.parse_args()

    results = {}
    for style in args.styles:
        results[style] = audit_style(style)

    if args.out is not None:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(json.dumps(results, ensure_ascii=False, indent=2))
        print(f"Saved report to {args.out}")


if __name__ == "__main__":
    main()
