//! Prints the parts the plugin places for each sequence, read from a pack folder.
//!
//!     cargo run --release --example dump -- ../pack/sans '⿰木林' [exclude]
use han_compose_typst::{compose_parts, pack, state_from};
use std::fs;

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let dir = &args[1];
    let exclude = args.get(3).map(|s| s.as_str()).unwrap_or("");
    let state = state_from(&fs::read(format!("{dir}/meta.bin")).unwrap(), &fs::read(format!("{dir}/layout.bin")).unwrap()).unwrap();
    let mut chunks: Vec<u8> = vec![];
    for _ in 0..12 {
        let out = compose_parts(&state, &args[2], &chunks, exclude, true).unwrap();
        let Some(missing) = out.get("missing").and_then(|m| m.as_array()) else {
            println!("{out}");
            return;
        };
        for id in missing {
            let id = id.as_u64().unwrap() as u16;
            let file = fs::read(format!("{dir}/s/{:02x}.bin", id / 16)).unwrap();
            let data = pack::chunk(&file, (id % 16) as usize).unwrap();
            chunks.extend(id.to_le_bytes());
            chunks.extend((data.len() as u32).to_le_bytes());
            chunks.extend(data);
        }
    }
}
