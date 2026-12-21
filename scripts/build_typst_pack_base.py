"""The base set of a Typst style pack: the characters whose glyphs the pack holds, every other leaf
being drawn from its own sequence. It is the least set from which every encoded character's
sequence, and every leaf the corpora name, expands into drawable leaves; plus the composites the
description corpora name most.

    uv run python scripts/build_typst_pack_base.py --identity identity.json --rcc rcc-export.json \
        --composites 2000 > typst/pack/base.txt

`identity.json` is an export's identity table (the sans export's for the pack's base); the RCC
export is https://rare.glyphatlas.org/api/export?format=json. Demand is counted over the even half
of both corpora, so the odd half stays held out for parity checks.
"""

import argparse
import collections
import functools
import gzip
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ARITY = {chr(c): 2 for c in range(0x2FF0, 0x3000)} | {'⿲': 3, '⿳': 3, '⿾': 1, '⿿': 1, '㇯': 2}
SELECTORS = set(chr(c) for c in range(0xFE00, 0xFE10))


def leaves(text):
    """The leaves of a sequence, or None when it does not parse."""
    out, need, i = [], 1, 0
    while i < len(text):
        c = text[i]
        if c in '{#':
            close = text.find('}' if c == '{' else ')', i)
            if close < 0:
                return None
            out.append(text[i:close + 1])
            i, need = close + 1, need - 1
        elif c in ARITY:
            need += ARITY[c] - 1
            i += 1
        elif c in SELECTORS or 0xE0100 <= ord(c) <= 0xE01EF:
            i += 1
        else:
            out.append(c)
            need -= 1
            i += 1
        if need == 0 and i < len(text):
            return None
    return out if need == 0 else None


def main():
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('--identity', required=True)
    parser.add_argument('--rcc', required=True)
    parser.add_argument('--composites', type=int, default=2000)
    args = parser.parse_args()

    identity = json.loads(Path(args.identity).read_bytes())
    chars = identity['characters'].split('\n')
    seqs = identity['sequences'].split('\n')
    drawable = set(chars) | set(identity['plain'].split('\n'))
    expand = {c: s for c, s in zip(chars, seqs) if s != c and leaves(s)}
    catalogue = []
    corpus = json.load(gzip.open(ROOT / 'data' / 'ids-corpus.json.gz'))
    for subject, text, _, _, _, _, status in corpus['descriptions']['rows']:
        if status != 'ready' or not text:
            continue
        ch = chr(int(subject[4:], 16))
        if text != ch and leaves(text):
            catalogue.append(text)
            expand.setdefault(ch, text)
    rcc = {c['value'] for e in json.loads(Path(args.rcc).read_text())['entries'] if not e.get('hidden_at')
           for c in e.get('claims', []) if c.get('kind') == 'ids' and c.get('value') and leaves(c['value'])}
    train = [sorted(rcc)[0::2], sorted(set(catalogue))[0::2]]

    # A drawable leaf is forced into the base when its expansion cannot be drawn from the others.
    sys.setrecursionlimit(10000)
    forced = set()

    @functools.lru_cache(maxsize=None)
    def ok(leaf, depth=0):
        if leaf not in drawable and leaf not in expand:
            return False
        s = expand.get(leaf)
        if s and depth < 12 and all(ok(x, depth + 1) for x in leaves(s)):
            return True
        if leaf in drawable:
            forced.add(leaf)
            return True
        return False

    # Every leaf the corpora name, held-out half first, then every encoded character.
    held = [sorted(rcc)[1::2], sorted(set(catalogue))[1::2]]
    for entries in held + train:
        for text in entries:
            for leaf in leaves(text):
                ok(leaf)
    for c in chars:
        ok(c)

    # Demand: each corpus counts equally; a leaf the base lacks passes a quarter of its weight on
    # and the rest to the leaves of its expansion.
    demand = collections.Counter()
    for entries in train:
        w = 1 / len(entries)
        for text in entries:
            stack, seen = list(leaves(text)), 0
            while stack and seen < 200:
                seen += 1
                leaf = stack.pop()
                if leaf in forced or leaf not in expand:
                    demand[leaf] += w
                else:
                    demand[leaf] += w * 0.25
                    stack += leaves(expand[leaf])
    extra = [leaf for leaf, _ in demand.most_common() if leaf in drawable and leaf not in forced][:args.composites]
    sys.stdout.write('\n'.join(sorted(forced | set(extra))))
    print(f'{len(forced)} forced, {len(extra)} composites', file=sys.stderr)


if __name__ == '__main__':
    main()
