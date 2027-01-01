"""Stratified GlyphWiki/KAGE vs `han-compose` (`kage-serif`) composition gap-analysis benchmark.

Composes a stratified set of CJK characters across all 12 IDC operators using the internal
`kage-serif` face (backed directly by GlyphWiki KAGE Mincho outlines, with the target character
excluded so `han-compose` must compose from parts), compares each result pixel-by-pixel and
structurally against GlyphWiki's actual KAGE Mincho rendering, and outputs:
  - JSON report (`benchmark-results.json`)
  - 2x Light & Dark contact sheets (Worst-Gap Leaderboard + 12-IDC Overview)
  - Interactive Light & Dark review gallery (`index.html`)
"""

from __future__ import annotations

import argparse
import gzip
import json
import sys
import time
from collections import defaultdict
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import binary_erosion, distance_transform_edt

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))

from han_compose.compose import ASCENT, EM, Composer, _rings, fill, parse
from han_compose.kage_serif import DEFAULT_KAGE_DUMP, KageSerifFont, kage_name_to_char

IDCS = ("⿰", "⿱", "⿲", "⿳", "⿴", "⿵", "⿶", "⿷", "⿸", "⿹", "⿺", "⿻")
DEFAULT_IDS_CORPUS = ROOT.parent / "ids-input" / "data" / "ids-corpus.json.gz"
if not DEFAULT_IDS_CORPUS.exists():
    DEFAULT_IDS_CORPUS = Path.home() / "projects" / "Philology" / "ids-input" / "data" / "ids-corpus.json.gz"

# Curated tricky & canonical anchors per IDC (supplemented from ids-corpus.json.gz up to per_idc)
ANCHORS: dict[str, list[str]] = {
    "⿰": ["林", "明", "清", "語", "銀", "橋", "提", "漢", "新", "精"],
    "⿱": ["思", "花", "雷", "案", "管", "意", "哲", "景", "音", "盟"],
    "⿲": ["樹", "辨", "街", "微", "衛", "斑", "班", "謝", "粥", "徽"],
    "⿳": ["高", "京", "黨", "器", "曼", "贏", "哀", "裏", "褒", "翼"],
    "⿴": ["國", "圍", "園", "圖", "圓", "固", "因", "回", "團", "困"],
    "⿵": ["問", "同", "周", "風", "聞", "間", "開", "關", "鳳", "網"],
    "⿶": ["凶", "函", "畫", "幽", "山", "出", "擊", "屯", "齒", "斷"],
    "⿷": ["匠", "區", "醫", "匹", "巨", "臣", "匿", "匪", "匣", "匯"],
    "⿸": ["病", "歷", "廣", "原", "厚", "屋", "居", "府", "慶", "應"],
    "⿹": ["句", "氣", "式", "武", "戒", "或", "司", "包", "旬", "匍"],
    "⿺": ["道", "遠", "建", "延", "起", "超", "越", "通", "進", "運"],
    "⿻": ["東", "重", "坐", "爽", "事", "史", "中", "串", "申", "甲"],
}

BOX_EM = (0.0, ASCENT - EM, EM, ASCENT)


def load_ids_corpus(corpus_path: Path) -> dict[str, str]:
    """Load clean `char -> IDS` map from `ids-input/data/ids-corpus.json.gz`."""
    d = json.load(gzip.open(corpus_path, "rt", encoding="utf-8"))["descriptions"]
    cols = {c: i for i, c in enumerate(d["columns"])}
    seqs: dict[str, str] = {}
    for row in d["rows"]:
        subj, txt = row[cols["subject"]], row[cols["text"]]
        if not subj.startswith("ucs:") or row[cols["status"]] != "ready":
            continue
        if any(c in txt for c in "{}()[]&.,?"):
            continue
        ch = chr(int(subj[4:], 16))
        if txt != ch and ch not in seqs and txt and txt[0] in IDCS:
            seqs[ch] = txt
    return seqs


def raster_part(part, size: int = 256) -> np.ndarray:
    rings = _rings(part.contours, [c.light for c in part.contours], steps=4)
    return (fill(rings, size, BOX_EM) > 0)


