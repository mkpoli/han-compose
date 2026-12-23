"""Build face-native outlines for `礻` top variants (`js/src/shi-top-faces.json`).

Generates three forms per face (`sans`, `serif`, `woodblock`, `fangsong`, `regular`, `pen-writing`):
- `dot` (`&VR-793B-01;`): slanted-dot `礻` (`⿱丶⿸㇇卜`: native `礻` in fangsong/regular/pen-writing;
  native `礻` lower body + native slanted dot in sans/serif/woodblock).
- `bar` (`&VR-793B-02;`): horizontal-bar `礻` (`⿱一⿸㇇卜`: native `礻` in woodblock;
  native `礻` lower body + face-native horizontal bar in the other five faces).
- `vertical` (`&VR-793B-03;`): small-vertical-stroke `礻` (`⿱丨⿸㇇卜`: native `礻` in sans/serif;
  native `礻` lower body + shortened native `丨` in woodblock/fangsong/regular/pen-writing).

    uv run python scripts/build_shi_top_faces.py
"""
from __future__ import annotations

import json
from pathlib import Path

from han_compose import compose

ROOT = Path(__file__).resolve().parents[1]
OUT_JSON = ROOT / "js/src/shi-top-faces.json"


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


def build_face(style: str) -> dict[str, list]:
    font = compose.Font.of(style)
    g_rad = font.glyph("礻")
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

    if style == "woodblock":
        # Woodblock's native 礻 already draws the horizontal top bar.
        bar_part = g_rad
        # Build dotted top from woodblock's native 丶 (since woodblock's 衤 also has a flat bar).
        g_dot = font.glyph("丶")
        assert g_dot is not None
        dot_ct = g_dot.contours[0]
        dx0, dy0, dx1, dy1 = _bbox(dot_ct)
        target_dw = 0.24 * body_w
        ds = target_dw / max(dx1 - dx0, 1.0)
        cx = body_x0 + 0.54 * body_w
        ty0 = body_y1 + 25.0
        new_dot = _transform(dot_ct, dx0, dy0, cx - target_dw / 2, ty0, ds, ds)
        dot_part = compose.Part([*body_cts, new_dot])
    else:
        if style == "sans":
            # Sans native 礻 has a vertical stroke; borrow 主's top diagonal dot for `dot`.
            g_zhu = font.glyph("主")
            assert g_zhu is not None
            dot_ct = max(g_zhu.contours, key=lambda c: _bbox(c)[3])
            dx0, dy0, dx1, dy1 = _bbox(dot_ct)
            target_dw = 0.36 * body_w
            ds = target_dw / max(dx1 - dx0, 1.0)
            cx = body_x0 + 0.53 * body_w
            ty0 = body_y1 + 14.0
            dot_part = compose.Part([*body_cts, _transform(dot_ct, dx0, dy0, cx - target_dw / 2, ty0, ds, ds)])
        elif style == "serif":
            # Serif native 礻 has a vertical stroke; borrow 衤's native slanted top dot for `dot`.
            g_yi = font.glyph("衤")
            assert g_yi is not None
            dot_ct = max(g_yi.contours, key=lambda c: _bbox(c)[3])
            dx0, dy0, dx1, dy1 = _bbox(dot_ct)
            target_dw = 0.27 * body_w
            ds = target_dw / max(dx1 - dx0, 1.0)
            cx = body_x0 + 0.55 * body_w
            ty0 = body_y1 + 26.0
            dot_part = compose.Part([*body_cts, _transform(dot_ct, dx0, dy0, cx - target_dw / 2, ty0, ds, ds)])
        else:
            dot_part = g_rad

        if style == "regular":
            # Regular's 示 top bar is thin and nearly flat, whereas 礻's ㇇ bar is thicker and
            # climbs steeply (~21°). Borrow 二's upper bar for matching Kaiti weight and shear it
            # parallel to 礻's ㇇ bar.
            g_er = font.glyph("二")
            assert g_er is not None
            bar_idx = max(range(len(g_er.contours)), key=lambda k: _bbox(g_er.contours[k])[1])
            bar_ct = g_er.contours[bar_idx]
            bx0, by0, bx1, by1 = _bbox(bar_ct)
            target_w = 0.72 * body_w
            sx = target_w / max(bx1 - bx0, 1.0)
            sy = 0.90
            bar_h = (by1 - by0) * sy
            target_y0 = orig_top_y1 - bar_h - 14.0
            tx0 = body_x0 + 0.56 * body_w - target_w / 2
            new_bar = _transform(bar_ct, bx0, by0, tx0, target_y0, sx, sy, shear_y=0.22)
        else:
            bar_idx = max(range(len(g_shi.contours)), key=lambda k: _bbox(g_shi.contours[k])[1])
            bar_ct = g_shi.contours[bar_idx]
            bx0, by0, bx1, by1 = _bbox(bar_ct)
            target_w = 0.68 * body_w
            sx = target_w / max(bx1 - bx0, 1.0)
            if style == "pen-writing":
                # Pen-writing's 示 top bar is noticeably heavier than 礻's ㇇ bar; thin it to match.
                sy = 0.62
            else:
                sy = min(1.0, max(0.78, sx * 1.15))
            bar_h = (by1 - by0) * sy
            if style in ("sans", "serif"):
                target_y0 = orig_top_y1 - bar_h - 28.0
            else:
                gap = max(48.0, 0.065 * (orig_top_y1 - body_y0))
                target_y0 = max(body_y1 + gap, orig_top_y1 - bar_h - 20.0)
            # Align slightly right of body center (over ㇇'s top bar and stem, matching woodblock).
            tx0 = body_x0 + 0.54 * body_w - target_w / 2
            new_bar = _transform(bar_ct, bx0, by0, tx0, target_y0, sx, sy)
        bar_part = compose.Part([*body_cts, new_bar])

    if style in ("sans", "serif"):
        # Sans and serif native 礻 already draw a small vertical top stroke touching ㇇.
        vertical_part = g_rad
    else:
        g_gun = font.glyph("丨")
        assert g_gun is not None
        gun_ct = g_gun.contours[0]
        gx0, gy0, gx1, gy1 = _bbox(gun_ct)
        cx = body_x0 + (0.55 if style == "woodblock" else 0.54) * body_w
        bar_bot, bar_top = _bar_y_at_x(body_cts, cx, body_y0, body_y1)
        # Plug bottom of 丨 cleanly into the middle of ㇇'s top bar to form 亠.
        ty0 = 0.5 * (bar_bot + bar_top)
        target_top = max(orig_top_y1 + 10.0, bar_top + 0.24 * (orig_top_y1 - body_y0))
        target_vh = target_top - ty0
        sy = target_vh / max(gy1 - gy0, 1.0)
        sx = 0.82 if style == "regular" else 0.90
        vw = (gx1 - gx0) * sx
        new_vert = _transform(gun_ct, gx0, gy0, cx - vw / 2, ty0, sx, sy)
        vertical_part = compose.Part([*body_cts, new_vert])

    return {
        "dot": _encode_part(dot_part),
        "bar": _encode_part(bar_part),
        "vertical": _encode_part(vertical_part),
    }


def main() -> None:
    out = {style: build_face(style) for style in compose.STYLES}
    OUT_JSON.write_text(json.dumps(out, separators=(",", ":")))
    print(f"Wrote {OUT_JSON} ({OUT_JSON.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
