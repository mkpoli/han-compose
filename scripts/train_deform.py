"""Collect, train, evaluate, and visualize bounded Bézier vector deformation for han-compose.

Usage:
    HAN_COMPOSE_CACHE=... uv run --extra train scripts/train_deform.py collect --count 2400 --workers 4
    HAN_COMPOSE_CACHE=... uv run --extra train scripts/train_deform.py train --epochs 40
    HAN_COMPOSE_CACHE=... uv run --extra train scripts/train_deform.py eval
    HAN_COMPOSE_CACHE=... uv run --extra train scripts/train_deform.py gallery
"""

from __future__ import annotations

import gc
import html
import json
import multiprocessing as mp
import random
import time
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

SIZE = 128
OPS = "⿰⿱⿲⿳⿴⿵⿶⿷⿸⿹⿺⿻⿼⿽"


def _op_index(sequence: str) -> int:
    if sequence and sequence[0] in OPS:
        return OPS.index(sequence[0])
    return len(OPS)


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


def _signed_distance_field(mask: np.ndarray) -> np.ndarray:
    m = mask.astype(bool)
    if not m.any():
        return np.full(m.shape, float(m.shape[0]), dtype=np.float32)
    if m.all():
        return np.full(m.shape, -float(m.shape[0]), dtype=np.float32)
    inf = np.float32(1e9)
    d_out = np.sqrt(_edt_1d(_edt_1d(np.where(m, np.float32(0.0), inf)).T).T)
    d_in = np.sqrt(_edt_1d(_edt_1d(np.where(~m, np.float32(0.0), inf)).T).T)
    return np.where(m, -(d_in - 0.5), d_out - 0.5).astype(np.float32)


def _operands_96(composer: compose.Composer, sequence: str) -> tuple[np.ndarray, np.ndarray]:
    blank = (np.zeros((SIZE, SIZE), bool), np.zeros((SIZE, SIZE), bool))
    try:
        tree = compose.parse(sequence)
    except ValueError:
        return blank
    if not isinstance(tree, tuple) or len(tree) != 3 or composer.layout is None or tree[0] not in composer.layout.ops:
        return blank
    tested = next(iter(composer.exclude)) if len(composer.exclude) == 1 else None
    boxes = composer.layout.predict(composer, tree[0], [compose.key(n) for n in tree[1:]], tested)
    masks = []
    for node, box in zip(tree[1:], boxes):
        k = compose.key(node)
        name = k if len(k) == 1 else composer.by_sequence.get(k)
        glyph = composer.font.glyph(name) if name else None
        try:
            parts = [compose.Placed(glyph, glyph.box, tuple(box))] if glyph is not None else composer._plain._node(node, tuple(box))
        except LookupError:
            parts = []
        masks.append(compose.raster(parts, SIZE))
    return masks[0], masks[1]

app = typer.Typer(add_completion=False)

OUT_DIR = Path("cache/neural_deform")

_WORKER_COMPOSER: compose.Composer | None = None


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


def _worker_init() -> None:
    # Forked workers inherit _WORKER_COMPOSER from parent.
    pass


def _compose_one(ch: str) -> tuple[str, np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray, int] | None:
    c = _WORKER_COMPOSER
    assert c is not None
    seq = c.sequences.get(ch)
    if not seq or len(seq) <= 1 or compose.SUBTRACT in seq:
        return None
    glyph = c.font.glyph(ch)
    if glyph is None:
        return None
    c.exclude = {ch}
    try:
        placed = c.compose(seq)
        draft_mask = compose.raster(placed, SIZE)
        if not draft_mask.any():
            return None
        target_mask = compose.raster([compose.Placed(glyph, glyph.box, glyph.box)], SIZE)
        if not target_mask.any():
            return None
        draft_sdf = _signed_distance_field(draft_mask).astype(np.float16)
        op0, op1 = _operands_96(c, seq)
        return (
            ch,
            draft_mask.astype(np.uint8),
            draft_sdf,
            target_mask.astype(np.uint8),
            op0.astype(np.uint8),
            op1.astype(np.uint8),
            _op_index(seq),
        )
    except Exception:
        return None


