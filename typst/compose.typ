// Composes a sequence inside Typst: the plugin reads a style pack's tables once and, per drawing,
// only the chunks it asks for.
#let _plugin = plugin("han-compose.wasm")
#let _hex = "0123456789abcdef"

/// The styles the package holds a pack for.
#let packed = ("sans",)

#let _pack(style) = "pack/" + style + "/"

/// The plugin with `style`'s pack tables loaded.
#let _loaded(style) = plugin.transition(
  _plugin.load,
  read(_pack(style) + "meta.bin", encoding: none),
  read(_pack(style) + "layout.bin", encoding: none),
)

#let _u16(n) = bytes((n.bit-and(255), n.bit-rshift(8)))
#let _u32(n) = bytes((n.bit-and(255), n.bit-rshift(8).bit-and(255), n.bit-rshift(16).bit-and(255), n.bit-rshift(24).bit-and(255)))

/// Chunk `id` as the plugin takes it: its number, its length and its inflated bytes. A pack file
/// holds 16 chunks; the plugin inflates the one asked for, and Typst keeps the answer.
#let _chunk(p, style, id) = {
  let file = read(_pack(style) + "s/" + _hex.at(calc.quo(id, 256)) + _hex.at(calc.rem(calc.quo(id, 16), 16)) + ".bin", encoding: none)
  let data = p.chunk(file, bytes(str(calc.rem(id, 16))))
  (_u16(id), _u32(data.len()), data).join()
}

/// The drawing of `ids` in `style` as `(path: ...)`, reading the chunks it needs; `none` where the
/// sequence does not parse or nothing in the pack draws it.
#let compose(ids, style: "sans", exclude: "") = {
  let p = _loaded(style)
  let chunks = ()
  for round in range(12) {
    let out = json(p.compose(bytes(ids), chunks.join(default: bytes(())), bytes(exclude)))
    if "missing" not in out { return if out.at("path", default: ()).len() > 0 { out } else { none } }
    chunks += out.missing.map(id => _chunk(p, style, id))
  }
  panic("han: " + ids + " still needs chunks after 12 rounds")
}
