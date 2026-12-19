//! A style pack as the plugin reads it: the meta file and the layout once, the chunks a drawing
//! needs on each call. See `js/scripts/typst-pack.js` for the format.
use serde_json::Value;
use std::collections::{BTreeSet, HashMap};

pub const CHUNKS: u32 = 4096;
pub const PER_FILE: u32 = 16;

/// FNV-1a 32 of the key's UTF-8: a key lives in chunk `fnv % CHUNKS`, of file `chunk / PER_FILE`.
pub fn fnv(key: &str) -> u32 {
    let mut h: u32 = 0x811c9dc5;
    for b in key.bytes() {
        h ^= b as u32;
        h = h.wrapping_mul(0x01000193);
    }
    h
}

pub fn chunk_of(key: &str) -> u16 {
    (fnv(key) % CHUNKS) as u16
}

pub fn inflate(bytes: &[u8]) -> Result<Vec<u8>, String> {
    miniz_oxide::inflate::decompress_to_vec(bytes).map_err(|e| format!("inflate: {e:?}"))
}

/// Chunk `sub` of a pack file, inflated.
pub fn chunk(file: &[u8], sub: usize) -> Result<Vec<u8>, String> {
    let at = |k: usize| -> Option<usize> { Some(u32::from_le_bytes(file.get(4 * k..4 * k + 4)?.try_into().ok()?) as usize) };
    let (start, end) = (at(sub).ok_or("bad pack file")?, at(sub + 1).ok_or("bad pack file")?);
    inflate(file.get(start..end).ok_or("bad pack file")?)
}

fn uvarint(b: &[u8], at: &mut usize) -> usize {
    let (mut n, mut shift) = (0usize, 0u32);
    loop {
        let x = b[*at];
        *at += 1;
        n |= ((x & 127) as usize) << shift;
        if x < 128 {
            return n;
        }
        shift += 7;
    }
}

/// An inflated chunk: its index of keys and values, and its outline blob.
pub struct Chunk<'b> {
    index: &'b [u8],
    pub blob: &'b [u8],
}

impl<'b> Chunk<'b> {
    fn read(raw: &'b [u8]) -> Chunk<'b> {
        let n = u32::from_le_bytes([raw[0], raw[1], raw[2], raw[3]]) as usize;
        Chunk { index: &raw[4..4 + n], blob: &raw[4 + n..] }
    }

    fn value(&self, key: &str) -> Option<&'b [u8]> {
        let key = key.as_bytes();
        let mut at = 0;
        while at < self.index.len() {
            let kl = uvarint(self.index, &mut at);
            let k = &self.index[at..at + kl];
            at += kl;
            let vl = uvarint(self.index, &mut at);
            if k == key {
                return Some(&self.index[at..at + vl]);
            }
            at += vl;
        }
        None
    }
}

/// The chunks a call was given, and the ones it asked for that it lacks. Values are parsed when
/// first read and kept for the call.
pub struct Store<'b> {
    chunks: HashMap<u16, Chunk<'b>>,
    parsed: std::cell::RefCell<HashMap<String, Box<Option<Value>>>>,
    pub missing: std::cell::RefCell<BTreeSet<u16>>,
}

