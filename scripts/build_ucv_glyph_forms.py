"""Measure which of two UCV forms each face's own glyph draws, and where its box's inside lies.

IRG's UCV entries 184 (黑/黒), 185 (熏/𤋱), 186 (柬/東), 187 (曾/曽) and 188 (會/㑹) unify two
forms that differ only inside one box: the left form sets two dots in it, the right closes each
cell with a horizontal line. A font draws either form for a character, so 嚜 in a Japanese face
may hold 黑 while the description asks for 黒. For every character whose description holds a member
(at any depth), this reads the glyph each face draws, finds where its box sits by the strokes the
two forms share, and scores the dots against the line:

    uv run --with opencv-python-headless python scripts/build_ucv_glyph_forms.py js/src/ucv-glyph-forms.json

The composer then swaps the inside of a glyph's box for the other form's (`ucv-glyph-forms.js`).
Each entry is [side, x0, y0, x1, y1]: `L` or `R`, and the box's inside in the composer's em.
Characters whose glyph the measure cannot tell are left out.
"""
from __future__ import annotations

import argparse
import json
import re
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import cv2
import numpy as np
from fontTools.pens.basePen import BasePen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

from han_compose.compose import EM, STYLES
from han_compose.vocab import cache_root, read_rows

N = 256
TOP = 880  # the composer's em runs from -120 to 880
SURE = 0.25
#: The reading a glyph needs to lend its inside to another.
LEND = 0.6
#: Each entry's two forms, left (dots) and right (lines), and the band of them that differs.
PAIRS = {
    "184": ("黑", "黒", 0.0, 0.6),
    "185": ("熏", "𤋱", 0.0, 0.72),
    "186": ("柬", "東", 0.0, 1.0),
    "187": ("曾", "曽", 0.0, 0.62),
    "188": ("會", "㑹", 0.2, 0.75),
}
TOKEN = re.compile(r"&[^;]+;|\{[0-9]+\}|.")


class Flatten(BasePen):
    """Contours as polylines, curves cut into short lines."""

    def __init__(self, glyphs):
        super().__init__(glyphs)
        self.contours, self.cur = [], []

    def _moveTo(self, p):
        self.cur = [p]

    def _lineTo(self, p):
        self.cur.append(p)

    def _curveToOne(self, p1, p2, p3):
        p0 = self.cur[-1]
        for t in np.linspace(0, 1, 9)[1:]:
            u = 1 - t
            self.cur.append(tuple(u ** 3 * a + 3 * u * u * t * b + 3 * u * t * t * c + t ** 3 * d
                                  for a, b, c, d in zip(p0, p1, p2, p3)))

    def _qCurveToOne(self, p1, p2):
        p0 = self.cur[-1]
        for t in np.linspace(0, 1, 7)[1:]:
            u = 1 - t
            self.cur.append(tuple(u * u * a + 2 * u * t * b + t * t * c for a, b, c in zip(p0, p1, p2)))

    def _closePath(self):
        if len(self.cur) > 2:
            self.contours.append(self.cur)
        self.cur = []

    _endPath = _closePath


class Face:
    """A style's fonts, main first, read at weight 400 in the composer's em."""

    def __init__(self, style):
        spec = STYLES[style]
        self.shift = spec.y_shift
        self.fonts = []
        for source in (spec.font, *spec.fallbacks):
            path = cache_root() / "fonts" / source.file
            if not path.exists():
                if source is spec.font:
                    raise SystemExit(f"{style}: main font {source.file} is not in {path.parent}")
                continue
            font = TTFont(path, lazy=True)
            glyphs = font.getGlyphSet(location={"wght": 400}) if "fvar" in font else font.getGlyphSet()
            self.fonts.append((font.getBestCmap(), glyphs, EM / font["head"].unitsPerEm))

    def raster(self, char, main_only=False):
        for cmap, glyphs, scale in self.fonts[:1] if main_only else self.fonts:
            name = cmap.get(ord(char))
            if name is None:
                continue
            pen = Flatten(glyphs)
            k = scale * N / EM
            glyphs[name].draw(TransformPen(pen, (k, 0, 0, -k, 0, (TOP - self.shift) * N / EM)))
            acc = np.zeros((N, N), np.int16)
            for contour in pen.contours:
                pts = np.array(contour, np.float64)
                area = 0.5 * np.sum(pts[:, 0] * np.roll(pts[:, 1], -1) - np.roll(pts[:, 0], -1) * pts[:, 1])
                mask = np.zeros((N, N), np.uint8)
                cv2.fillPoly(mask, [np.round(pts * 4).astype(np.int32)], 1, lineType=cv2.LINE_8, shift=2)
                acc += mask.astype(np.int16) * (1 if area < 0 else -1)
            return acc != 0
        return None


