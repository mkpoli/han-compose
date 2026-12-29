"""Train and evaluate fixed-style SDFGenNet + rigid stroke-group vector fit for han-compose.

Usage:
    uv run --extra train scripts/train_sdf.py prepare-target-sdf --workers 8
    uv run --extra train scripts/train_sdf.py train --epochs 35
    HAN_COMPOSE_CACHE=... uv run --extra train scripts/train_sdf.py eval-gallery
"""

from __future__ import annotations

import base64
import gc
import html
import json
import multiprocessing as mp
import struct
import time
import zlib
from pathlib import Path

import numpy as np
import typer

from han_compose import (
    compose,
    compose_layout,
    compose_standalone,
    decompose_cuts,
    kanjivg_cuts,
)
from han_compose.vocab import ROOT, cache_root

app = typer.Typer(add_completion=False)
OUT_DIR = Path("cache/neural_deform")


def _edt_1d(f: np.ndarray) -> np.ndarray:
    n, m = f.shape
    v = np.zeros((n, m), dtype=np.int32)
    z = np.zeros((n + 1, m), dtype=np.float32)
    k = np.zeros(m, dtype=np.int32)
    z[0, :] = -1e18
    z[1, :] = 1e18
    idx = np.arange(m)
    for q in range(1, n):
        fq = f[q]
        while True:
            vk = v[k, idx]
            s = ((fq + q * q) - (f[vk, idx] + vk * vk)) / (2.0 * (q - vk))
            pop = (s <= z[k, idx]) & (k > 0)
            if not pop.any():
                break
            k = np.where(pop, k - 1, k)
        vk = v[k, idx]
        s = ((fq + q * q) - (f[vk, idx] + vk * vk)) / (2.0 * (q - vk))
        k += 1
        v[k, idx] = q
        z[k, idx] = s
        z[k + 1, idx] = 1e18
    out = np.empty_like(f)
    k[:] = 0
    for q in range(n):
        while True:
            adv = z[k + 1, idx] < q
            if not adv.any():
                break
            k = np.where(adv, k + 1, k)
        vk = v[k, idx]
        d = q - vk
        out[q] = d * d + f[vk, idx]
    return out


def _sdf_pack(mask: np.ndarray) -> np.ndarray:
    m = mask.astype(bool)
    if not m.any():
        return np.full(m.shape, float(m.shape[0]), dtype=np.float16)
    if m.all():
        return np.full(m.shape, -float(m.shape[0]), dtype=np.float16)
    inf = np.float32(1e9)
    d_out = np.sqrt(_edt_1d(_edt_1d(np.where(m, np.float32(0.0), inf)).T).T)
    d_in = np.sqrt(_edt_1d(_edt_1d(np.where(~m, np.float32(0.0), inf)).T).T)
    return np.where(m, -(d_in - 0.5), d_out - 0.5).astype(np.float16)


def _gray_png_data_uri(img_u8: np.ndarray) -> str:
    """Encode a 2D uint8 grayscale image as a data:image/png;base64 URI (stdlib only)."""
    h, w = img_u8.shape
    raw = b"".join(b"\x00" + img_u8[y].tobytes() for y in range(h))

    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", w, h, 8, 0, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 6)) + chunk(b"IEND", b"")
    return "data:image/png;base64," + base64.b64encode(png).decode("ascii")


def _sdf_to_png_uri(sdf: np.ndarray, out_size: int = 256) -> str:
    """Upsample 128x128 SDF bicubically to out_size and render crisp anti-aliased grayscale PNG."""
    import torch
    import torch.nn.functional as F

    t = torch.from_numpy(sdf[None, None].astype(np.float32))
    hi = F.interpolate(t, size=(out_size, out_size), mode="bicubic", align_corners=True)[0, 0].numpy()
    # Anti-aliased ink: dark (#111) inside sdf < 0, white (#fff) outside
    ink = 1.0 / (1.0 + np.exp(np.clip(hi * 4.5, -20.0, 20.0)))
    gray = np.clip(255.0 - ink * 238.0, 0, 255).astype(np.uint8)
    return _gray_png_data_uri(gray)


