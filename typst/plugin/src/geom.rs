//! Outlines as masks, after `js/src/geometry.js` and the composer's raster helpers: placed parts
//! flattened into rings, filled by the nonzero rule at pixel centres, and the measures the composer
//! takes of them (collision, an enclosure's room, a fit inside it, the gaps between facing groups).
use crate::compose::{Box4, Placed};

pub const ASCENT: f64 = 880.0;
pub const EM_BOX: Box4 = [0.0, ASCENT - 1000.0, 1000.0, ASCENT];
/// The least share of its size an enclosed part is fitted at before the walk goes below it.
pub const FIT_FLOOR: f64 = 0.45;

/// Python's `round`: halves go to the even neighbour.
pub fn py_round(x: f64) -> f64 {
    let r = x.round();
    if (x % 1.0).abs() == 0.5 && r % 2.0 != 0.0 { r - 1.0 } else { r }
}

pub fn union(boxes: impl IntoIterator<Item = Box4>) -> Box4 {
    let mut u = [f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY];
    for b in boxes {
        u = [u[0].min(b[0]), u[1].min(b[1]), u[2].max(b[2]), u[3].max(b[3])];
    }
    u
}

pub fn area(b: Box4) -> f64 {
    (b[2] - b[0]).max(0.0) * (b[3] - b[1]).max(0.0)
}

pub fn centre(b: Box4) -> [f64; 2] {
    [(b[0] + b[2]) / 2.0, (b[1] + b[3]) / 2.0]
}

pub fn shrunk(b: Box4, share: f64) -> Box4 {
    let [cx, cy] = centre(b);
    let (hw, hh) = ((b[2] - b[0]) * share / 2.0, (b[3] - b[1]) * share / 2.0);
    [cx - hw, cy - hh, cx + hw, cy + hh]
}

/// The share of `b` lying inside `room`.
pub fn within(b: Box4, room: Box4) -> f64 {
    let w = (b[2].min(room[2]) - b[0].max(room[0])).max(0.0);
    let h = (b[3].min(room[3]) - b[1].max(room[1])).max(0.0);
    w * h / ((b[2] - b[0]) * (b[3] - b[1])).max(1.0)
}

/// Contour commands and points as segments: `M`/`L` one point, `C` three, `Q` an off point and the
/// next on point (an implied start where the run is closed on itself).
pub fn segments(ops: &[(u8, usize, bool)], pts: &[[f64; 2]]) -> Vec<(char, Vec<[f64; 2]>)> {
    let mut out = Vec::new();
    let mut at = 0;
    for &(op, n, implied) in ops {
        if at + n > pts.len() {
            break;
        }
        let mut run: Vec<[f64; 2]> = pts[at..at + n].to_vec();
        at += n;
        match op {
            b'M' => out.push(('M', vec![run[0]])),
            b'L' => out.push(('L', vec![run[0]])),
            b'C' => out.push(('C', run)),
            _ => {
                if implied {
                    let last = *run.last().unwrap();
                    let start = [(last[0] + run[0][0]) / 2.0, (last[1] + run[0][1]) / 2.0];
                    out.push(('M', vec![start]));
                    run.push(start);
                }
                let end = *run.last().unwrap();
                let offs = &run[..run.len() - 1];
                for (k, off) in offs.iter().enumerate() {
                    let to = if k + 1 < offs.len() { [(off[0] + offs[k + 1][0]) / 2.0, (off[1] + offs[k + 1][1]) / 2.0] } else { end };
                    out.push(('Q', vec![*off, to]));
                }
            }
        }
    }
    out
}

