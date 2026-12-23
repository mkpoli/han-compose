"""Build `data/vocab/han-ids.tsv` and `js/src/extension-j-ids.json` from `ids-input`.

Reads the finest stroke-level descriptions (`lv0`) from `ids-input/data/zi-tools-rows.tsv.gz`
(Yi Bai's zi.tools IDS, MIT), layers `ids-input/data/ids-project.tsv` (curated descriptions, MIT)
on top, and attaches official IRG source region tags from Unihan (`Unihan_IRGSources.txt`,
Unicode-3.0) so `han-compose` knows each ideograph's regional forms without BabelStone IDS.

    uv run python scripts/build_han_ids.py [--ids-input PATH] [--unihan ZIP]
"""
from __future__ import annotations

import argparse
import gzip
import hashlib
import json
import re
import zipfile
from pathlib import Path

from han_compose import compose
from han_compose.vocab import BINARY, TERNARY, UNARY, cache_root

ROOT = Path(__file__).resolve().parents[1]
OUT_TSV = ROOT / "data/vocab/han-ids.tsv"
OUT_EXT_J_JSON = ROOT / "js/src/extension-j-ids.json"

#: CJK Extension J code point range (Unicode 17.0).
EXT_J_FIRST, EXT_J_LAST = 0x323B0, 0x33479

#: Unihan `kIRG_*Source` field -> single-letter region code, in canonical output order.
IRG_FIELDS = (
    ("kIRG_GSource", "G"),
    ("kIRG_HSource", "H"),
    ("kIRG_MSource", "M"),
    ("kIRG_TSource", "T"),
    ("kIRG_JSource", "J"),
    ("kIRG_KSource", "K"),
    ("kIRG_KPSource", "P"),
    ("kIRG_VSource", "V"),
    ("kIRG_USource", "U"),
    ("kIRG_SSource", "S"),
    ("kIRG_UKSource", "B"),
)
REGION_ORDER = tuple(code for _, code in IRG_FIELDS) + ("Q",)
REGION_SET = frozenset(REGION_ORDER)

#: Operators and the places where positional forms are written.
OPERATORS = {**dict.fromkeys(BINARY, 2), **dict.fromkeys(TERNARY, 3), **dict.fromkeys(UNARY, 1)}
PLACES = {"⿰": ("L", "R"), "⿲": ("L", None, "R"), "⿱": ("T", "B"), "⿳": ("T", None, "B")}

PREFIX_RE = re.compile(r"^\{[^}]+\}")
TRAIL_RE = re.compile(r"(?<!#)\(([^()]*)\)$")

#: Explicit zi.tools lv0 component-variant spellings for positional left-side radicals.
LV0_POSITIONAL = {
    ("金", "dt"): "釒",
    ("金", "d."): "釒",
    ("王", "t"): "𤣩",
    ("牛", "t"): "牜",
    ("小", "s"): "𡭔",
    ("小", "s."): "𡭔",
}


def default_ids_input() -> Path:
    """Locate sibling `ids-input` repository from either main checkout or a worktree."""
    for base in (ROOT.parent, ROOT.parents[1]):
        candidate = base / "ids-input"
        if (candidate / "data/zi-tools-rows.tsv.gz").is_file():
            return candidate
    return ROOT.parent / "ids-input"


def default_unihan() -> Path:
    """Locate cached Unihan zip containing `Unihan_IRGSources.txt`."""
    for base in (cache_root(), ROOT / "cache", ROOT.parents[1] / "han-compose/cache"):
        candidate = base / "ucd/unihan/Unihan-16.0.0.zip"
        if candidate.is_file():
            return candidate
    return cache_root() / "ucd/unihan/Unihan-16.0.0.zip"


def load_unihan_regions(zip_path: Path) -> dict[str, str]:
    """Map each ideograph to its sorted Unihan IRG region letters (e.g. `GHTJKPV`)."""
    field_to_code = dict(IRG_FIELDS)
    by_char: dict[str, set[str]] = {}
    with zipfile.ZipFile(zip_path) as zf, zf.open("Unihan_IRGSources.txt") as fh:
        for raw in fh:
            line = raw.decode("utf-8").strip()
            if not line or line.startswith("#"):
                continue
            parts = line.split("\t")
            if len(parts) < 3:
                continue
            code = field_to_code.get(parts[1])
            if not code:
                continue
            ch = chr(int(parts[0].removeprefix("U+"), 16))
            by_char.setdefault(ch, set()).add(code)
    return {
        ch: "".join(r for r in REGION_ORDER if r in codes)
        for ch, codes in by_char.items()
    }


