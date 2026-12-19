//! The composer's first wave, after `js/src/compose.js`: a sequence parsed and its leaves outside
//! the pack expanded by their own sequences, operands laid out by the learned layout, each leaf
//! drawn from the host piece the ranking prefers (or its own glyph), stroke weights balanced, and
//! the outline written as path commands.
use crate::geom::{self, segments};
use crate::layout::Layout;
use crate::pack::{outlines, Contour, Store};
use serde_json::Value;
use std::cell::RefCell;
use std::collections::{HashMap, HashSet};
use std::rc::Rc;

pub type Box4 = [f64; 4];
const ASCENT: f64 = 880.0;
const WINDING: f64 = -1.0;
/// Covers: under one, a child whose own glyph fits is drawn from it.
const COVERS: [&str; 4] = ["宀", "冖", "穴", "雨"];
/// Middles of a stack of three that keep their band.
const ENCLOSED_MIDDLE: [&str; 8] = ["口", "日", "田", "目", "罒", "回", "囗", "曰"];
/// A middle glyph no wider than this share of its height is whole in its band.
const MIDDLE_FLAT: f64 = 1.5;
/// An enclosed middle wider than this share of its height is a bar, not narrowed.
const BAR_ASPECT: f64 = 5.0;
/// The share of the row an enclosed middle band keeps across.
const MIDDLE_ACROSS: f64 = 0.72;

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

#[derive(Clone)]
pub struct Placed {
    pub part: Rc<Part>,
    /// What the part was drawn from, as the JS composer names it (`glyph 木`, `learned 林`).
    pub origin: String,
    pub source: Box4,
    pub target: Box4,
    pub weight: [f64; 2],
    pub native: f64,
    /// The donor's overlap with the part above it in a stack (`g`), where it has one.
    pub gap: Option<f64>,
    /// Which part this is, once `space` has measured it (0 before).
    pub id: u32,
}

/// Two neighbouring groups `space` measured along an axis, by their parts' ids.
pub type Spaced = (usize, Vec<u32>, Vec<u32>);

/// A host piece chosen for an operand, with what its entry says of where the host drew it.
pub struct Hosted {
    pub piece: Rc<Part>,
    pub native: f64,
    pub host: String,
    pub score: f64,
    pub own: bool,
    pub whole: bool,
    pub op: Option<String>,
    pub index: Option<usize>,
    pub gap: Option<f64>,
}

#[derive(Clone)]
pub struct Row<'v> {
    not_exact: bool,
    alien: bool,
    ratio: f64,
    depth: f64,
    e: &'v Value,
    blob: &'v [u8],
}

fn points_box(flat: &[f64]) -> Box4 {
    let mut b = [f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY];
    for p in flat.chunks_exact(2) {
        b = [b[0].min(p[0]), b[1].min(p[1]), b[2].max(p[0]), b[3].max(p[1])];
    }
    b
}

/// A record with a measured shape merged over it.
fn merged(base: Option<&Value>, measured: Option<&Value>) -> Option<Value> {
    match (base, measured) {
        (_, None) => base.cloned(),
        (None, Some(m)) => Some(m.clone()),
        (Some(b), Some(m)) => {
            let mut out = b.clone();
            if let (Some(o), Some(m)) = (out.as_object_mut(), m.as_object()) {
                for (k, v) in m {
                    o.insert(k.clone(), v.clone());
                }
            }
            Some(out)
        }
    }
}

