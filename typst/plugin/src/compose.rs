//! The composer's first wave, after `js/src/compose.js`: a sequence parsed and its leaves outside
//! the pack expanded by their own sequences, operands laid out by the learned layout, each leaf
//! drawn from the host piece the ranking prefers (or its own glyph), stroke weights balanced, and
//! the outline written as path commands.
use crate::layout::Layout;
use crate::pack::{outlines, Contour, Store};
use serde_json::Value;
use std::rc::Rc;

pub type Box4 = [f64; 4];
const ASCENT: f64 = 880.0;
const WINDING: f64 = -1.0;

#[derive(Clone, Debug)]
pub enum Node {
    Leaf(String),
    Op(String, Vec<Node>),
}

impl Node {
    pub fn key(&self) -> String {
        match self {
            Node::Leaf(s) => s.clone(),
            Node::Op(op, kids) => {
                let mut s = op.clone();
                for k in kids {
                    s.push_str(&k.key());
                }
                s
            }
        }
    }
}

pub struct Part {
    pub contours: Vec<Contour>,
    pub bx: Box4,
    pub reverse: bool,
    pub width: Option<[f64; 2]>,
    pub kindred: bool,
    pub foreign: bool,
    pub ink: f64,
}

pub struct Placed {
    pub part: Rc<Part>,
    pub source: Box4,
    pub target: Box4,
    pub weight: [f64; 2],
    pub native: f64,
}

fn num(v: &Value) -> f64 {
    v.as_f64().unwrap_or(0.0)
}

fn box4(v: &Value) -> Option<Box4> {
    let a = v.as_array()?;
    if a.len() < 4 {
        return None;
    }
    Some([num(&a[0]), num(&a[1]), num(&a[2]), num(&a[3])])
}

fn signed_area(flat: &[f64]) -> f64 {
    let mut sum = 0.0;
    let n = flat.len();
    let mut i = 0;
    while i + 1 < n {
        let j = (i + 2) % n;
        sum += flat[i] * flat[j + 1] - flat[j] * flat[i + 1];
        i += 2;
    }
    sum / 2.0
}

fn make_part(mut contours: Vec<Contour>, bx: Box4, width: Option<[f64; 2]>, kindred: bool, foreign: bool) -> Part {
    for c in contours.iter_mut() {
        // A light master that repeats its first point as its last closes there; the heavy one may not.
        let n = c.light.len();
        let implied_end = c.ops.last().map(|o| o.2).unwrap_or(false);
        if n >= 4 && !implied_end && c.light[0] == c.light[n - 2] && c.light[1] == c.light[n - 1] {
            c.heavy[0] = c.heavy[n - 2];
            c.heavy[1] = c.heavy[n - 1];
        }
    }
    let (mut best, mut sign) = (0.0, 0.0);
    let mut ink = 0.0;
    for c in &contours {
        let a = signed_area(&c.light);
        if a.abs() > best {
            best = a.abs();
            sign = a.signum();
        }
        let n = c.light.len() / 2;
        for i in 0..n {
            let j = (i + 1) % n;
            ink += (c.light[2 * j] - c.light[2 * i]).hypot(c.light[2 * j + 1] - c.light[2 * i + 1]);
        }
    }
    Part { contours, bx, reverse: sign != 0.0 && sign != WINDING, width, kindred, foreign, ink }
}

pub fn fitted(source: Box4, target: Box4, stretch: f64) -> Box4 {
    let sx = (target[2] - target[0]) / (source[2] - source[0]).max(1.0);
    let sy = (target[3] - target[1]) / (source[3] - source[1]).max(1.0);
    let [mut x0, mut y0, mut x1, mut y1] = target;
    if sx > sy * stretch {
        let half = sy * stretch * (source[2] - source[0]) / 2.0;
        let m = (x0 + x1) / 2.0;
        x0 = m - half;
        x1 = m + half;
    } else if sy > sx * stretch {
        let half = sx * stretch * (source[3] - source[1]) / 2.0;
        let m = (y0 + y1) / 2.0;
        y0 = m - half;
        y1 = m + half;
    }
    [x0, y0, x1, y1]
}

