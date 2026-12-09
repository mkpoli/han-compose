"""Export-time variant witness guard for host cuts.

A host's IDS records the source glyph's structure, while the exported font may draw a
different sibling variant (for example `𬵴`, indexed as `⿰魚⿱卝烝(J)`, whose Sans glyph
draws a single-contour connected `艹` instead of four-stroke `卝`). Before writing a
cut to a web export, classify the cut's normalized ink mask and contour count against
the wanted operand and its sibling variants; reject the cut (`c: null`) whenever a
sibling is strictly closer or a split/inward variant collapses below its contour floor.
"""

from __future__ import annotations

from collections.abc import Callable
from typing import TYPE_CHECKING

import numpy as np

if TYPE_CHECKING:
    from .compose import Part

#: Sibling variant groups whose members can be mis-indexed by host IDS across fonts.
VARIANT_SIBLINGS: dict[str, tuple[str, ...]] = {
    # Grass family: connected 艹 vs split ⺿ vs inward ⻀ / 卝
    "卝": ("艹", "⺿", "⻀"),
    "⻀": ("艹", "⺿"),
    "⺿": ("艹", "⻀"),
    "艹": ("⺿", "⻀", "卝"),
    # Small top family: 小 vs ⺌ vs ⺍
    "小": ("⺌", "⺍"),
    "⺌": ("小", "⺍"),
    "⺍": ("小", "⺌"),
    # Walk family: 1-dot 辶 vs 2-dot ⻎
    "辶": ("⻎",),
    "⻎": ("辶",),
    # Net top family: 罒 vs 㓁 vs 罓
    "罒": ("㓁", "罓"),
    "㓁": ("罒", "罓"),
    "罓": ("罒", "㓁"),
    # Cover / West top family: 覀 vs 西
    "覀": ("西",),
    "西": ("覀",),
    # Spirit family: 示 vs 礻
    "示": ("礻",),
    "礻": ("示",),
    # Snout family: 彐 vs 彑 vs 𫜹
    "彐": ("彑", "𫜹"),
    "彑": ("彐", "𫜹"),
    "𫜹": ("彐", "彑"),
    # Eat left family: 飠 vs 𩙿 vs 食
    "飠": ("𩙿", "食"),
    "𩙿": ("飠", "食"),
}

#: Minimum contour count required for a cut of a split/inward variant (rejects 1-contour `艹`).
MIN_VARIANT_CONTOURS: dict[str, int] = {
    "卝": 2,
    "⺿": 2,
    "⻀": 2,
}

#: Margin by which a sibling witness must beat the wanted operand to reject a cut.
SIBLING_MARGIN = 0.02
#: Contour-count mismatch weight combined with normalized mask IoU.
CONTOUR_PENALTY = 0.15


def _mask_iou(a: np.ndarray, b: np.ndarray) -> float:
    union = int(np.logical_or(a, b).sum())
    if union == 0:
        return 0.0
    return float(np.logical_and(a, b).sum()) / union


def _witness_score(cut_mask: np.ndarray, cut_contours: int, ref_mask: np.ndarray, ref_contours: int) -> float:
    iou = _mask_iou(cut_mask, ref_mask)
    denom = max(cut_contours, ref_contours, 1)
    contour_diff = abs(cut_contours - ref_contours) / denom
    return iou - CONTOUR_PENALTY * contour_diff


def variant_witness_ok(
    piece: Part,
    operand: str,
    reference_of: Callable[[str], Part | None],
    mask_of: Callable[[Part], np.ndarray],
    siblings_map: dict[str, tuple[str, ...]] = VARIANT_SIBLINGS,
    min_contours_map: dict[str, int] = MIN_VARIANT_CONTOURS,
) -> bool:
    """Return True when `piece` is a valid witness for `operand` rather than a sibling variant."""
    cut_contours = len(piece.contours)
    min_contours = min_contours_map.get(operand)
    if min_contours is not None and cut_contours < min_contours:
        return False

    siblings = siblings_map.get(operand)
    if not siblings:
        return True

    wanted_ref = reference_of(operand)
    if wanted_ref is None:
        return True

    cut_mask = mask_of(piece)
    if not cut_mask.any():
        return True

    wanted_mask = mask_of(wanted_ref)
    if not wanted_mask.any():
        return True

    wanted_score = _witness_score(cut_mask, cut_contours, wanted_mask, len(wanted_ref.contours))
    for sibling in siblings:
        sib_ref = reference_of(sibling)
        if sib_ref is None:
            continue
        sib_mask = mask_of(sib_ref)
        if not sib_mask.any():
            continue
        sib_score = _witness_score(cut_mask, cut_contours, sib_mask, len(sib_ref.contours))
        if sib_score > wanted_score + SIBLING_MARGIN:
            return False
    return True