/// A contour's points (flat x, y) flattened into a closed polygon, curves in `steps` pieces.
fn ring(ops: &[(u8, usize, bool)], flat: &[f64], steps: usize) -> Vec<f64> {
    let pts: Vec<[f64; 2]> = flat.chunks_exact(2).map(|p| [p[0], p[1]]).collect();
    let mut out = Vec::new();
    let mut last = [0.0, 0.0];
    for (kind, seg) in segments(ops, &pts) {
        match kind {
            'C' => {
                let (one, two, on) = (seg[0], seg[1], seg[2]);
                for s in 1..=steps {
                    let t = s as f64 / steps as f64;
                    let u = 1.0 - t;
                    for k in 0..2 {
                        out.push(u * u * u * last[k] + 3.0 * u * u * t * one[k] + 3.0 * u * t * t * two[k] + t * t * t * on[k]);
                    }
                }
                last = on;
            }
            'Q' => {
                let (off, on) = (seg[0], seg[1]);
                for s in 1..=steps {
                    let t = s as f64 / steps as f64;
                    let u = 1.0 - t;
                    for k in 0..2 {
                        out.push(u * u * last[k] + 2.0 * u * t * off[k] + t * t * on[k]);
                    }
                }
                last = on;
            }
            _ => {
                last = seg[0];
                out.extend(last);
            }
        }
    }
    out
}

/// A placed part's contours as drawn: flat x, y in font units, y up.
pub fn drawn_contours(p: &Placed) -> Vec<Vec<f64>> {
    let sx = (p.target[2] - p.target[0]) / (p.source[2] - p.source[0]).max(1.0);
    let sy = (p.target[3] - p.target[1]) / (p.source[3] - p.source[1]).max(1.0);
    let (cx, cy) = ((p.source[0] + p.source[2]) / 2.0, (p.source[1] + p.source[3]) / 2.0);
    let (gx, gy) = ((p.target[0] + p.target[2]) / 2.0, (p.target[1] + p.target[3]) / 2.0);
    let [wx, wy] = p.weight;
    p.part.contours.iter().map(|c| {
        let mut out = vec![0.0; c.light.len()];
        for i in (0..out.len()).step_by(2) {
            out[i] = (c.light[i] + (c.heavy[i] - c.light[i]) * wx - cx) * sx + gx;
            out[i + 1] = (c.light[i + 1] + (c.heavy[i + 1] - c.light[i + 1]) * wy - cy) * sy + gy;
        }
        out
    }).collect()
}

/// The rings of placed parts, wound as the path draws them.
pub fn group_rings<'p>(group: impl IntoIterator<Item = &'p Placed>, steps: usize) -> Vec<Vec<f64>> {
    let mut out = Vec::new();
    for p in group {
        for (c, flat) in p.part.contours.iter().zip(drawn_contours(p)) {
            let r = ring(&c.ops, &flat, steps);
            if r.len() < 6 {
                continue;
            }
            if p.part.reverse {
                out.push(r.chunks_exact(2).rev().flatten().copied().collect());
            } else {
                out.push(r);
            }
        }
    }
    out
}

/// A size × size mask of `bx` (y up), row 0 at the top, filled by the nonzero rule at pixel centres.
pub fn fill(polys: &[Vec<f64>], size: usize, bx: Box4) -> Vec<u8> {
    let [x0, _, x1, y1] = bx;
    let mut mask = vec![0u8; size * size];
    let dx = (x1 - x0) / size as f64;
    let dy = (bx[3] - bx[1]) / size as f64;
    if polys.is_empty() || !(dx > 0.0 && dy > 0.0) {
        return mask;
    }
    let stride = size + 1;
    let mut delta = vec![0i32; size * stride];
    let mut active = vec![false; size];
    for r in polys {
        let n = r.len() / 2;
        for i in 0..n {
            let j = (i + 1) % n;
            let (ax, ay, bxx, by) = (r[2 * i], r[2 * i + 1], r[2 * j], r[2 * j + 1]);
            if ay == by {
                continue;
            }
            let up = ay < by;
            let (ymin, ymax) = if up { (ay, by) } else { (by, ay) };
            let r0 = ((y1 - ymax) / dy - 0.5).floor().max(0.0) as i64;
            let r1 = ((y1 - ymin) / dy - 0.5).ceil().min(size as f64 - 1.0) as i64;
            if r0 > r1 {
                continue;
            }
            let dir = if up { 1 } else { -1 };
            for row in r0..=r1 {
                let y = y1 - (row as f64 + 0.5) * dy;
                if up { if !(ay <= y && by > y) { continue; } } else if !(ay > y && by <= y) { continue; }
                let x = ax + (y - ay) * (bxx - ax) / (by - ay);
                let mut k = ((x - x0) / dx - 0.5).floor() as i64 + 1;
                k = k.clamp(0, size as i64);
                while (k as usize) < size && x0 + (k as f64 + 0.5) * dx <= x {
                    k += 1;
                }
                while k > 0 && x0 + (k as f64 - 0.5) * dx > x {
                    k -= 1;
                }
                delta[row as usize * stride + k as usize] += dir;
                active[row as usize] = true;
            }
        }
    }
    for row in 0..size {
        if !active[row] {
            continue;
        }
        let mut w = 0;
        for c in 0..size {
            w += delta[row * stride + c];
            if w != 0 {
                mask[row * size + c] = 1;
            }
        }
    }
    mask
}

