"""Build `js/src/kana-component-names.json`: the kana zi.tools uses as names of Han components.

zi.tools spells some components no code point names with the kana they look like: 帰 is ⿰リ帚, and
リ there is the left of 帅 帰 归 (X-00049). `data/custom-forms.tsv` records each such name in its
`equivalents` column (`zi-tools:リ:confirmed:5`). For every kana named so, the form with the most
confirmations wins: its key is the one `data/custom-forms.json.gz` cuts it under. A cut is a static
outline, whose strokes thicken as far as it is scaled up, so a kana names the form only at the places
where its hosts draw it across nearly the whole em (`FULL`): リ down the left, not コ in 叚's corner.
"""

from __future__ import annotations

import csv
import gzip
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TSV = ROOT / "data" / "custom-forms.tsv"
CUSTOM_FORMS = ROOT / "data" / "custom-forms.json.gz"
OUT = ROOT / "js" / "src" / "kana-component-names.json"
#: The share of the em a form's usual box spans across its row (its height at L, its width at T).
FULL = 0.85
CROSS = {"L": 1, "R": 1, "C": 1, "T": 0, "B": 0, "M": 0}
NAME = re.compile(r"^zi-tools:([\u30A0-\u30FF\u31F0-\u31FF]):confirmed:(\d+)$")


def main() -> None:
    forms = json.loads(gzip.decompress(CUSTOM_FORMS.read_bytes()))
    places: dict[str, set[str]] = {}
    for key, form in forms.get("forms", {}).get("sans", {}).items():
        for place, (box, *_) in (form.get("record") or {}).get("u", {}).items():
            axis = CROSS.get(place)
            if axis is not None and box[axis + 2] - box[axis] >= FULL * 1000:
                places.setdefault(key, set()).add(place)
    best: dict[str, tuple[int, str]] = {}
    with TSV.open(encoding="utf-8") as handle:
        rows = csv.DictReader((line for line in handle if not line.startswith("#")), delimiter="\t")
        for row in rows:
            for item in (row.get("equivalents") or "").split(" | "):
                match = NAME.match(item.strip())
                if not match:
                    continue
                kana, count = match[1], int(match[2])
                entity = f"&{row['id']};"
                key = forms.get("aliases", {}).get(entity, entity)
                if key in places and count > best.get(kana, (0, ""))[0]:
                    best[kana] = (count, key)
    names = {kana: {"key": key, "places": sorted(places[key])} for kana, (_, key) in sorted(best.items())}
    OUT.write_text(json.dumps(names, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{len(names)} kana: {' '.join(f'{k}={v["key"]}@{",".join(v["places"])}' for k, v in names.items())}")


if __name__ == "__main__":
    main()
