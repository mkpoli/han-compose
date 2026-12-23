"""Time SVG composition and check byte parity with a fixed hash seed for reproducible donor order.

    python scripts/bench_compose_speed.py --out cache/speed-before
    python scripts/bench_compose_speed.py --out cache/speed-after --compare cache/speed-before

Each run uses a fresh composer with startup reported separately, while the first drawing includes
lazy font and donor loading.
--corpus redraws every tracking/hard character with that character excluded; --start/--stop select
fresh-process intervals whose fonts, models, cuts, style and sequence order must match between runs.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import time
from pathlib import Path

from compose_ids import _bench_sets, _collect_less, _composer

from han_compose import compose

SEQUENCES = (
    "⿱⿸麻𧆠⿰𢪀𫯃", "⿰⿰𠨋𠅜⿰泪𤝗", "⿸虍⿰⿱𢉳仡⿱𣎺黨", "⿸戶⿱⿱乹𥐘⿱嘆𠀠", "⿱⿵冃𭟲⿱羸𣞈",
    "⿰亻哥", "⿺走⿲青⿱衣竹谷", "⿸虍⿰片里", "⿸戶木",
)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--compare", type=Path)
    parser.add_argument("--style", choices=compose.STYLES, default="serif")
    parser.add_argument("--corpus", action="store_true")
    parser.add_argument("--start", type=int, default=0)
    parser.add_argument("--stop", type=int)
    args = parser.parse_args()
    if os.environ.get("PYTHONHASHSEED") in (None, "", "random"):
        os.environ["PYTHONHASHSEED"] = "0"
        os.execv(sys.executable, [sys.executable, *sys.argv])
    if args.compare and args.out.resolve() == args.compare.resolve():
        parser.error("--out and --compare must be different directories")
    if args.start < 0 or (args.stop is not None and args.stop <= args.start):
        parser.error("require 0 <= --start < --stop")
    args.out.mkdir(parents=True, exist_ok=True)
    _collect_less()
    start = time.perf_counter()
    composer = _composer(args.style)
    report = {"style": args.style, "hash_seed": os.environ["PYTHONHASHSEED"],
              "startup_s": time.perf_counter() - start,
              "layout": composer.layout is not None, "standalone": composer.standalone is not None,
              "decompose": composer.decompose is not None, "rows": []}
    print(json.dumps({k: v for k, v in report.items() if k != "rows"}), flush=True)
    cases = [("requested", "", sequence) for sequence in SEQUENCES]
    if args.corpus:
        sequences = composer.sequences
        cases.extend((group, char, sequences[char]) for group, chars in _bench_sets().items() for char in chars)
    mismatches = []
    for index, (group, char, sequence) in enumerate(cases[args.start:args.stop], start=args.start):
        composer.exclude = {char} if char else set()
        start = time.perf_counter()
        error = None
        try:
            drawing = compose.svg(composer.compose(sequence)).encode("utf-8")
        except (LookupError, ValueError) as exc:
            drawing, error = b"", f"{type(exc).__name__}: {exc}"
        seconds = time.perf_counter() - start
        name = f"{index}.svg"
        (args.out / name).write_bytes(drawing)
        row = {"group": group, "char": char, "sequence": sequence, "seconds": seconds,
               "sha256": hashlib.sha256(drawing).hexdigest(), "error": error}
        if args.compare:
            row["equal"] = drawing == (args.compare / name).read_bytes()
            if not row["equal"]:
                mismatches.append(sequence)
        report["rows"].append(row)
        print(json.dumps(row, ensure_ascii=False), flush=True)
        (args.out / "timings.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if args.compare:
        expected = json.loads((args.compare / "timings.json").read_text(encoding="utf-8"))
        signature = lambda rows: [(r["group"], r["char"], r["sequence"], r["error"]) for r in rows]
        if (any(expected[k] != report[k] for k in ("style", "hash_seed", "layout", "standalone", "decompose"))
                or signature(expected["rows"]) != signature(report["rows"])):
            raise SystemExit("Run configuration, sequence order, or drawing failures differ")
        if mismatches:
            raise SystemExit(f"SVG mismatch: {', '.join(mismatches)}")
    if any(row["error"] for row in report["rows"] if row["group"] == "requested"):
        raise SystemExit("A requested sequence could not be composed")


if __name__ == "__main__":
    main()