fn mapped(b: Box4, frame: Box4, region: Box4) -> Box4 {
    let sx = (region[2] - region[0]) / (frame[2] - frame[0]).max(1.0);
    let sy = (region[3] - region[1]) / (frame[3] - frame[1]).max(1.0);
    [region[0] + (b[0] - frame[0]) * sx, region[1] + (b[1] - frame[1]) * sy, region[0] + (b[2] - frame[0]) * sx, region[1] + (b[3] - frame[1]) * sy]
}

fn stretch_of(s: Box4, t: Box4) -> f64 {
    let sx = (t[2] - t[0]) / (s[2] - s[0]).max(1.0);
    let sy = (t[3] - t[1]) / (s[3] - s[1]).max(1.0);
    (sx / sy).max(sy / sx)
}

fn log_aspect(b: Box4) -> f64 {
    ((b[2] - b[0]).max(1.0) / (b[3] - b[1]).max(1.0)).ln()
}

fn scale_of(p: &Placed) -> [f64; 2] {
    [(p.target[2] - p.target[0]) / (p.source[2] - p.source[0]).max(1.0), (p.target[3] - p.target[1]) / (p.source[3] - p.source[1]).max(1.0)]
}

pub struct Composer<'a> {
    pub store: &'a Store<'a>,
    pub c: &'a Value,
    pub layout: &'a Layout,
    pub unit: f64,
    /// Characters nothing is taken from: neither their glyph nor a piece of them.
    pub exclude: Vec<String>,
}

impl<'a> Composer<'a> {
    fn k(&self, name: &str) -> f64 {
        num(&self.c[name])
    }

    fn arity(&self, ch: &str) -> usize {
        let has = |name: &str| self.c[name].as_array().map(|a| a.iter().any(|x| x.as_str() == Some(ch))).unwrap_or(false);
        if has("BINARY") { 2 } else if has("TERNARY") { 3 } else if has("UNARY") { 1 } else { 0 }
    }

    pub fn parse(&self, text: &str) -> Option<Node> {
        let mut tokens: Vec<String> = Vec::new();
        for ch in text.chars() {
            let c = ch as u32;
            let selector = (0xFE00..=0xFE0F).contains(&c) || (0xE0100..=0xE01EF).contains(&c);
            if selector {
                if let Some(last) = tokens.last_mut() {
                    last.push(ch);
                    continue;
                }
            }
            tokens.push(ch.to_string());
        }
        let mut at = 0;
        let node = self.parse_at(&tokens, &mut at)?;
        if at != tokens.len() {
            return None;
        }
        Some(node)
    }

    fn parse_at(&self, tokens: &[String], at: &mut usize) -> Option<Node> {
        let t = tokens.get(*at)?.clone();
        *at += 1;
        let n = self.arity(&t);
        if n == 0 {
            return Some(Node::Leaf(t));
        }
        let mut kids = Vec::with_capacity(n);
        for _ in 0..n {
            kids.push(self.parse_at(tokens, at)?);
        }
        Some(Node::Op(t, kids))
    }

