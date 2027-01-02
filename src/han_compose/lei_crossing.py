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

    return style in _outlines() and outline_digest(part_record(part)["p"]) == _outlines()[style]["digests"][index]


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
    # Centre the upright under ㇒. Taper the shift along the foot of 止
    # to keep its terminals and carry the short arm with the stem.
    style = composer._style_name
    fit = _outlines()[style]
    x0, y0, x1, y1 = stop.box
    body = []
    for c in stop.contours:
        x, y = ((c.light - (x0, y0)) / (x1 - x0, y1 - y0)).T
        delta = np.zeros_like(c.light)
        foot = np.minimum((x - fit["shoulder"]) / 0.08, (0.84 - x) / 0.16)
        inset = np.clip(np.maximum(foot, (y - 0.18) / 0.22), 0, 1)
        dx = -fit["stemShift"] * inset
        if fit["shaft"]:
            trim = np.clip(x, *fit["shaft"]) - x
            dx += trim * np.clip((y - 0.75) / 0.1, 0, 1)
        delta[:, 0] = dx * (x1 - x0)
        limit = 0.52 + fit["headTaper"] * (1 - y)
        lift = np.clip((y - 0.65) * 3.5, 0, limit)
        delta[:, 1] = np.where(x > 0.4, lift, 0) * (y1 - y0)
        body.append(replace(c, light=c.light + delta, heavy=c.heavy + delta))
    glyphs = (Part(fields), slash, bar, Part(body))
    if any(c.foreign or c.kindred for g in glyphs for c in g.contours):
        return
    frame = _ink(parts)
    width, h = fit["fieldWidth"], fit["barHeight"]
    start, depth = fit["slashStart"], fit["slashHeight"]
    seats = [(500 - width / 2, 449, 500 + width / 2, 1000), (start, 431 - depth, start + 306, 431),
             (0, 266 - h / 2, 1000, 266 + h / 2), (135, 0, 865, 382)]
    origins = ("host 疊", "host 采", "glyph 一", "glyph 止")
    drawn = []
    for g, seat, origin, wy in zip(glyphs, seats, origins, (0, 0.35, 0, fit["stopWeight"])):
        p = Placed(g, g.box, g.box, weight=(0, wy if composer.weighted else 0), native=composer.ink(origin[-1], g), origin=origin)
        p.target = mapped(p.target, _ink([p]), mapped(seat, (0, 0, 1000, 1000), frame))
        drawn.append(p)
    parts[:] = drawn