def _iou(a: np.ndarray, b: np.ndarray) -> float:
    inter = int((a & b).sum())
    union = int((a | b).sum())
    return inter / union if union else 0.0


@app.command()
def collect(
    count: int = 2400,
    workers: int = 4,
    seed: int = 2026,
    style: str = "sans",
    out: Path = OUT_DIR / "dataset_sans.npz",
) -> None:
    """Compose non-held-out BMP compound characters into a cached training/val dataset."""
    global _WORKER_COMPOSER
    t0 = time.time()
    c = _build_composer(style)
    sets = json.loads((ROOT / "data/bench/sets.json").read_text())
    held_out = set(sets["tracking"]) | set(sets["hard"])

    # Prefer BMP CJK Unified Ideographs (U+4E00..U+9FFF) for fast, high-quality target glyphs in Noto Sans CJK.
    bmp_cands = [
        ch
        for ch, seq in c.sequences.items()
        if len(ch) == 1
        and 0x4E00 <= ord(ch) <= 0x9FFF
        and ch not in held_out
        and len(seq) > 1
        and compose.SUBTRACT not in seq
        and c.font.glyph(ch) is not None
    ]
    rng = random.Random(seed)
    rng.shuffle(bmp_cands)
    picked = bmp_cands[:count]
    typer.echo(f"Loaded composer in {time.time() - t0:.1f}s; collecting {len(picked)} BMP chars ({len(bmp_cands)} eligible) with {workers} workers...")

    _WORKER_COMPOSER = c
    ctx = mp.get_context("fork")
    chars, drafts, sdfs, targets, op0s, op1s, ops = [], [], [], [], [], [], []
    t1 = time.time()
    with ctx.Pool(workers, initializer=_worker_init) as pool:
        for i, res in enumerate(pool.imap_unordered(_compose_one, picked, chunksize=2), 1):
            if res is not None:
                ch, dm, ds, tm, o0, o1, oi = res
                chars.append(ch)
                drafts.append(dm)
                sdfs.append(ds)
                targets.append(tm)
                op0s.append(o0)
                op1s.append(o1)
                ops.append(oi)
            if i % 50 == 0 or i == len(picked):
                rate = i / max(time.time() - t1, 1e-3)
                print(f"  {i}/{len(picked)} ({len(chars)} ok, {rate:.1f} char/s)", flush=True)

    out.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(
        out,
        chars=np.array(chars),
        draft=np.stack(drafts),
        sdf=np.stack(sdfs),
        target=np.stack(targets),
        op0=np.stack(op0s),
        op1=np.stack(op1s),
        op=np.array(ops, dtype=np.uint8),
    )
    mean_draft_iou = float(np.mean([_iou(d.astype(bool), t.astype(bool)) for d, t in zip(drafts, targets)]))
    typer.echo(f"Saved {len(chars)} samples to {out} ({out.stat().st_size / 1e6:.1f} MB), draft mean IoU={mean_draft_iou:.4f}")


def _sdf_pack(mask: np.ndarray) -> np.ndarray:
    return _signed_distance_field(mask).astype(np.float16)