def _build_composer(style: str = "sans") -> compose.Composer:
    gc.set_threshold(100_000)
    c = compose.Composer(compose.Font.of(style), compose.drawn_sequences(style))
    layout_path = cache_root() / "compose" / compose_layout.layout_file(style)
    if layout_path.exists():
        c.layout = compose_layout.LayoutModel.load(layout_path)
    c.kvg = kanjivg_cuts.Cutter(c)
    c.decompose = decompose_cuts.DecomposeCutter.of(c.font)
    alone = cache_root() / "compose" / compose.styled(compose_standalone.STANDALONE_FILE, style)
    if alone.exists():
        c.standalone = compose_standalone.StandaloneModel.load(alone)
    return c


def _iou(a: np.ndarray, b: np.ndarray) -> float:
    inter = int((a & b).sum())
    union = int((a | b).sum())
    return inter / union if union else 0.0


@app.command("prepare-target-sdf")
def prepare_target_sdf(
    dataset: Path = OUT_DIR / "dataset_guide_sans.npz",
    out: Path = OUT_DIR / "target_sdf_sans.npy",
    workers: int = 8,
) -> None:
    """Compute exact 128x128 target SDFs for all samples in dataset_guide_sans.npz."""
    t0 = time.time()
    data = np.load(dataset)
    targets = data["target"]
    n = len(targets)
    print(f"Computing {n} target SDFs with {workers} workers...", flush=True)
    ctx = mp.get_context("fork")
    with ctx.Pool(workers) as pool:
        sdfs = list(pool.imap(_sdf_pack, targets, chunksize=64))
    arr = np.stack(sdfs)
    out.parent.mkdir(parents=True, exist_ok=True)
    np.save(out, arr)
    print(f"Saved {out} ({arr.shape}, {out.stat().st_size / 1e6:.1f} MB) in {time.time()-t0:.1f}s", flush=True)