def raster_placed(placed, size: int = 256) -> np.ndarray:
    rings = [r for p in placed for r in _rings(p.part.contours, p.contours(), steps=4)]
    return (fill(rings, size, BOX_EM) > 0)


def compute_metrics(gt: np.ndarray, comp: np.ndarray, op: str) -> dict:
    """Compute IoU, Dice, symmetric Chamfer (UPM), BBox delta (UPM), Aspect delta, Ink delta (%)."""
    size = gt.shape[0]
    px_to_upm = EM / size
    inter = int((gt & comp).sum())
    union = int((gt | comp).sum())
    gt_ink = int(gt.sum())
    comp_ink = int(comp.sum())
    iou = inter / max(union, 1)
    dice = (2.0 * inter) / max(gt_ink + comp_ink, 1)
    ink_delta_pct = 100.0 * (comp_ink - gt_ink) / max(gt_ink, 1)

    # Symmetric Chamfer distance between boundaries
    gt_edge = gt & ~binary_erosion(gt)
    comp_edge = comp & ~binary_erosion(comp)
    if gt_edge.any() and comp_edge.any():
        d_gt_to_comp = float(distance_transform_edt(~comp_edge)[gt_edge].mean()) * px_to_upm
        d_comp_to_gt = float(distance_transform_edt(~gt_edge)[comp_edge].mean()) * px_to_upm
        chamfer = 0.5 * (d_gt_to_comp + d_comp_to_gt)
    else:
        chamfer = 500.0

    def mask_bbox(m: np.ndarray):
        ys, xs = np.nonzero(m)
        if len(xs) == 0:
            return (0.0, 0.0, 0.0, 0.0)
        return (xs.min() * px_to_upm, ys.min() * px_to_upm, (xs.max() + 1) * px_to_upm, (ys.max() + 1) * px_to_upm)

    bg = mask_bbox(gt)
    bc = mask_bbox(comp)
    bbox_delta = float(np.mean(np.abs(np.array(bc) - np.array(bg))))
    asp_g = (bg[2] - bg[0]) / max(bg[3] - bg[1], 1.0)
    asp_c = (bc[2] - bc[0]) / max(bc[3] - bc[1], 1.0)
    aspect_delta = abs(asp_c - asp_g)

    # Classify primary failure mode
    if iou >= 0.55 and chamfer <= 28.0:
        mode = "good_match"
    elif op == "⿻":
        mode = "overlay_alignment"
    elif op in ("⿴", "⿵", "⿶", "⿷", "⿸", "⿹", "⿺") and chamfer > 32.0:
        mode = "enclosure_fit_gap"
    elif op in ("⿲", "⿳") and chamfer > 30.0:
        mode = "triple_slot_proportion"
    elif abs(ink_delta_pct) > 28.0:
        mode = "stroke_weight_mismatch"
    elif bbox_delta > 45.0:
        mode = "bbox_scale_shift"
    else:
        mode = "part_proportion_shift"

    return dict(
        iou=round(iou, 4),
        dice=round(dice, 4),
        chamfer_upm=round(chamfer, 1),
        bbox_delta_upm=round(bbox_delta, 1),
        aspect_delta=round(aspect_delta, 3),
        ink_delta_pct=round(ink_delta_pct, 1),
        failure_mode=mode,
    )


