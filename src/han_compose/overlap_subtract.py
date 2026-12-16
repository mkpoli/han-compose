"""Overlapping-stroke subtraction bridge for `han-compose`'s `㇯` operator.

When a character's strokes are fused into shared contours (static fonts such as
Fangsong, Kai, WenKai, Woodblock, Plangothic, or fused corners in variable Noto),
contour-grain `Cutter.less` cannot remove a stroke or component without taking
shared neighbours with it. This module reconstructs overlapping per-stroke
polygons clipped to the exact font outline and returns the union of the
surviving strokes as native `compose.Contour` objects.

Requires the optional `[overlap]` dependencies (`shapely`, `scipy`,
`scikit-image`, `pillow`); returns `None` cleanly when they are absent.
"""

from __future__ import annotations

import numpy as np

from . import compose as C


def available() -> bool:
    """Whether the optional `[overlap]` geometry dependencies are installed."""
    try:
        import PIL  # noqa: F401
        import scipy  # noqa: F401
        import shapely  # noqa: F401
        import skimage  # noqa: F401
    except ImportError:
        return False
    return True


def _contours_to_polygon(contours: list[C.Contour]):
    """Subtract counters within each outline before joining overlapping strokes."""
    from shapely.geometry import Polygon
    from shapely.ops import unary_union

    ink = []
    for unit in C._units(contours):
        rings = C._rings(unit, [c.light for c in unit])
        if not rings:
            continue
        outer, *holes = sorted(rings, key=lambda r: abs(C._signed_area(r)), reverse=True)
        ink.append(Polygon(outer, holes).buffer(0))
    return unary_union(ink)


def _grown_ring(pts: np.ndarray, grow: tuple[float, float]) -> np.ndarray:
    """Grow a sampled outline without folding short edges back on themselves.

    Flattening a curve puts several vertices around a tight turn. Limit the
    change in their displacement to the length of the edge they share.
    """
    from shapely import STRtree, linestrings
    from shapely.geometry import LinearRing

    shift = C._grown(pts, grow) - pts
    length = np.linalg.norm(np.roll(pts, -1, axis=0) - pts, axis=1)
    for _ in range(16):
        change = np.roll(shift, -1, axis=0) - shift
        size = np.linalg.norm(change, axis=1)
        if np.all(size <= length):
            break
        adjust = change * (0.5 * np.maximum(0, 1 - 0.9 * length / np.maximum(size, 1e-9)))[:, None]
        shift += adjust - np.roll(adjust, 1, axis=0)
    # At a narrow notch even non-adjacent edges can meet. Back off
    # only the colliding vertices, leaving the stem widths elsewhere intact.
    for _ in range(12):
        heavy = pts + shift
        if LinearRing(heavy).is_simple:
            return heavy
        edges = linestrings(np.stack([heavy, np.roll(heavy, -1, axis=0)], axis=1))
        hits, _ = STRtree(edges).query(edges, predicate="crosses")
        if not len(hits):
            break
        shift[np.union1d(hits, (hits + 1) % len(pts))] *= 0.5
    return pts + shift