def blur(a, s=1.6):
    return cv2.GaussianBlur(a.astype(np.float32), (0, 0), s)


def crop_box(img, top, bottom):
    ys, xs = np.nonzero(img)
    y0, y1 = ys.min(), ys.max() + 1
    h = y1 - y0
    return slice(y0 + int(top * h), y0 + int(bottom * h)), slice(xs.min(), xs.max() + 1)


def holes(img):
    """The background enclosed by ink: (mask, box, centroid) of each piece not touching the edge."""
    n, labels, stats, cents = cv2.connectedComponentsWithStats((~img).astype(np.uint8), connectivity=4)
    out = []
    for i in range(1, n):
        x, y, w, h, area = stats[i]
        if x == 0 or y == 0 or x + w >= img.shape[1] or y + h >= img.shape[0] or area < 6:
            continue
        out.append((labels == i, (x, y, x + w, y + h), cents[i]))
    return out


def hz(mask, n):
    return cv2.morphologyEx(mask.astype(np.uint8), cv2.MORPH_OPEN, np.ones((1, max(4, n)), np.uint8)) > 0


class Pair:
    """An entry's two forms as one face draws them, cut from one box of the em."""

    def __init__(self, a, b, top, bottom):
        box = crop_box(a | b, top, bottom)
        self.a, self.b = a[box].astype(np.float32), b[box].astype(np.float32)
        ab, bb = self.a > 0.5, self.b > 0.5
        k = np.ones((7, 7), np.uint8)
        short = max(4, int(0.12 * ab.shape[1]))
        line = hz(bb, short) & ~(cv2.dilate(hz(ab, short).astype(np.uint8), k) > 0)
        # The box's inside: the right form's cells that its own line closes.
        cells = [m for m, _, _ in holes(bb) if (cv2.dilate(m.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0)[line].any()]
        if not cells:
            raise ValueError("no cells beside the line")
        ys, xs = np.nonzero(np.logical_or.reduce(cells))
        self.inside = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)


