"""Spine-aware static outline weight growth.

Replaces uniform mitered offsetting (`_grown`) on static fonts by thickening
paired stem interiors perpendicular to their medial spine while attenuating
stroke end caps, serifs (ウロコ), tapered tips, hooks, and small dots, and
capping outward displacement by local counter and inter-stroke clearance.

Pure NumPy — no external geometry or image-processing dependencies.
"""

from __future__ import annotations

import numpy as np


def _segment_normals(starts: np.ndarray, ends: np.ndarray, sign: float) -> tuple[np.ndarray, np.ndarray]:
    """Return (unit_outward_normals, lengths) for directed segments `starts -> ends`."""
    d = ends - starts
    lengths = np.hypot(d[:, 0], d[:, 1])
    # Left normal is (-dy, dx); multiplying by `sign` makes it point outward from ink.
    n = np.column_stack([-d[:, 1], d[:, 0]]) * sign
    unit = np.divide(n, lengths[:, None], out=np.zeros_like(n), where=lengths[:, None] > 1e-9)
    return unit, lengths


def _dedup_vertices(points: np.ndarray) -> tuple[np.ndarray, np.ndarray, bool, int]:
    """Collapse consecutive duplicate points and the closing duplicate, matching `_grown`."""
    closing = np.array_equal(points[0], points[-1])
    body = points[:-1] if closing else points
    kept = np.ones(len(body), dtype=bool)
    kept[1:] = np.any(body[1:] != body[:-1], axis=1)
    vertices = body[kept]
    index_map = np.maximum.accumulate(np.cumsum(kept) - 1)
    return vertices, index_map, closing, len(body)