    pub fn rec(&self, key: &str) -> Option<&'a Value> {
        self.store.get(&format!("r\t{key}")).map(|(v, _)| v)
    }

    fn excluded(&self, key: &str) -> bool {
        self.exclude.iter().any(|e| e == key)
    }

    fn has_glyph(&self, key: &str) -> bool {
        !self.excluded(key) && self.rec(key).map(|r| r.get("G").is_some()).unwrap_or(false)
    }

    /// Leaves the pack draws no glyph for, written as their own sequences down to ones it does.
    pub fn expand(&self, node: Node, depth: usize) -> Node {
        match node {
            Node::Op(op, kids) => Node::Op(op, kids.into_iter().map(|k| self.expand(k, depth)).collect()),
            Node::Leaf(s) => {
                if depth > 12 || self.has_glyph(&s) {
                    return Node::Leaf(s);
                }
                match self.store.sequence(&s).filter(|q| *q != s).and_then(|q| self.parse(&q)) {
                    Some(tree) => self.expand(tree, depth + 1),
                    None => Node::Leaf(s),
                }
            }
        }
    }

    /// A subtree a base character's sequence describes, read as that character.
    fn contracted(&self, node: &Node) -> Option<String> {
        if let Node::Op(..) = node {
            let ch = self.store.described(&node.key())?;
            if self.has_glyph(&ch) {
                return Some(ch);
            }
        }
        None
    }

    pub fn ink(&self, node: &Node) -> f64 {
        if let Some(ch) = self.contracted(node) {
            return self.rec(&ch).map(|r| num(&r["ink"])).unwrap_or(0.0);
        }
        match node {
            Node::Leaf(s) => self.rec(s).map(|r| num(&r["ink"])).unwrap_or(0.0),
            Node::Op(_, kids) => kids.iter().map(|k| self.ink(k)).sum(),
        }
    }

    fn glyph(&self, key: &str) -> Option<Rc<Part>> {
        if self.excluded(key) {
            return None;
        }
        let (r, blob) = self.store.get(&format!("r\t{key}"))?;
        let g = r.get("G")?;
        let bx = box4(&g["b"])?;
        let width = g.get("w").and_then(|w| w.as_array()).filter(|w| w.len() == 2).map(|w| [num(&w[0]), num(&w[1])]);
        Some(Rc::new(make_part(outlines(g, blob, self.unit), bx, width, g.get("k").and_then(|v| v.as_u64()) == Some(1), g.get("f").and_then(|v| v.as_u64()) == Some(1))))
    }

    fn slot(&self, op: &str, i: usize) -> String {
        match self.c["SLOTS"].get(op).and_then(|s| s.as_str()) {
            Some(s) => s.chars().nth(i).map(|c| c.to_string()).unwrap_or_default(),
            None => format!("{op}{i}"),
        }
    }

    fn hosts(&self, key: &str, place: &str) -> Vec<(&'a Value, &'a [u8])> {
        match self.store.get(&format!("h\t{place}\t{key}")) {
            Some((Value::Array(list), blob)) => list.iter().map(|e| (e, blob)).collect(),
            _ => vec![],
        }
    }

    fn outline_count(&self, key: &str) -> usize {
        self.rec(key).and_then(|r| r["G"]["p"].as_array().map(|p| p.len())).unwrap_or(0)
    }

    /// The host piece `ranked` prefers for leaf `key` as operand `index` of `op` among `siblings`,
    /// to fill `bx`; with its host's ink.
    fn ranked(&self, op: &str, index: usize, key: &str, siblings: &[&Node], bx: Box4, is_placed: bool) -> Option<(Rc<Part>, f64)> {
        let place = self.slot(op, index);
        let want: f64 = siblings.iter().map(|n| self.ink(n)).sum();
        let aspect = (bx[2] - bx[0]) / (bx[3] - bx[1]).max(1.0);
        let sibling_keys: Vec<String> = siblings.iter().map(|n| self.contracted(n).unwrap_or_else(|| n.key())).collect();
        let mut candidates: Vec<(&Value, &[u8], bool)> = self.hosts(key, &place).into_iter().map(|(e, b)| (e, b, false)).collect();
        if let Some(kin) = self.c["KIN_PLACES"].get(&place).and_then(|k| k.as_str()) {
            let cap = self.k("KIN_HOSTS") as usize;
            candidates.extend(self.hosts(key, kin).into_iter().take(cap).map(|(e, b)| (e, b, true)));
        }
        struct Row<'v> { not_exact: bool, alien: bool, ratio: f64, depth: f64, e: &'v Value, blob: &'v [u8] }
        let mut rows: Vec<Row> = candidates.into_iter().filter(|(e, _, _)| !self.excluded(e["h"].as_str().unwrap_or(""))).map(|(e, blob, alien)| {
            let ok = e["ok"].as_array();
            let exact = e["j"].as_u64() == Some(1) && e["op"].as_str() == Some(op)
                && ok.map(|ok| ok.len() == sibling_keys.len() && ok.iter().zip(&sibling_keys).all(|(a, b)| a.as_str() == Some(b))).unwrap_or(false);
            let ratio = (num(&e["si"]).max(1.0) / want.max(1.0)).ln().abs();
            Row { not_exact: !exact, alien, ratio, depth: num(&e["d"]), e, blob }
        }).collect();
        let cmp = |a: &Row, b: &Row| (a.not_exact as u8).cmp(&(b.not_exact as u8)).then((a.alien as u8).cmp(&(b.alien as u8)))
            .then(a.ratio.partial_cmp(&b.ratio).unwrap()).then(a.depth.partial_cmp(&b.depth).unwrap());
        rows.sort_by(cmp);
        let limit = if is_placed { 32 } else { 16 };
        let mine: Vec<&Row> = rows.iter().filter(|r| r.e["v"].as_u64() == Some(1)).take(limit).collect();
        let foreign: Vec<&Row> = rows.iter().filter(|r| r.e["v"].as_u64() != Some(1)).take(limit).collect();
        let mut pool: Vec<&Row> = mine.into_iter().chain(foreign).collect();
        pool.sort_by(|a, b| cmp(a, b));
        let stretch_limit = self.k("STRETCH");
        let need = self.outline_count(key);
        let mut found: Vec<(bool, f64, &Row, Box4)> = Vec::new();
        for r in pool {
            let c = &r.e["c"];
            let Some(b) = box4(&c["b"]) else { continue };
            let count = c["p"].as_array().map(|p| p.len()).unwrap_or(0);
            if count == 0 || (r.alien && count != need) {
                continue;
            }
            let shape = (((b[2] - b[0]) / (b[3] - b[1]).max(1.0)) / aspect).ln().abs();
            let size = (((b[2] - b[0]).max(1.0) * (b[3] - b[1]).max(1.0)) / ((bx[2] - bx[0]) * (bx[3] - bx[1])).max(1.0)).ln().abs();
            let s = stretch_of(b, bx);
            let stretch = if s > stretch_limit { 2.0 * (s / stretch_limit).ln() } else { 0.0 };
            let near = if is_placed {
                if c["wh"].as_u64() == Some(1) { (0..4).map(|k| (b[k] - bx[k]).abs()).sum::<f64>() / 4.0 / self.k("PLACED_UNITS") } else { self.k("PLACED_NESTED") }
            } else { 0.0 };
            let score = r.ratio + shape + 0.5 * size + stretch + 0.1 * r.depth + near + self.k("KIN_COST") * (r.alien as u8 as f64)
                + self.k("FOREIGN_COST") * ((r.e["v"].as_u64() != Some(1)) as u8 as f64) + self.k("UNJAPANESE_COST") * ((r.e["j"].as_u64() != Some(1)) as u8 as f64);
            found.push((r.not_exact, score, r, b));
        }
        // A cut far from the shape most of the font's own cuts take is passed over for one nearer it.
        let mut native: Vec<f64> = found.iter().filter(|f| f.2.e["v"].as_u64() == Some(1)).map(|f| log_aspect(f.3)).collect();
        if native.len() >= 3 {
            native.sort_by(|a, b| a.partial_cmp(b).unwrap());
            let m = native.len();
            let consensus = if m % 2 == 1 { native[m / 2] } else { (native[m / 2 - 1] + native[m / 2]) / 2.0 };
            let target = aspect.ln();
            for f in found.iter_mut() {
                let la = log_aspect(f.3);
                if (la - target).abs() > (consensus - target).abs() {
                    f.1 += 0.35 * (la - consensus).abs();
                }
            }
        }
        found.sort_by(|a, b| (a.0 as u8).cmp(&(b.0 as u8)).then(a.1.partial_cmp(&b.1).unwrap()));
        let (_, _, r, b) = found.first()?;
        let c = &r.e["c"];
        let width = c.get("w").and_then(|w| w.as_array()).filter(|w| w.len() == 2).map(|w| [num(&w[0]), num(&w[1])]);
        let part = make_part(outlines(c, r.blob, self.unit), *b, width, c.get("k").and_then(|v| v.as_u64()) == Some(1), c.get("f").and_then(|v| v.as_u64()) == Some(1));
        let host = r.e["h"].as_str().unwrap_or("");
        Some((Rc::new(part), self.rec(host).map(|h| num(&h["ink"])).unwrap_or(0.0)))
    }

    fn face(&self) -> Box4 {
        box4(&self.c["face"]).unwrap_or([0.0, -120.0, 1000.0, 880.0])
    }

    /// The boxes the learned layout gives the two operands of `op`, in the em.
    fn predict(&self, op: &str, kids: &[Node]) -> [Box4; 2] {
        let places = [self.slot(op, 0), self.slot(op, 1)];
        let records: Vec<Option<&Value>> = kids.iter().enumerate().map(|(i, k)| {
            let key = self.contracted(k).unwrap_or_else(|| k.key());
            let rec = self.rec(&key)?;
            if rec.get("u").and_then(|u| u.get(&places[i])).is_some() {
                return Some(rec);
            }
            // A positional form the layout has seen in this place stands for the character.
            for form in rec.get("a").and_then(|a| a.get(&places[i])).and_then(|f| f.as_array()).into_iter().flatten() {
                if let Some(r) = form.as_str().and_then(|f| self.rec(f)) {
                    if r.get("u").and_then(|u| u.get(&places[i])).is_some() {
                        return Some(r);
                    }
                }
            }
            Some(rec)
        }).collect();
        let x = self.layout.features(op, [records[0], records[1]], [&places[0], &places[1]]);
        let (boxes, spread) = self.layout.forward(&x);
        let axis = self.c["AXIS"].get(op).and_then(|a| a.as_u64());
        let usual = |i: usize| records[i].and_then(|r| r.get("u")).and_then(|u| u.get(&places[i])).is_some();
        if let Some(axis) = axis {
            if spread > 55.0 && (!usual(0) || !usual(1)) {
                return self.blend(boxes, self.ink_share(axis as usize, kids), spread);
            }
        }
        boxes
    }

    fn ink_share(&self, axis: usize, kids: &[Node]) -> [Box4; 2] {
        let w0 = self.ink(&kids[0]).max(1.0).sqrt();
        let w1 = self.ink(&kids[1]).max(1.0).sqrt();
        let f = self.face();
        let lo = f[axis];
        let span = f[axis + 2] - lo;
        let gap = 0.04 * span;
        let s0 = (span - gap) * w0 / (w0 + w1);
        if axis == 1 {
            [[f[0], f[3] - s0, f[2], f[3]], [f[0], f[1], f[2], f[3] - s0 - gap]]
        } else {
            [[lo, f[1], lo + s0, f[3]], [lo + s0 + gap, f[1], f[2], f[3]]]
        }
    }

    fn blend(&self, learned: [Box4; 2], share: [Box4; 2], spread: f64) -> [Box4; 2] {
        // `blendByUncertainty`: from a spread of 55 the ink shares take over, wholly at 130.
        let t = ((spread - 55.0) / (130.0 - 55.0)).min(1.0);
        let mut out = learned;
        for i in 0..2 {
            for k in 0..4 {
                out[i][k] = learned[i][k] * (1.0 - t) + share[i][k] * t;
            }
        }
        out
    }

    fn leaf(&self, key: &str, region: Box4, root: bool, out: &mut Vec<Placed>) {
        if let Some(g) = self.glyph(key) {
            let target = if root { g.bx } else { fitted(g.bx, region, self.k("STRETCH")) };
            out.push(Placed { source: g.bx, target, weight: [0.0, 0.0], native: self.ink(&Node::Leaf(key.to_string())), part: g });
        }
    }

    pub fn node(&self, node: &Node, region: Box4, root: bool, out: &mut Vec<Placed>) {
        if let Some(ch) = self.contracted(node) {
            return self.leaf(&ch, region, root, out);
        }
        let (op, kids) = match node {
            Node::Leaf(s) => return self.leaf(s, region, root, out),
            Node::Op(op, kids) => (op.as_str(), kids),
        };
        let face = self.face();
        if kids.len() == 2 && self.layout.ops.iter().any(|o| o == op) {
            let boxes = self.predict(op, kids).map(|b| if root { b } else { mapped(b, face, region) });
            for (i, kid) in kids.iter().enumerate() {
                let siblings: Vec<&Node> = kids.iter().enumerate().filter(|(j, _)| *j != i).map(|(_, k)| k).collect();
                let leaf = match kid {
                    Node::Leaf(s) => Some(s.clone()),
                    _ => self.contracted(kid),
                };
                match leaf {
                    Some(key) => match self.ranked(op, i, &key, &siblings, boxes[i], root) {
                        Some((piece, native)) => {
                            let target = fitted(piece.bx, boxes[i], self.k("STRETCH"));
                            out.push(Placed { source: piece.bx, target, weight: [0.0, 0.0], native, part: piece });
                        }
                        None => self.leaf(&key, boxes[i], false, out),
                    },
                    None => self.node(kid, boxes[i], false, out),
                }
            }
            return;
        }
        if kids.len() == 3 || (kids.len() == 2 && self.c["AXIS"].get(op).is_some()) {
            let axis = self.c["AXIS"].get(op).and_then(|a| a.as_u64()).unwrap_or(0) as usize;
            let weights: Vec<f64> = kids.iter().map(|k| self.ink(k).max(1.0).sqrt()).collect();
            let total: f64 = weights.iter().sum();
            let span = region[axis + 2] - region[axis];
            let gap = 0.04 * span;
            let usable = span - gap * (kids.len() - 1) as f64;
            let mut at = 0.0;
            for (i, kid) in kids.iter().enumerate() {
                let share = usable * weights[i] / total;
                let mut b = region;
                if axis == 0 {
                    b[0] = region[0] + at;
                    b[2] = b[0] + share;
                } else {
                    b[3] = region[3] - at;
                    b[1] = b[3] - share;
                }
                at += share + gap;
                self.node(kid, b, false, out);
            }
            return;
        }
        for kid in kids {
            self.node(kid, region, false, out);
        }
    }

    /// Stroke weights brought to the drawing's density (`Composer.balance` and `even`).
    pub fn balance(&self, group: &mut [Placed]) {
        let curve = |density: f64, axis: usize| num(&self.c["STEM_CURVE"][axis][0]) + num(&self.c["STEM_CURVE"][axis][1]) * density / 1000.0;
        let stem = |axis: usize, k: usize| num(&self.c["stem"][axis][k]);
        let density: f64 = group.iter().map(|p| { let s = scale_of(p); p.part.ink * (s[0] + s[1]) / 2.0 }).sum();
        let ratio = [stem(0, 1) / stem(0, 0) - 1.0, stem(1, 1) / stem(1, 0) - 1.0];
        let powers = self.c["PART_STEMS"].as_array().map(|p| [num(&p[0]), num(&p[1])]);
        let is_static = self.c["STATIC"].as_bool().unwrap_or(false);
        let least = self.k("PART_SCALE_LEAST");
        let growth = self.k("WEIGHT_GROWTH");
        let mut drawn: [Vec<(usize, f64, f64)>; 2] = [vec![], vec![]];
        for (pi, p) in group.iter_mut().enumerate() {
            let scale = scale_of(p);
            let mut target = p.target;
            let mut weight = [0.0; 2];
            let first_width = p.part.width;
            let (kindred, foreign) = (p.part.kindred, p.part.foreign);
            let flat = powers.is_some() && is_static && first_width.is_some() && !kindred && !foreign;
            for axis in 0..2 {
                let extent = p.source[axis + 2] - p.source[axis];
                if extent <= 2.0 * stem(axis, 0) {
                    let width = match powers {
                        Some(pw) => extent * (scale[1 - axis]).max(least).powf(pw[axis]),
                        None => extent * curve(density, axis) / curve(p.native, axis),
                    };
                    let m = (target[axis] + target[axis + 2]) / 2.0;
                    target[axis] = m - width / 2.0;
                    target[axis + 2] = m + width / 2.0;
                    continue;
                }
                if let Some(pw) = powers {
                    let stated = first_width.filter(|_| is_static || kindred || foreign).map(|w| w[axis]);
                    let lift = match stated { Some(s) if foreign => curve(p.native, axis) / s, _ => 1.0 };
                    let mut grown = ratio[axis];
                    if flat {
                        grown = (stem(axis, 1) - stem(axis, 0)) / stated.unwrap();
                    } else if axis == 1 && stated.is_none() && self.k("GROW_Y") != 0.0 {
                        grown = (stem(1, 1) - stem(1, 0)) / curve(p.native, 1);
                    }
                    let at = (scale[axis]).max(least);
                    weight[axis] = growth.min((-0.6f64).max((lift * at.powf(pw[axis] - 1.0) - 1.0) / grown));
                    let base = stated.unwrap_or_else(|| curve(p.native, axis)) * scale[axis];
                    drawn[axis].push((pi, base, grown));
                    continue;
                }
                let own = first_width.map(|w| w[axis]).unwrap_or_else(|| curve(p.native, axis));
                weight[axis] = 1f64.min((-0.6f64).max((curve(density, axis) / (scale[axis] * own) - 1.0) / ratio[axis]));
            }
            p.target = target;
            p.weight = weight;
        }
        if let Some(spread) = self.c["PART_SPREAD"].as_array().map(|s| [num(&s[0]), num(&s[1])]) {
            for axis in 0..2 {
                let parts = &drawn[axis];
                if parts.len() < 2 {
                    continue;
                }
                let widths: Vec<f64> = parts.iter().map(|(i, base, grown)| base * (1.0 + group[*i].weight[axis] * grown)).collect();
                let inks: Vec<f64> = parts.iter().map(|(i, _, _)| { let s = scale_of(&group[*i]); group[*i].part.ink * (s[0] + s[1]) / 2.0 }).collect();
                let total: f64 = inks.iter().sum();
                if widths.iter().any(|w| !(*w > 0.0)) || !(total > 0.0) {
                    continue;
                }
                let common = (widths.iter().zip(&inks).map(|(w, k)| k * w.ln()).sum::<f64>() / total).exp();
                let edge = spread[axis].sqrt();
                for (n, (i, base, grown)) in parts.iter().enumerate() {
                    let held = (common * edge).min((common / edge).max(widths[n]));
                    if held != widths[n] {
                        group[*i].weight[axis] = growth.min((-0.6f64).max((held / base - 1.0) / grown));
                    }
                }
            }
        }
    }
}