def strip_lv0_variants(seq: str) -> str:
    """Translate explicit positional lv0 component tags (`金dt`->`釒`, `王t`->`𤣩`, `牛t`->`牜`)
    and strip remaining lv0 ASCII/dot variant suffixes, preserving `#(...)` chains and `[...]` modifiers."""
    out: list[str] = []
    i, n = 0, len(seq)
    while i < n:
        ch = seq[i]
        if ch == "#" and i + 1 < n and seq[i + 1] == "(":
            end = seq.find(")", i + 2)
            if end != -1:
                out.append(seq[i:end + 1])
                i = end + 1
                continue
        if ch == "[":
            end = seq.find("]", i + 1)
            if end != -1:
                out.append(seq[i:end + 1])
                i = end + 1
                continue
        if ch in OPERATORS:
            out.append(ch)
            i += 1
            continue
        j = i + 1
        while j < n and seq[j].isascii() and (seq[j].isalnum() or seq[j] == "."):
            j += 1
        tag = seq[i + 1:j]
        out.append(LV0_POSITIONAL.get((ch, tag), ch))
        i = j
    return "".join(out)


def normalize_positional(seq: str) -> str:
    """Write left-slot `言` as `訁` (matching `ids-project.tsv` and `han-compose`)."""
    tokens: list[str] = []
    i, n = 0, len(seq)
    while i < n:
        ch = seq[i]
        if ch == "#" and i + 1 < n and seq[i + 1] == "(":
            end = seq.find(")", i + 2)
            if end != -1:
                tokens.append(seq[i:end + 1])
                i = end + 1
                continue
        if ch in OPERATORS:
            tok = ch
            i += 1
            if i < n and seq[i] == "[":
                end = seq.find("]", i + 1)
                if end != -1:
                    tok += seq[i:end + 1]
                    i = end + 1
            tokens.append(tok)
            continue
        tokens.append(ch)
        i += 1

    stack: list[list[str | None]] = []
    out: list[str] = []
    for tok in tokens:
        place = stack[-1].pop(0) if stack else None
        while stack and not stack[-1]:
            stack.pop()
        op = tok[0]
        if op in OPERATORS:
            stack.append(list(PLACES.get(op, (None,) * OPERATORS[op])))
            out.append(tok)
        elif place == "L" and tok == "言":
            out.append("訁")
        else:
            out.append(tok)
    return "".join(out)


def clean_lv0_sequence(char: str, body: str) -> str | None:
    """Clean one lv0 IDS body and verify `compose.parse` accepts it as a real decomposition."""
    cleaned = normalize_positional(strip_lv0_variants(body))
    if not cleaned or cleaned == "#" or cleaned == char:
        return None
    try:
        parsed = compose.parse(cleaned)
    except ValueError:
        return None
    # Skip identity descriptions (including named single-stroke chains like ㇀ -> #(T))
    # and lone un-decomposed components.
    if parsed == char or isinstance(parsed, str) and not parsed.startswith("#("):
        return None
    return cleaned


def load_ids_project(path: Path) -> dict[str, str]:
    """Load `ids-input/data/ids-project.tsv`: char -> curated primary IDS."""
    out: dict[str, str] = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line or line.startswith("#"):
            continue
        parts = line.split("\t")
        if len(parts) >= 2 and len(parts[0]) == 1:
            seq = parts[1].strip()
            try:
                compose.parse(seq)
            except ValueError:
                continue
            out.setdefault(parts[0], seq)
    return out


def format_row_entries(
    char: str,
    primary_col: str,
    unihan_regions: str,
    curated: str | None,
) -> list[str]:
    """Build space-separated `sequence(REGIONS)` entries for one character."""
    raw_items: list[tuple[str, bool, set[str]]] = []
    claimed: set[str] = set()

    for item in primary_col.split(";"):
        s = PREFIX_RE.sub("", item.strip())
        if not s:
            continue
        match = TRAIL_RE.search(s)
        if match:
            tags = [t.strip() for t in match.group(1).split(",") if t.strip()]
            body = TRAIL_RE.sub("", s)
        else:
            tags = ["."]
            body = s
        is_default = "." in tags
        explicit = {t for t in tags if t in REGION_SET}
        if not is_default and not explicit:
            # Pure stroke-variant tag (e.g. `(d)`, `(qs)`, `(t)`): not a regional form.
            continue
        cleaned = clean_lv0_sequence(char, body)
        if not cleaned:
            continue
        claimed |= explicit
        raw_items.append((cleaned, is_default, explicit))

    # Fallback if every item carried a non-region tag: take the first parseable item.
    if not raw_items:
        for item in primary_col.split(";"):
            s = TRAIL_RE.sub("", PREFIX_RE.sub("", item.strip()))
            cleaned = clean_lv0_sequence(char, s)
            if cleaned:
                raw_items.append((cleaned, True, set()))
                break

    unihan_set = set(unihan_regions)
    merged: dict[str, set[str]] = {}
    order: list[str] = []

    def add(seq: str, regions: set[str]) -> None:
        if seq not in merged:
            merged[seq] = set()
            order.append(seq)
        merged[seq] |= regions

    for seq, is_default, explicit in raw_items:
        regs = set(explicit)
        if is_default:
            regs |= (unihan_set - claimed)
        add(seq, regs)

    # Curated `ids-project.tsv` reading takes precedence over the default entry.
    if curated and curated != char:
        if curated in merged:
            order.remove(curated)
            order.insert(0, curated)
        else:
            default_regs = unihan_set - claimed
            if not default_regs and order:
                default_regs = set(merged[order[0]])
            merged = {curated: default_regs, **merged}
            order.insert(0, curated)

    formatted: list[str] = []
    for seq in order:
        regs = "".join(r for r in REGION_ORDER if r in merged[seq])
        formatted.append(f"{seq}({regs})" if regs else seq)
    return formatted


