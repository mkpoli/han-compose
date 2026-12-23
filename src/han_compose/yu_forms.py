"""Differentiate plain 羽 (U+7FBD, inner 冫 ticks) from Kangxi 羽 (羽󠄀, 羽︀, 羽, inner ノノ slants)
across all six faces so both forms draw natively in any font, standalone or in top position."""

from __future__ import annotations

from dataclasses import replace
from typing import TYPE_CHECKING

import numpy as np

if TYPE_CHECKING:
    from .compose import Box, Contour, Part

KANGXI_YU = frozenset({"羽\U000e0100", "羽\ufe00", "\ufa1e"})
KANGXI_YU_TOP_DONORS: tuple[tuple[str, float], ...] = (("翣", 500.0), ("羿", 350.0))
PEN_KANGXI_YU_TOP_DONORS: tuple[tuple[str, float], ...] = (("翣", 430.0), ("羿", 350.0))
SANS_SERIF_PLAIN_YU = frozenset({"翁", "翔", "翻", "扇", "耀", "翌", "翠", "翆", "翼", "習", "翜", "𫅤", "䎌", "𦐐", "䍿"})
PEN_PLAIN_YU = frozenset({"翁", "翔", "翻", "扇", "耀", "翌", "翠", "翆", "翼", "習", "䎌"})
KANGXI_YU_FACES = frozenset({"woodblock"})


def plain_yu_host_set(style: str) -> frozenset[str] | None:
    if style in ("sans", "serif"):
        return SANS_SERIF_PLAIN_YU
    if style == "pen-writing":
        return PEN_PLAIN_YU
    return None


def yu_glyph_disagrees(node: object, encoded: str | None, style: str) -> bool:
    """Whether an encoded whole glyph or host instance disagrees with a plain-羽 description."""
    if not isinstance(node, tuple) or len(node) < 2 or not any(child == "羽" for child in node[1:]):
        return False
    if style in KANGXI_YU_FACES:
        return True
    plain_set = plain_yu_host_set(style)
    return bool(plain_set and encoded and encoded not in plain_set)


def is_plain_yu(key: str) -> bool:
    return key == "羽"


def is_kangxi_yu(key: str) -> bool:
    return key in KANGXI_YU


def _box_of(pts: np.ndarray) -> tuple[float, float, float, float]:
    return (float(pts[:, 0].min()), float(pts[:, 1].min()), float(pts[:, 0].max()), float(pts[:, 1].max()))


def _union_box(contours: list[Contour]) -> tuple[float, float, float, float]:
    boxes = [_box_of(c.light) for c in contours]
    return (
        min(b[0] for b in boxes),
        min(b[1] for b in boxes),
        max(b[2] for b in boxes),
        max(b[3] for b in boxes),
    )


def _map_points(pts: np.ndarray, src: Box, dst: Box) -> np.ndarray:
    sx = (dst[2] - dst[0]) / max(src[2] - src[0], 1.0)
    sy = (dst[3] - dst[1]) / max(src[3] - src[1], 1.0)
    out = np.empty_like(pts, dtype=float)
    out[:, 0] = dst[0] + (pts[:, 0] - src[0]) * sx
    out[:, 1] = dst[1] + (pts[:, 1] - src[1]) * sy
    return out


def _map_contour(contour: Contour, src: Box, dst: Box, bake_scale: bool = False) -> Contour:
    sx = (dst[2] - dst[0]) / max(src[2] - src[0], 1.0)
    sy = (dst[3] - dst[1]) / max(src[3] - src[1], 1.0)
    scaled = (contour.scaled[0] * sx, contour.scaled[1] * sy) if bake_scale else contour.scaled
    width = (contour.width[0] * sx, contour.width[1] * sy) if bake_scale and contour.width is not None else contour.width
    return replace(
        contour,
        light=_map_points(contour.light, src, dst),
        heavy=_map_points(contour.heavy, src, dst),
        width=width,
        scaled=scaled,
    )


def _slants_from_san(san: Part | None, min_x: float = float("-inf")) -> list[Contour] | None:
    if san is None:
        return None
    pool = [c for c in san.contours if float(c.light[:, 0].min()) > min_x] if min_x > float("-inf") else list(san.contours)
    if len(pool) < 2:
        return None
    ranked = sorted(pool, key=lambda c: float(c.light[:, 1].max()), reverse=True)
    return ranked[:2]


def _ticks_from_yu(yu: Part | None) -> list[Contour] | None:
    if yu is None or len(yu.contours) < 6:
        return None
    by_h = sorted(yu.contours, key=lambda c: float(c.light[:, 1].max() - c.light[:, 1].min()), reverse=True)
    frames = {id(by_h[0]), id(by_h[1])}
    mid_x = (yu.box[0] + yu.box[2]) / 2.0
    left = [c for c in yu.contours if id(c) not in frames and (float(c.light[:, 0].min()) + float(c.light[:, 0].max())) / 2.0 < mid_x]
    return left if len(left) >= 2 else None


def _frame_from_xi(xi: Part | None) -> Contour | None:
    if xi is None or len(xi.contours) < 2:
        return None
    return max(xi.contours, key=lambda c: float(c.light[:, 1].max() - c.light[:, 1].min()))


