"""Fixed-style neural SDF glyph generator + rigid stroke-group vector fitter for han-compose.

Replaces spatial rubber-sheet deformation with two distortion-free outputs from one model:
1. Direct fixed-style neural SDF (`pred_sdf < 0`): synthesizes crisp Noto Sans CJK geometry
   from the composed draft, operand glyphs, and root IDS operator — able to repair bad donor
   shapes, broken connections, and proportions without rubbery curve warping.
2. Rigid stroke-group vector fit (`rigid_fit_placed`): moves (and optionally gently scales)
   each intact han-compose stroke group (`compose._units`) to maximize alignment with the
   predicted target SDF, keeping every Bezier curve and straight bar 100% ruler-straight
   native font geometry.
"""

from __future__ import annotations

import itertools
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

from . import compose as C
from . import neural_deform as ND

SIZE = 128
SDF_CLAMP = 12.0
EM_BOX = (0.0, C.ASCENT - C.EM, C.EM, C.ASCENT)

# Rigid stroke-group search bounds (no curve bending!)
FIT_SIZE = 96
MOVE_SHARE = 0.25
MOVE_UNITS = 28.0
MOVE_STEPS = 2
# Keep scaling very tight (0.94..1.06) so stroke thickness stays uniform.
RIGID_SCALES = (0.94, 1.0, 1.06)


class _ConvBlock(nn.Module):
    def __init__(self, in_ch: int, out_ch: int, op_dim: int) -> None:
        super().__init__()
        self.proj = nn.Conv2d(in_ch, out_ch, 1) if in_ch != out_ch else nn.Identity()
        self.norm1 = nn.GroupNorm(8, in_ch)
        self.conv1 = nn.Conv2d(in_ch, out_ch, 3, padding=1)
        self.norm2 = nn.GroupNorm(8, out_ch)
        self.conv2 = nn.Conv2d(out_ch, out_ch, 3, padding=1)
        self.film = nn.Linear(op_dim, out_ch * 2)

    def forward(self, x: torch.Tensor, op_emb: torch.Tensor) -> torch.Tensor:
        h = self.conv1(F.silu(self.norm1(x)))
        gamma, beta = self.film(op_emb).chunk(2, dim=-1)
        h = self.norm2(h) * (1.0 + gamma[:, :, None, None]) + beta[:, :, None, None]
        h = self.conv2(F.silu(h))
        return self.proj(x) + h


class SDFGenNet(nn.Module):
    """4-level residual U-Net predicting a crisp fixed-style signed distance field (128x128)."""

    def __init__(self, in_channels: int = 6, base_ch: int = 40, op_dim: int = 32) -> None:
        super().__init__()
        c1, c2, c3, c4 = base_ch, base_ch * 2, base_ch * 4, base_ch * 6
        self.op_emb = nn.Embedding(ND.NUM_OPS, op_dim)

        self.stem = nn.Conv2d(in_channels, c1, 3, padding=1)
        self.enc1 = _ConvBlock(c1, c1, op_dim)

        self.down1 = nn.Conv2d(c1, c2, 3, stride=2, padding=1)  # 64
        self.enc2 = _ConvBlock(c2, c2, op_dim)

        self.down2 = nn.Conv2d(c2, c3, 3, stride=2, padding=1)  # 32
        self.enc3 = _ConvBlock(c3, c3, op_dim)

        self.down3 = nn.Conv2d(c3, c4, 3, stride=2, padding=1)  # 16
        self.mid1 = _ConvBlock(c4, c4, op_dim)
        self.mid2 = _ConvBlock(c4, c4, op_dim)

        self.up3 = nn.ConvTranspose2d(c4, c3, 2, stride=2)  # 32
        self.dec3 = _ConvBlock(c3 * 2, c3, op_dim)

        self.up2 = nn.ConvTranspose2d(c3, c2, 2, stride=2)  # 64
        self.dec2 = _ConvBlock(c2 * 2, c2, op_dim)

        self.up1 = nn.ConvTranspose2d(c2, c1, 2, stride=2)  # 128
        self.dec1 = _ConvBlock(c1 * 2, c1, op_dim)

        self.head = nn.Sequential(
            nn.GroupNorm(8, c1),
            nn.SiLU(),
            nn.Conv2d(c1, 1, 3, padding=1),
        )

    def forward(self, x: torch.Tensor, op: torch.Tensor) -> torch.Tensor:
        """Returns predicted clamped SDF in [-SDF_CLAMP, SDF_CLAMP] of shape (B, 1, H, W)."""
        e = self.op_emb(op)
        s1 = self.enc1(self.stem(x), e)
        s2 = self.enc2(self.down1(s1), e)
        s3 = self.enc3(self.down2(s2), e)
        m = self.mid2(self.mid1(self.down3(s3), e), e)

        d3 = self.dec3(torch.cat([self.up3(m), s3], dim=1), e)
        d2 = self.dec2(torch.cat([self.up2(d3), s2], dim=1), e)
        d1 = self.dec1(torch.cat([self.up1(d2), s1], dim=1), e)
        return torch.tanh(self.head(d1)) * SDF_CLAMP