def render_triple_tile(gt: np.ndarray, comp: np.ndarray, dark: bool) -> Image.Image:
    """Render side-by-side 3-panel tile: [GlyphWiki GT | han-compose kage-serif | Red/Blue diff]."""
    sz = 128
    g_im = Image.fromarray((gt.astype(np.uint8) * 255)).resize((sz, sz), Image.Resampling.BILINEAR)
    c_im = Image.fromarray((comp.astype(np.uint8) * 255)).resize((sz, sz), Image.Resampling.BILINEAR)
    g_b = np.array(g_im) > 100
    c_b = np.array(c_im) > 100

    bg = np.array([22, 21, 19], np.uint8) if dark else np.array([252, 250, 245], np.uint8)
    fg = np.array([236, 232, 224], np.uint8) if dark else np.array([24, 22, 20], np.uint8)
    red = np.array([235, 82, 72], np.uint8) if dark else np.array([210, 42, 32], np.uint8)
    blue = np.array([82, 152, 245], np.uint8) if dark else np.array([28, 92, 210], np.uint8)

    def mono(mask):
        arr = np.broadcast_to(bg, (sz, sz, 3)).copy()
        arr[mask] = fg
        return arr

    diff = np.broadcast_to(bg, (sz, sz, 3)).copy()
    diff[g_b & c_b] = fg
    diff[g_b & ~c_b] = red
    diff[~g_b & c_b] = blue

    sep = np.full((sz, 2, 3), 58 if dark else 220, np.uint8)
    strip = np.concatenate([mono(g_b), sep, mono(c_b), sep, diff], axis=1)
    return Image.fromarray(strip)