def measure(host, pair):
    """(score, found, inside) of `pair` in `host`: + the left form, − the right; `inside` in pixels."""
    a, b = pair.a, pair.b
    shared = np.minimum(a, cv2.dilate(b, np.ones((5, 5), np.uint8)))
    hb = blur(host)
    th, tw = shared.shape
    best, at = -2.0, None
    for width in np.linspace(0.35, 1.0, 22) * N:
        for aspect in (0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.12, 1.25, 1.4, 1.6):
            w, h = int(width), int(width * th / tw * aspect)
            if h < 0.2 * N or w < 12 or w > N or h > N:
                continue
            t = blur(cv2.resize(shared, (w, h), interpolation=cv2.INTER_AREA) > 0.5)
            if t.std() == 0:
                continue
            fit = cv2.matchTemplate(hb, t, cv2.TM_CCOEFF_NORMED)
            # A window with little ink correlates by chance (a stroke's tip in a corner scored 0.95 in
            # TW-Kai's 會); one holding a quarter of the template's ink or less is no match.
            ink = cv2.matchTemplate(host.astype(np.float32), np.ones((h, w), np.float32), cv2.TM_CCORR)
            fit[~np.isfinite(fit) | (fit > 1.0) | (ink < 0.25 * float((t > 0.5).sum()))] = -1.0
            _, v, _, (x, y) = cv2.minMaxLoc(fit)
            if v > best:
                best, at = v, (x, y, w, h)
    x, y, w, h = at
    pad = 14
    x0, y0, x1, y1 = max(0, x - pad), max(0, y - pad), min(N, x + w + pad), min(N, y + h + pad)
    region = host[y0:y1, x0:x1].astype(np.float32)

    def placed(img):
        out = np.zeros(region.shape, np.float32)
        out[y - y0:y - y0 + h, x - x0:x - x0 + w] = cv2.resize(img, (w, h), interpolation=cv2.INTER_AREA)
        return out

    ca, cb = placed(a), placed(b)
    warp = np.eye(2, 3, dtype=np.float32)
    try:
        _, fit = cv2.findTransformECC(blur(np.minimum(ca, cv2.dilate(cb, np.ones((5, 5), np.uint8))) > 0.5, 2.5),
                                      blur(region, 2.5), warp.copy(), cv2.MOTION_AFFINE,
                                      (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 80, 1e-5), None, 5)
        if np.all(np.abs(fit[:, :2] - np.eye(2)) < 0.35) and np.all(np.abs(fit[:, 2]) < 0.15 * np.array(region.shape[::-1])):
            warp = fit
    except cv2.error:
        pass
    size = (region.shape[1], region.shape[0])
    ar, br = cv2.warpAffine(ca, warp, size) > 0.5, cv2.warpAffine(cb, warp, size) > 0.5
    raw = (region > 0).astype(np.uint8)
    k = np.ones((7, 7), np.uint8)
    short = max(4, int(0.12 * ar.shape[1]))
    line = hz(br, short) & ~(cv2.dilate(hz(ar, short).astype(np.uint8), k) > 0)
    runs = [len(m) for row in line for m in "".join("1" if v else "0" for v in row).split("0") if m]
    flat = hz(raw, int(0.7 * max(runs, default=0)))
    ink = cv2.dilate(raw, np.ones((5, 5), np.uint8)) > 0
    lines = cv2.dilate(flat.astype(np.uint8), np.ones((7, 1), np.uint8)) > 0
    rest = cv2.dilate(((raw > 0) & ~flat).astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    only_a = ar & ~(cv2.dilate(br.astype(np.uint8), k) > 0)
    both = ar & br
    if only_a.sum() < 8 or line.sum() < 8 or both.sum() < 8:
        return None
    score = float(rest[only_a].mean() - lines[line].mean())
    # Where the template's inside lands, then the host's own cells there.
    ix0, iy0, ix1, iy1 = pair.inside
    sx, sy = w / a.shape[1], h / a.shape[0]
    corners = np.array([[x - x0 + ix0 * sx, y - y0 + iy0 * sy], [x - x0 + ix1 * sx, y - y0 + iy0 * sy],
                        [x - x0 + ix0 * sx, y - y0 + iy1 * sy], [x - x0 + ix1 * sx, y - y0 + iy1 * sy]])
    mapped = corners @ warp[:, :2].T + warp[:, 2]
    wx0, wy0 = mapped.min(axis=0) + (x0, y0)
    wx1, wy1 = mapped.max(axis=0) + (x0, y0)
    return score, float(ink[both].mean()), box_cells(host, (wx0, wy0, wx1, wy1))


def box_cells(host, window):
    """The box's inside: the host's cells under `window`, and the cells beside them that share an
    edge with them one stroke apart, as a box's cells do. The window lands off by a cell where a face
    draws the part narrower than the template; a cell above or below joins only within the window's
    height, so the box never runs on into the next part (曾's 日)."""
    wx0, wy0, wx1, wy1 = window
    mx, my = 0.1 * (wx1 - wx0), 0.1 * (wy1 - wy0)
    found = holes(host)
    cells = [tuple(int(v) for v in box) for _, box, _ in found]
    inside = np.zeros(host.shape, bool)
    inside[max(0, int(wy0 - my)):int(wy1 + my) + 1, max(0, int(wx0 - mx)):int(wx1 + mx) + 1] = True
    share = [inside[mask].mean() for mask, _, _ in found]
    # A seed lies mostly in the window and centres in it: woodblock 曾's 丷 closes a hole above the
    # box that reaches half into the window.
    centred = [wx0 <= (c[0] + c[2]) / 2 <= wx1 and wy0 <= (c[1] + c[3]) / 2 <= wy1 for c in cells]
    group = ([box for box, part, mid in zip(cells, share, centred) if part >= 0.5 and mid]
             or [box for box, part in zip(cells, share) if part >= 0.25])
    if not group:
        return window

    # A cell is about the size of the cells found: a gap closed round another part is no cell.
    widest = 1.5 * max(c[2] - c[0] for c in group)
    tallest = 1.5 * max(c[3] - c[1] for c in group)

    def span():
        top, bottom = min(wy0, *(c[1] for c in group)), max(wy1, *(c[3] for c in group))
        return top, bottom, 0.25 * (bottom - top)

    def beside(a, b):
        near = 0.8 * min(a[2] - a[0], a[3] - a[1], b[2] - b[0], b[3] - b[1])
        level = abs(a[1] - b[1]) <= 4 or abs(a[3] - b[3]) <= 4
        upright = abs(a[0] - b[0]) <= 4 or abs(a[2] - b[2]) <= 4
        across = max(a[0], b[0]) - min(a[2], b[2])
        down = max(a[1], b[1]) - min(a[3], b[3])
        top, bottom, reach = span()
        within = a[1] >= top - reach and a[3] <= bottom + reach
        return (level and across <= near and down < 0 and within) or (upright and across < 0 and (down < 0 or (down <= near and within)))

    grown = True
    while grown:
        grown = False
        for c in cells:
            if c not in group and c[2] - c[0] <= widest and c[3] - c[1] <= tallest and any(beside(c, g) for g in group):
                group.append(c)
                grown = True
    return (min(c[0] for c in group), min(c[1] for c in group), max(c[2] for c in group), max(c[3] for c in group))


def em(inside):
    x0, y0, x1, y1 = inside
    return [round(x0 * EM / N), round(TOP - y1 * EM / N), round(x1 * EM / N), round(TOP - y0 * EM / N)]


def families():
    """The characters whose description holds each entry's forms, at any depth."""
    ids = {}
    for row in read_rows("han-ids.tsv"):
        if len(row) < 3:
            continue
        ids[row[1]] = [re.sub(r"(?<!#)\([^)]*\)$", "", d) for d in row[2].split(" ") if d]
    parts = {char: {t for d in ds for t in TOKEN.findall(d) if len(t) == 1 and t != char} for char, ds in ids.items()}

    def holding(members):
        """Every character whose description holds one of `members`, at any depth."""
        found = set(members)
        while True:
            more = {char for char, held in parts.items() if char not in found and held & found}
            if not more:
                return found
            found |= more

    found = {entry: holding(set(a + b)) & set(ids) for entry, (a, b, _, _) in PAIRS.items()}
    # 黑 also stands written apart: its top as ㇯黑灬 or BabelStone's {68}, or 黒's 里 above 灬.
    # 里 over 火 stands for 黒's top as well (𭴬 ⿱里火), its fire not split from it as 灬.
    apart = ("㇯黑灬", "{68}", "⿱里火", "⿱里灬")
    found["184"] = holding(found["184"] | {c for c, ds in ids.items() for d in ds
                                          if any(t in d for t in apart) or ("里" in d and "灬" in d)}) & set(ids)
    return {entry: sorted(chars) for entry, chars in found.items()}, spelled(ids)


#: Descriptions the UCV list itself gives a form, which BabelStone spells otherwise (㑹 ⿳{88}由日).
UCV_SPELLED = {"⿳亼田日": "㑹"}


def spelled(ids):
    """Descriptions naming 黑's top as ids-input writes it (㇯黑灬, for BabelStone's {68}), by the
    character they describe: the identity table, which drops {68}, never reaches 㸃 from them."""
    return {d.replace("{68}", "㇯黑灬"): char for char, ds in ids.items() for d in ds if "{68}" in d} | UCV_SPELLED


def face_forms(job):
    style, members = job
    face = Face(style)
    pairs, donors = {}, {}
    for entry, (a, b, top, bottom) in PAIRS.items():
        ra, rb = face.raster(a, main_only=True), face.raster(b, main_only=True)
        if rb is None and entry == "185":  # 熏 is 千 over 黑, 𤋱 千 over a 黒-like part
            ra, rb, top, bottom = face.raster("黑", True), face.raster("黒", True), *PAIRS["184"][2:]
            donors[entry] = ["黑", "黒"]
        if ra is None or rb is None or (ra & rb).sum() / max((ra | rb).sum(), 1) > 0.985:
            continue
        try:
            pairs[entry] = Pair(ra, rb, top, bottom)
        except ValueError:
            continue
        donors.setdefault(entry, [a, b])
    forms, lenders = {}, {}
    wanted = {entry: set(chars) | set(donors.get(entry, ())) for entry, chars in members.items() if entry in pairs}
    for entry, chars in wanted.items():
        for char in sorted(chars):
            img = face.raster(char)
            if img is None or not img.any():
                continue
            got = measure(img, pairs[entry])
            if got is None:
                continue
            score, found, inside = got
            # The entry's own two glyphs draw their forms by definition; TW-Kai's slanting lines in 黒
            # read as neither.
            own = donors[entry].index(char) if char in donors[entry] else None
            if found < 0.8 or (own is None and abs(score) < SURE):
                continue
            side = ("L", "R")[own] if own is not None else "L" if score > 0 else "R"
            forms.setdefault(char, {})[entry] = [side, *em(inside)]
            # A glyph lends its box's inside to another only when the face's own font draws it and
            # it reads clearly: a fallback font's 𡾽 can draw the other form.
            if own is not None or (abs(score) >= LEND and face.raster(char, main_only=True) is not None):
                lenders.setdefault(entry, []).append(char)
    return style, {"donors": donors, "forms": dict(sorted(forms.items())), "lenders": lenders}


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("output", type=Path)
    parser.add_argument("--styles", nargs="*", default=list(STYLES))
    parser.add_argument("--workers", type=int, default=3)
    parser.add_argument("--only", default="", help="measure only these characters")
    args = parser.parse_args()
    members, written = families()
    if args.only:
        members = {entry: [c for c in chars if c in args.only] for entry, chars in members.items()}
    with ProcessPoolExecutor(args.workers) as pool:
        faces = dict(pool.map(face_forms, [(style, members) for style in args.styles]))
    result = {"pairs": {entry: [a, b] for entry, (a, b, _, _) in PAIRS.items()}, "spelled": written,
              "faces": {style: faces[style] for style in args.styles}}
    if args.only and args.output.exists():
        # Measuring some characters again keeps every other measurement as it was.
        before = json.loads(args.output.read_text())
        for style, face in result["faces"].items():
            kept = before["faces"].get(style, {"donors": face["donors"], "forms": {}})
            kept["forms"] = {c: f for c, f in kept["forms"].items() if c not in args.only} | face["forms"]
            for entry, chars in face["lenders"].items():
                old = [c for c in kept.get("lenders", {}).get(entry, []) if c not in args.only]
                kept.setdefault("lenders", {})[entry] = sorted(set(old) | set(chars))
            result["faces"][style] = kept
        result["faces"] = before["faces"] | result["faces"]
    args.output.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n")
    for style, face in result["faces"].items():
        print(style, len(face["forms"]), "glyphs")


if __name__ == "__main__":
    main()
