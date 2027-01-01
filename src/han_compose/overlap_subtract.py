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

import math
from functools import lru_cache

import numpy as np

from . import compose as C

#: The area, in squares of the stroke width, from which the second look at a cut holds a stroke to run
#: through a piece of ink.
ARM = 1.2
#: The distance between two points of a centreline, in units of the em.
STEP = 4.0
#: Half the thickness of a splinter beside a cut, in stroke widths.
SPUR = 0.25
#: The share of the ink straight ahead of an arm's end that must be gone for the arm to go on in it.
AHEAD = 0.25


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


def _heal_crossing_gaps(kept, dropped, ink, dropped_guides: list[np.ndarray]):
    """Bridge surviving stroke arms split by a wider crossing dropped stroke.

    Only bridges pairs of facing cut-seams whose connecting vector runs roughly
    perpendicular to the dropped stroke's local tangent (``|cos| < 0.55``). That
    heals a split crossing bar (e.g. Fangsong 車's slanted horizontals across 丨)
    while never re-creating the dropped stroke between two separate parallel bars.
    """
    from scipy.spatial import cKDTree
    from shapely.geometry import LineString
    from shapely.ops import linemerge, unary_union

    from . import _overlap_cut as oc

    if kept.is_empty or dropped.is_empty or not dropped_guides:
        return kept

    # Build a lookup from position to the dropped stroke's unit tangent.
    g_pts: list[np.ndarray] = []
    g_tangs: list[np.ndarray] = []
    for g in dropped_guides:
        rs = oc._resample_polyline(g, step=4.0)
        if len(rs) >= 2:
            ok = ~np.isnan(rs[:, 0])
            t = oc._polyline_tangents(rs)[ok]
            p = rs[ok]
            if len(p):
                g_pts.append(p)
                g_tangs.append(t)
    if not g_pts:
        return kept
    d_tree = cKDTree(np.vstack(g_pts))
    d_tangs = np.vstack(g_tangs)

    seam_geom = kept.boundary.intersection(dropped.buffer(3.0))
    if seam_geom.is_empty:
        return kept

    raw_lines: list[LineString] = []
    merged = linemerge(seam_geom) if seam_geom.geom_type == "MultiLineString" else seam_geom
    for geom in getattr(merged, "geoms", [merged]):
        if geom.geom_type == "LineString" and geom.length >= 6.0:
            if geom.intersection(ink.boundary).length > 0.5 * geom.length:
                continue
            raw_lines.append(geom)

    if len(raw_lines) < 2:
        return kept

    bridges = []
    for i in range(len(raw_lines)):
        la = raw_lines[i]
        pa0, pa1 = np.asarray(la.coords[0]), np.asarray(la.coords[-1])
        va = pa1 - pa0
        na = float(np.hypot(va[0], va[1]))
        if na < 1e-6:
            continue
        ua = va / na
        ca = 0.5 * (pa0 + pa1)
        for j in range(i + 1, len(raw_lines)):
            lb = raw_lines[j]
            dist = la.distance(lb)
            max_span = max(3.5 * max(la.length, lb.length), 90.0)
            if dist <= 1e-3 or dist > max_span:
                continue
            pb0, pb1 = np.asarray(lb.coords[0]), np.asarray(lb.coords[-1])
            vb = pb1 - pb0
            nb = float(np.hypot(vb[0], vb[1]))
            if nb < 1e-6:
                continue
            ub = vb / nb
            if abs(float(np.dot(ua, ub))) < 0.75:
                continue
            cb = 0.5 * (pb0 + pb1)
            link = cb - ca
            l_norm = float(np.hypot(link[0], link[1]))
            if l_norm < 1e-6:
                continue
            l_unit = link / l_norm
            if abs(float(np.dot(l_unit, ua))) > 0.65:
                continue
            # Reject bridges running along the dropped stroke (which would re-create it).
            mid = 0.5 * (ca + cb)
            _, idx = d_tree.query(mid)
            if abs(float(np.dot(l_unit, d_tangs[idx]))) > 0.55:
                continue
            hull = unary_union([la, lb]).convex_hull
            if hull.is_empty or hull.area <= 1.0:
                continue
            inside = hull.intersection(ink)
            if inside.area >= 0.92 * hull.area:
                bridges.append(inside)

    if not bridges:
        return kept
    return unary_union([kept, *bridges]).buffer(0)


