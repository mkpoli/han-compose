"""Build `data/vocab/selector-forms.tsv` and `js/src/selector-forms.json` from `ids-input`.

A row gives a character with an ideographic variation selector and the sequence it is drawn from in
a face with no glyph for it: 若 U+E0103 as ⿱⺿右. `ids-input` describes each registered sequence
twice, by the components of GlyphWiki's glyph (`data/variant-descriptions.tsv.gz`) and by up to
three drawings (`data/open-data/ivd/sequences.tsv.gz`). A form is taken where

- a description of another variation sequence uses it as a component,
- its description names other components than every description of its base character, since a face
  would otherwise draw the base and pass it off as the form, and
- the description is written in characters and operators alone.

    uv run python scripts/build_selector_forms.py [--ids-input PATH]
"""
from __future__ import annotations

import argparse
import gzip
import hashlib
import json
import re
from collections.abc import Iterator
from pathlib import Path

from build_han_ids import default_ids_input
from han_compose import compose

ROOT = Path(__file__).resolve().parents[1]
OUT_TSV = ROOT / "data/vocab/selector-forms.tsv"
OUT_JSON = ROOT / "js/src/selector-forms.json"
PLAIN = ROOT / "js/src/plain-variants.json"
COMPONENTS = "data/variant-descriptions.tsv.gz"
DRAWINGS = "data/open-data/ivd/sequences.tsv.gz"
CORPUS = "data/ids-corpus.json.gz"

SELECTOR = re.compile("[\U000e0100-\U000e01ef]")
FORM = re.compile(".[\U000e0100-\U000e01ef]", re.DOTALL)
#: Entity names, glyph names, UCV letters and parts marked unknown.
NOT_CHARACTERS = re.compile(r"[&;A-Za-z？]")

#: Forms left out after a look at their drawings beside GlyphWiki's in all six faces: they fall
#: apart, show another shape than the registered one, or come out as the base character, since the
#: faces draw that with the same components.
UNDRAWN = {
    "㡭\U000e0100": "the second 𢆸 shrinks beside the first",
    "襄\U000e0102": "the four parts pull apart",
    "養\U000e0105": "⿻丷𡗗 crosses strokes that stand apart",
    "𥈠\U000e0104": "the parts under 厂 collapse",
    "喆\U000e0102": "the second 𠮷 shrinks beside the first",
    "延\U000e0104": "drawn with 乏; the registered form joins 止 below",
    "邦\U000e0104": "龵 comes out as 扌",
    "葛\U000e0108": "the registered form has ⺿ over 曷, which this description leaves out",
    "薦\U000e0102": "the registered form has ⺿, which this description leaves out",
    "俊\U000e0102": "same as 俊",
    "徵\U000e0101": "same as 徵",
    "朝\U000e0101": "same as 朝",
    "縢\U000e0101": "same as 縢",
    "翰\U000e0100": "same as 翰",
    "𠦄\U000e0102": "same as 𠦄",
}


def rows(path: Path) -> Iterator[list[str]]:
    with gzip.open(path, "rt", encoding="utf-8") as fh:
        for line in fh:
            if not line.startswith("#"):
                yield line.rstrip("\n").split("\t")


def usable(sequence: str) -> bool:
    if not sequence or NOT_CHARACTERS.search(sequence):
        return False
    try:
        return isinstance(compose.parse(sequence), tuple)
    except ValueError:
        return False


def base_descriptions(path: Path) -> dict[str, set[str]]:
    """Every description the corpus holds of each encoded ideograph, whatever its region."""
    out: dict[str, set[str]] = {}
    with gzip.open(path, "rt", encoding="utf-8") as fh:
        for subject, text, resolved, *_ in json.load(fh)["descriptions"]["rows"]:
            if subject.startswith("ucs:"):
                out.setdefault(chr(int(subject[4:], 16)), set()).update({text, resolved or text})
    return out


def build(ids_input: Path) -> dict[str, tuple[str, str]]:
    """Form → its sequence and the table that gives it."""
    readings: dict[str, list[tuple[str, str]]] = {}
    used: set[str] = set()
    for text, sequence, how, *_ in rows(ids_input / COMPONENTS):
        if how != "drawn":
            readings.setdefault(text, []).append((sequence, "components"))
            used |= set(FORM.findall(sequence))
    for row in list(rows(ids_input / DRAWINGS))[1:]:
        row += [""] * (5 - len(row))
        sequence = row[4] or row[3]
        readings.setdefault(row[1], []).append((sequence, "drawings"))
        used |= set(FORM.findall(sequence))
    plain = {base + chr(int(selector, 16))
             for selector, bases in json.loads(PLAIN.read_text(encoding="utf-8"))["serif"].items() for base in bases}
    described = base_descriptions(ids_input / CORPUS)

    forms: dict[str, tuple[str, str]] = {}
    wanted = {form for form in readings if FORM.fullmatch(form) and form not in plain and form not in UNDRAWN}
    grown = True
    while grown:
        grown = False
        for form in sorted(wanted - set(forms)):
            for sequence, table in readings[form]:
                # An inner form without a row is written as its base: most are the base's own glyph.
                written = FORM.sub(lambda m: m[0] if m[0] in forms else m[0][0], sequence)
                differs = SELECTOR.sub("", written) not in described.get(form[0], set())
                if usable(written) and (differs or any(inner in forms for inner in FORM.findall(written))):
                    forms[form] = (written, table)
                    grown = True
                    break
    kept = used & set(forms)
    while inner := {f for form in kept for f in FORM.findall(forms[form][0]) if f in forms} - kept:
        kept |= inner
    return {form: forms[form] for form in sorted(kept)}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--ids-input", type=Path, default=default_ids_input())
    args = parser.parse_args()
    forms = build(args.ids_input)
    digests = [f"#   {name}: sha256:{hashlib.sha256((args.ids_input / name).read_bytes()).hexdigest()[:16]}"
               for name in (COMPONENTS, DRAWINGS)]
    lines = [
        "# Characters with a variation selector and the sequence each is drawn from where the face has no glyph for it; see scripts/build_selector_forms.py.",
        "# source ids-input (https://github.com/mkpoli/ids-input), read from GlyphWiki's glyphs (dump of 2026-11-14; GlyphWiki data licence), BabelStone IDS (public domain) and Yi Bai's IDS (MIT); the drawings table also from Noto Sans CJK and IPAmj Mincho (CC0 1.0).",
        *digests,
        "# columns: form, code points, sequence, source (components: variant-descriptions.tsv.gz; drawings: open-data/ivd/sequences.tsv.gz)",
        "form\tcodepoints\tsequence\tsource",
        *(f"{form}\t{ord(form[0]):04X} {ord(form[1]):04X}\t{sequence}\t{table}" for form, (sequence, table) in forms.items()),
    ]
    OUT_TSV.write_text("\n".join(lines) + "\n", encoding="utf-8")
    OUT_JSON.write_text(json.dumps({"sequences": {form: sequence for form, (sequence, _) in forms.items()}},
                                   ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{len(forms)} forms")


if __name__ == "__main__":
    main()