def _raycast_segments(
    seg_a: np.ndarray,
    seg_b: np.ndarray,
    seg_n: np.ndarray,
    ring_ids: np.ndarray,
    ring_pos: np.ndarray,
    ring_lens: np.ndarray,
    eps: float = 1e-3,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Cast bidirectional rays from every flattened segment midpoint against all other segments.

    Self-intersections are excluded by segment identity (same ring and cyclically adjacent)
    rather than a large distance threshold, so narrow 1-unit gaps and thin stems are resolved.

    Returns:
      - `t_out`: nearest positive distance (> eps) into white space (`inf` if none).
      - `t_in`: nearest inward distance (-t > eps) into ink (`inf` if none).
      - `cos_in`: `dot(normal, seg_n)` at the nearest inward hit (`0.0` if none).
    """
    s = len(seg_a)
    if s == 0:
        empty = np.zeros(0, dtype=float)
        return empty, empty.copy(), empty.copy()

    origins = 0.5 * (seg_a + seg_b)
    r = seg_b - seg_a  # (S, 2)
    rx = r[None, :, 0]
    ry = r[None, :, 1]
    dx = seg_n[:, None, 0]
    dy = seg_n[:, None, 1]

    denom = dx * ry - dy * rx  # (S, S)
    valid_d = np.abs(denom) > 1e-6

    qx = seg_a[None, :, 0] - origins[:, None, 0]
    qy = seg_a[None, :, 1] - origins[:, None, 1]

    safe_d = np.where(valid_d, denom, 1.0)
    t = (qx * ry - qy * rx) / safe_d
    u = (qx * dy - qy * dx) / safe_d

    # Exclude self and immediately adjacent segments on the same ring.
    same_ring = ring_ids[:, None] == ring_ids[None, :]
    diff = np.abs(ring_pos[:, None] - ring_pos[None, :])
    cyclic_diff = np.minimum(diff, ring_lens[:, None] - diff)
    not_self = ~(same_ring & (cyclic_diff <= 1))

    on_seg = not_self & valid_d & (u >= -1e-4) & (u <= 1.0 + 1e-4)

    # Outward clearance: nearest t > eps
    out_t = np.where(on_seg & (t > eps), t, np.inf)
    t_out = out_t.min(axis=1)

    # Inward thickness: nearest (-t) > eps
    in_t = np.where(on_seg & (t < -eps), -t, np.inf)
    in_idx = in_t.argmin(axis=1)
    t_in = in_t[np.arange(s), in_idx]

    hit_n = seg_n[in_idx]
    cos_in = np.where(np.isfinite(t_in), np.einsum("ij,ij->i", seg_n, hit_n), 0.0)
    return t_out, t_in, cos_in


def _smooth_alpha(alpha: np.ndarray, normals: np.ndarray, lengths: np.ndarray, passes: int = 2) -> np.ndarray:
    """Smooth attenuation along smooth chains without bleeding across sharp corners."""
    out = alpha.copy()
    if len(out) < 3:
        return out
    prev_n = np.roll(normals, 1, axis=0)
    next_n = np.roll(normals, -1, axis=0)
    # Only blend across neighbors that turn gently (< ~40 deg).
    w_prev = np.clip((np.einsum("ij,ij->i", normals, prev_n) - 0.75) / 0.25, 0.0, 1.0)
    w_next = np.clip((np.einsum("ij,ij->i", normals, next_n) - 0.75) / 0.25, 0.0, 1.0)
    l_prev = np.roll(lengths, 1)
    l_next = np.roll(lengths, -1)
    l_self = np.maximum(lengths, 1.0)
    for _ in range(passes):
        a_prev = np.roll(out, 1)
        a_next = np.roll(out, -1)
        wp = 0.35 * w_prev * np.clip(l_prev / l_self, 0.25, 2.0)
        wn = 0.35 * w_next * np.clip(l_next / l_self, 0.25, 2.0)
        out = (out + wp * a_prev + wn * a_next) / (1.0 + wp + wn)
    return out


def _vertex_offsets_from_edges(
    normals: np.ndarray,
    edge_d: np.ndarray,
    miter_limit: float = 1.42,
) -> np.ndarray:
    """Intersect adjacent offset edges to obtain per-vertex displacements without miter spikes."""
    n_a = np.roll(normals, 1, axis=0)
    n_b = normals
    d_a = np.roll(edge_d, 1)
    d_b = edge_d

    det = n_a[:, 0] * n_b[:, 1] - n_a[:, 1] * n_b[:, 0]
    dot = np.einsum("ij,ij->i", n_a, n_b)

    # Smooth bisector fallback when edges are nearly collinear.
    bisector = n_a + n_b
    b_len = np.hypot(bisector[:, 0], bisector[:, 1])
    b_unit = np.divide(bisector, b_len[:, None], out=np.zeros_like(bisector), where=b_len[:, None] > 1e-9)
    avg_d = 0.5 * (d_a + d_b)
    # Hairpin fold-back (dot < -0.5) stays put.
    fallback = np.where((dot >= -0.5)[:, None], b_unit * avg_d[:, None], 0.0)

    # Exact 2x2 intersection when edges meet at an angle.
    use_exact = np.abs(det) > 0.22
    safe_det = np.where(use_exact, det, 1.0)
    ex_x = (d_a * n_b[:, 1] - d_b * n_a[:, 1]) / safe_det
    ex_y = (n_a[:, 0] * d_b - n_b[:, 0] * d_a) / safe_det
    exact = np.column_stack([ex_x, ex_y])

    # Clamp acute-corner spikes to `miter_limit * max(d_a, d_b)`.
    ex_len = np.hypot(exact[:, 0], exact[:, 1])
    cap = miter_limit * np.maximum(d_a, d_b)
    scale = np.divide(cap, ex_len, out=np.ones_like(ex_len), where=ex_len > cap)
    exact = exact * scale[:, None]

    return np.where(use_exact[:, None], exact, fallback)


def _signed_area(pts: np.ndarray) -> float:
    x, y = pts[:, 0], pts[:, 1]
    return 0.5 * float(np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y))


def _match_edges_to_ring(
    midpoints: np.ndarray,
    normals: np.ndarray,
    ring_mids: np.ndarray,
    ring_n: np.ndarray,
) -> np.ndarray:
    """Map each control-polygon edge to its nearest orientation-consistent flattened ring segment."""
    dx = midpoints[:, None, 0] - ring_mids[None, :, 0]
    dy = midpoints[:, None, 1] - ring_mids[None, :, 1]
    dist2 = dx * dx + dy * dy
    dot = normals @ ring_n.T
    # Prefer segments on the same side of the contour (dot > 0.2); fall back to pure nearest if needed.
    cost = np.where(dot > 0.2, dist2, dist2 + 1e12)
    return cost.argmin(axis=1)


def grow_spine_aware(
    contours: list,
    rings: list[np.ndarray],
    by: tuple[float, float],
    stem: tuple[float, float],
    *,
    clearance_cap: float = 0.16,
    thin_stem_cap: float = 0.45,
) -> list[np.ndarray]:
    """Grow static-font contours outward along paired stem walls, attenuating terminals and protecting counters.

    `by` carries the outward winding sign (negative when ink lies to the left of contour direction,
    positive when ink lies to the right), matching `_grown`.
    `clearance_cap` defaults to `0.16` so even at `WEIGHT_GROWTH = 3.0`, two opposing walls move
    at most `2 * 3.0 * 0.16 = 0.96` of their gap and never invert a counter.
    `thin_stem_cap` defaults to `0.45` so even at negative weight `-0.6`, thin stems never invert.
    """
    if not contours:
        return []
    mag_x, mag_y = abs(by[0]), abs(by[1])
    if mag_x < 1e-9 and mag_y < 1e-9:
        return [c.light.copy() for c in contours]

    sign = -1.0 if (by[0] < 0 or (by[0] == 0 and by[1] < 0)) else 1.0
    stem_x = max(float(stem[0]), 12.0)
    stem_y = max(float(stem[1]), 12.0)
    stem_max = max(stem_x, stem_y)

    # Assemble all flattened glyph segments with per-contour spans for exact on-curve raycasting.
    seg_starts, seg_ends, r_ids, r_pos, r_lens = [], [], [], [], []
    contour_slices: list[tuple[int, int]] = []
    cursor = 0
    for r_idx, ring in enumerate(rings):
        start = cursor
        if len(ring) >= 3:
            a = ring
            b = np.roll(ring, -1, axis=0)
            keep = np.hypot(b[:, 0] - a[:, 0], b[:, 1] - a[:, 1]) > 1e-6
            n_keep = int(keep.sum())
            if n_keep >= 3:
                seg_starts.append(a[keep])
                seg_ends.append(b[keep])
                r_ids.append(np.full(n_keep, r_idx, dtype=np.int32))
                r_pos.append(np.arange(n_keep, dtype=np.int32))
                r_lens.append(np.full(n_keep, n_keep, dtype=np.int32))
                cursor += n_keep
        contour_slices.append((start, cursor))

    if cursor == 0:
        return [c.light.copy() for c in contours]

    seg_a = np.vstack(seg_starts)
    seg_b = np.vstack(seg_ends)
    seg_n, _ = _segment_normals(seg_a, seg_b, sign)
    seg_mids = 0.5 * (seg_a + seg_b)

    all_t_out, all_t_in, all_cos_in = _raycast_segments(
        seg_a,
        seg_b,
        seg_n,
        np.concatenate(r_ids),
        np.concatenate(r_pos),
        np.concatenate(r_lens),
    )

    # Outer contour winding sign: positive area when ink_on_left (sign == -1), negative when sign == +1.
    outer_area_sign = -sign

    out: list[np.ndarray] = []
    for c_idx, c in enumerate(contours):
        points = c.light
        if len(points) < 3 or c_idx >= len(contour_slices):
            out.append(points.copy())
            continue
        s0, s1 = contour_slices[c_idx]
        if s1 - s0 < 3:
            out.append(points.copy())
            continue

        vertices, index_map, closing, body_len = _dedup_vertices(points)
        if len(vertices) < 3:
            out.append(points.copy())
            continue

        next_v = np.roll(vertices, -1, axis=0)
        normals, lengths = _segment_normals(vertices, next_v, sign)
        midpoints = 0.5 * (vertices + next_v)

        # Sample exact on-curve raycast metrics from this contour's own flattened segments.
        # This prevents off-curve Bézier control polygons from hitting their own curve.
        local_idx = _match_edges_to_ring(midpoints, normals, seg_mids[s0:s1], seg_n[s0:s1])
        t_out = all_t_out[s0:s1][local_idx]
        t_in = all_t_in[s0:s1][local_idx]
        cos_in = all_cos_in[s0:s1][local_idx]

        # Expected local stem thickness along this edge's normal direction.
        stem_n = np.hypot(normals[:, 0] * stem_x, normals[:, 1] * stem_y)
        stem_n = np.maximum(stem_n, 10.0)

        # 1. Parallel-wall score: true stem walls face an antiparallel opposite wall.
        w_opp = np.clip((-cos_in - 0.15) / 0.40, 0.0, 1.0)

        # 2. Local thickness band:
        #    - Too wide (end cap looking down stroke length, or flared ウロコ peak): ramp down above 1.4 * stem_n.
        #    - Too thin (needle-sharp brush tip or serif tip): ramp down below 0.45 * stem_n.
        ratio = np.where(np.isfinite(t_in), t_in / stem_n, 99.0)
        w_wide = np.clip((2.4 - ratio) / 1.0, 0.0, 1.0)
        w_thin = np.clip(ratio / 0.45, 0.15, 1.0)

        # End caps looking straight down a long stroke stay nearly fixed (0.05) so strokes
        # do not elongate into neighbors; flared serifs/joins retain gentle minimum support.
        alpha = w_thin * (0.05 + 0.95 * w_opp * w_wide)

        # 3. Dot attenuation: small outer contours (丶) thicken gently instead of bloating.
        is_outer = (_signed_area(vertices) * outer_area_sign) > 0
        span = float(max(vertices[:, 0].max() - vertices[:, 0].min(), vertices[:, 1].max() - vertices[:, 1].min()))
        if is_outer and span < 3.2 * stem_max:
            dot_scale = float(np.clip(span / (3.2 * stem_max), 0.30, 1.0))
            alpha = alpha * dot_scale

        # 4. Smooth attenuation along smooth chains so Bézier curves never kink.
        alpha = _smooth_alpha(alpha, normals, lengths, passes=2)

        # 5. Directional target growth magnitude, counter/gap clearance cap, and thin-stem cap.
        target_d = np.hypot(normals[:, 0] * mag_x, normals[:, 1] * mag_y) * alpha
        max_clear = np.where(np.isfinite(t_out), clearance_cap * t_out, np.inf)
        max_thin = np.where(np.isfinite(t_in), thin_stem_cap * t_in, np.inf)
        edge_d = np.minimum(np.minimum(target_d, max_clear), max_thin)
        edge_d = np.where(lengths > 1e-6, edge_d, 0.0)

        delta = _vertex_offsets_from_edges(normals, edge_d, miter_limit=1.42)
        grown = vertices + delta

        res = np.empty_like(points)
        res[:body_len] = grown[index_map]
        if closing:
            res[-1] = res[0]
        out.append(res)
    return out
