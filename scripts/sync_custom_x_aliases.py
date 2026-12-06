"""Populate `aliases` inside `data/custom-forms.json.gz` from `data/custom-components.json.gz`.

For every form (`X-NNNNN`) in `data/custom-components.json.gz` whose names include a key present in
`data/custom-forms.json.gz` (`forms.sans`, `forms.serif`, `hosts.sans`, or `hosts.serif`), maps
`&X-NNNNN;` and every equivalent custom-component token (`&...;`, `{N}`, `#(...)`) that is not
already a direct key to that canonical cut key, skipping IDS descriptions.
"""

from __future__ import annotations

import gzip
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
COMPONENTS = ROOT / "data" / "custom-components.json.gz"
CUSTOM_FORMS = ROOT / "data" / "custom-forms.json.gz"
# Matches `isCustom` in `js/src/tree.js`: numbered `{N}`, entity `&...;`, or stroke chain `#(...)`.
CUSTOM_TOKEN = re.compile(r"^(?:\{[0-9]{1,4}\}|&[A-Za-z][A-Za-z0-9+_-]*;|#\([^\s()\[\]{}#&;]+\))$")
CUSTOM_LONGEST = 48


def is_custom_token(name: str) -> bool:
    return len(name) <= CUSTOM_LONGEST + 1 and bool(CUSTOM_TOKEN.fullmatch(name))


def main() -> None:
    comp_doc = json.loads(gzip.decompress(COMPONENTS.read_bytes()))
    cf_doc = json.loads(gzip.decompress(CUSTOM_FORMS.read_bytes()))

    available: set[str] = set()
    for section in ("forms", "hosts"):
        for style_map in cf_doc.get(section, {}).values():
            available.update(style_map.keys())

    aliases: dict[str, str] = {}
    x_mapped = 0
    for form in comp_doc.get("forms", []):
        fid = form.get("id")
        names = list(form.get("names", []))
        if not fid:
            continue
        x_entity = f"&{fid};"
        # Prefer a direct key in sans forms, then serif forms, then any host key.
        candidates = [x_entity, *names]
        sans_forms = cf_doc.get("forms", {}).get("sans", {})
        serif_forms = cf_doc.get("forms", {}).get("serif", {})
        target = (
            next((n for n in candidates if n in sans_forms), None)
            or next((n for n in candidates if n in serif_forms), None)
            or next((n for n in candidates if n in available), None)
        )
        if not target:
            continue
        if x_entity not in available:
            aliases[x_entity] = target
            x_mapped += 1
        for name in names:
            if name != target and is_custom_token(name) and name not in available and name not in aliases:
                aliases[name] = target

    cf_doc["aliases"] = dict(sorted(aliases.items()))
    raw = json.dumps(cf_doc, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    CUSTOM_FORMS.write_bytes(gzip.compress(raw, mtime=0))
    print(f"aliases: {len(aliases)} total ({x_mapped} &X-NNNNN; entities)")


if __name__ == "__main__":
    main()
