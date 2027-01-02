"""Zhuque's 啇 from 滴. The four leaves correspond to js/src/di-contact.js."""

import json
from dataclasses import replace
from functools import cache

import numpy as np

from .compose import ROOT, Box, Composer, Node, Part, Placed, _rings, key, fit_stroke_spans, mapped, reconnected
from .web_export import outline_digest, part_record


@cache
def _cut() -> dict:
    return json.loads((ROOT / "js/src/di-contact.json").read_text(encoding="utf-8"))


def _bounds(parts: list[Placed]) -> Box:
    points = np.concatenate([r for p in parts for r in _rings(p.part.contours, p.contours(), steps=32)])
    return (*points.min(axis=0), *points.max(axis=0))


def _contact(sequence: str) -> bool | None:
    frame = sequence.removeprefix("⿳亠丷")
    if frame in ("⿵[@ct]冂古", "⿵[@c:1000]冂古"):
        return True
    if frame in ("⿵[@c0]冂古", "⿵[@c:0000]冂古"):
        return False
    return None


def fit_contact_donors(composer: Composer, tree: Node, parts: list[Placed]) -> None:
    """Fit complete groups of leaves only. A ligature breaks the correspondence."""
    if composer.exclude or any(p.cut for p in parts):
        return
    matches = []

    def visit(node: Node, first: int) -> int | None:
        if isinstance(node, str):
            return first + 1
        # Layout has already transformed both masters. An upright donor would undo it.
        if node[0] in ("⿾", "⿿", "㇯"):
            return None
        sequence = key(node) if node[0] in ("⿵", "⿳") else ""
        if _contact(sequence) is not None:
            count = 4 if node[0] == "⿳" else 2
            matches.append((first, sequence, count))
            return first + count
        for child in node[1:]:
            end = visit(child, first)
            if end is None:
                return None
            first = end
        return first

    if visit(tree, 0) != len(parts):
        return
    for first, sequence, count in matches:
        group = parts[first:first + count]
        fit_di_contact(composer, sequence, group)
        parts[first:first + count] = group


def fit_di_contact(composer: Composer, sequence: str, parts: list[Placed]) -> None:
    attached = _contact(sequence)
    if attached is None or composer.exclude or len(parts) != (4 if sequence.startswith("⿳") else 2):
        return
    cut = _cut()

    def native(char: str) -> Part | None:
        part = composer.font.glyph(char) if composer.font.own(char) else None
        if part is None or any(c.foreign or c.kindred for c in part.contours):
            return None
        return part if outline_digest(part_record(part)["p"]) == cut[char] else None

    di = native("滴")
    if di is None:
        return
    c = di.contours
    if attached:
        inner = reconnected(c, cut["attached"])
    else:
        gu = native("古")
        if gu is None:
            return
        stem_run, cap_run = cut["detached"]
        shaft = reconnected(c, [stem_run])
        cap = reconnected([c[0], gu.contours[0]], [cap_run])

        def fit(points: np.ndarray, ends: np.ndarray, scale: float) -> np.ndarray:
            # Anchor both ends of the brush entry to this master's open shaft.
            t = (points[:, 0] - points[0, 0]) / (points[-1, 0] - points[0, 0])
            rise = points[:, 1] - (1 - t) * points[0, 1] - t * points[-1, 1]
            result = (1 - t[:, None]) * ends[-1] + t[:, None] * ends[0]
            result[:, 1] += scale * rise
            return result

        cap = replace(cap, light=fit(cap.light, shaft.light, 0.36), heavy=fit(cap.heavy, shaft.heavy, 0.29))
        inner = reconnected([c[0], cap], [stem_run, [1, 0, len(cap.ops) - 1]])
        # Carry both ends of 一 together. The tip of 十 and the box stay put.
        for master in ("light", "heavy"):
            points = getattr(inner, master)
            drop = cut["crossbar"][master]
            for first, end in cut["crossbar"]["ranges"]:
                points[first:end, 1] -= drop
            points[cut["crossbar"]["control"], 1] -= drop / 2
    glyph = Part([reconnected(c, cut["crown"]), c[6], reconnected(c, cut["right"]), c[5],
                  reconnected(c, cut["frame"]), inner, c[3]])
    before = _bounds(parts)
    height = glyph.box[3] - glyph.box[1]
    source = glyph if len(parts) == 4 else Part(glyph.contours[4:])
    width = (source.box[3] - source.box[1]) * (before[2] - before[0]) / (before[3] - before[1])
    # The loose dots follow the same limit as their supports in fit_stroke_spans.
    spread = max((width - (glyph.box[2] - glyph.box[0])) / len(cut["spans"][0]),
                 *(lo - hi for lo, hi in cut["spans"][0]))
    wide = fit_stroke_spans(glyph, cut["spans"], (0, 0, width, height)).contours.copy()
    # Move the two loose dots intact. Carry both edges of the slant together.
    for i, dx in ((1, 2 * spread), (2, 2 * spread), (3, spread)):
        dot = glyph.contours[i]

        def move(points: np.ndarray, index=i, offset=dx) -> np.ndarray:
            result = points + (offset, 0)
            if index == 2:
                result[:, 0] += (points[:, 1] - 451) * spread / 160
                result[:, 1] -= np.maximum(0, (610 - points[:, 1]) * 0.02)
            return result

        wide[i] = replace(dot, light=move(dot.light), heavy=move(dot.heavy))
    layers = []
    for indices in ((0, 1), (2, 3), (4,), (5, 6))[-len(parts):]:
        piece = Part([wide[i] for i in indices])
        layers.append(Placed(piece, piece.box, piece.box, native=composer.ink("滴", piece), origin="cut 滴"))
    after = _bounds(layers)
    # Leave a narrow column alone if mapping would thin the uprights by over an eighth.
    if width < (after[2] - after[0]) * 0.875:
        return
    for layer in layers:
        layer.target = mapped(layer.target, after, before)
    parts[:] = layers