/// An enclosed middle band narrowed to `MIDDLE_ACROSS` of the row (`narrowMiddleBand`).
fn narrow_middle_band(group: &mut [Placed], region: Box4) {
    if group.is_empty() {
        return;
    }
    let b = geom::union(group.iter().map(|p| p.target));
    let (w, h) = (b[2] - b[0], b[3] - b[1]);
    if !(w > 0.0 && h > 0.0) || w > BAR_ASPECT * h {
        return;
    }
    let want = (region[2] - region[0]) * MIDDLE_ACROSS;
    if want >= w {
        return;
    }
    let m = (region[0] + region[2]) / 2.0;
    let to = [m - want / 2.0, b[1], m + want / 2.0, b[3]];
    for p in group.iter_mut() {
        p.target = mapped(p.target, b, to);
    }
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
    /// Shape records measured for compound operands, by key.
    pub subtrees: RefCell<HashMap<String, Option<Value>>>,
    pub probing: RefCell<HashSet<String>>,
    /// Neighbouring groups `space` measured, by part ids, for `clear`.
    pub spaced: RefCell<Vec<Spaced>>,
    pub serial: std::cell::Cell<u32>,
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

    /// The forms `key` is written in `place`: itself, then the positional forms its record names.
    fn alternatives(&self, key: &str, place: &str) -> Vec<String> {
        let mut out = vec![key.to_string()];
        if let Some(forms) = self.rec(key).and_then(|r| r.get("a")).and_then(|a| a.get(place)).and_then(|f| f.as_array()) {
            for f in forms.iter().filter_map(|f| f.as_str()) {
                if !out.iter().any(|o| o == f) {
                    out.push(f.to_string());
                }
            }
        }
        out
    }

    /// Whether the face draws `ch` itself.
    fn own(&self, ch: &str) -> bool {
        self.rec(ch).and_then(|r| r.get("G")).and_then(|g| g.get("v")).and_then(|v| v.as_u64()) == Some(1)
    }

    /// The host pieces for leaf `key` as operand `index` of `op` among `siblings`, to fill `bx`, best
    /// first (`ranked`): each written form of the key in turn until one has a usable cut.
    fn ranked(&self, op: &str, index: usize, key: &str, siblings: &[&Node], bx: Box4, is_placed: bool) -> Vec<Hosted> {
        let place = self.slot(op, index);
        let facing = self.c["FACING_PLACES"].get(&place).and_then(|f| f.as_str()).map(|s| s.to_string());
        for written in self.alternatives(key, &place) {
            let mut candidates: Vec<(&Value, &[u8], bool)> = self.hosts(&written, &place).into_iter().map(|(e, b)| (e, b, false)).collect();
            if let Some(kin) = self.c["KIN_PLACES"].get(&place).and_then(|k| k.as_str()) {
                let cap = self.k("KIN_HOSTS") as usize;
                candidates.extend(self.hosts(&written, kin).into_iter().take(cap).map(|(e, b)| (e, b, true)));
            }
            let mut found = self.weighed(op, &written, siblings, bx, is_placed, candidates, false);
            if let Some(facing) = &facing {
                if !found.is_empty() && !found.iter().any(|f| f.2.e["v"].as_u64() == Some(1)) {
                    let cap = self.k("KIN_HOSTS") as usize;
                    let more: Vec<(&Value, &[u8], bool)> = self.hosts(&written, facing).into_iter().filter(|(e, _)| e["v"].as_u64() == Some(1)).take(cap).map(|(e, b)| (e, b, true)).collect();
                    found.extend(self.weighed(op, &written, siblings, bx, is_placed, more, true));
                    let local: Vec<_> = found.iter().filter(|f| f.2.e["v"].as_u64() == Some(1) && f.2.e["j"].as_u64() == Some(1)).cloned().collect();
                    if !local.is_empty() {
                        found = local;
                    }
                }
            }
            if self.enclosing_op(op) && self.own(key) && !found.is_empty() && !found.iter().any(|f| f.2.e["v"].as_u64() == Some(1)) {
                return vec![];
            }
            if found.is_empty() {
                continue;
            }
            // A cut far from the shape most of the font's own cuts take is passed over for one nearer it.
            let aspect = (bx[2] - bx[0]) / (bx[3] - bx[1]).max(1.0);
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
            return found.into_iter().map(|(_, score, r, b)| {
                let c = &r.e["c"];
                let width = c.get("w").and_then(|w| w.as_array()).filter(|w| w.len() == 2).map(|w| [num(&w[0]), num(&w[1])]);
                let part = make_part(outlines(c, r.blob, self.unit), b, width, c.get("k").and_then(|v| v.as_u64()) == Some(1), c.get("f").and_then(|v| v.as_u64()) == Some(1));
                let host = r.e["h"].as_str().unwrap_or("").to_string();
                Hosted {
                    piece: Rc::new(part),
                    native: self.rec(&host).map(|h| num(&h["ink"])).unwrap_or(0.0),
                    score,
                    own: r.e["v"].as_u64() == Some(1),
                    whole: r.e["wh"].as_u64() == Some(1),
                    op: r.e["op"].as_str().map(|s| s.to_string()),
                    index: r.e["i"].as_u64().map(|i| i as usize),
                    gap: r.e["g"].as_f64(),
                    host,
                }
            }).collect();
        }
        vec![]
    }

    /// The candidates `ranked` weighs for one written form, scored (`weighed`).
    #[allow(clippy::too_many_arguments)]
    fn weighed<'v>(&self, op: &str, written: &str, siblings: &[&Node], bx: Box4, is_placed: bool, candidates: Vec<(&'v Value, &'v [u8], bool)>, facing: bool) -> Vec<(bool, f64, Row<'v>, Box4)> {
        let want: f64 = siblings.iter().map(|n| self.ink(n)).sum();
        let aspect = (bx[2] - bx[0]) / (bx[3] - bx[1]).max(1.0);
        let sibling_keys: Vec<String> = siblings.iter().map(|n| self.contracted(n).unwrap_or_else(|| n.key())).collect();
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
        let mine: Vec<Row> = rows.iter().filter(|r| r.e["v"].as_u64() == Some(1)).take(limit).cloned().collect();
        let foreign: Vec<Row> = rows.iter().filter(|r| r.e["v"].as_u64() != Some(1)).take(limit).cloned().collect();
        let mut pool: Vec<Row> = mine.into_iter().chain(foreign).collect();
        pool.sort_by(cmp);
        let stretch_limit = self.k("STRETCH");
        let need = self.outline_count(written);
        let mut found = Vec::new();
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
                if c["wh"].as_u64() == Some(1) && !facing { (0..4).map(|k| (b[k] - bx[k]).abs()).sum::<f64>() / 4.0 / self.k("PLACED_UNITS") } else { self.k("PLACED_NESTED") }
            } else { 0.0 };
            let score = r.ratio + shape + 0.5 * size + stretch + 0.1 * r.depth + near + self.k("KIN_COST") * (r.alien as u8 as f64)
                + self.k("FOREIGN_COST") * ((r.e["v"].as_u64() != Some(1)) as u8 as f64) + self.k("UNJAPANESE_COST") * ((r.e["j"].as_u64() != Some(1)) as u8 as f64);
            found.push((r.not_exact, score, r, b));
        }
        found
    }

    /// The host piece for operand `index` of `op` (`host`): the best ranked, unless the operand's own
    /// glyph changes its proportions less where the best cut is stretched past `STRETCH`.
    fn host(&self, op: &str, index: usize, child: &Node, siblings: &[&Node], bx: Box4, is_placed: bool) -> Option<Hosted> {
        let key = match child {
            Node::Leaf(s) => s.clone(),
            _ => self.contracted(child)?,
        };
        let best = self.ranked(op, index, &key, siblings, bx, is_placed).into_iter().next()?;
        if self.axis(op).is_some() && !self.excluded(&key) {
            if let Some(own) = self.glyph(&key) {
                let limit = self.k("STRETCH");
                let hs = stretch_of(best.piece.bx, bx);
                if hs > limit {
                    let os = stretch_of(own.bx, bx);
                    if os <= limit && os < hs {
                        return None;
                    }
                }
            }
        }
        Some(best)
    }

    fn face(&self) -> Box4 {
        box4(&self.c["face"]).unwrap_or([0.0, -120.0, 1000.0, 880.0])
    }

    fn axis(&self, op: &str) -> Option<usize> {
        self.c["AXIS"].get(op).and_then(|a| a.as_u64()).map(|a| a as usize)
    }

    fn sides(&self, op: &str) -> Option<&'a str> {
        self.c["ENCLOSE"].get(op).and_then(|s| s.as_str())
    }

    fn enclosing_op(&self, op: &str) -> bool {
        self.sides(op).is_some()
    }

    fn listed(&self, name: &str, op: &str) -> bool {
        self.c[name].as_array().map(|a| a.iter().any(|x| x.as_str() == Some(op))).unwrap_or(false)
    }

    fn stem(&self) -> f64 {
        num(&self.c["stem"][0][0])
    }

    /// A compound operand's shape record, measured from its own drawing where the pack has none
    /// (`subtreeRecord`).
    fn subtree(&self, child: &Node, base: Option<&'a Value>) -> Option<Value> {
        if base.and_then(|b| b.get("f")).is_some() || !matches!(child, Node::Op(..)) {
            return base.cloned();
        }
        let key = child.key();
        if let Some(known) = self.subtrees.borrow().get(&key) {
            return merged(base, known.as_ref());
        }
        if !self.probing.borrow_mut().insert(key.clone()) {
            return base.cloned();
        }
        let spaced = self.spaced.borrow().len();
        let parts = self.node(child, self.face(), false);
        self.spaced.borrow_mut().truncate(spaced);
        let measured = geom::shape_features(&parts, self.ink(child), self.layout.shape).map(|(o, f)| serde_json::json!({ "o": o, "f": f }));
        self.probing.borrow_mut().remove(&key);
        self.subtrees.borrow_mut().insert(key, measured.clone());
        merged(base, measured.as_ref())
    }

    /// The boxes the learned layout gives the two operands of `op`, in the em.
    fn predict(&self, op: &str, kids: &[Node]) -> [Box4; 2] {
        let places = [self.slot(op, 0), self.slot(op, 1)];
        let base: Vec<Option<&'a Value>> = kids.iter().enumerate().map(|(i, k)| {
            let key = self.contracted(k).unwrap_or_else(|| k.key());
            let rec = self.rec(&key);
            if rec.and_then(|r| r.get("u")).and_then(|u| u.get(&places[i])).is_some() {
                return rec;
            }
            // A positional form the layout has seen in this place stands for the character.
            for form in rec.and_then(|r| r.get("a")).and_then(|a| a.get(&places[i])).and_then(|f| f.as_array()).into_iter().flatten() {
                if let Some(r) = form.as_str().and_then(|f| self.rec(f)) {
                    if r.get("u").and_then(|u| u.get(&places[i])).is_some() {
                        return Some(r);
                    }
                }
            }
            rec
        }).collect();
        let records: Vec<Option<Value>> = kids.iter().enumerate().map(|(i, k)| {
            if self.contracted(k).is_some() { base[i].cloned() } else { self.subtree(k, base[i]) }
        }).collect();
        let x = self.layout.features(op, [records[0].as_ref(), records[1].as_ref()], [&places[0], &places[1]]);
        let (boxes, spread) = self.layout.forward(&x);
        let usual = |i: usize| records[i].as_ref().and_then(|r| r.get("u")).and_then(|u| u.get(&places[i])).is_some();
        if let Some(axis) = self.axis(op) {
            if spread > 55.0 && (!usual(0) || !usual(1)) {
                return self.blend(boxes, self.ink_share(axis, kids), spread);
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

    /// `part` drawn into `target` without changing its proportions past `STRETCH` (`place`).
    fn place(&self, part: Rc<Part>, target: Box4, native: f64, origin: String) -> Placed {
        Placed { source: part.bx, target: fitted(part.bx, target, self.k("STRETCH")), weight: [0.0, 0.0], native, origin, gap: None, id: 0, part }
    }

    fn leaf(&self, key: &str, region: Box4) -> Vec<Placed> {
        match self.glyph(key) {
            Some(g) => {
                let native = self.ink(&Node::Leaf(key.to_string()));
                vec![self.place(g, region, native, format!("glyph {key}"))]
            }
            None => vec![],
        }
    }

    /// The room an enclosing group leaves in `region`.
    fn room(&self, op: &str, outer: &[Placed], region: Box4) -> Option<Box4> {
        if outer.is_empty() {
            return None;
        }
        geom::room_from_ink(self.sides(op)?, outer, region, 48, self.k("ROOM_MARGIN"), self.stem(), op == "⿽")
    }

    fn held(&self, room: Box4, op: &str, region: Box4) -> Box4 {
        geom::held(room, self.sides(op).unwrap_or(""), region, self.k("OPEN_ROOM"), 48)
    }

    /// `inner` fitted clear of `outer` (`fit`): first within its room padded by a tenth, then anywhere.
    #[allow(clippy::too_many_arguments)]
    fn fit(&self, outer: &[Placed], inner: &mut [Placed], region: Box4, size: usize, room: Option<Box4>, anchor: Option<[f64; 2]>, bounds: Option<Box4>) -> bool {
        let (stem, margin) = (self.stem(), self.k("ROOM_MARGIN"));
        if let (Some(r), None) = (room, bounds) {
            let (px, py) = (0.1 * (r[2] - r[0]), 0.1 * (r[3] - r[1]));
            let padded = [region[0].max(r[0] - px), region[1].max(r[1] - py), region[2].min(r[2] + px), region[3].min(r[3] + py)];
            if geom::fit_inside(outer, inner, region, stem, margin, size, room, anchor, Some(padded)) {
                return true;
            }
        }
        geom::fit_inside(outer, inner, region, stem, margin, size, room, anchor, bounds)
    }

    /// `node` with each operand that spells a base character replaced by it, innermost first.
    fn joined(&self, node: &Node) -> Node {
        match node {
            Node::Leaf(_) => node.clone(),
            Node::Op(op, kids) => Node::Op(op.clone(), kids.iter().map(|k| {
                let k = self.joined(k);
                match &k {
                    Node::Op(..) => match self.store.described(&k.key()) {
                        Some(ch) if !self.excluded(&ch) => Node::Leaf(ch),
                        _ => k,
                    },
                    _ => k,
                }
            }).collect()),
        }
    }

    pub fn node(&self, node: &Node, region: Box4, root: bool) -> Vec<Placed> {
        if let Some(ch) = self.contracted(node) {
            return self.leaf(&ch, region);
        }
        let (op, kids) = match node {
            Node::Leaf(s) => return self.leaf(s, region),
            Node::Op(op, kids) => (op.as_str(), kids),
        };
        // A row or stack of three is drawn through each pairing of neighbours that names a character
        // as well, and the drawing that scales its parts most evenly is kept.
        if (op == "⿲" || op == "⿳") && kids.len() == 3 && !kids[1..].iter().all(|k| k.key() == kids[0].key()) {
            let pair = if op == "⿲" { "⿰" } else { "⿱" };
            let mut best = self.draw(op, kids, region, root);
            let mut most = geom::evenness(&best);
            let trees = [
                Node::Op(pair.into(), vec![kids[0].clone(), Node::Op(pair.into(), vec![kids[1].clone(), kids[2].clone()])]),
                Node::Op(pair.into(), vec![Node::Op(pair.into(), vec![kids[0].clone(), kids[1].clone()]), kids[2].clone()]),
            ];
            for tree in trees {
                let Node::Op(_, tk) = &tree else { continue };
                let named = tk.iter().find(|k| matches!(k, Node::Op(..))).unwrap();
                if self.store.described(&self.joined(named).key()).is_none() && self.store.described(&self.joined(&tree).key()).is_none() {
                    continue;
                }
                let drawing = self.node(&tree, region, root);
                let e = geom::evenness(&drawing);
                if e > most {
                    most = e;
                    best = drawing;
                }
            }
            return best;
        }
        self.draw(op, kids, region, root)
    }

    fn draw(&self, op: &str, kids: &[Node], region: Box4, root: bool) -> Vec<Placed> {
        let layout_op = self.layout.ops.iter().any(|o| o == op);
        if kids.len() == 2 && (if root { layout_op } else { op == "⿰" || op == "⿱" }) {
            let own_parts = self.store.described(&Node::Op(op.into(), kids.to_vec()).key()).is_none();
            if let Some(out) = self.learned(op, kids, if root { None } else { Some(region) }, own_parts) {
                return out;
            }
        }
        self.shares(op, kids, region, root)
    }

    /// Operands in the boxes the learned layout gives them, each drawn from the host piece the
    /// ranking prefers (`learned`). None where a piece would be stretched past `STRETCH`.
    fn learned(&self, op: &str, kids: &[Node], region: Option<Box4>, own_parts: bool) -> Option<Vec<Placed>> {
        let face = self.face();
        let frame_of = region.unwrap_or(face);
        let mut boxes = self.predict(op, kids);
        if let Some(r) = region {
            let frame = geom::union(boxes);
            boxes = boxes.map(|b| mapped(b, frame, r));
        }
        let enclose = self.enclosing_op(op);
        if enclose && region.is_none() && geom::area(boxes[0]) < self.k("ENCLOSING_LEAST") * geom::area(face) {
            boxes[0] = face;
        }
        if self.listed("COVERING", op) {
            boxes[0] = geom::union(boxes);
        }
        if boxes.iter().any(|b| b[2] <= b[0] || b[3] <= b[1]) {
            return None;
        }
        // A rare nested stack the network gives a band its strokes do not fill takes the ink shares.
        if op == "⿱" && matches!(kids[0], Node::Op(..)) && matches!(kids[1], Node::Leaf(_)) {
            let frame = geom::union(boxes);
            let span = frame[3] - frame[1];
            let (ink, other) = (self.ink(&kids[0]), self.ink(&kids[1]));
            if span > 0.0 && (boxes[0][3] - boxes[0][1]) / span > 0.55 && ink < 0.4 * (ink + other) {
                return None;
            }
        }
        // 王 as the left part of a compound body takes its combining form and a narrow column.
        let wang_left = region.is_none() && op == "⿰" && matches!(&kids[0], Node::Leaf(c) if c == "王");
        if wang_left {
            let frame = geom::union(boxes);
            let split = frame[0] + 0.28 * (frame[2] - frame[0]);
            boxes = [[frame[0], frame[1], split, frame[3]], [split, frame[1], frame[2], frame[3]]];
        }
        let stretch = self.k("STRETCH");
        let mut groups: Vec<Vec<Placed>> = Vec::new();
        for (i, child) in kids.iter().enumerate() {
            let mut bx = boxes[i];
            if wang_left && i == 0 {
                if let Some(g) = self.glyph("𤣩") {
                    groups.push(vec![self.place(g, bx, self.ink(&Node::Leaf("𤣩".into())), "glyph 𤣩".into())]);
                    continue;
                }
            }
            let siblings: Vec<&Node> = kids.iter().enumerate().filter(|(j, _)| *j != i).map(|(_, k)| k).collect();
            let leaf = match child { Node::Leaf(s) => Some(s.as_str()), _ => None };
            // Under a cover, a child whose own glyph fits the box is drawn from it.
            if i == 1 && op == "⿱" && matches!(&kids[0], Node::Leaf(c) if COVERS.contains(&c.as_str())) {
                if let Some(ch) = leaf.filter(|c| !self.excluded(c) && self.store.sequence(c).is_some()) {
                    if let Some(own) = self.glyph(ch).filter(|g| stretch_of(g.bx, bx) <= stretch) {
                        groups.push(vec![self.place(own, bx, self.ink(child), format!("glyph {ch}"))]);
                        continue;
                    }
                }
            }
            let opening = if enclose && i == 1 { self.room(op, &groups[0], frame_of) } else { None };
            let part = self.host(op, i, child, &siblings, bx, region.is_none());
            if part.is_none() && own_parts {
                if let Some(ch) = leaf.filter(|c| !self.excluded(c)) {
                    if let Some(own) = self.glyph(ch).filter(|g| i > 0 || stretch_of(g.bx, bx) <= stretch) {
                        let mut group = vec![self.place(own, bx, self.ink(child), format!("glyph {ch}"))];
                        if i == 1 && enclose && geom::collision(&groups[0], &group, frame_of, 64) > self.k("COLLIDE") {
                            if self.listed("CLEARED", op) {
                                let limit = match opening { Some(o) if geom::area(o) > geom::area(bx) => geom::shrunk(o, self.k("OPENING_SHARE")), _ => bx };
                                self.fit(&groups[0], &mut group, frame_of, 64, Some(limit), Some(geom::centre(limit)), None);
                            } else {
                                let room = match opening { Some(o) if geom::within(bx, o) >= self.k("ROOM_TRUST") => o, _ => bx };
                                self.fit(&groups[0], &mut group, frame_of, 64, Some(room), Some(geom::centre(room)), Some(room));
                            }
                        }
                        groups.push(group);
                        continue;
                    }
                }
            }
            let Some(mut part) = part else {
                if enclose && i == 1 {
                    let tight = opening.filter(|o| geom::area(*o) < geom::area(bx) && geom::within(bx, *o) >= self.k("ROOM_TRUST"));
                    let inner = tight.unwrap_or(bx);
                    let anchor = match opening {
                        Some(o) if tight.is_some() || geom::area(o) > geom::area(bx) => geom::centre(self.held(o, op, frame_of)),
                        _ => geom::centre(inner),
                    };
                    let mut group = self.node(child, inner, false);
                    self.fit(&groups[0], &mut group, frame_of, 64, Some(inner), Some(anchor), None);
                    groups.push(group);
                } else {
                    groups.push(self.node(child, bx, false));
                }
                continue;
            };
            if enclose && i == 1 && groups[0].iter().all(|p| p.origin.starts_with("glyph")) {
                let target = fitted(part.piece.bx, bx, stretch);
                let mut group = vec![self.hosted(&part, target)];
                self.fit(&groups[0], &mut group, frame_of, 64, Some(bx), None, None);
                groups.push(group);
                continue;
            }
            if enclose && i == 1 {
                if let Some(room) = self.room(op, &groups[0], frame_of).map(|r| geom::shrunk(r, self.k("OPENING_SHARE"))) {
                    if geom::within(bx, room) < self.k("ROOM_TRUST") || stretch_of(part.piece.bx, bx) > stretch {
                        if let Some(other) = self.host(op, i, child, &kids[..1].iter().collect::<Vec<_>>(), room, false) {
                            part = other;
                        }
                        let mut group = if stretch_of(part.piece.bx, room) > stretch { self.node(child, room, false) } else {
                            vec![self.place(part.piece.clone(), room, part.native, format!("learned {}", part.host))]
                        };
                        self.fit(&groups[0], &mut group, frame_of, 64, Some(room), Some(geom::centre(self.held(room, op, frame_of))), None);
                        groups.push(group);
                        continue;
                    }
                }
            }
            let axis = self.axis(op);
            let same_axis = part.op.as_deref().map(|o| self.axis(o) == axis).unwrap_or(true);
            let same_slot = same_axis && match (&part.op, part.index) { (Some(o), Some(k)) => self.slot(o, k) == self.slot(op, i), _ => true };
            if let (None, Some(axis), true) = (region, axis, part.whole && same_slot) {
                let s = stretch_of(part.piece.bx, bx);
                if !(self.k("HOST_SNAP") < s && s <= self.k("HOST_EXTENT")) {
                    // Across the row or stack the piece keeps where its host drew it.
                    let across = 1 - axis;
                    bx[across] = part.piece.bx[across];
                    bx[across + 2] = part.piece.bx[across + 2];
                }
            }
            // A single horizontal bar keeps its donor's height in a stack.
            if axis == Some(1) && matches!(leaf, Some("一") | Some("㇐")) {
                let (sh, bh) = (part.piece.bx[3] - part.piece.bx[1], bx[3] - bx[1]);
                if sh > 0.0 && bh > sh {
                    let cy = (bx[1] + bx[3]) / 2.0;
                    bx = [bx[0], cy - sh / 2.0, bx[2], cy + sh / 2.0];
                }
            }
            if axis.is_some() && stretch_of(part.piece.bx, bx) > stretch {
                return None;
            }
            let mut p = self.hosted(&part, bx);
            if axis == Some(1) {
                p.gap = part.gap;
            }
            groups.push(vec![p]);
            if i == 1 && op == "⿸" && matches!(kids[0], Node::Op(..)) && geom::collision(&groups[0], &groups[1], frame_of, 256) > self.k("COLLIDE") {
                let (a, b) = groups.split_at_mut(1);
                self.fit(&a[0], &mut b[0], frame_of, 256, Some(bx), None, None);
            }
            if i == 1 && self.listed("CLEARED", op) && geom::collision(&groups[0], &groups[1], frame_of, 64) > self.k("COLLIDE") {
                let opening = self.room(op, &groups[0], frame_of);
                let limit = match opening { Some(o) if geom::area(o) > geom::area(bx) => geom::shrunk(o, self.k("OPENING_SHARE")), _ => bx };
                let (a, b) = groups.split_at_mut(1);
                self.fit(&a[0], &mut b[0], frame_of, 64, Some(limit), Some(geom::centre(limit)), None);
            }
        }
        if op == "⿰" && kids.len() == 2 && !wang_left {
            self.pair_horizontal_donors(kids, &boxes, &mut groups, region);
        }
        if let Some(axis) = self.axis(op) {
            let cover = matches!(&kids[0], Node::Leaf(c) if COVERS.contains(&c.as_str()));
            self.space(axis, &mut groups, axis == 0 || !cover);
        }
        Some(groups.into_iter().flatten().collect())
    }

    /// A row's two donors re-paired among each operand's nearly as well ranked cuts where the
    /// independent choice leaves a pinch or a wide seam between them (`pairHorizontalDonors`).
    fn pair_horizontal_donors(&self, kids: &[Node], boxes: &[Box4; 2], groups: &mut [Vec<Placed>], region: Option<Box4>) {
        const SIZE: usize = 128;
        const HOSTS: usize = 20;
        const RANK_DELTA: f64 = 1.8;
        const RANK_WEIGHT: f64 = 25.0;
        const MIN_GAIN: f64 = 4.0;
        const MIN_PUSH: f64 = 16.0;
        const GLYPH_COST: f64 = 0.35;
        const BROAD: f64 = 0.084;
        if groups.len() != 2 || groups[0].is_empty() || groups[1].is_empty() {
            return;
        }
        if groups.iter().all(|g| g.len() != 1 || !g[0].origin.starts_with("learned ")) {
            return;
        }
        let least = num(&self.c["FACING_LEAST"][0]);
        let facing = num(&self.c["FACING"][0]);
        let squeeze = self.k("SQUEEZE");
        let stretch = self.k("STRETCH");
        let re0 = geom::facing_edge(&groups[0], 0, SIZE);
        let le0 = geom::facing_edge(&groups[1], 1, SIZE);
        let Some(g0) = geom::gaps_from_edges(&re0, &le0, SIZE) else { return };
        let b0 = geom::union(groups[0].iter().map(|p| p.target));
        let b1 = geom::union(groups[1].iter().map(|p| p.target));
        let w0 = (b1[2] - b0[0]).max(1.0);
        let push0 = 0f64.max(least - g0.min).max(facing - g0.median);
        let pg0 = if push0 > 0.0 { geom::post_apart_gaps(&re0, &le0, b0, b1, push0, squeeze, SIZE) } else { g0 };
        if pg0.p10 <= BROAD * w0 && push0 < MIN_PUSH && pg0.p25 <= 1.55 * BROAD * w0 {
            return;
        }
        struct Cand { dr: f64, group: Vec<Placed>, bx: Box4 }
        let mut cands: Vec<Vec<Cand>> = Vec::new();
        for i in 0..2 {
            let child = &kids[i];
            let bx = boxes[i];
            let mut pool = vec![Cand { dr: 0.0, group: groups[i].clone(), bx: if i == 0 { b0 } else { b1 } }];
            let key = match child { Node::Leaf(s) => Some(s.clone()), _ => self.contracted(child) };
            if let (true, Some(key)) = (groups[i].len() == 1 && groups[i][0].origin.starts_with("learned "), key) {
                let ranked = self.ranked("⿰", i, &key, &[&kids[1 - i]], bx, region.is_none());
                if !ranked.is_empty() && ranked[0].host == groups[i][0].origin["learned ".len()..] {
                    let (base, base_own) = (ranked[0].score, ranked[0].own);
                    for found in ranked.iter().take(HOSTS).skip(1) {
                        let dr = (found.score - base).max(0.0);
                        if dr > RANK_DELTA || (base_own && !found.own) || found.piece.contours.is_empty() {
                            continue;
                        }
                        let mut b = bx;
                        let same_axis = found.op.as_deref().map(|o| self.axis(o) == Some(0)).unwrap_or(true);
                        let same_slot = same_axis && match (&found.op, found.index) { (Some(o), Some(k)) => self.slot(o, k) == self.slot("⿰", i), _ => true };
                        if region.is_none() && found.whole && same_slot {
                            let s = stretch_of(found.piece.bx, b);
                            if !(self.k("HOST_SNAP") < s && s <= self.k("HOST_EXTENT")) {
                                b = [b[0], found.piece.bx[1], b[2], found.piece.bx[3]];
                            }
                        }
                        if stretch_of(found.piece.bx, b) > stretch {
                            continue;
                        }
                        pool.push(Cand { dr, group: vec![self.hosted(found, b)], bx: b });
                    }
                    if i == 1 && ranked.len() <= 3 && !self.excluded(&key) && self.own(&key) && matches!(child, Node::Leaf(_)) {
                        if let Some(own) = self.glyph(&key).filter(|g| !g.contours.is_empty() && stretch_of(g.bx, bx) <= stretch * 1.05) {
                            let fit_box = fitted(own.bx, bx, stretch);
                            let native = self.ink(child);
                            pool.push(Cand { dr: GLYPH_COST, group: vec![Placed { source: own.bx, target: fit_box, weight: [0.0, 0.0], native, origin: format!("glyph {key}"), gap: None, id: 0, part: own }], bx: fit_box });
                        }
                    }
                }
            }
            cands.push(pool);
        }
        if cands[0].len() <= 1 && cands[1].len() <= 1 {
            return;
        }
        let prof0: Vec<Vec<i32>> = std::iter::once(re0.clone()).chain(cands[0][1..].iter().map(|c| geom::facing_edge(&c.group, 0, SIZE))).collect();
        let prof1: Vec<Vec<i32>> = std::iter::once(le0.clone()).chain(cands[1][1..].iter().map(|c| geom::facing_edge(&c.group, 1, SIZE))).collect();
        let seam = |re: &[i32], le: &[i32], g: geom::Gaps, ba: Box4, bb: Box4| {
            let width = (bb[2] - ba[0]).max(1.0);
            let push = 0f64.max(least - g.min).max(facing - g.median);
            let pg = if push > 0.0 { geom::post_apart_gaps(re, le, ba, bb, push, squeeze, SIZE) } else { g };
            let overlap = if pg.min < 0.0 { 1e6 - 100.0 * pg.min } else { 0.0 };
            let target = 0.78 * BROAD * width;
            overlap + (pg.p10 - target).max(0.0) + 0.5 * (pg.p25 - 1.55 * target).max(0.0) + 0.3 * (pg.median - 2.4 * target).max(0.0) + 0.35 * (push - MIN_PUSH).max(0.0)
        };
        let base_cost = seam(&re0, &le0, g0, b0, b1);
        let (mut best, mut ba, mut bb) = (base_cost, 0, 0);
        for a in 0..cands[0].len() {
            for b in 0..cands[1].len() {
                if a == 0 && b == 0 {
                    continue;
                }
                let Some(g) = geom::gaps_from_edges(&prof0[a], &prof1[b], SIZE) else { continue };
                let cost = seam(&prof0[a], &prof1[b], g, cands[0][a].bx, cands[1][b].bx) + RANK_WEIGHT * (cands[0][a].dr + cands[1][b].dr);
                if cost < best {
                    (best, ba, bb) = (cost, a, b);
                }
            }
        }
        if (ba != 0 || bb != 0) && best < base_cost - MIN_GAIN {
            let mut c1 = cands.pop().unwrap();
            let mut c0 = cands.pop().unwrap();
            groups[0] = std::mem::take(&mut c0[ba].group);
            groups[1] = std::mem::take(&mut c1[bb].group);
        }
    }

    fn hosted(&self, h: &Hosted, target: Box4) -> Placed {
        Placed { source: h.piece.bx, target, weight: [0.0, 0.0], native: h.native, origin: format!("learned {}", h.host), gap: None, id: 0, part: h.piece.clone() }
    }

    /// Operands sharing the region by their ink (`shares`); an enclosure's inner part in the room its
    /// outer part leaves.
    fn shares(&self, op: &str, kids: &[Node], region: Box4, root: bool) -> Vec<Placed> {
        if let Some(sides) = self.sides(op) {
            if kids.len() != 2 {
                return kids.iter().flat_map(|k| self.node(k, region, false)).collect();
            }
            let outer = self.node(&kids[0], region, false);
            let room = self.room(op, &outer, region).unwrap_or_else(|| {
                let f = &self.c["INSIDE"][op];
                let (w, h) = (region[2] - region[0], region[3] - region[1]);
                [region[0] + num(&f[0]) * w, region[1] + num(&f[1]) * h, region[0] + num(&f[2]) * w, region[1] + num(&f[3]) * h]
            });
            let _ = sides;
            let mut inner = self.node(&kids[1], room, false);
            self.fit(&outer, &mut inner, region, 64, None, None, None);
            return outer.into_iter().chain(inner).collect();
        }
        let Some(axis) = self.axis(op) else {
            return kids.iter().flat_map(|k| self.node(k, region, false)).collect();
        };
        if axis == 1 && kids.len() == 2 {
            if let Some(out) = self.learned(op, kids, if root { None } else { Some(region) }, false) {
                return out;
            }
        }
        let n = kids.len();
        let (power, middle) = match self.c["SHARES_OLD"].get(format!("{op},{n}")) {
            Some(s) => (num(&s[0]), num(&s[1])),
            None => (0.5, 1.0),
        };
        let mut weights: Vec<f64> = kids.iter().enumerate().map(|(k, child)| {
            let whole_middle = op == "⿳" && k > 0 && k < n - 1 && self.middle_whole(child);
            self.ink(child).powf(power) * if k > 0 && k < n - 1 && !whole_middle { middle } else { 1.0 }
        }).collect();
        if axis == 1 && n == 2 && kids[0].key() != kids[1].key() {
            if let Some(bar) = kids.iter().position(|k| matches!(k, Node::Leaf(s) if s == "一")) {
                let cap = 0.14 * (weights[0] + weights[1]);
                if weights[bar] > cap {
                    weights[1 - bar] += weights[bar] - cap;
                    weights[bar] = cap;
                }
            }
        }
        if axis == 1 && n == 3 {
            let total: f64 = weights.iter().sum();
            if matches!(&kids[0], Node::Leaf(_)) && matches!(&kids[1], Node::Leaf(c) if COVERS.contains(&c.as_str())) && weights[0] > total / 3.0 {
                weights[2] += weights[0] - total / 3.0;
                weights[0] = total / 3.0;
            }
            if matches!(&kids[1], Node::Leaf(c) if ENCLOSED_MIDDLE.contains(&c.as_str())) {
                let least = 0.4 * total;
                if weights[1] < least {
                    let grow = least - weights[1];
                    weights[1] = least;
                    let other = weights[0] + weights[2];
                    weights[0] -= grow * weights[0] / other;
                    weights[2] -= grow * weights[2] / other;
                }
            }
        }
        let gap = if axis == 1 && n > 2 { 0.0 } else { 0.04 };
        let fit = (1.0 - gap * (n - 1) as f64) / weights.iter().sum::<f64>();
        let (lo, span) = (region[axis], region[axis + 2] - region[axis]);
        let cell_stretch = self.k("STRETCH").max(self.k("CELL_STRETCH"));
        let mut groups: Vec<Vec<Placed>> = Vec::new();
        let mut at = 0.0;
        for (i, child) in kids.iter().enumerate() {
            let (mut a, mut b) = (at, at + weights[i] * fit);
            at = b + gap;
            if axis == 1 {
                (a, b) = (1.0 - b, 1.0 - a);
            }
            let mut target = region;
            target[axis] = lo + a * span;
            target[axis + 2] = lo + b * span;
            let siblings: Vec<&Node> = kids.iter().enumerate().filter(|(j, _)| *j != i).map(|(_, k)| k).collect();
            match self.host(op, i, child, &siblings, target, false) {
                Some(part) => {
                    let mut p = self.hosted(&part, fitted(part.piece.bx, target, cell_stretch));
                    p.origin = format!("host {}", part.host);
                    if axis == 1 {
                        p.gap = part.gap;
                    }
                    groups.push(vec![p]);
                }
                None => {
                    let mut group = self.node(child, target, false);
                    if n >= 3 {
                        let banded = axis == 1 && matches!(child, Node::Leaf(_));
                        let limit = if banded { self.k("ROW_STRETCH").min(cell_stretch) } else { self.k("ROW_STRETCH") };
                        if group.len() == 1 && group[0].origin.starts_with("glyph ") {
                            group[0].target = fitted(group[0].source, target, limit);
                        }
                    }
                    groups.push(group);
                }
            }
        }
        if axis == 1 && n == 3 {
            if let Node::Leaf(c) = &kids[1] {
                if ENCLOSED_MIDDLE.contains(&c.as_str()) {
                    narrow_middle_band(&mut groups[1], region);
                }
            }
        }
        let cover = matches!(&kids[0], Node::Leaf(c) if COVERS.contains(&c.as_str()));
        self.space(axis, &mut groups, axis == 0 || !cover);
        groups.into_iter().flatten().collect()
    }

    /// A whole glyph a stack's middle band cannot compress: one flat enough to be a bar or cover.
    fn middle_whole(&self, child: &Node) -> bool {
        let key = self.contracted(child).unwrap_or_else(|| child.key());
        let Some(g) = self.glyph(&key) else { return false };
        let ink = geom::union(g.contours.iter().map(|c| points_box(&c.light)));
        let count = match child { Node::Leaf(s) => self.outline_count(s), _ => 2 };
        count > 1 && ink[2] - ink[0] <= MIDDLE_FLAT * (ink[3] - ink[1])
    }

    /// Neighbouring groups moved apart where their facing ink stands closer than the face's gap
    /// (`space`).
    fn space(&self, axis: usize, groups: &mut [Vec<Placed>], _yield: bool) {
        let least = num(&self.c["FACING_LEAST"][axis]);
        let want = num(&self.c["FACING"][axis]);
        for k in 0..groups.len().saturating_sub(1) {
            let (head, tail) = groups.split_at_mut(k + 1);
            let (a, b) = (&mut head[k], &mut tail[0]);
            if a.is_empty() || b.is_empty() {
                continue;
            }
            if axis == 1 && self.closed(b, a) {
                continue;
            }
            let Some((median, min)) = geom::facing(a, b, axis) else { continue };
            for p in a.iter_mut().chain(b.iter_mut()) {
                if p.id == 0 {
                    self.serial.set(self.serial.get() + 1);
                    p.id = self.serial.get();
                }
            }
            self.spaced.borrow_mut().push((axis, a.iter().map(|p| p.id).collect(), b.iter().map(|p| p.id).collect()));
            let short = (want - median).max(least - min);
            if short <= 0.0 {
                continue;
            }
            geom::apart(a, b, axis, short, self.k("SQUEEZE"));
        }
    }

    /// The least gap kept between neighbouring groups once they carry their weights (`clear`):
    /// `space` measured them as laid out, and a part weighted afterwards grows into the gap.
    pub fn clear(&self, out: &mut [Placed]) {
        for (axis, a, b) in self.spaced.borrow().iter() {
            let find = |ids: &[u32]| -> Option<Vec<usize>> { ids.iter().map(|id| out.iter().position(|p| p.id == *id)).collect() };
            let (Some(ia), Some(ib)) = (find(a), find(b)) else { continue };
            if !ia.iter().chain(&ib).any(|&i| out[i].weight.iter().any(|w| *w != 0.0)) {
                continue;
            }
            let mut ga: Vec<Placed> = ia.iter().map(|&i| out[i].clone()).collect();
            let mut gb: Vec<Placed> = ib.iter().map(|&i| out[i].clone()).collect();
            let least = num(&self.c["FACING_LEAST"][*axis]);
            let Some((_, min)) = geom::facing(&ga, &gb, *axis) else { continue };
            if least > min {
                geom::apart(&mut ga, &mut gb, *axis, least - min, self.k("SQUEEZE"));
                for (k, &i) in ia.iter().enumerate() { out[i].target = ga[k].target; }
                for (k, &i) in ib.iter().enumerate() { out[i].target = gb[k].target; }
            }
        }
    }

    /// Whether a lower part whose donor overlaps the one above it (`gap` < 0) is drawn up to close
    /// the seam instead of being spaced (`closed`, without the bar and peak refinements).
    fn closed(&self, _below: &mut [Placed], _above: &[Placed]) -> bool {
        false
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