def build(ids_input: Path, unihan_zip: Path) -> tuple[str, dict[str, str], dict[str, int]]:
    zi_path = ids_input / "data/zi-tools-rows.tsv.gz"
    proj_path = ids_input / "data/ids-project.tsv"

    unihan = load_unihan_regions(unihan_zip)
    curated = load_ids_project(proj_path)

    rows_by_cp: dict[int, tuple[str, list[str]]] = {}
    zi_header = ""
    with gzip.open(zi_path, "rt", encoding="utf-8") as fh:
        for line in fh:
            if line.startswith("#"):
                if not zi_header:
                    zi_header = line.lstrip("# ").strip()
                continue
            if not line.strip():
                continue
            lvl_s, rest = line.rstrip("\n").split("\t", 1)
            if lvl_s != "0":
                continue
            ch, cols = rest.split("\t", 1)
            if len(ch) != 1:
                continue
            primary = cols.split("\t")[0]
            entries = format_row_entries(ch, primary, unihan.get(ch, ""), curated.get(ch))
            if entries:
                rows_by_cp[ord(ch)] = (ch, entries)

    # Include any curated ids-project.tsv character absent from zi-tools.
    for ch, seq in curated.items():
        cp = ord(ch)
        if cp not in rows_by_cp and seq != ch:
            regs = unihan.get(ch, "")
            rows_by_cp[cp] = (ch, [f"{seq}({regs})" if regs else seq])

    zi_sha = hashlib.sha256(zi_path.read_bytes()).hexdigest()[:16]
    proj_sha = hashlib.sha256(proj_path.read_bytes()).hexdigest()[:16]

    header = [
        "# Ideographic Description Sequences, one row per ideograph; see scripts/build_han_ids.py.",
        "# source ids-input: ids-input (ids-project.tsv, zi-tools-rows.tsv.gz lv0); MIT (https://github.com/mkpoli/ids-input)",
        f"#   zi-tools-rows.tsv.gz: {zi_header} sha256:{zi_sha}",
        f"#   ids-project.tsv: curated project descriptions sha256:{proj_sha}",
        "# source unicode-ucd: Unicode Unihan (Unihan_IRGSources.txt); Unicode-3.0 (https://www.unicode.org/license.txt)",
        "# sequences: space-separated, each optionally followed by IRG source region codes in parentheses.",
        "# columns: code_point, char, sequences",
        f"# rows: {len(rows_by_cp)}",
        "code_point\tchar\tsequences",
    ]
    body = [
        f"U+{cp:04X}\t{ch}\t{' '.join(entries)}"
        for cp, (ch, entries) in sorted(rows_by_cp.items())
    ]

    ext_j: dict[str, str] = {}
    for cp in range(EXT_J_FIRST, EXT_J_LAST + 1):
        if cp not in rows_by_cp:
            continue
        ch, entries = rows_by_cp[cp]
        first = TRAIL_RE.sub("", entries[0])
        # Browser Extension J fallback keeps plain operator sequences without chains/overlays/strokes.
        if (
            first
            and "#(" not in first
            and "[" not in first
            and "⿻" not in first
            and not any(0x31C0 <= ord(c) <= 0x31EF for c in first)
        ):
            ext_j[ch] = first

    stats = {
        "rows": len(rows_by_cp),
        "curated": len(curated),
        "ext_j": len(ext_j),
    }
    return "\n".join(header + body) + "\n", ext_j, stats


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ids-input", type=Path, default=default_ids_input(), help="Path to ids-input repo")
    parser.add_argument("--unihan", type=Path, default=default_unihan(), help="Path to Unihan zip")
    parser.add_argument("--check", action="store_true", help="Fail if outputs differ from disk")
    args = parser.parse_args()

    tsv_text, ext_j, stats = build(args.ids_input, args.unihan)
    ext_j_text = json.dumps(
        {"source": "ids-input (zi-tools-rows.tsv.gz lv0 + ids-project.tsv)", "sequences": ext_j},
        ensure_ascii=False,
        separators=(",", ":"),
    ) + "\n"

    if args.check:
        if OUT_TSV.read_text(encoding="utf-8") != tsv_text or OUT_EXT_J_JSON.read_text(encoding="utf-8") != ext_j_text:
            raise SystemExit("IDS tables are stale; run scripts/build_han_ids.py")
        print(f"OK: {stats['rows']} rows ({stats['ext_j']} Ext J)")
        return

    OUT_TSV.write_text(tsv_text, encoding="utf-8")
    OUT_EXT_J_JSON.write_text(ext_j_text, encoding="utf-8")
    print(f"Wrote {stats['rows']} rows -> {OUT_TSV.relative_to(ROOT)} ({stats['curated']} curated, {stats['ext_j']} Ext J)")


if __name__ == "__main__":
    main()
