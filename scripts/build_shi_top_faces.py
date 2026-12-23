"""Build face-native outlines for `礻` and `衤` top variants (`js/src/shi-top-faces.json`, `js/src/yi-top-faces.json`).

Generates three forms per face (`sans`, `serif`, `woodblock`, `fangsong`, `regular`, `pen-writing`) for both `礻` and `衤`:
- `dot` (`&VR-793B-01;` / `&VR-8864-01;`): slanted-dot top (`丶`).
- `bar` (`&VR-793B-02;` / `&VR-8864-02;`): horizontal-bar top (`一`).
- `vertical` (`&VR-793B-03;` / `&VR-8864-03;`): small vertical stroke (`丨`) touching `㇇` to form `亠`.

    uv run python scripts/build_shi_top_faces.py
"""
from __future__ import annotations

import json
from pathlib import Path
import numpy as np

from han_compose import compose

ROOT = Path(__file__).resolve().parents[1]
SHI_JSON = ROOT / "js/src/shi-top-faces.json"
YI_JSON = ROOT / "js/src/yi-top-faces.json"

OP_CODE = {"moveTo": "M", "lineTo": "L", "curveTo": "C", "qCurveTo": "Q"}


def _encode_contour(ct: compose.Contour) -> list:
    parts = []
    for item in ct.ops:
        if isinstance(item, str):
            parts.append(OP_CODE.get(item, item))
        else:
            op = OP_CODE.get(item[0], item[0])
            if op == "Q":
                star = "*" if (len(item) > 2 and item[2]) else ""
                parts.append(f"Q{item[1]}{star}")
            else:
                parts.append(op)
    ops = "".join(parts)
    pts = [round(float(v), 1) for row in ct.light for v in row]
    return [ops, pts]


def _encode_part(part: compose.Part) -> list:
    return [_encode_contour(ct) for ct in part.contours]


def _bbox(ct: compose.Contour) -> tuple[float, float, float, float]:
    return (
        float(ct.light[:, 0].min()),
        float(ct.light[:, 1].min()),
        float(ct.light[:, 0].max()),
        float(ct.light[:, 1].max()),
    )


def _transform(
    ct: compose.Contour,
    bx0: float,
    by0: float,
    tx0: float,
    ty0: float,
    sx: float,
    sy: float,
    shear_y: float = 0.0,
) -> compose.Contour:
    def move(pts):
        out = pts.copy()
        out[:, 0] = tx0 + (out[:, 0] - bx0) * sx
        out[:, 1] = ty0 + (out[:, 1] - by0) * sy
        if shear_y:
            cx = 0.5 * (out[:, 0].min() + out[:, 0].max())
            out[:, 1] = out[:, 1] + (out[:, 0] - cx) * shear_y
        return out

    return compose.Contour(ct.ops, move(ct.light), move(ct.heavy))


def _sample_contour_ring(ct: compose.Contour, steps: int = 8) -> np.ndarray:
    """Flatten a Contour into a dense closed polyline for exact geometric clipping."""
    pts = ct.light
    ring: list[np.ndarray] = []
    idx = 0
    cur = np.zeros(2)
    start = np.zeros(2)
    for item in ct.ops:
        op = item if isinstance(item, str) else item[0]
        if op == "moveTo":
            cur = pts[idx]
            start = cur
            ring.append(cur)
            idx += 1
        elif op == "lineTo":
            nxt = pts[idx]
            ring.append(nxt)
            cur = nxt
            idx += 1
        elif op == "curveTo":
            p1, p2, p3 = pts[idx], pts[idx + 1], pts[idx + 2]
            for s in range(1, steps + 1):
                t = s / steps
                u = 1.0 - t
                ring.append(u * u * u * cur + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3)
            cur = p3
            idx += 3
        elif op == "qCurveTo":
            n = item[1]
            off = pts[idx : idx + n]
            idx += n
            closed_all = len(item) > 2 and item[2]
            if closed_all:
                mids = [0.5 * (off[i] + off[(i + 1) % n]) for i in range(n)]
                p0 = mids[-1]
                for i in range(n):
                    p1, p2 = off[i], mids[i]
                    for s in range(1, steps + 1):
                        t = s / steps
                        u = 1.0 - t
                        ring.append(u * u * p0 + 2 * u * t * p1 + t * t * p2)
                    p0 = p2
                cur = p0
            else:
                ctrl = list(off[:-1])
                end = off[-1]
                p0 = cur
                for i, c in enumerate(ctrl):
                    p2 = end if i == len(ctrl) - 1 else 0.5 * (c + ctrl[i + 1])
                    for s in range(1, steps + 1):
                        t = s / steps
                        u = 1.0 - t
                        ring.append(u * u * p0 + 2 * u * t * c + t * t * p2)
                    p0 = p2
                cur = end
        elif op == "closePath":
            if len(ring) and np.linalg.norm(ring[-1] - start) > 1e-6:
                ring.append(start)
    return np.asarray(ring, dtype=np.float64)