@app.command("prepare-guide")
def prepare_guide(
    guide_dir: Path = Path.home() / "projects/Philology/han-compose/cache/compose",
    out: Path = OUT_DIR / "dataset_guide_sans.npz",
    workers: int = 8,
) -> None:
    """Build training/val dataset from existing 128x128 guide-samples-part*.npz shards."""
    files = sorted(guide_dir.glob("guide-samples-part*.npz"))
    if not files:
        raise typer.BadParameter(f"No guide-samples-part*.npz in {guide_dir}")
    t0 = time.time()
    drafts, targets, op0s, op1s, ops = [], [], [], [], []
    for f in files:
        d = np.load(f)
        drafts.append(np.unpackbits(d["draft"], axis=-1))
        targets.append(np.unpackbits(d["truth"], axis=-1))
        op_arr = np.unpackbits(d["ops"], axis=-1)
        op0s.append(op_arr[:, 0])
        op1s.append(op_arr[:, 1])
        ops.append(d["op"].astype(np.uint8))

    draft_all = np.concatenate(drafts, axis=0)
    target_all = np.concatenate(targets, axis=0)
    op0_all = np.concatenate(op0s, axis=0)
    op1_all = np.concatenate(op1s, axis=0)
    op_all = np.concatenate(ops, axis=0)
    n = len(draft_all)
    print(f"Loaded {n} guide samples from {len(files)} shards in {time.time()-t0:.1f}s; computing SDFs with {workers} workers...", flush=True)

    t1 = time.time()
    ctx = mp.get_context("fork")
    with ctx.Pool(workers) as pool:
        sdfs = list(pool.imap(_sdf_pack, draft_all, chunksize=64))
    sdf_all = np.stack(sdfs)
    print(f"Computed {n} SDFs in {time.time()-t1:.1f}s", flush=True)

    out.parent.mkdir(parents=True, exist_ok=True)
    np.savez(
        out,
        chars=np.arange(n, dtype=np.int32),
        draft=draft_all,
        sdf=sdf_all,
        target=target_all,
        op0=op0_all,
        op1=op1_all,
        op=op_all,
    )
    d_b, t_b = draft_all.astype(bool), target_all.astype(bool)
    ious = (d_b & t_b).sum(axis=(1, 2)) / np.maximum((d_b | t_b).sum(axis=(1, 2)), 1)
    print(f"Saved {n} samples to {out} ({out.stat().st_size / 1e6:.1f} MB), draft mean IoU={ious.mean():.4f} p10={np.percentile(ious, 10):.4f}", flush=True)