/// A mask grown by `by` pixels along rows and columns.
pub fn grown(mask: &[u8], size: usize, by: usize) -> Vec<u8> {
    let mut m = mask.to_vec();
    for _ in 0..by {
        let mut g = m.clone();
        for r in 0..size {
            for c in 0..size {
                if m[r * size + c] == 0 {
                    continue;
                }
                if r > 0 { g[(r - 1) * size + c] = 1; }
                if r + 1 < size { g[(r + 1) * size + c] = 1; }
                if c > 0 { g[r * size + c - 1] = 1; }
                if c + 1 < size { g[r * size + c + 1] = 1; }
            }
        }
        m = g;
    }
    m
}

/// The share of `inner`'s ink that `outer`'s covers, at `size` px over `region`.
pub fn collision(outer: &[Placed], inner: &[Placed], region: Box4, size: usize) -> f64 {
    let a = fill(&group_rings(outer, 6), size, region);
    let b = fill(&group_rings(inner, 6), size, region);
    let (mut both, mut total) = (0usize, 0usize);
    for i in 0..a.len() {
        both += (a[i] & b[i]) as usize;
        total += b[i] as usize;
    }
    both as f64 / total.max(1) as f64
}

/// The largest box of white inside `outer`'s ink that has ink on every side `sides` closes
/// (`roomFromInk`), clear of the ink by `ROOM_MARGIN` stems.
pub fn room_from_ink(sides: &str, outer: &[Placed], region: Box4, size: usize, margin_stems: f64, stem: f64, lower_right: bool) -> Option<Box4> {
    let ink = fill(&group_rings(outer, 6), size, region);
    let margin = (py_round(margin_stems * stem / ((region[2] - region[0]) / size as f64)) as i64).max(1) as usize;
    let blocked = grown(&ink, size, margin);
    let s1 = size + 1;
    let mut pre = vec![0i32; s1 * s1];
    for r in 0..size {
        for c in 0..size {
            pre[(r + 1) * s1 + c + 1] = ink[r * size + c] as i32 + pre[r * s1 + c + 1] + pre[(r + 1) * s1 + c] - pre[r * s1 + c];
        }
    }
    let sum = |r0: usize, r1: usize, c0: usize, c1: usize| -> i32 {
        if r1 <= r0 || c1 <= c0 { 0 } else { pre[r1 * s1 + c1] - pre[r0 * s1 + c1] - pre[r1 * s1 + c0] + pre[r0 * s1 + c0] }
    };
    let (mut top, mut bottom, mut left, mut right) = (size as i64, -1i64, size as i64, -1i64);
    for r in 0..size {
        for c in 0..size {
            if ink[r * size + c] == 0 { continue; }
            top = top.min(r as i64);
            bottom = bottom.max(r as i64);
            left = left.min(c as i64);
            right = right.max(c as i64);
        }
    }
    let has = |s: char| sides.contains(s);
    let rows = [if has('T') { 0 } else { top }, if has('B') { size as i64 } else { bottom + 1 }];
    let cols = [if has('L') { 0 } else { left }, if has('R') { size as i64 } else { right + 1 }];
    let mut best: Option<(usize, usize, usize, usize, usize)> = None;
    let mut best_open: Option<(usize, usize, usize, usize, usize)> = None;
    let mut heights = vec![0usize; size];
    let mut row = rows[0];
    while row < rows[1] {
        let rw = row as usize;
        for c in 0..size {
            heights[c] = if blocked[rw * size + c] != 0 { 0 } else { heights[c] + 1 };
        }
        let mut stack: Vec<i64> = Vec::new();
        let mut col = cols[0];
        while col <= cols[1] {
            let h = if col < cols[1] { heights[col as usize] } else { 0 };
            while let Some(&t) = stack.last() {
                if heights[t as usize] < h { break; }
                stack.pop();
                let height = heights[t as usize];
                let l = stack.last().map(|s| s + 1).unwrap_or(cols[0]);
                let width = (col - l) as usize;
                if height == 0 || width == 0 { continue; }
                let (r0, r1, c0, c1) = (rw + 1 - height, rw + 1, l as usize, col as usize);
                let closed = |s: char| match s { 'L' => sum(r0, r1, 0, c0), 'R' => sum(r0, r1, c1, size), 'T' => sum(0, r0, c0, c1), _ => sum(r1, size, c0, c1) };
                if sides.chars().all(|s| closed(s) > 0) {
                    let a = height * width;
                    if best.map(|b| a > b.0).unwrap_or(true) { best = Some((a, r0, r1, c0, c1)); }
                    if lower_right && closed('T') == 0 && closed('L') == 0 && best_open.map(|b| a > b.0).unwrap_or(true) {
                        best_open = Some((a, r0, r1, c0, c1));
                    }
                }
            }
            stack.push(col);
            col += 1;
        }
        row += 1;
    }
    let (_, r0, r1, c0, c1) = best_open.or(best)?;
    let (w, h) = ((region[2] - region[0]) / size as f64, (region[3] - region[1]) / size as f64);
    Some([region[0] + c0 as f64 * w, region[3] - r1 as f64 * h, region[0] + c1 as f64 * w, region[3] - r0 as f64 * h])
}