def subtract_strokes(
    shared_contours: list[C.Contour],
    stroke_guides: list[np.ndarray],
    drop_indices: set[int],
    font: C.Font,
    raster_size: int = 384,
    allow_partial_drop: bool = False,
    refine: bool = True,
) -> list[C.Contour] | None:
    """Subtract `drop_indices` from `shared_contours` using overlapping stroke reconstruction.

    `refine` False leaves the first cut as it is, with any arm beyond a crossing and any splinter.
    Returns the surviving union polygon(s) as `compose.Contour` objects, or `None`
    if optional dependencies are missing or reconstruction yields no valid ink.
    """
    if not available() or not shared_contours or not stroke_guides or not drop_indices:
        return None

    ink = _contours_to_polygon(shared_contours)
    if ink.is_empty or ink.area <= 1.0:
        return None

    kept = _kept(ink, stroke_guides, drop_indices, raster_size, allow_partial_drop)
    if kept is None:
        return None
    if not refine:
        return _polygon_to_contours(kept, font, shared_contours)
    # The thin upper arm of a ㇏ is little beside its heavy foot, and can stay with the bar it starts from (又).
    closer = _kept(ink, stroke_guides, drop_indices, raster_size, allow_partial_drop, arm=ARM)
    # Where the lines do not lie on their strokes the arm can be another's (挿): the first cut stays.
    if (closer is not None and _only_an_arm(kept, closer, stroke_guides, drop_indices, ink)
            and not _bares_another(kept, closer, stroke_guides, drop_indices, ink)):
        kept = closer
    return _polygon_to_contours(_without_spurs(kept, ink), font, shared_contours)


def _without_spurs(kept, ink):
    """`kept` without the splinters a cut leaves on its edge: thinner than half a stroke, no longer than
    two and a half are wide, and leading nowhere. The same shape away from the cut is the font's own."""
    from shapely.ops import unary_union

    width = 2 * ink.area / ink.length
    edge = ink.difference(kept)
    edge = unary_union([g for g in _polygons(edge) if g.area > 0.004 * ink.area]).buffer(0.05)
    # A right angle is built up again, a sharper point is not.
    body = kept.buffer(-SPUR * width, join_style="mitre").buffer(SPUR * width, join_style="mitre", mitre_limit=1.5)
    for thin in _polygons(kept.difference(body)):
        if thin.area > (0.5 * width) ** 2 or thin.area < 1 or not thin.intersects(edge):
            continue
        box = np.asarray(thin.minimum_rotated_rectangle.exterior.coords)
        if np.linalg.norm(np.diff(box[:3], axis=0), axis=1).max() > 2.5 * width:
            continue
        less = kept.difference(thin.buffer(0.01, join_style="mitre"))
        # The tip that reaches other ink belongs to a bar that goes on there.
        if len(_polygons(less)) == len(_polygons(kept)) and len(_polygons(thin.buffer(2).intersection(less))) == 1:
            kept = less
    return kept


def _only_an_arm(kept, closer, guides: list[np.ndarray], drop: set[int], ink) -> bool:
    """Whether all that `closer` lacks of `kept` is an arm of the dropped strokes beyond a crossing: long
    pieces of ink that run along them, clearly nearer to them than to any other stroke, and apart from
    the ink already gone by the stroke that crosses, on whose far side they go on in it."""
    from scipy.spatial import cKDTree
    from shapely import contains_xy
    from shapely.geometry import Point

    from . import _overlap_cut as oc

    speck, width = 0.004 * ink.area, 2 * ink.area / ink.length
    gone = [g for g in _polygons(ink.difference(kept)) if g.area > speck]
    if closer.difference(kept).area > speck:
        return False
    less = kept.difference(closer)
    lacking = [g for g in _polygons(less) if g.area > speck]
    if not gone or not lacking or less.area - sum(g.area for g in lacking) > speck:
        return False
    lines = [(i, oc._resample_polyline(g, step=STEP)) for i, g in enumerate(guides) if len(g) > 1]
    along = np.vstack([np.zeros((0, 4)), *(np.column_stack([p, oc._polyline_tangents(p)]) for i, p in lines if i in drop and len(p) > 1)])
    others = np.vstack([np.zeros((0, 2)), *(p for i, p in lines if i not in drop)])
    along, others = along[~np.isnan(along).any(axis=1)], others[~np.isnan(others[:, 0])]
    stay = [p[~np.isnan(p[:, 0])] for i, p in lines if i not in drop]
    if not len(along) or not len(others):
        return False
    for piece in lacking:
        box = np.asarray(piece.minimum_rotated_rectangle.exterior.coords)
        sides = np.diff(box[:3], axis=0)
        lengths = np.linalg.norm(sides, axis=1)
        axis = sides[lengths.argmax()] / lengths.max()
        middle = np.asarray(piece.representative_point().coords[0])
        away, at = cKDTree(along[:, :2]).query(middle)
        # At a crossing the two touch in a corner at most; an edge in common is a cut through one stroke.
        if any(g.boundary.intersection(piece.buffer(1)).length > 0.5 * width for g in gone):
            return False
        # A stroke that stays runs through none of it: the crossing itself is not given away. One that
        # only starts or ends in the corner the arm springs from (又) may reach a stroke's width into it.
        through = 0
        for line in stay:
            corner = len(line) and any(piece.distance(Point(end)) < STEP for end in (line[0], line[-1]))
            inside = np.count_nonzero(contains_xy(piece, *line.T)) * STEP
            through += 0 if corner else inside
            if inside > width or through > 0.5 * width:
                return False
        if (lengths.max() < 1.5 * lengths.min() or abs(axis @ along[at, 2:]) < 0.9
                or 1.2 * away > cKDTree(others).query(middle)[0]
                or not _goes_on(piece, gone, axis, width)):
            return False
    return True