@app.command()
def train(
    dataset: Path = OUT_DIR / "dataset_guide_sans.npz",
    target_sdf_path: Path = OUT_DIR / "target_sdf_sans.npy",
    out: Path = OUT_DIR / "sdf_gen_sans.pt",
    epochs: int = 35,
    batch_size: int = 48,
    lr: float = 1e-3,
    base_ch: int = 40,
    val_frac: float = 0.1,
    seed: int = 2026,
) -> None:
    """Train SDFGenNet on CUDA with BF16 mixed precision."""
    import torch
    from han_compose import neural_deform as ND
    from han_compose import neural_sdf as NS

    torch.manual_seed(seed)
    np.random.seed(seed)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"Training SDFGenNet on {device}" + (f" ({torch.cuda.get_device_name(0)})" if device.type == "cuda" else ""), flush=True)

    data = np.load(dataset)
    t_sdf_np = np.load(target_sdf_path)
    n = len(data["chars"])
    perm = np.random.default_rng(seed).permutation(n)
    n_val = max(64, int(n * val_frac))
    val_idx, tr_idx = perm[:n_val], perm[n_val:]

    draft = torch.from_numpy(data["draft"].astype(np.float32))[:, None]
    draft_sdf = torch.from_numpy(data["sdf"].astype(np.float32))[:, None]
    target = torch.from_numpy(data["target"].astype(np.float32))[:, None]
    target_sdf = torch.from_numpy(t_sdf_np.astype(np.float32))[:, None]
    op0 = torch.from_numpy(data["op0"].astype(np.float32))[:, None]
    op1 = torch.from_numpy(data["op1"].astype(np.float32))[:, None]
    op = torch.from_numpy(data["op"].astype(np.int64))

    model = NS.SDFGenNet(base_ch=base_ch).to(device)
    n_params = sum(p.numel() for p in model.parameters())
    print(f"Dataset: {len(tr_idx)} train / {len(val_idx)} val; SDFGenNet params: {n_params / 1e6:.2f}M", flush=True)

    with torch.no_grad():
        vd, vt = draft[val_idx].bool(), target[val_idx].bool()
        base_val_iou = float(((vd & vt).sum(dim=(1, 2, 3)) / (vd | vt).sum(dim=(1, 2, 3)).clamp_min(1)).float().mean())
    print(f"Validation baseline draft hard IoU: {base_val_iou:.4f}", flush=True)

    opt = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=1e-4)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=epochs, eta_min=lr * 0.03)
    use_bf16 = device.type == "cuda" and torch.cuda.is_bf16_supported()

    best_val_iou = base_val_iou
    out.parent.mkdir(parents=True, exist_ok=True)
    t0 = time.time()

    for ep in range(1, epochs + 1):
        model.train()
        order = tr_idx[np.random.permutation(len(tr_idx))]
        tr_loss = 0.0
        steps = 0
        for s in range(0, len(order), batch_size):
            idx = order[s : s + batch_size]
            bd = draft[idx].to(device, non_blocking=True)
            bds = draft_sdf[idx].to(device, non_blocking=True)
            bt = target[idx].to(device, non_blocking=True)
            bts = target_sdf[idx].to(device, non_blocking=True)
            bo0 = op0[idx].to(device, non_blocking=True)
            bo1 = op1[idx].to(device, non_blocking=True)
            bop = op[idx].to(device, non_blocking=True)

            x = ND.make_input_tensor(bd, bds, bo0, bo1)
            with torch.amp.autocast("cuda", dtype=torch.bfloat16, enabled=use_bf16):
                pred_sdf = model(x, bop)
                loss = NS.sdf_loss(pred_sdf, bts, bt)

            opt.zero_grad(set_to_none=True)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 2.0)
            opt.step()
            tr_loss += float(loss.item())
            steps += 1
        sched.step()

        model.eval()
        val_ious = []
        with torch.no_grad():
            for s in range(0, len(val_idx), batch_size):
                idx = val_idx[s : s + batch_size]
                bd = draft[idx].to(device)
                bds = draft_sdf[idx].to(device)
                bt = target[idx].to(device)
                bo0 = op0[idx].to(device)
                bo1 = op1[idx].to(device)
                bop = op[idx].to(device)
                x = ND.make_input_tensor(bd, bds, bo0, bo1)
                with torch.amp.autocast("cuda", dtype=torch.bfloat16, enabled=use_bf16):
                    pred_sdf = model(x, bop)
                pm = pred_sdf < 0.0
                tm = bt > 0.5
                ious = (pm & tm).sum(dim=(1, 2, 3)).float() / (pm | tm).sum(dim=(1, 2, 3)).clamp_min(1).float()
                val_ious.append(ious.cpu())
        val_iou = float(torch.cat(val_ious).mean())
        mark = ""
        if val_iou > best_val_iou:
            best_val_iou = val_iou
            torch.save(
                {
                    "state_dict": model.state_dict(),
                    "config": {"base_ch": base_ch},
                    "val_iou": val_iou,
                    "base_val_iou": base_val_iou,
                    "epoch": ep,
                },
                out,
            )
            mark = " *"
        if ep == 1 or ep % 5 == 0 or ep == epochs or mark:
            print(
                f"ep {ep:02d}/{epochs}  loss={tr_loss/max(steps,1):.4f}  "
                f"val_iou={val_iou:.4f} ({val_iou - base_val_iou:+.4f})  {time.time()-t0:.1f}s{mark}",
                flush=True,
            )
    print(f"Best val IoU: {best_val_iou:.4f} (draft {base_val_iou:.4f}, delta {best_val_iou - base_val_iou:+.4f}) -> {out}", flush=True)