/// `room` opened out over the sides `op` closes, where it is short of `FIT_FLOOR` of the region.
pub fn held(room: Box4, sides: &str, region: Box4, open_room: f64, size: usize) -> Box4 {
    let (w, h) = ((region[2] - region[0]) / size as f64, (region[3] - region[1]) / size as f64);
    let room2 = (size as f64 * open_room).round();
    let give = |cells: f64| 0f64.max(room2.min((size as f64 * FIT_FLOOR).round() - cells));
    let across = give((room[2] - room[0]) / w);
    let along = give((room[3] - room[1]) / h);
    [
        if sides.contains('L') { region[0].max(room[0] - across * w) } else { room[0] },
        if sides.contains('T') { region[1].max(room[1] - along * h) } else { room[1] },
        if sides.contains('R') { region[2].min(room[2] + across * w) } else { room[2] },
        if sides.contains('B') { region[3].min(room[3] + along * h) } else { room[3] },
    ]
}

/// `inner` moved and scaled together to the largest size at which its ink fits clear of `outer`'s
/// (by `ROOM_MARGIN` stems), nearest where it stands (`fitInside`). Whether a placement was found.
#[allow(clippy::too_many_arguments)]
pub fn fit_inside(outer: &[Placed], inner: &mut [Placed], region: Box4, stem: f64, margin_stems: f64, size: usize, room: Option<Box4>, anchor: Option<[f64; 2]>, bounds: Option<Box4>) -> bool {
    if inner.is_empty() {
        return false;
    }
    let (w, h) = ((region[2] - region[0]) / size as f64, (region[3] - region[1]) / size as f64);
    let margin = (py_round(margin_stems * stem / w.max(h) / 2.0) as i64).max(1) as usize;
    let ink = grown(&fill(&group_rings(outer, 6), size, region), size, margin);
    let b = union(inner.iter().map(|p| p.target));
    let (cx, cy) = ((b[0] + b[2]) / 2.0, (b[1] + b[3]) / 2.0);
    let roomed = match room {
        Some(r) => 1.6f64.min((r[2] - r[0]) / (b[2] - b[0]).max(1.0)).min((r[3] - r[1]) / (b[3] - b[1]).max(1.0)),
        None => 1.6,
    };
    let top = FIT_FLOOR.max(roomed);
    let steps = (top / 0.05 * 0.6).ceil() as usize + 2;
    for s in 0..steps {
        let scale = top - s as f64 * 0.05;
        let (hw, hh) = ((b[2] - b[0]) * scale / 2.0, (b[3] - b[1]) * scale / 2.0);
        let bx = [cx - hw, cy - hh, cx + hw, cy + hh];
        let moved: Vec<Placed> = inner.iter().map(|p| {
            let mut q = p.clone();
            let t = p.target;
            q.target = [cx + (t[0] - cx) * scale, cy + (t[1] - cy) * scale, cx + (t[2] - cx) * scale, cy + (t[3] - cy) * scale];
            q
        }).collect();
        let mask = fill(&group_rings(&moved, 6), size, [bx[0], bx[3] - size as f64 * h, bx[0] + size as f64 * w, bx[3]]);
        let (mut r0, mut r1, mut c0, mut c1) = (size, 0usize, size, 0usize);
        let mut any = false;
        for r in 0..size {
            for c in 0..size {
                if mask[r * size + c] != 0 {
                    any = true;
                    r0 = r0.min(r);
                    r1 = r1.max(r);
                    c0 = c0.min(c);
                    c1 = c1.max(c);
                }
            }
        }
        if !any {
            continue;
        }
        let (mh, mw) = (r1 - r0 + 1, c1 - c0 + 1);
        let cells: Vec<(usize, usize)> = (0..mh).flat_map(|i| (0..mw).map(move |j| (i, j))).filter(|&(i, j)| mask[(r0 + i) * size + c0 + j] != 0).collect();
        let free = |rr: usize, cc: usize| -> bool {
            if let Some(bd) = bounds {
                if region[0] + cc as f64 * w < bd[0] || region[0] + (cc + mw) as f64 * w > bd[2]
                    || region[3] - (rr + mh) as f64 * h < bd[1] || region[3] - rr as f64 * h > bd[3] {
                    return false;
                }
            }
            cells.iter().all(|&(i, j)| ink[(rr + i) * size + cc + j] == 0)
        };
        let [ax, ay] = anchor.unwrap_or([cx, cy]);
        let want_row = (region[3] - (ay + hh)) / h + r0 as f64;
        let want_col = (ax - hw - region[0]) / w + c0 as f64;
        let mut offsets: Vec<(f64, usize, usize)> = Vec::new();
        for rr in 0..=(size - mh) {
            for cc in 0..=(size - mw) {
                offsets.push(((rr as f64 - want_row).powi(2) + (cc as f64 - want_col).powi(2), rr, cc));
            }
        }
        offsets.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap().then(a.1.cmp(&b.1)).then(a.2.cmp(&b.2)));
        let Some(&(_, rr, cc)) = offsets.iter().find(|&&(_, rr, cc)| free(rr, cc)) else { continue };
        let top_edge = region[3] - (rr as f64 - r0 as f64) * h;
        let left = region[0] + (cc as f64 - c0 as f64) * w;
        let (dx, dy) = (left - (cx - hw), top_edge - (cy + hh));
        for p in inner.iter_mut() {
            let t = p.target;
            p.target = [cx + (t[0] - cx) * scale + dx, cy + (t[1] - cy) * scale + dy, cx + (t[2] - cx) * scale + dx, cy + (t[3] - cy) * scale + dy];
        }
        return true;
    }
    false
}