impl<'b> Store<'b> {
    /// Chunks as the Typst side joins them: per chunk its number (u16 LE), its length (u32 LE),
    /// then its inflated bytes.
    pub fn read(blob: &'b [u8]) -> Result<Store<'b>, String> {
        let mut chunks = HashMap::new();
        let mut at = 0;
        while at + 6 <= blob.len() {
            let id = u16::from_le_bytes([blob[at], blob[at + 1]]);
            let n = u32::from_le_bytes([blob[at + 2], blob[at + 3], blob[at + 4], blob[at + 5]]) as usize;
            at += 6;
            chunks.insert(id, Chunk::read(blob.get(at..at + n).ok_or("short chunk")?));
            at += n;
        }
        Ok(Store { chunks, parsed: Default::default(), missing: Default::default() })
    }

    fn raw(&self, key: &str) -> Option<(&'b [u8], &'b [u8])> {
        let id = chunk_of(key);
        match self.chunks.get(&id) {
            Some(c) => c.value(key).map(|v| (v, c.blob)),
            None => {
                self.missing.borrow_mut().insert(id);
                None
            }
        }
    }

    /// The JSON value under `key`, with its chunk's blob.
    pub fn get(&self, key: &str) -> Option<(&Value, &'b [u8])> {
        let id = chunk_of(key);
        let blob = match self.chunks.get(&id) {
            Some(c) => c.blob,
            None => {
                self.missing.borrow_mut().insert(id);
                return None;
            }
        };
        let mut parsed = self.parsed.borrow_mut();
        let slot = parsed.entry(key.to_string()).or_insert_with(|| {
            Box::new(self.chunks[&id].value(key).and_then(|v| serde_json::from_slice(v).ok()))
        });
        // The boxed value is never replaced or dropped while the store lives, so the reference
        // outlives the borrow of the map.
        let value: *const Option<Value> = &**slot;
        unsafe { (*value).as_ref().map(|v| (v, blob)) }
    }

    pub fn sequence(&self, ch: &str) -> Option<String> {
        self.raw(&format!("S\t{ch}")).map(|(v, _)| String::from_utf8_lossy(v).into_owned())
    }

    pub fn described(&self, seq: &str) -> Option<String> {
        self.raw(&format!("E\t{seq}")).map(|(v, _)| String::from_utf8_lossy(v).into_owned())
    }
}

/// A contour: its pen commands and the light and heavy masters' points (font units, y up).
#[derive(Clone, Debug)]
pub struct Contour {
    pub ops: Vec<(u8, usize, bool)>,
    pub light: Vec<f64>,
    pub heavy: Vec<f64>,
}

pub fn commands(ops: &str) -> Vec<(u8, usize, bool)> {
    let b = ops.as_bytes();
    let mut out = Vec::new();
    let mut i = 0;
    while i < b.len() {
        let op = b[i];
        i += 1;
        let mut n = 0usize;
        let mut digits = false;
        while i < b.len() && b[i].is_ascii_digit() {
            n = n * 10 + (b[i] - b'0') as usize;
            i += 1;
            digits = true;
        }
        let star = i < b.len() && b[i] == b'*';
        if star {
            i += 1;
        }
        let count = match op {
            b'Q' if digits => n,
            b'C' => 3,
            _ => 1,
        };
        out.push((op, count, star));
    }
    out
}

fn varint(b: &[u8], at: &mut usize) -> i64 {
    let (mut n, mut shift) = (0u64, 0u32);
    loop {
        let x = b[*at];
        *at += 1;
        n |= ((x & 127) as u64) << shift;
        if x < 128 {
            break;
        }
        shift += 7;
    }
    ((n >> 1) as i64) ^ -((n & 1) as i64)
}

/// An outline list (`p` with its `pa`) decoded from the blob, in `unit`s of the font.
pub fn outlines(holder: &Value, blob: &[u8], unit: f64) -> Vec<Contour> {
    let Some(ops) = holder.get("p").and_then(|p| p.as_array()) else { return vec![] };
    let mut at = holder.get("pa").and_then(|v| v.as_u64()).unwrap_or(0) as usize;
    let mut out = Vec::with_capacity(ops.len());
    for o in ops {
        let text = o.as_str().unwrap_or("");
        let cmds = commands(text);
        let n: usize = cmds.iter().map(|c| c.1).sum::<usize>() * 2;
        let mut light = vec![0.0; n];
        let (mut x, mut y) = (0i64, 0i64);
        for i in (0..n).step_by(2) {
            x += varint(blob, &mut at);
            y += varint(blob, &mut at);
            light[i] = x as f64 * unit / 4.0;
            light[i + 1] = y as f64 * unit / 4.0;
        }
        let mut heavy = vec![0.0; n];
        for i in 0..n {
            heavy[i] = light[i] + varint(blob, &mut at) as f64 * unit / 4.0;
        }
        out.push(Contour { ops: cmds, light, heavy });
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hashes_keys_as_the_builder_does() {
        // Values from `js/scripts/typst-pack.js`'s `fnv`.
        assert_eq!(fnv(""), 2166136261);
        assert_eq!(fnv("r\t亻"), 3596954879);
        assert_eq!(fnv("S\t𬇖"), 3496727000);
        assert_eq!(chunk_of("r\t亻"), (3596954879u32 % CHUNKS) as u16);
    }

    #[test]
    fn reads_pen_commands() {
        assert_eq!(commands("MLQ4Q3*C"), vec![(b'M', 1, false), (b'L', 1, false), (b'Q', 4, false), (b'Q', 3, true), (b'C', 3, false)]);
    }

    #[test]
    fn decodes_outlines() {
        // One contour, M then L: light (10, 20), (13, 18); heavy 1 and -1 off on x.
        let blob = [20u8, 40, 6, 3, 2, 0, 1, 0];
        let holder = serde_json::json!({ "p": ["ML"], "pa": 0 });
        let c = &outlines(&holder, &blob, 4.0)[0];
        assert_eq!(c.light, vec![10.0, 20.0, 13.0, 18.0]);
        assert_eq!(c.heavy, vec![11.0, 20.0, 12.0, 18.0]);
    }
}
