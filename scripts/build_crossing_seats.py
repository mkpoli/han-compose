"""Build `js/src/crossing-seats.json`: where the parts of a crossing (⿻木䀠) stand in its character.

GlyphWiki (https://glyphwiki.org) keeps a glyph as separate strokes. The strokes of a crossing's
character are matched to those of its parts one by one, and every part gets a map across and one down
that carries its own strokes to the matched ones. Twins side by side or stacked (从, 䀠, 𠈌) are
matched as separate parts, since their strokes overlap when seen from one side.

    uv run --with scipy python scripts/build_crossing_seats.py IDS_CORPUS --list > names.txt
    uv run --with scipy python scripts/build_crossing_seats.py IDS_CORPUS STROKES

IDS_CORPUS is `data/ids-corpus.json.gz` of ids-input. STROKES holds one JSON line per name of
`names.txt`: `["u6728", [[type, start, end, x1, y1, x2, y2, …], …]]`, in KAGE's 200-unit square, as
`adjustedStrokes` of han-decompose's `packages/kage` gives them."""

from __future__ import annotations

import argparse
import gzip
import json
import sys
from itertools import pairwise, product
from pathlib import Path

import numpy as np

OUT = Path(__file__).resolve().parents[1] / "js" / "src" / "crossing-seats.json"
NOTE = ("Places of the parts of a crossing, matched stroke by stroke to the GlyphWiki glyph of the character "
        "(https://glyphwiki.org) by scripts/build_crossing_seats.py. `f`: the frame of all strokes; `p`: each part with "
        "its knots across and down, from the part's own glyph to the crossing; 0..1 of the square, y down.")
ARITY = {"⿰": 2, "⿱": 2, "⿲": 3, "⿳": 3, "⿴": 2, "⿵": 2, "⿶": 2, "⿷": 2, "⿸": 2, "⿹": 2, "⿺": 2, "⿻": 2,
         "⿼": 2, "⿽": 2, "⿾": 1, "⿿": 1, "〾": 1}
ROWS = "⿰⿱⿲⿳"
#: Where each of the two parts may start before its strokes are matched, as shares of the square.
STARTS = [(0, 0, 1, 1), (.1, .3, .9, .7), (0, .3, 1, 1), (0, 0, 1, .7), (.2, .2, .8, .8), (.3, 0, .7, 1),
          (0, .1, 1, .6), (.1, .4, .5, .7), (.5, .4, .9, .7)]
#: Points of each KAGE stroke type.
POINTS = {1: 2, 2: 3, 3: 3, 4: 3, 6: 4, 7: 4}
#: The largest mean distance between matched strokes a crossing is kept with.
FAR = 0.035
#: How far the parts together may fall short of the character on any side.
SHORT = 0.07
#: The least and the greatest slope between two knots, against that of the whole map.
EASE = (0.45, 2.2)
#: The weight of a bar's height and a stem's place against those of other strokes: a leg that starts
#: a little high is lost in the stem, a bar at the wrong height is not.
STRAIGHT = 12.0
#: Crossings whose character is built unlike the parts elsewhere: 一 stands beside the head of 爿 in
#: the character of its own, and across 爿 in others.
UNLIKE = {"⿻爿一"}


def parse(text: str, at: int = 0):
    head = text[at]
    at += 1
    if head not in ARITY:
        return head, at
    node = [head]
    for _ in range(ARITY[head]):
        child, at = parse(text, at)
        node.append(child)
    return node, at


def written(node) -> str:
    return node if isinstance(node, str) else node[0] + "".join(map(written, node[1:]))


def name(char: str) -> str:
    return f"u{ord(char):04x}"


def sequences(corpus: Path) -> dict[str, str]:
    out: dict[str, str] = {}
    with gzip.open(corpus) as file:
        rows = json.load(file)["descriptions"]["rows"]
    for row in rows:
        text = row[2] or row[1]
        if row[0].startswith("ucs:") and text:
            out.setdefault(chr(int(row[0][4:], 16)), text)
    return {char: text for char, text in out.items() if not set("{&[?？") & set(text)}


