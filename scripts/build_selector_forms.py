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
    "遂\U000e0104": "the registered form has 八 and a bar over 豕; every face draws 㒸 with 丷",
    "前\U000e0101": "the registered form has slanted strokes in 月, which this description leaves out",
    "萠\U000e0103": "the registered form has slanted strokes in 朋, which this description leaves out",
    "殻\U000e0101": "Fangsong and Regular draw 売 stiff and small, and Woodblock and Pen have only a Sans outline of it",
    "俊\U000e0102": "same as 俊",
    "徵\U000e0101": "same as 徵",
    "朝\U000e0101": "same as 朝",
    "縢\U000e0101": "same as 縢",
    "翰\U000e0100": "same as 翰",
    "𠦄\U000e0102": "same as 𠦄",
}

#: Styles that draw a form in another shape than the registered one, or let it fall apart, where the
#: others draw it well.
WITHOUT = {
    "害\U000e0103": ("woodblock",),  # 丯 built of 彡 and 丨 hides 宀
    "𠨧\U000e0101": ("woodblock",),  # the foot breaks away from the top
    "既\U000e0103": ("fangsong",),  # 旡 built of 无 and 丨 comes out pressed and dark
    "歰\U000e0103": ("sans", "serif"),  # the dot of 刃 stands beside the sweep, and the pairs run together
    "舀\U000e0105": ("serif",),  # another form of 爫, cut from 寽
    "𦐇\U000e0100": ("sans",),  # 冃 comes out as 日, the same as U+E0101
    "录\U000e0101": ("regular",),  # another top, cut from 浸
    "芮\U000e0103": ("woodblock", "fangsong"),  # 內 comes out with 人, as in 芮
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


def written_alike(readings: dict[str, list[tuple[str, str]]], forms: dict[str, tuple[str, str]], partial: set[str]) -> set[str]:
    """The forms whose writing out makes two sequences of one character the same: 荂 U+E0103 as ⿱⺿夸
    makes 𧪮 U+E0101 (⿰訁荂󠄃) the same as U+E0100 (⿰訁⿱⺿夸). The glyph a
    fallback font has for the form still tells such a pair apart, so it stays in use where there is one.
    `partial` holds the forms whose description names a form that has none itself. They keep that
    glyph first, so the one form of a pair that is described in full (萬 U+E0104 beside U+E0103) is
    drawn from its sequence, if that leaves every sibling apart."""
    alike: set[str] = set()

    def out(sequence: str) -> str:
        """`sequence` with every form written out that is not in `alike`."""
        while (written := FORM.sub(lambda m: forms[m[0]][0] if m[0] in forms and m[0] not in alike else m[0], sequence)) != sequence:
            sequence = written
        return FORM.sub(lambda m: m[0] if m[0] in alike else m[0][0], sequence)

    siblings: dict[str, set[str]] = {}
    for form, rows_of in readings.items():
        if FORM.fullmatch(form) and (first := next((s for s, _ in rows_of if usable(s)), None)):
            # Two rows that differ only in a selector no form stands for were alike before.
            siblings.setdefault(form[0], set()).add(FORM.sub(lambda m: m[0] if m[0] in forms else m[0][0], first))
    while True:
        found: set[str] = set()
        for sequences in siblings.values():
            by_shape: dict[str, set[str]] = {}
            for sequence in sequences:
                by_shape.setdefault(out(sequence), set()).add(sequence)
            for same in by_shape.values():
                if len(same) > 1:
                    named = {form for s in same for form in FORM.findall(s) if form in forms} - alike
                    found |= named & partial or named
        if not found:
            return alike
        alike |= found


def build(ids_input: Path) -> dict[str, tuple[str, str, str]]:
    """Form → its sequence, the table that gives it, and `borrowed` where a fallback font's glyph is
    drawn before the sequence (`written_alike`)."""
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
    partial: set[str] = set()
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
                    if written != sequence:
                        partial.add(form)
                    grown = True
                    break
    alike = written_alike(readings, forms, partial)
    kept = used & set(forms)
    while inner := {f for form in kept for f in FORM.findall(forms[form][0]) if f in forms} - kept:
        kept |= inner
    return {form: (*forms[form], "borrowed" if form in alike else "") for form in sorted(kept)}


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
        "# columns: form, code points, sequence, source (components: variant-descriptions.tsv.gz; drawings: open-data/ivd/sequences.tsv.gz), glyph (borrowed: a fallback font's glyph is drawn before the sequence, as the sequence would make two registered forms of one character alike), without (styles that draw the form as if it had no sequence)",
        "form\tcodepoints\tsequence\tsource\tglyph\twithout",
        *(f"{form}\t{ord(form[0]):04X} {ord(form[1]):04X}\t{sequence}\t{table}\t{glyph}\t{','.join(WITHOUT.get(form, ()))}" for form, (sequence, table, glyph) in forms.items()),
    ]
    OUT_TSV.write_text("\n".join(lines) + "\n", encoding="utf-8")
    OUT_JSON.write_text(json.dumps({"sequences": {form: row[0] for form, row in forms.items()},
                                    "borrowed": [form for form, row in forms.items() if row[2]],
                                    "without": {style: [form for form in forms if style in WITHOUT.get(form, ())]
                                                for style in sorted({s for styles in WITHOUT.values() for s in styles})}},
                                   ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{len(forms)} forms")


if __name__ == "__main__":
    main()