/// The gaps between two neighbouring groups along `axis` at 250 px of the em, per line where both
/// have ink: their median and least, in font units (`facing`).
pub fn facing(a: &[Placed], b: &[Placed], axis: usize) -> Option<(f64, f64)> {
    let size = 250;
    let ma = fill(&group_rings(a, 6), size, EM_BOX);
    let mb = fill(&group_rings(b, 6), size, EM_BOX);
    let mut gaps: Vec<i64> = Vec::new();
    for line in 0..size {
        let (mut last_a, mut first_b) = (-1i64, -1i64);
        for k in 0..size {
            let i = if axis == 0 { line * size + k } else { k * size + line };
            if ma[i] != 0 { last_a = k as i64; }
            if mb[i] != 0 && first_b < 0 { first_b = k as i64; }
        }
        if last_a >= 0 && first_b >= 0 {
            gaps.push(first_b - last_a);
        }
    }
    if gaps.len() < 5 {
        return None;
    }
    gaps.sort();
    let n = gaps.len();
    let median = if n % 2 == 1 { gaps[(n - 1) / 2] as f64 } else { (gaps[n / 2 - 1] + gaps[n / 2]) as f64 / 2.0 };
    Some((median * 1000.0 / size as f64, gaps[0] as f64 * 1000.0 / size as f64))
}

