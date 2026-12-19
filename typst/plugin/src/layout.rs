//! The learned layout (`js/src/layout.js`, after han-compose's `compose_layout.py`): a small network
//! reads two operands' usual boxes and shapes and gives both boxes in the em. The pack's
//! `layout.bin` holds several seeds of it, float16 (or int8 with scales) weights and float32 biases.
use serde_json::Value;

struct Layer {
    rows: usize,
    cols: usize,
    w: Vec<f32>,
    b: Vec<f32>,
}

pub struct Layout {
    pub ops: Vec<String>,
    pub defaults: Value,
    pub shape: usize,
    seeds: Vec<Vec<Layer>>,
}

fn b64(s: &str) -> Vec<u8> {
    const T: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut map = [255u8; 256];
    for (i, c) in T.iter().enumerate() {
        map[*c as usize] = i as u8;
    }
    let mut out = Vec::with_capacity(s.len() * 3 / 4);
    let (mut acc, mut bits) = (0u32, 0);
    for c in s.bytes() {
        let v = map[c as usize];
        if v == 255 {
            continue;
        }
        acc = (acc << 6) | v as u32;
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push((acc >> bits) as u8);
        }
    }
    out
}

fn half(h: u16) -> f32 {
    let sign = if h & 0x8000 != 0 { -1.0 } else { 1.0 };
    let exp = ((h >> 10) & 0x1f) as i32;
    let frac = (h & 0x3ff) as f32;
    if exp == 0 {
        sign * frac * 2f32.powi(-24)
    } else if exp == 31 {
        if frac == 0.0 { sign * f32::INFINITY } else { f32::NAN }
    } else {
        sign * (1.0 + frac / 1024.0) * 2f32.powi(exp - 15)
    }
}

fn floats(bytes: &[u8]) -> Vec<f32> {
    bytes.chunks_exact(4).map(|c| f32::from_le_bytes([c[0], c[1], c[2], c[3]])).collect()
}

fn matrix(record: &Value) -> (usize, usize, Vec<f32>) {
    let shape = record["shape"].as_array().unwrap();
    let (rows, cols) = (shape[0].as_u64().unwrap() as usize, shape[1].as_u64().unwrap() as usize);
    let data = b64(record["data"].as_str().unwrap());
    let mut out = vec![0f32; rows * cols];
    if let Some(scale) = record.get("scale").and_then(|s| s.as_str()) {
        let scale = floats(&b64(scale));
        for i in 0..out.len() {
            out[i] = (data[i] as i8) as f32 * scale[i % cols];
        }
    } else {
        for i in 0..out.len() {
            out[i] = half(u16::from_le_bytes([data[2 * i], data[2 * i + 1]]));
        }
    }
    (rows, cols, out)
}

impl Layout {
    pub fn read(json: &Value) -> Layout {
        let seeds: Vec<Vec<Layer>> = json["seeds"]
            .as_array()
            .unwrap()
            .iter()
            .map(|run| {
                let run = run.as_array().unwrap();
                (0..run.len())
                    .step_by(2)
                    .map(|k| {
                        let (rows, cols, w) = matrix(&run[k]);
                        Layer { rows, cols, w, b: floats(&b64(run[k + 1].as_str().unwrap())) }
                    })
                    .collect()
            })
            .collect();
        let ops: Vec<String> = json["ops"].as_array().unwrap().iter().map(|o| o.as_str().unwrap().to_string()).collect();
        let shape = (seeds[0][0].rows - ops.len()) / 2 - 10;
        Layout { ops, defaults: json["defaults"].clone(), shape, seeds }
    }

    /// The features of two operands under `op` (`layout.features`): their records (or None) and
    /// places.
    pub fn features(&self, op: &str, records: [Option<&Value>; 2], places: [&str; 2]) -> Vec<f32> {
        let mut out: Vec<f32> = self.ops.iter().map(|k| if k == op { 1.0 } else { 0.0 }).collect();
        for i in 0..2 {
            let record = records[i];
            let usual = record.and_then(|r| r.get("u")).and_then(|u| u.get(places[i]));
            let nums = |v: &Value| -> Vec<f32> { v.as_array().map(|a| a.iter().map(|x| x.as_f64().unwrap_or(0.0) as f32).collect()).unwrap_or_default() };
            let (mean, spread, n) = match usual {
                Some(u) => (nums(&u[0]), nums(&u[1]), u[2].as_f64().unwrap_or(0.0) as f32),
                None => (nums(&self.defaults[places[i]]), vec![0.0; 4], 0.0),
            };
            let mean = if mean.len() == 4 { mean } else { vec![0.0; 4] };
            out.extend(mean.iter().map(|v| v / 1000.0));
            out.extend(spread.iter().map(|v| v / 100.0));
            out.push(n.ln_1p() / 5.0);
            let o = record.and_then(|r| r.get("o")).and_then(|o| o.as_f64()).unwrap_or(0.0) as f32;
            out.push(o.ln_1p() / 3.0);
            match record.and_then(|r| r.get("f")).and_then(|f| f.as_array()) {
                Some(f) => out.extend(f.iter().map(|x| x.as_f64().unwrap_or(0.0) as f32)),
                None => out.extend(std::iter::repeat_n(0.0, self.shape)),
            }
        }
        out
    }

    /// Both operands' boxes for the features `x`, in font units, and the seeds' RMS disagreement.
    pub fn forward(&self, x: &[f32]) -> ([[f64; 4]; 2], f64) {
        let mut sum = [0f64; 8];
        let mut sq = [0f64; 8];
        let n = self.seeds.len() as f64;
        for layers in &self.seeds {
            let mut h: Vec<f32> = x.to_vec();
            for (k, l) in layers.iter().enumerate() {
                let mut out = l.b.clone();
                for i in 0..l.rows.min(h.len()) {
                    let v = h[i];
                    if v == 0.0 {
                        continue;
                    }
                    let row = &l.w[i * l.cols..(i + 1) * l.cols];
                    for j in 0..l.cols {
                        out[j] += v * row[j];
                    }
                }
                if k + 1 < layers.len() {
                    for v in out.iter_mut() {
                        let x = *v;
                        *v = 0.5 * x * (1.0 + (0.797_884_6 * (x + 0.044715 * x * x * x)).tanh());
                    }
                }
                h = out;
            }
            for j in 0..8 {
                let v = h[j] as f64 * 1000.0;
                sum[j] += v;
                sq[j] += v * v;
            }
        }
        let p: Vec<f64> = sum.iter().map(|v| v / n).collect();
        let mut var = 0.0;
        if n > 1.0 {
            for j in 0..8 {
                var += (sq[j] / n - p[j] * p[j]).max(0.0);
            }
        }
        ([[p[0], p[1], p[2], p[3]], [p[4], p[5], p[6], p[7]]], (var / 8.0).sqrt())
    }
}