def sdf_loss(pred_sdf: torch.Tensor, target_sdf: torch.Tensor, target_mask: torch.Tensor) -> torch.Tensor:
    """Combined boundary-weighted SDF L1 + multiscale soft-IoU + Eikonal sharpness loss."""
    t_clamped = target_sdf.clamp(-SDF_CLAMP, SDF_CLAMP)
    # Weight pixels near the stroke boundary (|sdf| < 3 px) 3x higher for crisp straight edges.
    near = 1.0 + 2.0 * torch.exp(-(t_clamped.abs() / 2.5))
    l1_sdf = (near * (pred_sdf - t_clamped).abs()).mean() / SDF_CLAMP

    pred_ink = torch.sigmoid(-pred_sdf / 0.6)
    ink_loss = ND.multiscale_ink_loss(pred_ink, target_mask)

    # Eikonal regularizer near the boundary: |grad(sdf)| ~ 1 keeps edges razor-sharp.
    dx = pred_sdf[:, :, :, 1:] - pred_sdf[:, :, :, :-1]
    dy = pred_sdf[:, :, 1:, :] - pred_sdf[:, :, :-1, :]
    grad_mag = torch.sqrt(dx[:, :, :-1, :].pow(2) + dy[:, :, :, :-1].pow(2) + 1e-6)
    band = (t_clamped[:, :, :-1, :-1].abs() < 4.0).float()
    eikonal = (band * (grad_mag - 1.0).pow(2)).sum() / band.sum().clamp_min(1.0)

    return ink_loss + 1.5 * l1_sdf + 0.05 * eikonal


def _rigid_fit_group(item: C.Placed, group: list[C.Contour], score_map: np.ndarray) -> C.Placed:
    """Move (and gently scale) one intact stroke group to align with `score_map` (zero curve bending)."""
    part = C.Part(group)
    src = part.box
    scale = np.array(item.scale)
    centre = np.array([(item.source[0] + item.source[2]) / 2, (item.source[1] + item.source[3]) / 2])
    goal = np.array([(item.target[0] + item.target[2]) / 2, (item.target[1] + item.target[3]) / 2])
    lo = (np.array(src[:2]) - centre) * scale + goal
    hi = (np.array(src[2:]) - centre) * scale + goal
    base = C.Placed(part, src, (lo[0], lo[1], hi[0], hi[1]), item.weight, item.native, item.origin)
    rings = C._rings(part.contours, base.contours())
    if not rings:
        return base
    middle = (lo + hi) / 2
    reach = np.minimum(MOVE_SHARE * (hi - lo), MOVE_UNITS)

    def score(d: np.ndarray, s: np.ndarray) -> float:
        moved = [(r - middle) * s + middle + d for r in rings]
        return float((C.fill(moved, FIT_SIZE, EM_BOX) * score_map).sum())

    steps = np.linspace(-1.0, 1.0, 2 * MOVE_STEPS + 1)
    best, kept = score(np.zeros(2), np.ones(2)), (np.zeros(2), np.ones(2))
    for a, b in itertools.product(steps, steps):
        d = np.array([a, b]) * reach
        val = score(d, np.ones(2))
        if val > best:
            best, kept = val, (d, np.ones(2))
    for sx, sy in itertools.product(RIGID_SCALES, RIGID_SCALES):
        s = np.array([sx, sy])
        val = score(kept[0], s)
        if val > best:
            best, kept = val, (kept[0], s)
    d, s = kept
    new_lo, new_hi = (lo - middle) * s + middle + d, (hi - middle) * s + middle + d
    return C.Placed(part, src, (new_lo[0], new_lo[1], new_hi[0], new_hi[1]), item.weight, item.native, item.origin)


