//! han-compose's Typst plugin: composes an Ideographic Description Sequence from a style pack.
//! `load(meta, layout)` reads the pack's tables once (through `plugin.transition`); `compose(ids,
//! chunks, exclude)` answers `{"missing": [...]}` with the chunks it still needs, or `{"path": [...]}`.
pub mod compose;
pub mod geom;
pub mod layout;
pub mod pack;

use serde_json::{json, Value};
use std::cell::RefCell;
use wasm_minimal_protocol::*;

initiate_protocol!();

pub struct State {
    pub constants: Value,
    pub layout: layout::Layout,
    pub unit: f64,
}

thread_local! {
    static STATE: RefCell<Option<State>> = const { RefCell::new(None) };
}

pub fn state_from(meta: &[u8], layout: &[u8]) -> Result<State, String> {
    let meta: Value = serde_json::from_slice(&pack::inflate(meta)?).map_err(|e| e.to_string())?;
    let layout: Value = serde_json::from_slice(&pack::inflate(layout)?).map_err(|e| e.to_string())?;
    let unit = meta["unit"].as_f64().or(meta["manifest"]["quant"].as_f64()).unwrap_or(4.0);
    Ok(State { constants: meta["manifest"]["constants"].clone(), layout: layout::Layout::read(&layout), unit })
}

#[wasm_func]
pub fn load(meta: &[u8], layout: &[u8]) -> Result<Vec<u8>, String> {
    let state = state_from(meta, layout)?;
    STATE.with(|s| *s.borrow_mut() = Some(state));
    Ok(b"ok".to_vec())
}

/// The drawing of `ids`, or the chunks it needs first, as JSON.
pub fn compose_with(state: &State, ids: &str, chunks: &[u8], exclude: &str) -> Result<Value, String> {
    compose_parts(state, ids, chunks, exclude, false)
}

/// As `compose_with`; with `parts`, the placed parts (origin, source, target, weight) instead of
/// the path.
pub fn compose_parts(state: &State, ids: &str, chunks: &[u8], exclude: &str, parts: bool) -> Result<Value, String> {
    let store = pack::Store::read(chunks)?;
    let c = compose::Composer { store: &store, c: &state.constants, layout: &state.layout, unit: state.unit, exclude: exclude.chars().map(|c| c.to_string()).collect(), subtrees: Default::default(), probing: Default::default(), spaced: Default::default(), serial: Default::default() };
    let Some(tree) = c.parse(ids) else { return Ok(json!({ "error": format!("{ids} is not a sequence") })) };
    let tree = c.expand(tree, 0);
    let mut group = c.node(&tree, c_face(&state.constants), true);
    let missing = store.missing.borrow();
    if !missing.is_empty() {
        return Ok(json!({ "missing": missing.iter().collect::<Vec<_>>() }));
    }
    c.balance(&mut group);
    c.clear(&mut group);
    if parts {
        return Ok(Value::Array(group.iter().map(|p| json!({ "origin": p.origin, "source": p.source, "target": p.target, "weight": p.weight })).collect()));
    }
    Ok(json!({ "path": compose::path(&group) }))
}

fn c_face(c: &Value) -> compose::Box4 {
    let f = &c["face"];
    [f[0].as_f64().unwrap_or(0.0), f[1].as_f64().unwrap_or(-120.0), f[2].as_f64().unwrap_or(1000.0), f[3].as_f64().unwrap_or(880.0)]
}

/// Chunk `sub` (one decimal digit or two) of a pack file, inflated: Typst keeps each answer, so a
/// chunk is inflated once a compilation.
#[wasm_func]
pub fn chunk(file: &[u8], sub: &[u8]) -> Result<Vec<u8>, String> {
    let sub: usize = std::str::from_utf8(sub).map_err(|e| e.to_string())?.parse().map_err(|_| "bad chunk number")?;
    pack::chunk(file, sub)
}

#[wasm_func]
pub fn compose(ids: &[u8], chunks: &[u8], exclude: &[u8]) -> Result<Vec<u8>, String> {
    let ids = std::str::from_utf8(ids).map_err(|e| e.to_string())?;
    let exclude = std::str::from_utf8(exclude).map_err(|e| e.to_string())?;
    STATE.with(|s| {
        let s = s.borrow();
        let state = s.as_ref().ok_or("han-compose: load the pack first")?;
        Ok(serde_json::to_vec(&compose_with(state, ids, chunks, exclude)?).unwrap())
    })
}