def _seat_inners_in_frames(
    part_cls: type[Part],
    frames: list[Contour],
    inners: list[Contour],
    cavity: tuple[float, float, float, float] = (0.02, 0.22, 0.72, 0.80),
) -> Part:
    inner_box = _union_box(inners)
    out: list[Contour] = []
    for frame in frames:
        out.append(frame)
        fx0, fy0, fx1, fy1 = _box_of(frame.light)
        fw, fh = fx1 - fx0, fy1 - fy0
        dst = (
            fx0 + cavity[0] * fw,
            fy0 + cavity[1] * fh,
            fx0 + cavity[2] * fw,
            fy0 + cavity[3] * fh,
        )
        for ic in inners:
            out.append(_map_contour(ic, inner_box, dst))
    return part_cls(out)


def twin_xi_wings(part_cls: type[Part], xi: Part | None, top: bool = False) -> Part | None:
    if xi is None or len(xi.contours) < 3:
        return None
    src = xi.box
    wings = ((90.0, 415.0, 478.0, 815.0), (522.0, 415.0, 910.0, 815.0)) if top else (
        (45.0, -80.0, 480.0, 825.0),
        (520.0, -80.0, 955.0, 825.0),
    )
    out = [_map_contour(c, src, dst, bake_scale=True) for dst in wings for c in xi.contours]
    return part_cls(out)


def twin_xi_slants(part_cls: type[Part], xi: Part | None, san: Part | None, top: bool = False) -> Part | None:
    frame = _frame_from_xi(xi)
    slants = _slants_from_san(san)
    if frame is None or slants is None:
        return None
    f_box = _box_of(frame.light)
    wings = ((90.0, 415.0, 478.0, 815.0), (522.0, 415.0, 910.0, 815.0)) if top else (
        (55.0, -80.0, 475.0, 815.0),
        (525.0, -80.0, 945.0, 815.0),
    )
    left = _map_contour(frame, f_box, wings[0], bake_scale=True)
    right = _map_contour(frame, f_box, wings[1], bake_scale=True)
    cavity = (-0.04, 0.16, 0.72, 0.80) if top else (-0.02, 0.18, 0.72, 0.82)
    return _seat_inners_in_frames(part_cls, [left, right], slants, cavity)


def swap_yu_inners(
    part_cls: type[Part],
    host: Part | None,
    donor: Part | None,
    mode: str,
    min_y: float = float("-inf"),
    donor_min_x: float = float("-inf"),
) -> Part | None:
    if host is None:
        return None
    candidates = [c for c in host.contours if float(c.light[:, 1].min()) > min_y] if min_y > float("-inf") else list(host.contours)
    if len(candidates) < 6:
        return None
    by_h = sorted(candidates, key=lambda c: float(c.light[:, 1].max() - c.light[:, 1].min()), reverse=True)
    frames = sorted(by_h[:2], key=lambda c: float(c.light[:, 0].min()))
    inners = _slants_from_san(donor, donor_min_x) if mode == "slants" else _ticks_from_yu(donor)
    if inners is None:
        return None
    cavity = (
        ((-0.04, 0.18, 0.72, 0.80) if min_y > float("-inf") else (-0.04, 0.22, 0.72, 0.82))
        if mode == "slants"
        else (0.02, 0.16, 0.74, 0.82)
    )
    return _seat_inners_in_frames(part_cls, frames, inners, cavity)


def yu_slants_from_tick(part_cls: type[Part], yu: Part | None) -> Part | None:
    """Replace 羽's inner 冫 ticks with two 180°-rotated copies of its own lower rising tick (exact 1:1 weight ノノ)."""
    if yu is None or len(yu.contours) < 6:
        return None
    by_h = sorted(yu.contours, key=lambda c: float(c.light[:, 1].max() - c.light[:, 1].min()), reverse=True)
    frames = sorted(by_h[:2], key=lambda c: float(c.light[:, 0].min()))
    ticks = _ticks_from_yu(yu)
    if ticks is None:
        return None
    low_tick = min(ticks, key=lambda c: float(c.light[:, 1].min()))
    sx0, sy0, sx1, sy1 = _box_of(low_tick.light)

    def _rot(pts: np.ndarray) -> np.ndarray:
        out = pts.copy()
        out[:, 0] = sx0 + sx1 - pts[:, 0]
        out[:, 1] = sy0 + sy1 - pts[:, 1]
        return out

    slant = replace(low_tick, light=_rot(low_tick.light), heavy=_rot(low_tick.heavy))
    b = _box_of(slant.light)
    sw, sh = b[2] - b[0], b[3] - b[1]
    out: list[Contour] = []
    for frame in frames:
        out.append(frame)
        fx0, fy0, fx1, fy1 = _box_of(frame.light)
        cx = fx0 + 0.36 * (fx1 - fx0)
        for cy_frac in (0.64, 0.36):
            cy = fy0 + cy_frac * (fy1 - fy0)
            out.append(_map_contour(slant, b, (cx - sw / 2.0, cy - sh / 2.0, cx + sw / 2.0, cy + sh / 2.0)))
    return part_cls(out)