class Parts:
    """The characters a part is matched as, each with its share of the square."""

    def __init__(self, ids: dict[str, str]):
        self.ids = ids

    def of(self, node, box=(0, 0, 1, 1)) -> list | None:
        if isinstance(node, list):
            if node[0] not in ROWS:
                return None
            count, axis = len(node) - 1, "⿰⿲".find(node[0]) < 0
            out = []
            for i, child in enumerate(node[1:]):
                cell, low, high = list(box), box[axis], box[axis + 2]
                cell[axis], cell[axis + 2] = low + (high - low) * i / count, low + (high - low) * (i + 1) / count
                inner = self.of(child, tuple(cell))
                if inner is None:
                    return None
                out += inner
            return out
        text = self.ids.get(node, "")
        if text[:1] and text[0] in ROWS:
            try:
                tree, end = parse(text)
            except IndexError:
                return [(node, box)]
            inner = self.of(tree, box) if end == len(text) else None
            if inner and len({char for char, _ in inner}) < len(inner):
                return inner
        return [(node, box)]


def crossings(ids: dict[str, str]):
    seen = set()
    parts = Parts(ids)
    for char, text in ids.items():
        if text[0] != "⿻":
            continue
        try:
            node, end = parse(text)
        except IndexError:
            continue
        key = written(node)
        if end != len(text) or key in seen:
            continue
        seen.add(key)
        one, two = parts.of(node[1]), parts.of(node[2])
        if one and two:
            yield key, char, one, two


def strokes(path: Path) -> dict[str, np.ndarray]:
    """Every glyph's strokes, each as its first point, its middle and its last."""
    out = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        glyph, found = json.loads(line)
        rows = []
        for stroke in found:
            count = POINTS.get(int(stroke[0]) % 100)
            if count:
                points = np.array(stroke[3:3 + 2 * count], float).reshape(-1, 2) / 200
                rows.append(np.r_[points[0], points.mean(0), points[-1]])
        if rows:
            out[glyph] = np.array(rows)
    return out


def knots(x: np.ndarray, y: np.ndarray, stiff: float, weight: np.ndarray):
    """An increasing map from `x` to `y` through a knot at every place strokes stand: its knots."""
    low, high = x.min(), x.max()
    if high - low < .02:
        return np.array([low]), np.array([y.mean()])
    places = np.unique(np.round(x, 2))
    groups = np.split(places, np.nonzero(np.r_[True, np.diff(places) > .05])[0][1:])
    at = np.array([g.mean() for g in groups]) if len(groups) > 1 else np.array([low, high])
    at[0], at[-1] = low, high
    hats = np.array([np.interp(x, at, e) for e in np.eye(len(at))]).T
    slope, start = np.linalg.lstsq(np.c_[x, np.ones_like(x)], y, rcond=None)[0]
    line = slope * at + start
    bend = np.linalg.solve(hats.T @ (hats * weight[:, None]) + .05 * stiff * np.eye(len(at)), hats.T @ (weight * (y - hats @ line)))
    return at, np.maximum.accumulate(line + bend)


def through(z: np.ndarray, found) -> np.ndarray:
    at, to = found
    return np.full_like(z, to[0]) if len(at) < 2 else np.interp(z, at, to)


def ends(rows: np.ndarray) -> np.ndarray:
    return rows[:, 4:] - rows[:, :2]


def heading(rows: np.ndarray) -> np.ndarray:
    run = ends(rows)
    return run / (np.linalg.norm(run, axis=1)[:, None] + .05)