fn round1(v: f64) -> f64 {
    (v * 10.0).round() / 10.0
}

/// The group as path commands, y down from the ascent, as `svgPath` writes them.
pub fn path(group: &[Placed]) -> Vec<Value> {
    let mut out = Vec::new();
    for p in group {
        let [sx, sy] = scale_of(p);
        let (cx, cy) = ((p.source[0] + p.source[2]) / 2.0, (p.source[1] + p.source[3]) / 2.0);
        let (gx, gy) = ((p.target[0] + p.target[2]) / 2.0, (p.target[1] + p.target[3]) / 2.0);
        let [wx, wy] = p.weight;
        for c in &p.part.contours {
            let n = c.light.len();
            let mut pts = vec![[0.0f64; 2]; n / 2];
            for i in (0..n).step_by(2) {
                let x = (c.light[i] + (c.heavy[i] - c.light[i]) * wx - cx) * sx + gx;
                let y = (c.light[i + 1] + (c.heavy[i + 1] - c.light[i + 1]) * wy - cy) * sy + gy;
                pts[i / 2] = [x, y];
            }
            let mut segs = segments(&c.ops, &pts);
            if p.part.reverse {
                segs = backwards(&segs);
            }
            for (kind, q) in segs {
                let mut cmd = vec![Value::from(kind.to_string())];
                for pt in q {
                    cmd.push(Value::from(round1(pt[0])));
                    cmd.push(Value::from(round1(ASCENT - pt[1])));
                }
                out.push(Value::Array(cmd));
            }
            out.push(Value::Array(vec![Value::from("Z")]));
        }
    }
    out
}

fn segments(ops: &[(u8, usize, bool)], pts: &[[f64; 2]]) -> Vec<(char, Vec<[f64; 2]>)> {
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

fn backwards(segs: &[(char, Vec<[f64; 2]>)]) -> Vec<(char, Vec<[f64; 2]>)> {
    if segs.is_empty() {
        return vec![];
    }
    let ends: Vec<[f64; 2]> = segs.iter().map(|(k, p)| match k { 'C' => p[2], 'Q' => p[1], _ => p[0] }).collect();
    let mut out = vec![('M', vec![ends[0]]), ('L', vec![*ends.last().unwrap()])];
    for i in (1..segs.len()).rev() {
        let (kind, p) = &segs[i];
        match kind {
            'C' => out.push(('C', vec![p[1], p[0], ends[i - 1]])),
            'Q' => out.push(('Q', vec![p[0], ends[i - 1]])),
            _ => out.push(('L', vec![ends[i - 1]])),
        }
    }
    out
}
