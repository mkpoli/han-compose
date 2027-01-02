"""Nôm Na Tống 5.20 cuts for 𰺿 and the two neighbouring forms in #1003."""

import json
from functools import cache
from pathlib import Path

import numpy as np

from .compose import Box, Composer, Contour, Part, Placed, mapped, reconnected
from .stroke_donors import _digest


@cache
def _cart() -> dict:
    return json.loads(Path(__file__).with_name("woodblock-cart.json").read_text(encoding="utf-8"))


def cart_parts(composer: Composer, text: str, region: Box, at_root: bool) -> list[Placed] | None:
    spec = _cart()
    row = spec[text]
    side = row.get("side")
    donors = ["連", "牟", *([side] if side else [])]
    if any(ch in composer.exclude for ch in (text, *text, "辶", "叀", "厶", *donors)):
        return None
    cuts = {}
    for ch in donors:
        glyph = composer.font.own(ch) and composer.font.glyph(ch)
        if not glyph or _digest(glyph) != spec["digests"][ch]:
            return None
        cuts[ch] = glyph.contours

    bounds = mapped(row["bounds"], spec["face"], region) if at_root else region

    def put(ch, contours, box=None):
        part = Part(contours)
        target = mapped(box or part.box, spec["frame"], bounds)
        return Placed(part, part.box, target, native=composer.ink(ch), origin=f"cut {ch}", fixed=True)

    car = cuts["連"]
    walk = put("連", [car[i] for i in (4, 5, 7)])
    # Close 車 along the floor of 日. Its four counters and its top bar stay together.
    # Mirror the left counter's short bevel at the right wall before narrowing 叀.
    bevel = car[1].light[0, 0] - car[1].light[3, 0]
    (right, shoulder), (_, floor), (left, _), (_, roof) = car[3].light
    points = np.array([(right, shoulder), (right, floor), (left, floor), (left, roof), (right - bevel, roof)])
    upper_right = Contour(car[1].ops, points, points)
    head = [*car[:3], upper_right, reconnected(car, [[6, 5, 40]])]
    if side:
        # Take space from the counters, preserving the thickness of the three stems.
        narrow = []
        for contour in head:
            points = contour.light.copy()
            points[:, 0] = np.interp(points[:, 0], spec["head"], row["columns"])
            narrow.append(Contour(contour.ops, points, points))
        head = narrow
    parts = [walk, put("連", head), put("牟", [cuts["牟"][1]], row["base"])]
    if side:
        indices = (1, 2) if side == "和" else (7, 8)
        parts.append(put(side, [cuts[side][i] for i in indices], row["box"]))
    return parts