def fit(target: np.ndarray, glyphs: list[np.ndarray], boxes: list, first: int):
    """The best match over every start: its distance, where the strokes go, and each part's maps."""
    from scipy.optimize import linear_sum_assignment

    own = np.vstack(glyphs)
    cuts = np.cumsum([0, *map(len, glyphs)])
    slices = [slice(a, b) for a, b in pairwise(cuts)]
    run = np.abs(ends(own))
    # A bar speaks for its height, a stem for its place.
    weight = [np.repeat(np.where(run[:, k] < .12 * run[:, 1 - k], STRAIGHT, 1.), 3) for k in (0, 1)]
    seated = []
    for glyph, box in zip(glyphs, boxes):
        points = glyph.reshape(-1, 2)
        low, size = points.min(0), np.maximum(np.ptp(points, axis=0), .05)
        corner, room = np.array(box[:2]), np.array(box[2:]) - box[:2]
        seated.append(((points - low) / size * room * .9 + corner + .05 * room).reshape(-1, 6))
    pair = [np.vstack(seated[:first]), np.vstack(seated[first:])]
    best = None
    for starts in product(STARTS, STARTS):
        placed = []
        for rows, start in zip(pair, starts):
            points = rows.reshape(-1, 2)
            low, size = points.min(0), np.maximum(np.ptp(points, axis=0), .05)
            placed.append(((points - low) / size * (np.array(start[2:]) - start[:2]) + start[:2]).reshape(-1, 6))
        moved, before = np.vstack(placed), None
        for turn in range(12):
            cost = np.abs(moved[:, None] - target[None]).sum(2)
            cost += 2 * np.linalg.norm(heading(moved)[:, None] - heading(target)[None], axis=2)
            match = linear_sum_assignment(cost)[1]
            if before is not None and (match == before).all():
                break
            before, goal, maps, moved = match, target[match], [], np.empty_like(moved)
            for part in slices:
                x, y = own[part].reshape(-1, 2), goal[part].reshape(-1, 2)
                rows = slice(3 * part.start, 3 * part.stop)
                both = [knots(x[:, k], y[:, k], max(.2, 1 - turn * .15), weight[k][rows]) for k in (0, 1)]
                maps.append(both)
                moved[part] = np.c_[through(x[:, 0], both[0]), through(x[:, 1], both[1])].reshape(-1, 6)
        distance = np.abs(moved - target[match]).mean()
        if best is None or distance < best[0]:
            best = distance, moved, maps
    assert best is not None
    return best


def eased(found) -> list[list[float]]:
    """A map with its steepest and flattest stretches held within `EASE`."""
    at, to = (np.round(v, 3) for v in found)
    if len(at) > 2 and to[-1] > to[0]:
        whole = (to[-1] - to[0]) / (at[-1] - at[0])
        low, high = EASE[0] * whole, EASE[1] * whole
        slope = np.clip(np.diff(to) / np.diff(at), low, high)
        for _ in range(20):
            slope = np.clip(slope * whole * (at[-1] - at[0]) / (slope * np.diff(at)).sum(), low, high)
        to = np.round(to[0] + np.r_[0, np.cumsum(slope * np.diff(at))], 3)
    return [at.tolist(), to.tolist()]


def reach(rows: np.ndarray) -> np.ndarray:
    points = rows.reshape(-1, 2)
    return np.r_[points.min(0), points.max(0)]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("corpus", type=Path)
    parser.add_argument("strokes", type=Path, nargs="?")
    parser.add_argument("--list", action="store_true", help="print the glyphs whose strokes are needed")
    parser.add_argument("--out", type=Path, default=OUT)
    args = parser.parse_args()
    found = list(crossings(sequences(args.corpus)))
    if args.list or args.strokes is None:
        print("\n".join(sorted({name(c) for _, char, one, two in found for c in [char, *(p for p, _ in one + two)]})))
        return
    known, seats = strokes(args.strokes), {}
    for key, char, one, two in found:
        parts = one + two
        if key in UNLIKE or name(char) not in known or any(name(p) not in known for p, _ in parts):
            continue
        target, glyphs = known[name(char)], [known[name(p)] for p, _ in parts]
        if len(target) != sum(map(len, glyphs)):
            continue
        distance, moved, maps = fit(target, glyphs, [box for _, box in parts], len(one))
        if distance > FAR or np.abs(reach(target) - reach(moved)).max() > SHORT:
            print(f"{key} {char}: left out, {distance:.3f}", file=sys.stderr)
            continue
        seats[key] = {"f": np.round(reach(target), 3).tolist(), "p": [[p, *map(eased, both)] for (p, _), both in zip(parts, maps)]}
    rows = ",\n".join(f"  {json.dumps(k, ensure_ascii=False)}: {json.dumps(v, ensure_ascii=False, separators=(',', ':'))}" for k, v in sorted(seats.items()))
    args.out.write_text(f'{{\n "note": {json.dumps(NOTE)},\n "seats": {{\n{rows}\n }}\n}}\n', encoding="utf-8")
    print(len(seats), "crossings", file=sys.stderr)


if __name__ == "__main__":
    main()
