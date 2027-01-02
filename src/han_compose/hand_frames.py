"""The 𠂇 of 有, 冇, 布, 右, 左 and 存. See js/src/hand-frames.js."""

import json
from functools import cache

import numpy as np

from .compose import ROOT, Box, Composer, Node, Part, Placed, _rings, host_chain_piece, mapped
from .web_export import outline_digest, part_record


@cache
def _plan() -> dict:
    return json.loads((ROOT / "js" / "src" / "hand-frames.json").read_text(encoding="utf-8"))


def _visible(parts: list[Placed]) -> Box:
    points = np.concatenate([r for p in parts for r in _rings(p.part.contours, p.contours(), steps=32)])
    return (*points.min(axis=0), *points.max(axis=0))


def fit_hand(composer: Composer, child: Node, parts: list[Placed]) -> None:
    """Fit the native hand and the part under its bar to the original ink bounds."""
    if (composer.exclude or len(parts) < 2
            or any(p.fixed or p.cut or not p.part.contours for p in parts)):
        return
    if type(child) is tuple and child == ("⿰", "丨", "子"):
        child = "⿰丨子"
    elif not isinstance(child, str) or len(child) != 1:
        return

    plan = _plan()
    font = composer.font
    style = font.style.name
    cuts = plan["cuts"].get(style, {})
    host = plan["hosts"].get(child)
    if host is None:
        host = "冇" if child == "𠘨" else "右" if child in "日田目" else "有"
    cut = cuts.get(host)
    glyph = font.glyph(host) if cut and font.own(host) else None
    if glyph is None or outline_digest(part_record(glyph)["p"]) != cut["digest"]:
        return

    def layer(part: Part, source: str) -> Placed:
        return Placed(part, part.box, part.box, native=composer.ink(source, part), origin=f"cut {source}")

    drew = [layer(host_chain_piece(glyph, cut["hand"]), host)]
    if "stem" in cut:
        drew.append(layer(host_chain_piece(glyph, cut["stem"]), host))
    inside = layer(host_chain_piece(glyph, cut["inside"]), host)
    if child not in plan["hosts"]:
        wind = cuts.get("風") if child == "𠘨" else None
        donor = "風" if wind else child
        part = font.glyph(donor) if font.own(donor) else None
        if part is None or not part.contours or any(c.foreign or c.kindred for c in part.contours):
            return
        if wind:
            if outline_digest(part_record(part)["p"]) != wind["digest"]:
                return
            part = host_chain_piece(part, wind["inside"])
        x0, y0, x1, y1 = _visible([inside])
        inside = layer(part, donor)
        fit = plan["fit"].get(child, plan["fit"]["default"])
        left, top, right, wx, wy = fit[style] if style in fit else fit["default"]
        inside.weight = (wx, wy)
        source = _visible([inside])
        if source[2] <= source[0] or source[3] <= source[1]:
            return
        x0, y1, x1 = x0 + left, y1 + top, x1 + right
        if child not in plan["fit"]:
            width, height = source[2] - source[0], source[3] - source[1]
            scale = min((x1 - x0) / width, (y1 - y0) / height)
            dx = max(0, x1 - x0 - 1.2 * scale * width) / 2
            dy = max(0, y1 - y0 - 1.2 * scale * height) / 2
            x0, y0, x1, y1 = x0 + dx, y0 + dy, x1 - dx, y1 - dy
        inside.target = mapped(inside.target, source, (x0, y0, x1, y1))
    drew.append(inside)
    before, after = _visible(parts), _visible(drew)
    for p in drew:
        p.target = mapped(p.target, after, before)
    parts[:] = drew
