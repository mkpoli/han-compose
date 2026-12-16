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
    """Convert a list of `compose.Contour` objects to a Shapely geometry (even-odd nesting)."""
    from shapely.geometry import Polygon
    from shapely.ops import unary_union

    rings = C._rings(contours, [c.light for c in contours])
    polys: list[Polygon] = []
    for ring in rings:
        if len(ring) < 3:
            continue
        p = Polygon(ring).buffer(0)
        if p.is_empty or p.area <= 1.0:
            continue
        if p.geom_type == "Polygon":
            polys.append(p)
        else:
            for g in getattr(p, "geoms", []):
                if g.geom_type == "Polygon" and g.area > 1.0:
                    polys.append(g)
    if not polys:
        return Polygon()
    polys.sort(key=lambda p: p.area, reverse=True)
    outers: list[Polygon] = []
    holes: list[Polygon] = []
    for i, ring in enumerate(polys):
        pt = ring.representative_point()
        depth = sum(1 for j in range(i) if polys[j].contains(pt))
        if depth % 2 == 0:
            outers.append(ring)
        else:
            holes.append(ring)
    if not outers:
        return Polygon()
    geom = unary_union(outers)
    if holes:
        geom = geom.difference(unary_union(holes))
    return geom.buffer(0)


def _polygon_to_contours(
    geom,
    font: C.Font,
    template: C.Contour,
) -> list[C.Contour]:
    """Convert a Shapely Polygon/MultiPolygon into native `compose.Contour`s.

    Orients outer rings clockwise (ink on right, matching TrueType / `_grown`)
    and counter holes anticlockwise, then synthesizes `heavy` points to match
    the style's stem growth so downstream `_balance` works identically.
    """
    from shapely.geometry.polygon import orient

    if geom.is_empty or geom.area <= 1.0:
        return []

    polys = [geom] if geom.geom_type == "Polygon" else list(getattr(geom, "geoms", []))
    raw_rings: list[np.ndarray] = []
    for poly in polys:
        if poly.geom_type != "Polygon" or poly.is_empty or poly.area <= 1.0:
            continue
        # sign=-1.0 => exterior CW (ink on right), interiors CCW (holes).
        oriented = orient(poly, sign=-1.0)
        ext = np.asarray(oriented.exterior.coords[:-1], dtype=float)
        if len(ext) >= 3:
            raw_rings.append(ext)
        for hole in oriented.interiors:
            pts = np.asarray(hole.coords[:-1], dtype=float)
            if len(pts) >= 3:
                raw_rings.append(pts)

    if not raw_rings:
        return []

    # Synthesize heavy points using the font's own stem growth.
    if font.static:
        grow = (C.STATIC_GROW, C.STATIC_GROW)
    else:
        grow = tuple(
            max(0.0, (font.stem[axis][1] - font.stem[axis][0]) / 2.0)
            for axis in (0, 1)
        )
        if font.grow_y:
            grow = (grow[0], font.grow_y)

    src_width = template.width if template.measured else None
    out: list[C.Contour] = []
    for pts in raw_rings:
        ops = [("moveTo", 1, False)] + [("lineTo", 1, False)] * (len(pts) - 1)
        heavy = C._grown(pts, grow)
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
    if not res.strokes:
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

    return _polygon_to_contours(kept, font, shared_contours[0])
