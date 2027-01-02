"""The four parts of 《篇海》 row 70, following the 1467–70 and 1515 prints."""

import json
from dataclasses import replace
from functools import cache
from pathlib import Path

import numpy as np

from .compose import Box, Composer, Part, Placed, _rings, mapped
from .falling_top import FALLING_TOP


@cache
def _outlines() -> dict:
    return json.loads(Path(__file__).with_name("lei-outlines.json").read_text(encoding="utf-8"))


def matches(style: str, part: Part, index: int) -> bool:
    from .web_export import outline_digest, part_record

    return style in _outlines() and outline_digest(part_record(part)["p"]) == _outlines()[style][index]


def _ink(parts: list[Placed]) -> Box:
    pts = np.concatenate([r for p in parts for r in _rings(p.part.contours, p.contours(), steps=32)])
    return (*pts.min(axis=0), *pts.max(axis=0))


def fit_lei_crossing(composer: Composer, parts: list[Placed]) -> None:
    """Use the shallow fields of 疊 above the slant from 采, at the original ink size."""
    if not parts or not composer.hosted or composer.exclude.intersection("畾疊采㇒丿一㇐止"):
        return
    if not all(composer.font.own(ch) for ch in "疊采一止"):
        return
    host, bar, stop = (composer.font.glyph(ch) for ch in "疊一止")
    slash = composer._cut_stroke(FALLING_TOP)
    if host is None or slash is None or bar is None or stop is None:
        return
    if not matches(composer._style_name, host, 0) or not matches(composer._style_name, stop, 1):
        return
    floor = host.box[3] - 0.6 * (host.box[3] - host.box[1])
    fields = [c for c in host.contours if c.box[1] > floor]
    if not fields:
        return
    # Lengthen only the central upright. The left stem and right arm must clear 一.
    x0, y0, x1, y1 = stop.box
    body = []
    for c in stop.contours:
        lift = np.zeros_like(c.light)
        head = c.light[:, 0] > x0 + 0.4 * (x1 - x0)
        lift[head, 1] = np.clip((c.light[head, 1] - y0 - 0.65 * (y1 - y0)) * 3.5, 0, 0.52 * (y1 - y0))
        body.append(replace(c, light=c.light + lift, heavy=c.heavy + lift))
    glyphs = (Part(fields), slash, bar, Part(body))
    if any(c.foreign or c.kindred for g in glyphs for c in g.contours):
        return
    frame = _ink(parts)
    x = 355 if composer._style_name == "woodblock" else 302
    h = 55 if composer._style_name == "sans" else 74
    seats = [(87, 460, 913, 1000), (x, 337, x + 323, 439),
             (0, 258 - h / 2, 1000, 258 + h / 2), (135, 0, 865, 387)]
    origins = ("host 疊", "host 采", "glyph 一", "glyph 止")
    drawn = []
    for g, seat, origin, wy in zip(glyphs, seats, origins, (0, 0.22, 0, 1.15)):
        p = Placed(g, g.box, g.box, weight=(0, wy if composer.weighted else 0), native=composer.ink(origin[-1], g), origin=origin)
        p.target = mapped(p.target, _ink([p]), mapped(seat, (0, 0, 1000, 1000), frame))
        drawn.append(p)
    parts[:] = drawn
