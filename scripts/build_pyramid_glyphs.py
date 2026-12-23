"""Generate attested one-over-two repeated-component glyphs from `data/vocab/han-ids.tsv`.

Usage: python3 scripts/build_pyramid_glyphs.py [--check]
Only exact IDS and positional forms (牜/牛, 釒/金, 訁/言, 𤣩/王) are accepted.
The lower pair may be written explicitly or as one encoded character.
"""
from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "data/vocab/han-ids.tsv"
TARGETS = (
    ROOT / "src/han_compose/pyramid-glyphs.json",
    ROOT / "js/src/pyramid-glyphs.json",
)
FORMS = {"牜": "牛", "釒": "金", "訁": "言", "𤣩": "王"}


def catalog(text: str) -> list[dict[str, str]]:
    rows: dict[str, list[str]] = {}
    for line in text.splitlines():
        if not line or line.startswith(("#", "code_point\t")):
            continue
        parts = line.split("\t")
        char, sequences = (parts[1], parts[2]) if len(parts) >= 3 else (parts[0], parts[1])
        rows[char] = [re.sub(r"\([^)]*\)$", "", s) for s in sequences.split()]
    result: list[dict[str, str]] = []
    seen: set[tuple[str, str]] = set()
    for char, sequences in rows.items():
        for sequence in sequences:
            # A top leaf and either an explicit lower pair or an encoded pair.
            if not sequence.startswith("⿱") or len(sequence) not in (3, 5):
                continue
            part = sequence[1]
            lower = sequence[2:]
            for pair in ([lower] if lower.startswith("⿰") else rows.get(lower, [])):
                if len(pair) != 3 or pair[0] != "⿰":
                    continue
                if all(FORMS.get(c, c) == part for c in pair[1:]):
                    if (char, sequence) not in seen:
                        seen.add((char, sequence))
                        result.append({"char": char, "part": part,
                                       "sequence": sequence, "pair": pair})
                    break
    return sorted(result, key=lambda row: (ord(row["char"]), row["sequence"]))


def source_header(text: str) -> str:
    for line in text.splitlines():
        if line.startswith("# source ids-input:"):
            return line.removeprefix("# source ids-input: ").strip()
    return "ids-input (data/vocab/han-ids.tsv)"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--source", type=Path, default=SOURCE, help="IDS TSV table")
    args = parser.parse_args()
    text = args.source.read_text(encoding="utf-8")
    output = json.dumps({"source": source_header(text),
                         "entries": catalog(text)}, ensure_ascii=False, indent=2) + "\n"
    if args.check:
        for target in TARGETS:
            if target.read_text(encoding="utf-8") != output:
                raise SystemExit("Pyramid catalog is stale; run scripts/build_pyramid_glyphs.py")
    else:
        for target in TARGETS:
            target.write_text(output, encoding="utf-8")


if __name__ == "__main__":
    main()