def _clip_above_y(ct: compose.Contour, y_cut: float) -> compose.Contour:
    """Clip a contour to the half-plane y >= y_cut (Sutherland-Hodgman), removing bottom terminals."""
    poly = _sample_contour_ring(ct, steps=6)
    if len(poly) > 1 and np.linalg.norm(poly[0] - poly[-1]) < 1e-6:
        poly = poly[:-1]
    out: list[np.ndarray] = []
    n = len(poly)
    for i in range(n):
        a = poly[i]
        b = poly[(i + 1) % n]
        in_a = a[1] >= y_cut
        in_b = b[1] >= y_cut
        if in_a and in_b:
            out.append(b)
        elif in_a and not in_b:
            t = (y_cut - a[1]) / (b[1] - a[1])
            out.append(a + t * (b - a))
        elif not in_a and in_b:
            t = (y_cut - a[1]) / (b[1] - a[1])
            out.append(a + t * (b - a))
            out.append(b)
    arr = np.asarray(out, dtype=np.float64)
    # Deduplicate consecutive near-identical points.
    keep = [arr[0]]
    for pt in arr[1:]:
        if np.linalg.norm(pt - keep[-1]) > 0.5:
            keep.append(pt)
    if len(keep) > 1 and np.linalg.norm(keep[0] - keep[-1]) <= 0.5:
        keep.pop()
    pts = np.asarray(keep, dtype=np.float64)
    ops = [("moveTo", 1, False)] + [("lineTo", 1, False)] * (len(pts) - 1)
    return compose.Contour(ops, pts, pts.copy())


def _bar_y_at_x(body_cts: list[compose.Contour], cx: float, body_y0: float, body_y1: float) -> tuple[float, float]:
    """Return (y_bot, y_top) of the upper horizontal stroke of `body_cts` at vertical line x = cx."""
    ys: list[float] = []
    min_y = body_y0 + 0.55 * (body_y1 - body_y0)
    for ct in body_cts:
        pts = ct.light
        n = len(pts)
        for i in range(n):
            x0, y0 = float(pts[i, 0]), float(pts[i, 1])
            x1, y1 = float(pts[(i + 1) % n, 0]), float(pts[(i + 1) % n, 1])
            if (x0 <= cx <= x1) or (x1 <= cx <= x0):
                if abs(x1 - x0) > 1e-6:
                    y = y0 + ((cx - x0) / (x1 - x0)) * (y1 - y0)
                    if y > min_y:
                        ys.append(y)
    ys.sort()
    if len(ys) >= 2:
        return ys[-2], ys[-1]
    return body_y1 - 20.0, body_y1