/// A group moved in from its low and high edges along `axis`, together.
pub fn squeeze(group: &mut [Placed], axis: usize, low: f64, high: f64) {
    let lo = group.iter().map(|p| p.target[axis]).fold(f64::INFINITY, f64::min);
    let hi = group.iter().map(|p| p.target[axis + 2]).fold(f64::NEG_INFINITY, f64::max);
    let (new_lo, new_hi) = (lo + low, hi + high);
    let scale = (new_hi - new_lo) / (hi - lo).max(1.0);
    for p in group.iter_mut() {
        let t = p.target;
        p.target[axis] = new_lo + (t[axis] - lo) * scale;
        p.target[axis + 2] = new_lo + (t[axis + 2] - lo) * scale;
    }
}

/// Two neighbouring groups moved `short` apart, each giving up half on its facing side and none
/// more than `most` of its length (`apart`). `a` is the left or upper group.
pub fn apart(a: &mut [Placed], b: &mut [Placed], axis: usize, short: f64, most: f64) {
    let half = short / 2.0;
    let limit = |g: &[Placed]| {
        let hi = g.iter().map(|p| p.target[axis + 2]).fold(f64::NEG_INFINITY, f64::max);
        let lo = g.iter().map(|p| p.target[axis]).fold(f64::INFINITY, f64::min);
        most * (hi - lo)
    };
    // Along x the first group is the left one; along y (up) the upper group is the second.
    if axis == 0 {
        let (la, lb) = (limit(a), limit(b));
        squeeze(a, axis, 0.0, -half.min(la));
        squeeze(b, axis, half.min(lb), 0.0);
    } else {
        let (lb, la) = (limit(b), limit(a));
        squeeze(b, axis, 0.0, -half.min(lb));
        squeeze(a, axis, half.min(la), 0.0);
    }
}

/// How evenly a drawing scales its parts: the least scale any part takes along x or y over the
/// greatest (`evenness`).
pub fn evenness(parts: &[Placed]) -> f64 {
    let mut scales = Vec::new();
    for p in parts {
        for k in 0..2 {
            let length = p.source[k + 2] - p.source[k];
            if length >= 60.0 {
                scales.push((p.target[k + 2] - p.target[k]) / length);
            }
        }
    }
    let least = scales.iter().copied().fold(f64::INFINITY, f64::min);
    let most = scales.iter().copied().fold(f64::NEG_INFINITY, f64::max);
    if !scales.is_empty() && least > 0.0 { least / most } else { 0.0 }
}