@app.command()
def train(
    dataset: Path = OUT_DIR / "dataset_guide_sans.npz",
    out: Path = OUT_DIR / "deform_sans.pt",
    epochs: int = 35,
    batch_size: int = 32,
    lr: float = 1e-3,
    base_ch: int = 48,
    grid_size: int = 16,
    max_disp: float = 0.14,
    w_smooth: float = 0.06,
    w_bend: float = 0.03,
    w_mag: float = 0.015,
    w_det: float = 2.0,
    val_frac: float = 0.1,
    seed: int = 2026,
) -> None:
    """Train DeformNet on CUDA using differentiable SDF warping."""
    import torch
    from han_compose import neural_deform as ND
    torch.manual_seed(seed)
    np.random.seed(seed)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    typer.echo(f"Training on {device}" + (f" ({torch.cuda.get_device_name(0)})" if device.type == "cuda" else ""))

    data = np.load(dataset)
    n = len(data["chars"])
    perm = np.random.default_rng(seed).permutation(n)
    n_val = max(64, int(n * val_frac))
    val_idx, tr_idx = perm[:n_val], perm[n_val:]

    draft = torch.from_numpy(data["draft"].astype(np.float32))[:, None]
    sdf = torch.from_numpy(data["sdf"].astype(np.float32))[:, None]
    target = torch.from_numpy(data["target"].astype(np.float32))[:, None]
    op0 = torch.from_numpy(data["op0"].astype(np.float32))[:, None]
    op1 = torch.from_numpy(data["op1"].astype(np.float32))[:, None]
    op = torch.from_numpy(data["op"].astype(np.int64))

    model = ND.DeformNet(base_ch=base_ch, grid_size=grid_size, max_disp=max_disp).to(device)
    n_params = sum(p.numel() for p in model.parameters())
    typer.echo(f"Dataset: {len(tr_idx)} train / {len(val_idx)} val; DeformNet params: {n_params / 1e6:.2f}M")

    # Baseline val hard IoU
    with torch.no_grad():
        vd, vt = draft[val_idx].bool(), target[val_idx].bool()
        base_val_iou = float(((vd & vt).sum(dim=(1, 2, 3)) / (vd | vt).sum(dim=(1, 2, 3)).clamp_min(1)).float().mean())
    typer.echo(f"Validation baseline draft hard IoU: {base_val_iou:.4f}")

    opt = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=1e-4)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=epochs, eta_min=lr * 0.03)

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
            bs = sdf[idx].to(device, non_blocking=True)
            bt = target[idx].to(device, non_blocking=True)
            bo0 = op0[idx].to(device, non_blocking=True)
            bo1 = op1[idx].to(device, non_blocking=True)
            bop = op[idx].to(device, non_blocking=True)

            x = ND.make_input_tensor(bd, bs, bo0, bo1)
            disp = model(x, bop)
            pred_ink, _ = ND.warp_sdf(bs, disp)
            img_loss = ND.multiscale_ink_loss(pred_ink, bt)
            regs = ND.deformation_regularizers(disp)
            loss = img_loss + w_smooth * regs["smooth"] + w_bend * regs["bend"] + w_mag * regs["mag"] + w_det * regs["det"]

            opt.zero_grad(set_to_none=True)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 2.0)
            opt.step()
            tr_loss += float(loss.item())
            steps += 1
        sched.step()

        model.eval()
        val_ious = []
        val_disp_em = []
        with torch.no_grad():
            for s in range(0, len(val_idx), batch_size):
                idx = val_idx[s : s + batch_size]
                bd = draft[idx].to(device)
                bs = sdf[idx].to(device)
                bt = target[idx].to(device)
                bo0 = op0[idx].to(device)
                bo1 = op1[idx].to(device)
                bop = op[idx].to(device)
                x = ND.make_input_tensor(bd, bs, bo0, bo1)
                disp = model(x, bop)
                pred_ink, _ = ND.warp_sdf(bs, disp)
                pm = pred_ink > 0.5
                tm = bt > 0.5
                ious = (pm & tm).sum(dim=(1, 2, 3)).float() / (pm | tm).sum(dim=(1, 2, 3)).clamp_min(1).float()
                val_ious.append(ious.cpu())
                val_disp_em.append((disp.abs().mean() * 500.0).cpu())
        val_iou = float(torch.cat(val_ious).mean())
        mean_em = float(torch.stack(val_disp_em).mean())
        mark = ""
        if val_iou > best_val_iou:
            best_val_iou = val_iou
            torch.save(
                {
                    "state_dict": model.state_dict(),
                    "config": {"base_ch": base_ch, "grid_size": grid_size, "max_disp": max_disp},
                    "val_iou": val_iou,
                    "base_val_iou": base_val_iou,
                    "epoch": ep,
                },
                out,
            )
            mark = " *"
        if ep == 1 or ep % 5 == 0 or ep == epochs or mark:
            typer.echo(
                f"ep {ep:02d}/{epochs}  loss={tr_loss/max(steps,1):.4f}  "
                f"val_iou={val_iou:.4f} ({val_iou - base_val_iou:+.4f})  "
                f"mean_|disp|={mean_em:.1f}em  {time.time()-t0:.1f}s{mark}"
            )
    typer.echo(f"Best val IoU: {best_val_iou:.4f} (draft {base_val_iou:.4f}, delta {best_val_iou - base_val_iou:+.4f}) -> {out}")