def rigid_fit_placed(placed: list[C.Placed], pred_sdf: np.ndarray) -> list[C.Placed]:
    """Rigidly move/scale each intact stroke group of `placed` against `pred_sdf` (128x128)."""
    sdf_fit = F.interpolate(
        torch.from_numpy(pred_sdf[None, None].astype(np.float32)),
        size=(FIT_SIZE, FIT_SIZE),
        mode="bilinear",
        align_corners=True,
    )[0, 0].numpy()
    # Smooth signed reward: +1 deep inside predicted ink, -1 outside, sharp transition at sdf=0.
    score_map = np.tanh(-sdf_fit / 1.5).astype(np.float32)
    out: list[C.Placed] = []
    for item in placed:
        if item.fixed or item.cut:
            out.append(item)
        else:
            out.extend(_rigid_fit_group(item, group, score_map) for group in C._units(item.part.contours))
    return out


@dataclass
class SDFGenerator:
    """Inference wrapper for a trained SDFGenNet."""

    model: SDFGenNet
    device: torch.device

    @classmethod
    def load(cls, path: Path, device: str | None = None) -> SDFGenerator:
        dev = torch.device(device or ("cuda" if torch.cuda.is_available() else "cpu"))
        ckpt = torch.load(path, map_location=dev, weights_only=True)
        cfg = ckpt.get("config", {})
        model = SDFGenNet(base_ch=cfg.get("base_ch", 40)).to(dev)
        model.load_state_dict(ckpt["state_dict"])
        model.eval()
        return cls(model=model, device=dev)

    @torch.no_grad()
    def predict_sdf(self, composer: C.Composer, sequence: str, placed: list[C.Placed]) -> np.ndarray:
        draft_mask = C.raster(placed, SIZE)
        draft_sdf = ND.signed_distance_field(draft_mask)
        op0, op1 = ND.operands_96(composer, sequence)
        x = ND.make_input_tensor(
            torch.from_numpy(draft_mask.astype(np.float32))[None, None].to(self.device),
            torch.from_numpy(draft_sdf)[None, None].to(self.device),
            torch.from_numpy(op0.astype(np.float32))[None, None].to(self.device),
            torch.from_numpy(op1.astype(np.float32))[None, None].to(self.device),
        )
        op = torch.tensor([ND.op_index(sequence)], dtype=torch.long, device=self.device)
        return self.model(x, op)[0, 0].cpu().numpy()

    def rigid_fit(self, composer: C.Composer, sequence: str, placed: list[C.Placed]) -> tuple[list[C.Placed], np.ndarray]:
        pred_sdf = self.predict_sdf(composer, sequence, placed)
        if C.SUBTRACT in sequence or (sequence and sequence[0] in ("⿼", "⿽")):
            return placed, pred_sdf
        return rigid_fit_placed(placed, pred_sdf), pred_sdf
