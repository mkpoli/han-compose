"""A stroke that reaches its neighbour gives way alone (避讓): where two parts side by side keep a
healthy gap but one bar or sweep of theirs runs into the other, that stroke's end is drawn back, and
neither part is squeezed. The counterpart of `js/src/contextual-yield.js`."""

from __future__ import annotations

import re
from dataclasses import replace
from typing import TYPE_CHECKING

import numpy as np

if TYPE_CHECKING:
    from .compose import Contour, Placed

SPREAD = 25  # How far under the median gap the closest rows lie before a stroke counts as reaching out.
PINCHED = 0.35  # The most of the shared rows that may be too close: past it, the parts themselves are.
GIVES_WIDTH, GIVES_STEMS = 0.22, 1.4  # The most a stroke is drawn back, in widths of its group and in stems.
REACH = 0.45  # How much of a part's width the drawing back is spread over, at least.
BAR_END = 1.8  # The widest a bar's serif is, in heights of the bar with it.
_CUT = re.compile(r"^(learned|host|teacher) ")


def _yields(p: Placed) -> bool:
    return not p.fixed and not p.cut and bool(p.part.contours) and min(
        p.source[2] - p.source[0], p.source[3] - p.source[1], p.target[2] - p.target[0], p.target[3] - p.target[1]) > 0


def _smoothed(raw: np.ndarray, radius: int) -> np.ndarray:
    """`raw` widened by a row and tapered over `radius` rows either way, its peaks kept."""
    padded = np.pad(raw, 1)
    wide = np.maximum(np.maximum(padded[:-2], padded[2:]), raw)
    kernel = radius + 1.0 - np.abs(np.arange(-radius, radius + 1))
    return np.maximum(wide, np.convolve(wide, kernel, "same") / np.convolve(np.ones_like(wide), kernel, "same"))


def _bar_end(points: np.ndarray, right: bool, sx: float, sy: float) -> np.ndarray | None:
    """Which points make up the end of a horizontal bar, or None for a contour that is no bar. A bar
    gives way by growing shorter: its serif moves whole, as squeezing the tip alone would blunt it."""
    (x0, y0), (x1, y1) = points.min(0), points.max(0)
    reach = BAR_END * (y1 - y0) * sy / sx
    if x1 - x0 < 2 * reach:
        return None
    return points[:, 0] >= x1 - reach if right else points[:, 0] <= x0 + reach


def _draw_back(group: list[Placed], right: bool, profile: np.ndarray, top: float, unit: float, stem: float,
               opposing: np.ndarray | None = None, least: float = 0.0) -> bool:
    """The ends of `group` on its facing side drawn back by `profile`, given per row from `top` down."""
    eligible = [p for p in group if _yields(p)]
    if profile.max() < 1 or not eligible:
        return False
    width = max(p.target[2] for p in eligible) - min(p.target[0] for p in eligible)
    cap = min(GIVES_WIDTH * width, GIVES_STEMS * max(stem, 40.0))
    rows, changed = np.arange(len(profile)), False
    for p in eligible:
        (left, low, far, high), (tx0, ty0, tx1, _) = p.source, p.target
        sx, sy = p.scale
        zone = max(REACH * (tx1 - tx0), 2.5 * min(float(profile.max()), cap))

        def moved(c: Contour) -> Contour:
            x, y = tx0 + (c.light[:, 0] - left) * sx, ty0 + (c.light[:, 1] - low) * sy
            row_idx = np.clip(np.rint((top - y) / unit - 0.5).astype(int), 0, len(profile) - 1)
            if opposing is not None:
                # Skip a contour that is already at least `least` clear of the opposing ink on its rows.
                gap = (opposing[row_idx] - x) if right else (x - opposing[row_idx])
                if np.all(gap >= least):
                    return c
            back = np.minimum(np.interp((top - y) / unit - 0.5, rows, profile), cap)
            into = np.clip(((x - (tx1 - zone)) if right else (tx0 + zone - x)) / max(zone, 1.0), 0, 1)
            shift = np.where(back < 0.5, 0, back * into)
            end = _bar_end(c.light, right, sx, sy)
            if end is not None:
                # The end moves as far as its tip would: a bar that stops short of the zone stays.
                whole = back[end].max() * into[end].max()
                if whole >= 0.5:
                    # The shaft gives way to the end moving into it, or the outline would fold over itself.
                    reach = BAR_END * np.ptp(c.light[:, 1]) * sy
                    shift = np.maximum(shift, whole - np.abs((x.max() - reach if right else x.min() + reach) - x))
                    shift[end] = whole
                else:
                    shift[end] = 0
            if not shift.any():
                return c
            by = np.column_stack([(-shift if right else shift) / sx, np.zeros(len(shift))])
            return replace(c, light=c.light + by, heavy=c.heavy + by, width=c.width, weigh=None)

        contours = [moved(c) for c in p.part.contours]
        if all(a is b for a, b in zip(contours, p.part.contours)):
            continue
        p.part = replace(p.part, contours=contours)
        x0, _, x1, _ = p.part.box
        if right and left + 1 < x1 < far:
            p.source, p.target = (left, low, x1, high), (tx0, ty0, tx0 + (x1 - left) * sx, p.target[3])
        elif not right and left < x0 < far - 1:
            p.source, p.target = (x0, low, far, high), (tx0 + (x0 - left) * sx, ty0, tx1, p.target[3])
        changed = True
    return changed


def yield_facing(a: list[Placed], b: list[Placed], first: np.ndarray, second: np.ndarray,
                 box: tuple[float, float, float, float], least: float, stem: float) -> bool:
    """The strokes of `a` and of `b`, on its right, drawn back where they come closer than `least`;
    whether any was. `first` and `second` are the groups' ink over `box`."""
    everything = [*a, *b]
    # A short entry stroke has no length to give up: drawn in, it bends. Spacing moves its part whole.
    if any(p.cut or p.part.rigid for p in everything) or not any(map(_yields, everything)):
        return False
    # Cuts of one character already carry the spacing it was designed with.
    if _CUT.match(everything[0].origin) and len({p.origin for p in everything}) == 1:
        return False
    size = first.shape[1]
    unit = (box[2] - box[0]) / size
    has_a, has_b = first.any(1), second.any(1)
    both = has_a & has_b
    if both.sum() < 5:
        return False
    last = (size - 1 - first[:, ::-1].argmax(1) + 0.5) * unit
    start = (second.argmax(1) + 0.5) * unit
    gaps = start - last
    close = both & (gaps < least)
    if (not close.any() or np.median(gaps[both]) - gaps[both].min() < SPREAD
            or close.sum() / min(has_a.sum(), has_b.sum()) > PINCHED):
        return False
    can_a, can_b = any(map(_yields, a)), any(map(_yields, b))
    out_a = np.maximum(last - np.median(last[has_a]), 0) * can_a
    out_b = np.maximum(np.median(start[has_b]) - start, 0) * can_b
    total, need = out_a + out_b, np.where(close, least - gaps + unit, 0.0)
    plain = can_a / (can_a + can_b)
    share = np.where(total > 1, out_a / np.maximum(total, 1e-9), plain)
    radius = max(2, round(0.5 * max(stem, 40.0) / unit))
    opp_a = np.where(has_b, box[0] + start, np.inf)
    opp_b = np.where(has_a, box[0] + last, -np.inf)
    back_a = _draw_back(a, True, _smoothed(need * share, radius), box[3], unit, stem, opp_a, least)
    back_b = _draw_back(b, False, _smoothed(need * (1 - share), radius), box[3], unit, stem, opp_b, least)
    return back_a or back_b