@app.command("eval")
def evaluate(
    model_path: Path = OUT_DIR / "deform_sans.pt",
    style: str = "sans",
    subset: str = "both",
) -> None:
    """Evaluate real deformed SVG vectors on held-out `tracking` and `hard` benchmark sets."""
    from han_compose import neural_deform as ND

    c = _build_composer(style)
    deformer = ND.Deformer.load(model_path)
    sets = json.loads((ROOT / "data/bench/sets.json").read_text())
    groups = ["tracking", "hard"] if subset == "both" else [subset]

    for name in groups:
        draft_ious, def_ious = [], []
        better = worse = same = 0
        len_ok_draft = len_ok_def = 0
        for ch in sets[name]:
            seq = c.sequences.get(ch)
            glyph = c.font.glyph(ch)
            if not seq or len(seq) <= 1 or glyph is None or compose.SUBTRACT in seq:
                continue
            c.exclude = {ch}
            try:
                placed = c.compose(seq)
                warped = deformer.apply(c, seq, placed)
            except Exception:
                continue
            target_mask = compose.raster([compose.Placed(glyph, glyph.box, glyph.box)], 96)
            dm = compose.raster(placed, 96)
            wm = compose.raster(warped, 96)
            d_iou = _iou(dm, target_mask)
            w_iou = _iou(wm, target_mask)
            draft_ious.append(d_iou)
            def_ious.append(w_iou)
            if w_iou > d_iou + 1e-4:
                better += 1
            elif w_iou < d_iou - 1e-4:
                worse += 1
            else:
                same += 1
            # Check outline length preservation
            real_len = sum(ct.length for ct in glyph.contours)
            d_len = sum(ct.length for item in placed for ct in item.part.contours)
            w_len = sum(ct.length for item in warped for ct in item.part.contours)
            if real_len > 0:
                if abs(d_len - real_len) / real_len <= 0.15:
                    len_ok_draft += 1
                if abs(w_len - real_len) / real_len <= 0.15:
                    len_ok_def += 1

        d_arr, w_arr = np.array(draft_ious), np.array(def_ious)
        n = len(d_arr)
        typer.echo(
            f"[{name}] n={n}  "
            f"draft mean={d_arr.mean():.4f} p10={np.percentile(d_arr, 10):.4f}  |  "
            f"deform mean={w_arr.mean():.4f} ({w_arr.mean() - d_arr.mean():+.4f}) "
            f"p10={np.percentile(w_arr, 10):.4f} ({np.percentile(w_arr, 10) - np.percentile(d_arr, 10):+.4f})  |  "
            f"better/worse/same={better}/{worse}/{same}  "
            f"len15%={len_ok_draft}/{n}->{len_ok_def}/{n}"
        )