def _goes_on(piece, gone: list, axis: np.ndarray, width: float) -> bool:
    """Whether `piece` points with one of its ends at ink that is `gone`, across a stroke's width or two.
    The line of a stroke can lie on its neighbour, which then runs beside the gone ink (the ㇏ of 捧
    beside the 一 below it)."""
    from shapely.geometry import LineString
    from shapely.ops import unary_union

    points = np.asarray(piece.exterior.coords)
    gone = unary_union(gone)
    along, over = points @ axis, points @ [-axis[1], axis[0]]
    length = np.ptp(along)
    half = 0.35 * min(np.ptp(over), width) + 0.5
    for way in (axis, -axis):
        forth = points @ way
        middle = points[forth > forth.max() - 0.35 * length].mean(axis=0)
        end = middle + way * (forth.max() - middle @ way)
        ahead = LineString([end, end + way * 2.2 * width]).buffer(half, cap_style="flat")
        if ahead.intersection(gone).area >= AHEAD * ahead.area:
            return True
    return False


def _bares_another(kept, closer, guides: list[np.ndarray], drop: set[int], ink) -> bool:
    """Whether a stroke that stays has ink beside its line in `kept` and for a stroke's width none in `closer`."""
    import shapely

    from . import _overlap_cut as oc

    width = 2 * ink.area / ink.length
    for i, guide in enumerate(guides):
        line = oc._resample_polyline(guide, step=STEP) if i not in drop and len(guide) > 1 else guide[:0]
        if len(line) < 2:
            continue
        # Measure each contiguous lost run by its actual arc-length span rather than `run * STEP`.
        points = shapely.points(line)
        lost = (shapely.distance(kept, points) < width) & (shapely.distance(closer, points) >= width)
        dists = np.hypot(np.diff(line[:, 0]), np.diff(line[:, 1]))
        span = 0.0
        for k in range(1, len(lost)):
            if lost[k] and lost[k - 1]:
                span += float(dists[k - 1])
                if span > width:
                    return True
            else:
                span = 0.0
    return False


def _polygons(geometry) -> list:
    return [g for g in getattr(geometry, "geoms", [geometry]) if g.geom_type == "Polygon" and not g.is_empty]


@lru_cache(maxsize=4)
def _extracted(ink, guides: tuple[bytes, ...], raster_size: int, arm: float):
    """The strokes of `ink`, kept for the next stroke taken out of the same glyph."""
    from . import _overlap_cut as oc

    return oc.extract_strokes_guided(
        ink, [np.frombuffer(g).reshape(-1, 2) for g in guides], raster_size=raster_size, arm=arm
    )


def _kept(ink, stroke_guides: list[np.ndarray], drop_indices: set[int], raster_size: int,
          allow_partial_drop: bool, arm: float = math.inf):
    """`ink` without the strokes at `drop_indices`, or None."""
    from shapely.ops import unary_union

    guides = tuple(np.ascontiguousarray(g, dtype=float).tobytes() for g in stroke_guides)
    res = _extracted(ink, guides, raster_size, arm)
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
    dropped_polys = [
        s.polygon
        for idx, s in enumerate(res.strokes)
        if idx in drop_indices and not s.polygon.is_empty and s.polygon.area > 0.0
    ]
    if dropped_polys:
        dropped_guides = [stroke_guides[idx] for idx in sorted(drop_indices) if idx < len(stroke_guides)]
        kept = _heal_crossing_gaps(kept, unary_union(dropped_polys).buffer(0), ink, dropped_guides)
    # Drop tiny disconnected slivers (< 0.8% of ink area) left by seam intersections.
    if kept.geom_type == "MultiPolygon":
        min_sliver = 0.008 * ink.area
        big = [g for g in kept.geoms if g.area >= min_sliver]
        if big:
            kept = unary_union(big).buffer(0)

    return None if kept.is_empty or kept.area <= 1.0 else kept