/// The 71 shape features of placed parts with `ink` (`shapeFeaturesFromParts`): `(o, f)`.
pub fn shape_features(parts: &[Placed], ink: f64, shape_len: usize) -> Option<(f64, Vec<f64>)> {
    let boxes: Vec<Box4> = parts.iter().map(|p| p.target).filter(|b| b[2] > b[0] && b[3] > b[1]).collect();
    if boxes.is_empty() {
        return None;
    }
    let b = union(boxes);
    let (w, h) = ((b[2] - b[0]).max(1.0), (b[3] - b[1]).max(1.0));
    let o: usize = parts.iter().map(|p| p.part.contours.len()).sum();
    let size = 32;
    let mut mask = vec![0u8; size * size];
    for p in parts {
        let rings = group_rings(std::iter::once(p), 2);
        if rings.is_empty() {
            continue;
        }
        for (i, v) in fill(&rings, size, b).into_iter().enumerate() {
            if v != 0 {
                mask[i] = 1;
            }
        }
    }
    let mut f = vec![1.0, b[0] / 1000.0, b[1] / 1000.0, b[2] / 1000.0, b[3] / 1000.0, ink.max(1.0).ln() / 10.0, (w / h).ln()];
    for br in 0..8 {
        for bc in 0..8 {
            let mut sum = 0;
            for dr in 0..4 {
                for dc in 0..4 {
                    sum += mask[(br * 4 + dr) * size + bc * 4 + dc] as usize;
                }
            }
            f.push(sum as f64 / 16.0);
        }
    }
    f.resize(shape_len, 0.0);
    Some((o as f64, f))
}

/// Per row of the em at `size` px, the rightmost (`side` 0) or leftmost (1) ink column of a group.
pub fn facing_edge(group: &[Placed], side: usize, size: usize) -> Vec<i32> {
    let mask = fill(&group_rings(group, 6), size, EM_BOX);
    (0..size).map(|y| {
        let row = &mask[y * size..(y + 1) * size];
        let found = if side == 0 { row.iter().rposition(|&v| v != 0) } else { row.iter().position(|&v| v != 0) };
        found.map(|x| x as i32).unwrap_or(-1)
    }).collect()
}

/// Row gaps between facing edges, in font units: least, 10th and 25th percentiles, median.
#[derive(Clone, Copy)]
pub struct Gaps {
    pub min: f64,
    pub p10: f64,
    pub p25: f64,
    pub median: f64,
}

fn percentiles(gaps: &mut [f64]) -> Gaps {
    gaps.sort_by(|a, b| a.partial_cmp(b).unwrap());
    let n = gaps.len();
    let pct = |p: f64| {
        let pos = p * (n - 1) as f64;
        let (lo, hi) = (pos.floor() as usize, pos.ceil() as usize);
        gaps[lo] + (gaps[hi] - gaps[lo]) * (pos - lo as f64)
    };
    Gaps { min: gaps[0], p10: pct(0.1), p25: pct(0.25), median: pct(0.5) }
}

pub fn gaps_from_edges(right: &[i32], left: &[i32], size: usize) -> Option<Gaps> {
    let scale = 1000.0 / size as f64;
    let mut gaps: Vec<f64> = right.iter().zip(left).filter(|(r, l)| **r >= 0 && **l >= 0).map(|(r, l)| (l - r) as f64 * scale).collect();
    if gaps.len() < 5 {
        return None;
    }
    Some(percentiles(&mut gaps))
}

/// The gaps once the two groups are moved `push` apart as `apart` moves them.
pub fn post_apart_gaps(right: &[i32], left: &[i32], ba: Box4, bb: Box4, push: f64, squeeze: f64, size: usize) -> Gaps {
    let scale = 1000.0 / size as f64;
    let (aw, bw) = ((ba[2] - ba[0]).max(1.0), (bb[2] - bb[0]).max(1.0));
    let half = push / 2.0;
    let (da, db) = (half.min(squeeze * aw), half.min(squeeze * bw));
    let mut gaps: Vec<f64> = Vec::new();
    for (re, le) in right.iter().zip(left) {
        if *re >= 0 && *le >= 0 {
            let ta = (((*re as f64 + 0.5) * scale - ba[0]) / aw).clamp(0.0, 1.0);
            let tb = ((bb[2] - (*le as f64 + 0.5) * scale) / bw).clamp(0.0, 1.0);
            gaps.push((le - re) as f64 * scale + da * ta + db * tb);
        }
    }
    percentiles(&mut gaps)
}