def build_contact_sheet(items: list[dict], masks: dict[str, tuple[np.ndarray, np.ndarray]], out_png: Path, title: str, dark: bool, cols: int = 3):
    tile_w, tile_h = 128 * 3 + 4, 128
    cw, ch = tile_w + 18, tile_h + 46
    rows = max(1, -(-len(items) // cols))
    bg = (18, 17, 15) if dark else (248, 245, 238)
    card_bg = (28, 26, 23) if dark else (255, 255, 255)
    fg = (238, 234, 226) if dark else (28, 25, 22)
    muted = (165, 158, 146) if dark else (110, 102, 92)
    border = (56, 52, 46) if dark else (216, 209, 196)

    im = Image.new("RGB", (cols * cw + 24, rows * ch + 64), bg)
    d = ImageDraw.Draw(im)
    d.text((16, 16), f"{title}  (Left: GlyphWiki KAGE | Mid: han-compose kage-serif | Right: Red=GW, Blue=HC)", fill=fg, font_size=17)

    for i, rec in enumerate(items):
        x = 12 + (i % cols) * cw
        y = 52 + (i // cols) * ch
        d.rectangle([x, y, x + cw - 8, y + ch - 8], fill=card_bg, outline=border)
        gt, comp = masks[rec["char"]]
        tile = render_triple_tile(gt, comp, dark=dark)
        im.paste(tile, (x + 5, y + 5))
        cap1 = f"#{i+1} U+{ord(rec['char']):04X} [{rec['op']}]  IoU={rec['iou']:.2f}  Chamfer={rec['chamfer_upm']:.0f}  InkΔ={rec['ink_delta_pct']:+.0f}%"
        cap2 = f"mode: {rec['failure_mode']}  bboxΔ={rec['bbox_delta_upm']:.0f}  aspΔ={rec['aspect_delta']:.2f}"
        d.text((x + 8, y + tile_h + 9), cap1, fill=fg, font_size=12)
        d.text((x + 8, y + tile_h + 25), cap2, fill=muted, font_size=11)
    im.save(out_png)
    print(f"Saved {out_png} ({len(items)} items)")


def write_gallery_html(out_dir: Path, report: dict):
    idc_rows = ""
    for op in IDCS:
        st = report["by_idc"].get(op)
        if not st:
            continue
        idc_rows += (
            f"<tr><td><strong>{op}</strong></td>"
            f"<td class='num'>{st['count']}</td>"
            f"<td class='num'>{st['mean_iou']:.3f}</td>"
            f"<td class='num'>{st['mean_dice']:.3f}</td>"
            f"<td class='num'>{st['mean_chamfer_upm']:.1f}</td>"
            f"<td class='num'>{st['mean_bbox_delta_upm']:.1f}</td>"
            f"<td class='num'>{st['mean_ink_delta_pct']:+.1f}%</td>"
            f"<td>{st['top_mode']}</td></tr>\n"
        )

    gap_items = ""
    for i, g in enumerate(report["ranked_gaps"], 1):
        gap_items += (
            f"<li><strong>#{i} {g['mode']}</strong> ({g['count']} chars, mean IoU <code>{g['mean_iou']:.3f}</code>, "
            f"mean Chamfer <code>{g['mean_chamfer_upm']:.1f} UPM</code>) — worst examples: "
            f"<code>{' '.join(g['examples'])}</code>. {g['diagnosis']}</li>\n"
        )

    ov = report["overall"]
    html = f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>han-compose kage-serif vs GlyphWiki KAGE Benchmark</title>
  <style>
    :root {{
      color-scheme: light dark;
      --bg: #faf8f2; --surface: #ffffff; --surface-2: #f3efe4; --border: #dfd8c8;
      --text: #1c1915; --muted: #665f54; --accent: #8b261d; --ok: #1d6b3b;
    }}
    @media (prefers-color-scheme: dark) {{
      :root {{
        --bg: #141311; --surface: #1d1b18; --surface-2: #25221d; --border: #38332b;
        --text: #ece7dc; --muted: #a89f91; --accent: #e06a5c; --ok: #58c27d;
      }}
    }}
    * {{ box-sizing: border-box; }}
    body {{ margin: 0; font-family: system-ui, -apple-system, "Noto Sans CJK TC", sans-serif; background: var(--bg); color: var(--text); line-height: 1.55; }}
    header {{ padding: 26px 24px 18px; border-bottom: 1px solid var(--border); background: var(--surface); }}
    .wrap {{ max-width: 1360px; margin: 0 auto; }}
    h1 {{ margin: 0 0 6px; font-size: 1.65rem; }}
    .sub {{ margin: 0; color: var(--muted); font-size: 0.94rem; }}
    .pills {{ display: flex; flex-wrap: wrap; gap: 10px; margin-top: 12px; }}
    .pill {{ padding: 4px 12px; border-radius: 999px; font-size: 0.84rem; font-weight: 600; background: var(--surface-2); border: 1px solid var(--border); }}
    main {{ padding: 24px; }}
    section {{ margin-bottom: 32px; background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 20px; }}
    h2 {{ margin: 0 0 10px; font-size: 1.2rem; }}
    table {{ width: 100%; border-collapse: collapse; font-size: 0.88rem; margin: 10px 0; }}
    th, td {{ padding: 7px 10px; border-bottom: 1px solid var(--border); text-align: left; }}
    th {{ background: var(--surface-2); }}
    td.num, th.num {{ text-align: right; font-variant-numeric: tabular-nums; }}
    ol {{ padding-left: 20px; }}
    li {{ margin-bottom: 8px; }}
    .grid {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(460px, 1fr)); gap: 16px; }}
    figure {{ margin: 0; background: var(--surface-2); border: 1px solid var(--border); border-radius: 10px; overflow: hidden; }}
    figure img {{ display: block; width: 100%; height: auto; cursor: zoom-in; }}
    figcaption {{ padding: 9px 12px; font-size: 0.85rem; display: flex; justify-content: space-between; border-top: 1px solid var(--border); }}
    figcaption a {{ color: var(--accent); text-decoration: none; font-weight: 600; }}
    #lb {{ position: fixed; inset: 0; display: none; align-items: center; justify-content: center; background: rgba(10,10,10,0.88); z-index: 9999; padding: 20px; cursor: zoom-out; }}
    #lb.open {{ display: flex; }}
    #lb img {{ max-width: 96vw; max-height: 92vh; border-radius: 8px; }}
  </style>
</head>
<body>
  <header>
    <div class="wrap">
      <h1>han-compose <code>kage-serif</code> vs GlyphWiki KAGE Benchmark</h1>
      <p class="sub">Internal benchmark-only GlyphWiki KAGE Mincho face (excluded from public/ids-input styles). Target character is excluded during composition so every glyph is assembled purely from KAGE Mincho parts.</p>
      <div class="pills">
        <span class="pill">Evaluated: {ov['count']} chars across all 12 IDCs</span>
        <span class="pill">Mean IoU: {ov['mean_iou']:.3f}</span>
        <span class="pill">Mean Dice: {ov['mean_dice']:.3f}</span>
        <span class="pill">Mean Chamfer: {ov['mean_chamfer_upm']:.1f} UPM</span>
        <span class="pill">Mean Ink Δ: {ov['mean_ink_delta_pct']:+.1f}%</span>
      </div>
    </div>
  </header>
  <main class="wrap">
    <section>
      <h2>1. Per-IDC Breakdown (All 12 Operators)</h2>
      <table>
        <thead>
          <tr><th>IDC</th><th class="num">Count</th><th class="num">Mean IoU</th><th class="num">Mean Dice</th><th class="num">Chamfer (UPM)</th><th class="num">BBox Δ (UPM)</th><th class="num">Ink Δ</th><th>Primary Failure Mode</th></tr>
        </thead>
        <tbody>{idc_rows}</tbody>
      </table>
    </section>

    <section>
      <h2>2. Ranked Composition-Engine Gaps to Fix Next</h2>
      <ol>{gap_items}</ol>
    </section>

    <section>
      <h2>3. Worst-Gap Leaderboard (GlyphWiki KAGE | han-compose kage-serif | Red=GW, Blue=HC)</h2>
      <div class="grid">
        <figure>
          <img src="worst-gaps-light.png" alt="Worst gaps light" />
          <figcaption><span>Top 24 Worst Gaps (Light)</span><a href="worst-gaps-light.png" target="_blank">Raw PNG</a></figcaption>
        </figure>
        <figure>
          <img src="worst-gaps-dark.png" alt="Worst gaps dark" />
          <figcaption><span>Top 24 Worst Gaps (Dark)</span><a href="worst-gaps-dark.png" target="_blank">Raw PNG</a></figcaption>
        </figure>
      </div>
    </section>

    <section>
      <h2>4. Stratified 12-IDC Overview</h2>
      <div class="grid">
        <figure>
          <img src="by-idc-sample-light.png" alt="By IDC sample light" />
          <figcaption><span>All 12 IDCs Sample (Light)</span><a href="by-idc-sample-light.png" target="_blank">Raw PNG</a></figcaption>
        </figure>
        <figure>
          <img src="by-idc-sample-dark.png" alt="By IDC sample dark" />
          <figcaption><span>All 12 IDCs Sample (Dark)</span><a href="by-idc-sample-dark.png" target="_blank">Raw PNG</a></figcaption>
        </figure>
      </div>
    </section>
  </main>
  <div id="lb"><img id="lb-img" alt="" /></div>
  <script>
    const lb = document.getElementById('lb'), lbImg = document.getElementById('lb-img');
    document.querySelectorAll('figure img').forEach(img => img.addEventListener('click', () => {{ lbImg.src = img.src; lb.classList.add('open'); }}));
    lb.addEventListener('click', () => lb.classList.remove('open'));
    document.addEventListener('keydown', e => {{ if (e.key === 'Escape') lb.classList.remove('open'); }});
  </script>
</body>
</html>
"""
    (out_dir / "index.html").write_text(html, encoding="utf-8")
    print(f"Wrote gallery {out_dir / 'index.html'}")


DIAGNOSIS = {
    "enclosure_fit_gap": "Enclosed inner parts either under-fill or shift off-center inside ⿴/⿵/⿶/⿷/⿸/⿹/⿺ frames relative to KAGE's hand-tuned inner cavities.",
    "overlay_alignment": "Overlaid components under ⿻ have mismatched crossing centerlines or unequal stem-length extension compared to KAGE's integrated glyphs.",
    "triple_slot_proportion": "Three-part ⿲/⿳ allocations compress narrow middle/outer bands differently from KAGE's optical slot ratios.",
    "stroke_weight_mismatch": "Static heavy growth / stroke-weight balancing diverges >28% in total ink area from KAGE Mincho's native stem widths.",
    "bbox_scale_shift": "Overall composed bounding box shifts or shrinks/expands >45 UPM from KAGE's canonical em-box margins.",
    "part_proportion_shift": "Two-part ⿰/⿱ split ratios or positional component proportions diverge moderately from KAGE's sub-glyph geometry.",
    "good_match": "Strong geometric & stroke-weight agreement with GlyphWiki KAGE ground truth.",
}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dump", type=Path, default=DEFAULT_KAGE_DUMP)
    ap.add_argument("--corpus", type=Path, default=DEFAULT_IDS_CORPUS)
    ap.add_argument("--per-idc", type=int, default=10)
    ap.add_argument("--out", type=Path, default=Path.home() / ".local/share/show/pages/han-compose-kage-benchmark")
    args = ap.parse_args()

    t0 = time.time()
    seqs = load_ids_corpus(args.corpus)
    print(f"Loaded {len(seqs)} IDS descriptions from {args.corpus.name}", flush=True)

    # First pass: scan dump to see which Unicode characters exist in KAGE dump
    avail: set[str] = set()
    with gzip.open(args.dump, "rt", encoding="utf-8") as fh:
        for line in fh:
            if '"name":"u' not in line and '"name": "u' not in line:
                continue
            obj = json.loads(line)
            ch = kage_name_to_char(obj.get("name", ""))
            if ch and len(ch) == 1 and obj.get("strokes"):
                avail.add(ch)
    print(f"Found {len(avail)} single-char KAGE Mincho glyphs in {args.dump.name} ({time.time()-t0:.1f}s)", flush=True)

    # Select stratified benchmark set across all 12 IDCs
    selected: list[tuple[str, str, str]] = []
    for op in IDCS:
        picked: list[tuple[str, str, str]] = []
        seen = set()
        for ch in ANCHORS.get(op, []):
            seq = seqs.get(ch)
            if ch in avail and seq and seq[0] == op and all(c in IDCS or c in avail for c in seq):
                picked.append((op, ch, seq))
                seen.add(ch)
        if len(picked) < args.per_idc:
            for ch, seq in seqs.items():
                if len(picked) >= args.per_idc:
                    break
                if ch in seen or ch not in avail or seq[0] != op:
                    continue
                if all(c in IDCS or c in avail for c in seq):
                    picked.append((op, ch, seq))
                    seen.add(ch)
        selected.extend(picked[: args.per_idc])
        print(f"  IDC {op}: {len(picked[: args.per_idc])} chars ({''.join(x[1] for x in picked[: args.per_idc])})", flush=True)

    # Load only needed KAGE records (+ ~2,500 common BMP hosts for hosted positional cuts!)
    needed = {"丨", "一"} | {ch for _, ch, _ in selected}
    for _, _, seq in selected:
        for c in seq:
            if c not in IDCS:
                needed.add(c)
    # Include BMP common hosts sharing parts with selected chars
    part_set = {c for _, _, seq in selected for c in seq if c not in IDCS}
    for ch, seq in seqs.items():
        if ch in avail and any(c in part_set for c in seq):
            needed.add(ch)
            if len(needed) >= 3500:
                break

    print(f"Loading {len(needed)} KAGE Mincho records into KageSerifFont...", flush=True)
    font = KageSerifFont.from_dump(args.dump, wanted=needed)
    print(f"Loaded {len(font._records)} glyphs; stem={font.stem} ({time.time()-t0:.1f}s)", flush=True)

    results = []
    masks: dict[str, tuple[np.ndarray, np.ndarray]] = {}
    errors = []
    for idx, (op, ch, seq) in enumerate(selected, 1):
        gt_part = font.glyph(ch)
        if gt_part is None:
            continue
        gt_mask = raster_part(gt_part, 256)
        try:
            comp = Composer(font, seqs, exclude={ch}, hosted=True)
            placed = comp.compose(parse(seq))
            comp_mask = raster_placed(placed, 256)
            m = compute_metrics(gt_mask, comp_mask, op)
            rec = dict(char=ch, codepoint=f"U+{ord(ch):04X}", op=op, ids=seq, **m)
            results.append(rec)
            masks[ch] = (gt_mask, comp_mask)
        except Exception as e:
            errors.append(dict(char=ch, op=op, ids=seq, error=repr(e)[:160]))
        if idx % 20 == 0 or idx == len(selected):
            print(f"  Evaluated {idx}/{len(selected)} ({len(results)} ok, {len(errors)} err, {time.time()-t0:.1f}s)", flush=True)

    # Aggregate stats
    by_idc = {}
    for op in IDCS:
        sub = [r for r in results if r["op"] == op]
        if not sub:
            continue
        modes = defaultdict(int)
        for r in sub:
            modes[r["failure_mode"]] += 1
        top_mode = max(modes.items(), key=lambda kv: kv[1])[0]
        by_idc[op] = dict(
            count=len(sub),
            mean_iou=round(float(np.mean([r["iou"] for r in sub])), 4),
            mean_dice=round(float(np.mean([r["dice"] for r in sub])), 4),
            mean_chamfer_upm=round(float(np.mean([r["chamfer_upm"] for r in sub])), 1),
            mean_bbox_delta_upm=round(float(np.mean([r["bbox_delta_upm"] for r in sub])), 1),
            mean_ink_delta_pct=round(float(np.mean([r["ink_delta_pct"] for r in sub])), 1),
            top_mode=top_mode,
        )

    by_mode = defaultdict(list)
    for r in results:
        if r["failure_mode"] != "good_match":
            by_mode[r["failure_mode"]].append(r)
    ranked_gaps = []
    for mode, lst in sorted(by_mode.items(), key=lambda kv: (-len(kv[1]), np.mean([x["iou"] for x in kv[1]]))):
        worst_ex = sorted(lst, key=lambda x: x["iou"])[:6]
        ranked_gaps.append(
            dict(
                mode=mode,
                count=len(lst),
                mean_iou=round(float(np.mean([x["iou"] for x in lst])), 4),
                mean_chamfer_upm=round(float(np.mean([x["chamfer_upm"] for x in lst])), 1),
                examples=[f"{x['char']}({x['ids']})" for x in worst_ex],
                diagnosis=DIAGNOSIS.get(mode, ""),
            )
        )

    overall = dict(
        count=len(results),
        errors=len(errors),
        mean_iou=round(float(np.mean([r["iou"] for r in results])), 4) if results else 0.0,
        mean_dice=round(float(np.mean([r["dice"] for r in results])), 4) if results else 0.0,
        mean_chamfer_upm=round(float(np.mean([r["chamfer_upm"] for r in results])), 1) if results else 0.0,
        mean_bbox_delta_upm=round(float(np.mean([r["bbox_delta_upm"] for r in results])), 1) if results else 0.0,
        mean_ink_delta_pct=round(float(np.mean([r["ink_delta_pct"] for r in results])), 1) if results else 0.0,
    )

    args.out.mkdir(parents=True, exist_ok=True)
    report = dict(overall=overall, by_idc=by_idc, ranked_gaps=ranked_gaps, results=results, errors=errors)
    (args.out / "benchmark-results.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")

    worst24 = sorted(results, key=lambda r: (r["iou"], -r["chamfer_upm"]))[:24]
    by_idc_sample = []
    for op in IDCS:
        sub = sorted([r for r in results if r["op"] == op], key=lambda r: r["iou"])
        by_idc_sample.extend(sub[:3])

    build_contact_sheet(worst24, masks, args.out / "worst-gaps-light.png", "Worst-Gap Leaderboard (Top 24)", dark=False, cols=3)
    build_contact_sheet(worst24, masks, args.out / "worst-gaps-dark.png", "Worst-Gap Leaderboard (Top 24)", dark=True, cols=3)
    build_contact_sheet(by_idc_sample, masks, args.out / "by-idc-sample-light.png", "Stratified 12-IDC Overview (3 per IDC)", dark=False, cols=3)
    build_contact_sheet(by_idc_sample, masks, args.out / "by-idc-sample-dark.png", "Stratified 12-IDC Overview (3 per IDC)", dark=True, cols=3)
    write_gallery_html(args.out, report)
    print(f"DONE in {time.time()-t0:.1f}s: overall={overall}")


if __name__ == "__main__":
    main()