def build_radical_face(radical: str, style: str) -> dict[str, list]:
    font = compose.Font.of(style)
    g_rad = font.glyph(radical)
    g_shi = font.glyph("示")
    assert g_rad is not None and g_shi is not None

    top_idx = max(range(len(g_rad.contours)), key=lambda k: _bbox(g_rad.contours[k])[3])
    body_cts = [ct for k, ct in enumerate(g_rad.contours) if k != top_idx]
    body_x0 = min(_bbox(ct)[0] for ct in body_cts)
    body_y0 = min(_bbox(ct)[1] for ct in body_cts)
    body_x1 = max(_bbox(ct)[2] for ct in body_cts)
    body_y1 = max(_bbox(ct)[3] for ct in body_cts)
    body_w = body_x1 - body_x0
    orig_top_y1 = _bbox(g_rad.contours[top_idx])[3]

    # 1. Horizontal bar (`bar`)
    if style == "woodblock":
        # Woodblock's native 礻 and 衤 both draw the horizontal top bar.
        bar_part = g_rad
    elif style == "regular":
        # Regular's 示 top bar is thin and nearly flat, whereas 礻/衤's ㇇ bar is thicker and
        # climbs steeply (~21°). Borrow 二's upper bar for matching Kaiti weight and shear it
        # parallel to ㇇'s bar.
        g_er = font.glyph("二")
        assert g_er is not None
        bar_idx = max(range(len(g_er.contours)), key=lambda k: _bbox(g_er.contours[k])[1])
        bar_ct = g_er.contours[bar_idx]
        bx0, by0, bx1, by1 = _bbox(bar_ct)
        target_w = (0.72 if radical == "礻" else 0.64) * body_w
        sx = target_w / max(bx1 - bx0, 1.0)
        sy = 0.90
        bar_h = (by1 - by0) * sy
        target_y0 = orig_top_y1 - bar_h - 14.0
        tx0 = body_x0 + (0.56 if radical == "礻" else 0.52) * body_w - target_w / 2
        new_bar = _transform(bar_ct, bx0, by0, tx0, target_y0, sx, sy, shear_y=0.22)
        bar_part = compose.Part([*body_cts, new_bar])
    else:
        bar_idx = max(range(len(g_shi.contours)), key=lambda k: _bbox(g_shi.contours[k])[1])
        bar_ct = g_shi.contours[bar_idx]
        bx0, by0, bx1, by1 = _bbox(bar_ct)
        target_w = (0.68 if radical == "礻" else 0.62) * body_w
        sx = target_w / max(bx1 - bx0, 1.0)
        if style in ("sans", "pen-writing"):
            # Both sans and pen-writing 示 top bars already match ㇇'s exact stroke thickness (~0.98x).
            sy = 1.0
        else:
            sy = min(1.0, max(0.84, sx * 1.15))
        bar_h = (by1 - by0) * sy
        if style in ("sans", "serif"):
            target_y0 = orig_top_y1 - bar_h - 28.0
        else:
            gap = max(48.0, 0.065 * (orig_top_y1 - body_y0))
            target_y0 = max(body_y1 + gap, orig_top_y1 - bar_h - 20.0)
        cx_ratio = 0.54 if radical == "礻" else 0.50
        tx0 = body_x0 + cx_ratio * body_w - target_w / 2
        new_bar = _transform(bar_ct, bx0, by0, tx0, target_y0, sx, sy)
        bar_part = compose.Part([*body_cts, new_bar])

    # 2. Slanted dot (`dot`)
    if style in ("fangsong", "regular", "pen-writing") or (style == "serif" and radical == "衤"):
        dot_part = g_rad
    elif style == "woodblock":
        g_dot = font.glyph("丶")
        assert g_dot is not None
        dot_ct = g_dot.contours[0]
        dx0, dy0, dx1, dy1 = _bbox(dot_ct)
        target_dw = (0.24 if radical == "礻" else 0.27) * body_w
        ds = target_dw / max(dx1 - dx0, 1.0)
        cx = body_x0 + (0.54 if radical == "礻" else 0.52) * body_w
        ty0 = body_y1 + 25.0
        dot_part = compose.Part([*body_cts, _transform(dot_ct, dx0, dy0, cx - target_dw / 2, ty0, ds, ds)])
    elif style == "sans":
        g_zhu = font.glyph("主")
        assert g_zhu is not None
        dot_ct = max(g_zhu.contours, key=lambda c: _bbox(c)[3])
        dx0, dy0, dx1, dy1 = _bbox(dot_ct)
        # Keep near-native scale (0.86) so sans dot matches ㇇'s full stroke weight.
        ds = 0.86 if radical == "礻" else 0.82
        target_dw = (dx1 - dx0) * ds
        cx = body_x0 + (0.53 if radical == "礻" else 0.49) * body_w
        ty0 = body_y1 + 12.0
        dot_part = compose.Part([*body_cts, _transform(dot_ct, dx0, dy0, cx - target_dw / 2, ty0, ds, ds)])
    else:
        # Serif 礻: borrow 衤's native slanted top dot.
        g_yi = font.glyph("衤")
        assert g_yi is not None
        dot_ct = max(g_yi.contours, key=lambda c: _bbox(c)[3])
        dx0, dy0, dx1, dy1 = _bbox(dot_ct)
        target_dw = 0.27 * body_w
        ds = target_dw / max(dx1 - dx0, 1.0)
        cx = body_x0 + 0.55 * body_w
        ty0 = body_y1 + 26.0
        dot_part = compose.Part([*body_cts, _transform(dot_ct, dx0, dy0, cx - target_dw / 2, ty0, ds, ds)])

    # 3. Small vertical stroke (`vertical`) touching ㇇'s top bar to form 亠
    if style == "sans" or (style == "serif" and radical == "礻"):
        vertical_part = g_rad
    elif style == "serif" and radical == "衤":
        # Serif 礻 natively has a clean vertical stroke touching ㇇; transfer it onto 衤.
        g_shi_rad = font.glyph("礻")
        assert g_shi_rad is not None
        v_ct = max(g_shi_rad.contours, key=lambda c: _bbox(c)[3])
        vx0, vy0, vx1, vy1 = _bbox(v_ct)
        cx = body_x0 + 0.49 * body_w
        bar_bot, bar_top = _bar_y_at_x(body_cts, cx, body_y0, body_y1)
        ty0 = 0.5 * (bar_bot + bar_top)
        vw = (vx1 - vx0) * 0.90
        vh = (vy1 - vy0) * 0.95
        new_vert = _transform(v_ct, vx0, vy0, cx - vw / 2, ty0, 0.90, vh / max(vy1 - vy0, 1.0))
        vertical_part = compose.Part([*body_cts, new_vert])
    elif style == "regular":
        # Extract the real Kaiti upper vertical stem from 土 above its horizontal bar so there
        # is no standalone-丨 bottom terminal; scale compactly to match 礻/衤's stem weight & height.
        g_tu = font.glyph("土")
        assert g_tu is not None
        stem_ct = _clip_above_y(g_tu.contours[0], 465.0)
        gx0, gy0, gx1, gy1 = _bbox(stem_ct)
        cx = body_x0 + (0.54 if radical == "礻" else 0.50) * body_w
        bar_bot, bar_top = _bar_y_at_x(body_cts, cx, body_y0, body_y1)
        ty0 = 0.5 * (bar_bot + bar_top)
        target_top = orig_top_y1 - 12.0
        sy = (target_top - ty0) / max(gy1 - gy0, 1.0)
        sx = 0.64
        vw = (gx1 - gx0) * sx
        new_vert = _transform(stem_ct, gx0, gy0, cx - vw / 2, ty0, sx, sy)
        vertical_part = compose.Part([*body_cts, new_vert])
    else:
        g_gun = font.glyph("丨")
        assert g_gun is not None
        raw_ct = g_gun.contours[0]
        _, ry0, _, ry1 = _bbox(raw_ct)
        # Clip off the bottom 20% terminal of 丨 so the stem enters ㇇'s bar cleanly.
        gun_ct = _clip_above_y(raw_ct, ry0 + 0.20 * (ry1 - ry0))
        gx0, gy0, gx1, gy1 = _bbox(gun_ct)
        cx = body_x0 + (0.55 if style == "woodblock" else 0.54 if radical == "礻" else 0.50) * body_w
        bar_bot, bar_top = _bar_y_at_x(body_cts, cx, body_y0, body_y1)
        ty0 = 0.5 * (bar_bot + bar_top)
        target_top = max(orig_top_y1 + 10.0, bar_top + 0.24 * (orig_top_y1 - body_y0))
        sy = (target_top - ty0) / max(gy1 - gy0, 1.0)
        sx = 0.90
        vw = (gx1 - gx0) * sx
        new_vert = _transform(gun_ct, gx0, gy0, cx - vw / 2, ty0, sx, sy)
        vertical_part = compose.Part([*body_cts, new_vert])

    return {
        "dot": _encode_part(dot_part),
        "bar": _encode_part(bar_part),
        "vertical": _encode_part(vertical_part),
    }


def main() -> None:
    shi_out = {style: build_radical_face("礻", style) for style in compose.STYLES}
    yi_out = {style: build_radical_face("衤", style) for style in compose.STYLES}
    SHI_JSON.write_text(json.dumps(shi_out, separators=(",", ":")))
    YI_JSON.write_text(json.dumps(yi_out, separators=(",", ":")))
    print(f"Wrote {SHI_JSON} ({SHI_JSON.stat().st_size} bytes)")
    print(f"Wrote {YI_JSON} ({YI_JSON.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