def _polygon_to_contours(
    geom,
    font: C.Font,
    source: list[C.Contour],
) -> list[C.Contour]:
    """Convert a Shapely Polygon/MultiPolygon into native `compose.Contour`s.

    Match the source winding so retained and reconstructed ink add under
    nonzero fill. Variable masters supply the original boundary points.
    """
    from shapely.geometry.polygon import orient

    if geom.is_empty or geom.area <= 1.0:
        return []

    template = source[0]
    sign = 1.0 if C._ink_on_left(source) else -1.0
    polys = [geom] if geom.geom_type == "Polygon" else list(getattr(geom, "geoms", []))
    raw_rings: list[np.ndarray] = []
    for poly in polys:
        if poly.geom_type != "Polygon" or poly.is_empty or poly.area <= 1.0:
            continue
        oriented = orient(poly.simplify(0.5), sign=sign)
        ext = np.asarray(oriented.exterior.coords[:-1], dtype=float)
        if len(ext) >= 3:
            raw_rings.append(ext)
        for hole in oriented.interiors:
            if abs(C._signed_area(np.asarray(hole.coords))) <= 1.0:
                continue
            pts = np.asarray(hole.coords[:-1], dtype=float)
            if len(pts) >= 3:
                raw_rings.append(pts)

    if not raw_rings:
        return []

    src_width = template.width
    master = {}
    if font.static and not (template.foreign or template.kindred):
        grow = (C.STATIC_GROW, C.STATIC_GROW)
    elif src_width is not None:
        grow = tuple(w * (hi / lo - 1) / 2 for w, (lo, hi) in zip(src_width, font.stem))
    else:
        grow = tuple((hi - lo) / 2 for lo, hi in font.stem)
        light = C._rings(source, [c.light for c in source])
        heavy = C._rings(source, [c.heavy for c in source])
        master = {tuple(p): q for p, q in zip(np.vstack(light), np.vstack(heavy), strict=True)}

    out: list[C.Contour] = []
    for pts in raw_rings:
        ops = [("moveTo", 1, False)] + [("lineTo", 1, False)] * (len(pts) - 1)
        heavy = _grown_ring(pts, tuple(-sign * d for d in grow))
        if master:
            for i, point in enumerate(pts):
                if tuple(point) in master:
                    heavy[i] = master[tuple(point)]
                    continue
                # A fresh cap on a straight stem must stay flush with its
                # surviving edges at every weight (the top of Sans 口).
                for neighbour in (pts[i - 1], pts[(i + 1) % len(pts)]):
                    original = master.get(tuple(neighbour))
                    if original is not None:
                        aligned = point == neighbour
                        heavy[i, aligned] = original[aligned]
        ct = C.Contour(
            ops=ops,
            light=pts,
            heavy=heavy,
            width=src_width,
            foreign=template.foreign,
            scaled=template.scaled,
            kindred=template.kindred,
        )
        out.append(ct)
    return out


def subtract_strokes(
    shared_contours: list[C.Contour],
    stroke_guides: list[np.ndarray],
    drop_indices: set[int],
    font: C.Font,
    raster_size: int = 384,
    allow_partial_drop: bool = False,
) -> list[C.Contour] | None:
    """Subtract `drop_indices` from `shared_contours` using overlapping stroke reconstruction.

    Returns the surviving union polygon(s) as `compose.Contour` objects, or `None`
    if optional dependencies are missing or reconstruction yields no valid ink.
    """
    if not available() or not shared_contours or not stroke_guides or not drop_indices:
        return None

    from shapely.ops import unary_union

    from . import _overlap_cut as oc

    ink = _contours_to_polygon(shared_contours)
    if ink.is_empty or ink.area <= 1.0:
        return None

    res = oc.extract_strokes_guided(ink, stroke_guides, raster_size=raster_size)
    if any(i < 0 or i >= len(res.strokes) for i in drop_indices):
        return None
    if not allow_partial_drop and any(res.strokes[i].polygon.is_empty for i in drop_indices):
        return None

    surviving = [
        s.polygon
        for idx, s in enumerate(res.strokes)
        if idx not in drop_indices and not s.polygon.is_empty and s.polygon.area > 0.0
    ]
    if not surviving:
        return None

    kept = unary_union(surviving).buffer(0)
    # Drop tiny disconnected slivers (< 0.8% of ink area) left by seam intersections.
    if kept.geom_type == "MultiPolygon":
        min_sliver = 0.008 * ink.area
        big = [g for g in kept.geoms if g.area >= min_sliver]
        if big:
            kept = unary_union(big).buffer(0)

    if kept.is_empty or kept.area <= 1.0:
        return None

    return _polygon_to_contours(kept, font, shared_contours)
