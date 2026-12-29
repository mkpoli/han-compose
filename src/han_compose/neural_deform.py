"""Tree- and draft-conditioned bounded Bézier vector deformation for a fixed font style.

Given a han-compose draft (`list[Placed]`), predicts a smooth, bounded 2D diffeomorphic
displacement field over the em square and applies its forward map directly to every Bézier
control point of every contour. Contours stay closed, topology and stroke inventory are preserved,
and the output is native SVG outlines.

Training supervises the warp differentiably on GPU by sampling the draft's exact signed distance
field through the predicted backward displacement grid and comparing the resulting soft ink against
the real target-font glyph across multiple scales, with smoothness and Jacobian-determinant
regularization so the warp never folds.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

from . import compose as C

#: Root IDS operators encoded for conditioning; anything else maps to the last index.
OPS = "⿰⿱⿲⿳⿴⿵⿶⿷⿸⿹⿺⿻⿼⿽"
NUM_OPS = len(OPS) + 1
#: Raster resolution used by the deformer network and differentiable supervision.
SIZE = 128
#: Control-grid resolution (G × G) for the smooth displacement field.
GRID_SIZE = 16
#: Maximum displacement in normalized [-1, 1] grid coordinates (0.14 = 70 em units on a 1000-unit em).
MAX_DISP = 0.14
#: Em bounding box matching compose.raster.
EM_BOX = (0.0, C.ASCENT - C.EM, C.EM, C.ASCENT)


def op_index(sequence: str) -> int:
    if sequence and sequence[0] in OPS:
        return OPS.index(sequence[0])
    return len(OPS)


def _edt_1d(f: np.ndarray) -> np.ndarray:
    """Exact 1D squared Euclidean distance transform along axis 0 (Felzenszwalb & Huttenlocher)."""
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


def signed_distance_field(mask: np.ndarray) -> np.ndarray:
    """Exact 2D Euclidean signed distance field in pixels (negative inside ink, positive outside)."""
    m = mask.astype(bool)
    if not m.any():
        return np.full(m.shape, float(m.shape[0]), dtype=np.float32)
    if m.all():
        return np.full(m.shape, -float(m.shape[0]), dtype=np.float32)
    inf = np.float32(1e9)
    # Distance to ink (outside -> positive)
    f_out = np.where(m, np.float32(0.0), inf)
    d_out = np.sqrt(_edt_1d(_edt_1d(f_out).T).T)
    # Distance to background (inside -> negative)
    f_in = np.where(~m, np.float32(0.0), inf)
    d_in = np.sqrt(_edt_1d(_edt_1d(f_in).T).T)
    # Shift by 0.5 px so the zero level-set lies cleanly on pixel boundaries.
    return np.where(m, -(d_in - 0.5), d_out - 0.5).astype(np.float32)


class _ResBlock(nn.Module):
    def __init__(self, ch: int, op_dim: int) -> None:
        super().__init__()
        self.norm1 = nn.GroupNorm(8, ch)
        self.conv1 = nn.Conv2d(ch, ch, 3, padding=1)
        self.norm2 = nn.GroupNorm(8, ch)
        self.conv2 = nn.Conv2d(ch, ch, 3, padding=1)
        self.film = nn.Linear(op_dim, ch * 2)

    def forward(self, x: torch.Tensor, op_emb: torch.Tensor) -> torch.Tensor:
        h = self.conv1(F.silu(self.norm1(x)))
        gamma, beta = self.film(op_emb).chunk(2, dim=-1)
        h = self.norm2(h) * (1.0 + gamma[:, :, None, None]) + beta[:, :, None, None]
        h = self.conv2(F.silu(h))
        return x + h


class DeformNet(nn.Module):
    """Predicts a smooth G × G backward displacement grid from the composed draft and operands."""

    def __init__(
        self,
        in_channels: int = 6,
        base_ch: int = 48,
        op_dim: int = 32,
        grid_size: int = GRID_SIZE,
        max_disp: float = MAX_DISP,
    ) -> None:
        super().__init__()
        self.grid_size = grid_size
        self.max_disp = max_disp
        self.op_emb = nn.Embedding(NUM_OPS, op_dim)

        # 128 -> 64 -> 32 -> 16 (matches GRID_SIZE=16 cleanly!)
        self.stem = nn.Conv2d(in_channels, base_ch, 3, padding=1)
        self.b1 = _ResBlock(base_ch, op_dim)

        self.down1 = nn.Conv2d(base_ch, base_ch * 2, 3, stride=2, padding=1)  # 48
        self.b2 = _ResBlock(base_ch * 2, op_dim)

        self.down2 = nn.Conv2d(base_ch * 2, base_ch * 4, 3, stride=2, padding=1)  # 24
        self.b3 = _ResBlock(base_ch * 4, op_dim)

        self.down3 = nn.Conv2d(base_ch * 4, base_ch * 4, 3, stride=2, padding=1)  # 12
        self.b4 = _ResBlock(base_ch * 4, op_dim)
        self.b5 = _ResBlock(base_ch * 4, op_dim)

        # Global context pooling so every grid cell sees whole-glyph balance
        self.global_fc = nn.Sequential(
            nn.Linear(base_ch * 4 + op_dim, base_ch * 4),
            nn.SiLU(),
            nn.Linear(base_ch * 4, base_ch * 4),
        )
        self.b6 = _ResBlock(base_ch * 4, op_dim)

        self.head = nn.Sequential(
            nn.GroupNorm(8, base_ch * 4),
            nn.SiLU(),
            nn.Conv2d(base_ch * 4, 2, 3, padding=1),
        )
        # Zero-init final conv so epoch 0 is the exact identity warp (han-compose draft).
        nn.init.zeros_(self.head[-1].weight)
        nn.init.zeros_(self.head[-1].bias)

    def forward(self, x: torch.Tensor, op: torch.Tensor) -> torch.Tensor:
        """Returns backward displacement grid of shape (B, 2, G, G) in [-max_disp, max_disp]."""
        e = self.op_emb(op)
        h = self.b1(self.stem(x), e)
        h = self.b2(self.down1(h), e)
        h = self.b3(self.down2(h), e)
        h = self.b4(self.down3(h), e)
        h = self.b5(h, e)
        g = self.global_fc(torch.cat([h.mean(dim=(-2, -1)), e], dim=-1))
        h = self.b6(h + g[:, :, None, None], e)
        if h.shape[-1] != self.grid_size or h.shape[-2] != self.grid_size:
            h = F.interpolate(h, size=(self.grid_size, self.grid_size), mode="bilinear", align_corners=True)
        return torch.tanh(self.head(h)) * self.max_disp


def make_base_grid(size: int, device: torch.device, dtype: torch.dtype = torch.float32) -> torch.Tensor:
    """Normalized [-1, 1] sampling grid of shape (1, size, size, 2) with (x, y) order."""
    lin = torch.linspace(-1.0, 1.0, size, device=device, dtype=dtype)
    yy, xx = torch.meshgrid(lin, lin, indexing="ij")
    return torch.stack([xx, yy], dim=-1).unsqueeze(0)


def make_input_tensor(
    draft_mask: torch.Tensor,
    draft_sdf: torch.Tensor,
    op0_mask: torch.Tensor,
    op1_mask: torch.Tensor,
) -> torch.Tensor:
    """Build (B, 6, H, W) input tensor: draft, clamped SDF, two operands, and CoordConv (x, y)."""
    b, _, h, w = draft_mask.shape
    # Normalize SDF by ~16 px at 128x128
    sdf_norm = (draft_sdf / 16.0).clamp(-1.0, 1.0)
    grid = make_base_grid(h, draft_mask.device, draft_mask.dtype).permute(0, 3, 1, 2).expand(b, -1, -1, -1)
    return torch.cat([draft_mask, sdf_norm, op0_mask, op1_mask, grid], dim=1)


def warp_sdf(draft_sdf: torch.Tensor, disp_grid: torch.Tensor, tau: float = 0.75) -> tuple[torch.Tensor, torch.Tensor]:
    """Differentiably warp draft_sdf (B, 1, H, W) by backward disp_grid (B, 2, G, G).

    Returns (soft_ink, full_disp) where full_disp is (B, 2, H, W).
    """
    b, _, h, w = draft_sdf.shape
    full_disp = F.interpolate(disp_grid, size=(h, w), mode="bicubic", align_corners=True)
    base = make_base_grid(h, draft_sdf.device, draft_sdf.dtype).expand(b, -1, -1, -1)
    sample_grid = base + full_disp.permute(0, 2, 3, 1)
    warped = F.grid_sample(draft_sdf, sample_grid, mode="bilinear", padding_mode="border", align_corners=True)
    ink = torch.sigmoid(-warped / tau)
    return ink, full_disp


def deformation_regularizers(disp_grid: torch.Tensor) -> dict[str, torch.Tensor]:
    """Smoothness, bending energy, magnitude, and Jacobian determinant barrier on disp_grid (B, 2, G, G)."""
    # Grid spacing in normalized [-1, 1] coordinates
    g = disp_grid.shape[-1]
    step = 2.0 / (g - 1)
    dx = (disp_grid[:, :, :, 1:] - disp_grid[:, :, :, :-1]) / step
    dy = (disp_grid[:, :, 1:, :] - disp_grid[:, :, :-1, :]) / step

    smooth = (dx * dx).mean() + (dy * dy).mean()
    # Second-order bending energy
    dxx = dx[:, :, :, 1:] - dx[:, :, :, :-1]
    dyy = dy[:, :, 1:, :] - dy[:, :, :-1, :]
    bend = (dxx * dxx).mean() + (dyy * dyy).mean()
    mag = (disp_grid * disp_grid).mean()

    # Jacobian of q -> q + v(q) on interior cell centers:
    # J = [[1 + dvx/dx, dvx/dy], [dvy/dx, 1 + dvy/dy]]
    dvx_dx = 0.5 * (dx[:, 0, :-1, :] + dx[:, 0, 1:, :])
    dvy_dx = 0.5 * (dx[:, 1, :-1, :] + dx[:, 1, 1:, :])
    dvx_dy = 0.5 * (dy[:, 0, :, :-1] + dy[:, 0, :, 1:])
    dvy_dy = 0.5 * (dy[:, 1, :, :-1] + dy[:, 1, :, 1:])
    det = (1.0 + dvx_dx) * (1.0 + dvy_dy) - dvx_dy * dvy_dx
    # Penalize folding or extreme compression (det < 0.45) and extreme stretching (det > 2.2)
    det_loss = F.relu(0.45 - det).pow(2).mean() + F.relu(det - 2.2).pow(2).mean()
    return {"smooth": smooth, "bend": bend, "mag": mag, "det": det_loss}


def multiscale_ink_loss(pred_ink: torch.Tensor, target_mask: torch.Tensor) -> torch.Tensor:
    """Multiscale soft-IoU + L1 loss at 128, 64, 32, 16 px."""
    total = pred_ink.new_tensor(0.0)
    p, t = pred_ink, target_mask
    weights = (1.0, 0.5, 0.25, 0.125)
    for w in weights:
        inter = (p * t).sum(dim=(-2, -1))
        union = (p + t - p * t).sum(dim=(-2, -1)).clamp_min(1e-6)
        soft_iou = 1.0 - (inter / union).mean()
        l1 = F.l1_loss(p, t)
        total = total + w * (soft_iou + 0.5 * l1)
        p = F.avg_pool2d(p, 2)
        t = F.avg_pool2d(t, 2)
    return total / sum(weights)


def _eval_disp_np(disp_grid: np.ndarray, pts_norm: np.ndarray) -> np.ndarray:
    """Evaluate backward displacement field (2, G, G) at normalized [-1, 1] points (N, 2) via bicubic torch."""
    if len(pts_norm) == 0:
        return np.zeros_like(pts_norm)
    dg = torch.from_numpy(disp_grid[None]).float()  # (1, 2, G, G)
    # Upsample to 96x96 bicubic to match exact training interpolation, then bilinear-sample at pts_norm.
    full = F.interpolate(dg, size=(SIZE, SIZE), mode="bicubic", align_corners=True)
    grid = torch.from_numpy(pts_norm[None, None, :, :]).float()  # (1, 1, N, 2)
    out = F.grid_sample(full, grid, mode="bilinear", padding_mode="border", align_corners=True)
    return out[0, :, 0, :].T.numpy()


def warp_em_points(pts: np.ndarray, disp_grid: np.ndarray, iters: int = 6) -> np.ndarray:
    """Apply the forward diffeomorphic warp corresponding to backward `disp_grid` (2, G, G) to em points (N, 2).

    In training, output pixel q reads draft coordinate p = q + v(q).
    Therefore, a draft Bézier control point p maps to output point q solving q + v(q) = p,
    found via fixed-point iteration q_{k+1} = p - v(q_k).
    """
    if len(pts) == 0:
        return pts.copy()
    x0, y0, x1, y1 = EM_BOX
    # Match compose.raster pixel center coordinates:
    # row 0 is y1 - 0.5*dy, row H-1 is y0 + 0.5*dy; col 0 is x0 + 0.5*dx, col W-1 is x1 - 0.5*dx.
    dx = (x1 - x0) / SIZE
    dy = (y1 - y0) / SIZE
    cx0, cx1 = x0 + 0.5 * dx, x1 - 0.5 * dx
    cy_top, cy_bot = y1 - 0.5 * dy, y0 + 0.5 * dy

    px = 2.0 * (pts[:, 0] - cx0) / (cx1 - cx0) - 1.0
    # Image y runs top (-1) to bottom (+1), while em y runs top (cy_top) to bottom (cy_bot).
    py = 2.0 * (cy_top - pts[:, 1]) / (cy_top - cy_bot) - 1.0
    p_norm = np.stack([px, py], axis=-1).astype(np.float32)

    q = p_norm.copy()
    for _ in range(iters):
        q = p_norm - _eval_disp_np(disp_grid, q)

    out_x = cx0 + 0.5 * (q[:, 0] + 1.0) * (cx1 - cx0)
    out_y = cy_top - 0.5 * (q[:, 1] + 1.0) * (cy_top - cy_bot)
    return np.stack([out_x, out_y], axis=-1).astype(np.float64)


def deform_placed(placed: list[C.Placed], disp_grid: np.ndarray) -> list[C.Placed]:
    """Warp every Bézier control point of `placed` by `disp_grid` (2, G, G), returning native Placed outlines."""
    out: list[C.Placed] = []
    for item in placed:
        new_contours: list[C.Contour] = []
        for contour, pts in zip(item.part.contours, item.contours()):
            wpts = warp_em_points(pts, disp_grid)
            new_contours.append(C.Contour(contour.ops, wpts, wpts, None))
        if not new_contours:
            continue
        part = C.Part(new_contours)
        out.append(
            C.Placed(
                part=part,
                source=part.box,
                target=part.box,
                weight=(0.0, 0.0),
                native=item.native,
                origin=item.origin,
                cut=item.cut,
                fixed=item.fixed,
            )
        )
    return out


def operands_96(composer: C.Composer, sequence: str) -> tuple[np.ndarray, np.ndarray]:
    """Two root operands rasterized at SIZE × SIZE in their learned layout boxes (blank if unavailable)."""
    blank = (np.zeros((SIZE, SIZE), bool), np.zeros((SIZE, SIZE), bool))
    try:
        tree = C.parse(sequence)
    except ValueError:
        return blank
    if not isinstance(tree, tuple) or len(tree) != 3 or composer.layout is None or tree[0] not in composer.layout.ops:
        return blank
    tested = next(iter(composer.exclude)) if len(composer.exclude) == 1 else None
    boxes = composer.layout.predict(composer, tree[0], [C.key(n) for n in tree[1:]], tested)
    masks = []
    for node, box in zip(tree[1:], boxes):
        k = C.key(node)
        name = k if len(k) == 1 else composer.by_sequence.get(k)
        glyph = composer.font.glyph(name) if name else None
        try:
            parts = [C.Placed(glyph, glyph.box, tuple(box))] if glyph is not None else composer._plain._node(node, tuple(box))
        except LookupError:
            parts = []
        masks.append(C.raster(parts, SIZE))
    return masks[0], masks[1]


@dataclass
class Deformer:
    """Inference wrapper for a trained DeformNet."""

    model: DeformNet
    device: torch.device

    @classmethod
    def load(cls, path: Path, device: str | None = None) -> Deformer:
        dev = torch.device(device or ("cuda" if torch.cuda.is_available() else "cpu"))
        ckpt = torch.load(path, map_location=dev, weights_only=True)
        cfg = ckpt.get("config", {})
        model = DeformNet(
            base_ch=cfg.get("base_ch", 48),
            grid_size=cfg.get("grid_size", GRID_SIZE),
            max_disp=cfg.get("max_disp", MAX_DISP),
        ).to(dev)
        model.load_state_dict(ckpt["state_dict"])
        model.eval()
        return cls(model=model, device=dev)

    @torch.no_grad()
    def predict_grid(self, composer: C.Composer, sequence: str, placed: list[C.Placed]) -> np.ndarray:
        draft_mask = C.raster(placed, SIZE)
        draft_sdf = signed_distance_field(draft_mask)
        op0, op1 = operands_96(composer, sequence)
        x = make_input_tensor(
            torch.from_numpy(draft_mask.astype(np.float32))[None, None].to(self.device),
            torch.from_numpy(draft_sdf)[None, None].to(self.device),
            torch.from_numpy(op0.astype(np.float32))[None, None].to(self.device),
            torch.from_numpy(op1.astype(np.float32))[None, None].to(self.device),
        )
        op = torch.tensor([op_index(sequence)], dtype=torch.long, device=self.device)
        return self.model(x, op)[0].cpu().numpy()

    def apply(self, composer: C.Composer, sequence: str, placed: list[C.Placed]) -> list[C.Placed]:
        if C.SUBTRACT in sequence:
            return placed
        grid = self.predict_grid(composer, sequence, placed)
        return deform_placed(placed, grid)