@app.command()
def gallery(
    model_path: Path = OUT_DIR / "deform_sans.pt",
    out_dir: Path = Path.home() / ".local/share/show/pages/han-compose-neural-deform",
    style: str = "sans",
    limit: int = 36,
) -> None:
    """Render side-by-side crisp SVG gallery of draft vs neural_deform vs real glyph + unencoded IDS."""
    from han_compose import neural_deform as ND

    c = _build_composer(style)
    deformer = ND.Deformer.load(model_path)
    sets = json.loads((ROOT / "data/bench/sets.json").read_text())

    rows = []
    for group in ("tracking", "hard"):
        for ch in sets[group]:
            seq = c.sequences.get(ch)
            glyph = c.font.glyph(ch)
            if not seq or len(seq) <= 1 or glyph is None or compose.SUBTRACT in seq:
                continue
            c.exclude = {ch}
            try:
                placed = c.compose(seq)
                warped = deformer.apply(c, seq, placed)
            except Exception:
                continue
            target_mask = compose.raster([compose.Placed(glyph, glyph.box, glyph.box)], 96)
            d_iou = _iou(compose.raster(placed, 96), target_mask)
            w_iou = _iou(compose.raster(warped, 96), target_mask)
            rows.append(
                (
                    w_iou - d_iou,
                    group,
                    ch,
                    seq,
                    d_iou,
                    w_iou,
                    compose.svg(placed),
                    compose.svg(warped),
                    compose.svg([compose.Placed(glyph, glyph.box, glyph.box)]),
                )
            )

    # Show top improvements, representative middle, and worst regressions
    rows.sort(key=lambda r: r[0], reverse=True)
    top_n = limit // 2
    bot_n = limit // 4
    mid_n = limit - top_n - bot_n
    mid_start = max(0, len(rows) // 2 - mid_n // 2)
    selected = rows[:top_n] + rows[mid_start : mid_start + mid_n] + rows[-bot_n:]

    # Unencoded / open-case IDS sequences
    unencoded_seqs = ["⿰亻哥", "⿻木⿰口口", "⿳安米心", "⿳髟人巾", "⿰扌頑", "⿱𡗜集", "⿴囗吕", "⿰宁字"]
    unencoded_cards = []
    c.exclude = set()
    for seq in unencoded_seqs:
        try:
            placed = c.compose(seq)
            warped = deformer.apply(c, seq, placed)
            unencoded_cards.append((seq, compose.svg(placed), compose.svg(warped)))
        except Exception:
            pass

    out_dir.mkdir(parents=True, exist_ok=True)
    cards_html = []
    for delta, group, ch, seq, d_iou, w_iou, d_svg, w_svg, r_svg in selected:
        cls = "pos" if delta > 0.005 else ("neg" if delta < -0.005 else "flat")
        cards_html.append(
            f'<div class="card {cls}">'
            f'<div class="meta"><b>{html.escape(ch)}</b> <span class="seq">{html.escape(seq)}</span> '
            f'<span class="tag">{group}</span> <span class="delta">{d_iou:.3f} → {w_iou:.3f} ({delta:+.3f})</span></div>'
            f'<div class="trio">'
            f'<figure>{d_svg}<figcaption>draft</figcaption></figure>'
            f'<figure>{w_svg}<figcaption>neural deform</figcaption></figure>'
            f'<figure>{r_svg}<figcaption>Noto Sans</figcaption></figure>'
            f"</div></div>"
        )

    unenc_html = []
    for seq, d_svg, w_svg in unencoded_cards:
        unenc_html.append(
            f'<div class="card">'
            f'<div class="meta"><span class="seq">{html.escape(seq)}</span> <span class="tag">unencoded / open</span></div>'
            f'<div class="duo">'
            f'<figure>{d_svg}<figcaption>draft</figcaption></figure>'
            f'<figure>{w_svg}<figcaption>neural deform</figcaption></figure>'
            f"</div></div>"
        )

    page = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>han-compose Neural Vector Deformer</title>
<style>
  :root {{ color-scheme: light dark; --bg:#fafafa; --card:#fff; --bd:#ddd; --fg:#111; --muted:#666; }}
  @media (prefers-color-scheme: dark) {{ :root {{ --bg:#121212; --card:#1c1c1c; --bd:#333; --fg:#eee; --muted:#aaa; }} }}
  body {{ font-family: system-ui, sans-serif; background:var(--bg); color:var(--fg); margin:24px; }}
  h1, h2 {{ margin: 0 0 12px; }}
  .grid {{ display:grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap:14px; margin-bottom:28px; }}
  .card {{ background:var(--card); border:1px solid var(--bd); border-radius:10px; padding:12px; }}
  .card.pos {{ border-left:4px solid #2e8b57; }}
  .card.neg {{ border-left:4px solid #c94a4a; }}
  .meta {{ font-size:13px; margin-bottom:8px; display:flex; gap:8px; align-items:center; flex-wrap:wrap; }}
  .seq {{ font-family: "Noto Sans CJK JP", sans-serif; color:var(--muted); }}
  .tag {{ font-size:11px; padding:1px 6px; border-radius:4px; background:var(--bd); }}
  .delta {{ margin-left:auto; font-variant-numeric: tabular-nums; }}
  .trio {{ display:grid; grid-template-columns:repeat(3, 1fr); gap:8px; }}
  .duo {{ display:grid; grid-template-columns:repeat(2, 1fr); gap:8px; }}
  figure {{ margin:0; text-align:center; }}
  figure svg {{ width:100%; height:auto; background:#fff; border:1px solid var(--bd); border-radius:6px; fill:#111; }}
  figcaption {{ font-size:11px; color:var(--muted); margin-top:4px; }}
</style></head><body>
<h1>han-compose Bounded Vector Deformation Prototype</h1>
<h2>Unencoded / Open-Case IDS (Draft vs Neural Deform)</h2>
<div class="grid">{''.join(unenc_html)}</div>
<h2>Held-Out Benchmark Sample (Top Gains, Median, Worst Regressions)</h2>
<div class="grid">{''.join(cards_html)}</div>
</body></html>"""
    (out_dir / "index.html").write_text(page, encoding="utf-8")
    typer.echo(f"Wrote gallery to {out_dir / 'index.html'}")


if __name__ == "__main__":
    app()