@app.command("eval-gallery")
def eval_gallery(
    model_path: Path = OUT_DIR / "sdf_gen_sans.pt",
    out_dir: Path = Path.home() / ".local/share/show/pages/han-compose-neural-sdf",
    style: str = "sans",
    limit: int = 36,
    tracking_limit: int = 0,
) -> None:
    """Evaluate BOTH rigid stroke-group vector fit (Path A) and direct neural SDF (Path B) in one pass, and build gallery."""
    import torch
    import torch.nn.functional as F
    from han_compose import neural_sdf as NS

    c = _build_composer(style)
    gen = NS.SDFGenerator.load(model_path)
    sets = json.loads((ROOT / "data/bench/sets.json").read_text())

    all_rows = []
    for name in ("hard", "tracking"):
        d_ious, r_ious, s_ious = [], [], []
        r_bw = [0, 0, 0]
        s_bw = [0, 0, 0]
        chars = sets[name][:tracking_limit] if (name == "tracking" and tracking_limit > 0) else sets[name]
        for idx_ch, ch in enumerate(chars, 1):
            seq = c.sequences.get(ch)
            glyph = c.font.glyph(ch)
            if not seq or len(seq) <= 1 or glyph is None or compose.SUBTRACT in seq:
                continue
            c.exclude = {ch}
            try:
                placed = c.compose(seq)
                rigid_placed, pred_sdf = gen.rigid_fit(c, seq, placed)
            except Exception:
                continue
            if idx_ch % 50 == 0:
                print(f"  [{name}] {idx_ch}/{len(sets[name])}...", flush=True)
            target_mask = compose.raster([compose.Placed(glyph, glyph.box, glyph.box)], 96)
            dm = compose.raster(placed, 96)
            rm = compose.raster(rigid_placed, 96)
            # Downsample pred_sdf (128x128) cleanly to 96x96 for fair 96px IoU comparison
            sdf_96 = F.interpolate(
                torch.from_numpy(pred_sdf[None, None].astype(np.float32)),
                size=(96, 96),
                mode="bilinear",
                align_corners=True,
            )[0, 0].numpy()
            sm = sdf_96 < 0.0

            di, ri, si = _iou(dm, target_mask), _iou(rm, target_mask), _iou(sm, target_mask)
            d_ious.append(di)
            r_ious.append(ri)
            s_ious.append(si)
            r_bw[0 if ri > di + 1e-4 else (1 if ri < di - 1e-4 else 2)] += 1
            s_bw[0 if si > di + 1e-4 else (1 if si < di - 1e-4 else 2)] += 1

            all_rows.append(
                (
                    ri - di,
                    name,
                    ch,
                    seq,
                    di,
                    ri,
                    si,
                    compose.svg(placed),
                    compose.svg(rigid_placed),
                    _sdf_to_png_uri(pred_sdf, 256),
                    compose.svg([compose.Placed(glyph, glyph.box, glyph.box)]),
                )
            )

        da, ra, sa = np.array(d_ious), np.array(r_ious), np.array(s_ious)
        n = len(da)
        print(
            f"[{name}] n={n}\n"
            f"  draft     : mean={da.mean():.4f}  p10={np.percentile(da, 10):.4f}\n"
            f"  rigid_vec : mean={ra.mean():.4f} ({ra.mean()-da.mean():+.4f})  p10={np.percentile(ra, 10):.4f} ({np.percentile(ra, 10)-np.percentile(da, 10):+.4f})  better/worse/same={r_bw[0]}/{r_bw[1]}/{r_bw[2]}\n"
            f"  neural_sdf: mean={sa.mean():.4f} ({sa.mean()-da.mean():+.4f})  p10={np.percentile(sa, 10):.4f} ({np.percentile(sa, 10)-np.percentile(da, 10):+.4f})  better/worse/same={s_bw[0]}/{s_bw[1]}/{s_bw[2]}",
            flush=True,
        )

    # Select top gains, median, and worst regressions by rigid_vec delta
    all_rows.sort(key=lambda r: r[0], reverse=True)
    top_n = limit // 2
    bot_n = limit // 4
    mid_n = limit - top_n - bot_n
    mid_start = max(0, len(all_rows) // 2 - mid_n // 2)
    selected = all_rows[:top_n] + all_rows[mid_start : mid_start + mid_n] + all_rows[-bot_n:]

    # Unencoded / open-case IDS
    unencoded_seqs = ["⿰亻哥", "⿻木⿰口口", "⿳安米心", "⿳髟人巾", "⿰扌頑", "⿱𡗜集", "⿴囗吕", "⿰宁字"]
    unenc_cards = []
    c.exclude = set()
    for seq in unencoded_seqs:
        try:
            placed = c.compose(seq)
            rigid_placed, pred_sdf = gen.rigid_fit(c, seq, placed)
            unenc_cards.append((seq, compose.svg(placed), compose.svg(rigid_placed), _sdf_to_png_uri(pred_sdf, 256)))
        except Exception:
            pass

    out_dir.mkdir(parents=True, exist_ok=True)
    cards_html = []
    for delta, group, ch, seq, di, ri, si, d_svg, r_svg, s_uri, gt_svg in selected:
        cls = "pos" if delta > 0.005 else ("neg" if delta < -0.005 else "flat")
        cards_html.append(
            f'<div class="card {cls}">'
            f'<div class="meta"><b>{html.escape(ch)}</b> <span class="seq">{html.escape(seq)}</span> '
            f'<span class="tag">{group}</span> '
            f'<span class="delta">draft {di:.3f} · rigid {ri:.3f} ({delta:+.3f}) · sdf {si:.3f}</span></div>'
            f'<div class="quad">'
            f'<figure>{d_svg}<figcaption>draft (SVG)</figcaption></figure>'
            f'<figure>{r_svg}<figcaption>rigid fit (SVG)</figcaption></figure>'
            f'<figure><img src="{s_uri}" alt="neural sdf"/><figcaption>neural SDF</figcaption></figure>'
            f'<figure>{gt_svg}<figcaption>Noto Sans</figcaption></figure>'
            f"</div></div>"
        )

    unenc_html = []
    for seq, d_svg, r_svg, s_uri in unenc_cards:
        unenc_html.append(
            f'<div class="card">'
            f'<div class="meta"><span class="seq">{html.escape(seq)}</span> <span class="tag">unencoded / open</span></div>'
            f'<div class="trio">'
            f'<figure>{d_svg}<figcaption>draft (SVG)</figcaption></figure>'
            f'<figure>{r_svg}<figcaption>rigid fit (SVG)</figcaption></figure>'
            f'<figure><img src="{s_uri}" alt="neural sdf"/><figcaption>neural SDF</figcaption></figure>'
            f"</div></div>"
        )

    page = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>han-compose Fixed-Style SDFGenNet + Rigid Vector Fit</title>
<style>
  :root {{ color-scheme: light dark; --bg:#fafafa; --card:#fff; --bd:#ddd; --fg:#111; --muted:#666; }}
  @media (prefers-color-scheme: dark) {{ :root {{ --bg:#121212; --card:#1c1c1c; --bd:#333; --fg:#eee; --muted:#aaa; }} }}
  body {{ font-family: system-ui, sans-serif; background:var(--bg); color:var(--fg); margin:24px; }}
  h1, h2 {{ margin: 0 0 12px; }}
  .grid {{ display:grid; grid-template-columns: repeat(auto-fill, minmax(400px, 1fr)); gap:14px; margin-bottom:28px; }}
  .card {{ background:var(--card); border:1px solid var(--bd); border-radius:10px; padding:12px; }}
  .card.pos {{ border-left:4px solid #2e8b57; }}
  .card.neg {{ border-left:4px solid #c94a4a; }}
  .meta {{ font-size:13px; margin-bottom:8px; display:flex; gap:8px; align-items:center; flex-wrap:wrap; }}
  .seq {{ font-family: "Noto Sans CJK JP", sans-serif; color:var(--muted); }}
  .tag {{ font-size:11px; padding:1px 6px; border-radius:4px; background:var(--bd); }}
  .delta {{ margin-left:auto; font-variant-numeric: tabular-nums; }}
  .quad {{ display:grid; grid-template-columns:repeat(4, 1fr); gap:6px; }}
  .trio {{ display:grid; grid-template-columns:repeat(3, 1fr); gap:8px; }}
  figure {{ margin:0; text-align:center; }}
  figure svg, figure img {{ width:100%; height:auto; background:#fff; border:1px solid var(--bd); border-radius:6px; fill:#111; display:block; }}
  figcaption {{ font-size:11px; color:var(--muted); margin-top:4px; }}
</style></head><body>
<h1>han-compose Fixed-Style Neural SDF + Rigid Stroke-Group Vector Fit</h1>
<h2>Unencoded / Open-Case IDS</h2>
<div class="grid">{''.join(unenc_html)}</div>
<h2>Held-Out Benchmark Sample (Draft · Rigid Vector Fit · Neural SDF · Noto Sans)</h2>
<div class="grid">{''.join(cards_html)}</div>
</body></html>"""
    (out_dir / "index.html").write_text(page, encoding="utf-8")
    print(f"Wrote gallery to {out_dir / 'index.html'}", flush=True)


if __name__ == "__main__":
    app()
