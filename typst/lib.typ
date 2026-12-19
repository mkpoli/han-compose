// Han characters drawn from ideographic description sequences, set inline as text.
//
// The outlines come from the plugin, which composes a sequence from a style pack inside Typst, or
// from a glyph table that `han-compose-typst` writes with the full composer: a drawing the table
// holds is taken first. A sequence neither can draw is a dashed box.
#import "compose.typ": compose, packed

/// The styles han-compose draws in, as the glyph table names them.
#let styles = (
  "sans",
  "serif",
  "woodblock",
  "fangsong",
  "regular",
  "pen-writing",
)

// The drawing's 1000-unit box spans the em from the ideographic ascender at 880 to the
// descender at -120, as in Noto CJK; its baseline lies 120 units above the box's foot.
#let _units = 1000
#let _descent = 12%

/// How far above its font's baseline the composer draws each style, in thousandths of the em
/// (`y_shift` in han-compose's `Style`): it lifts a face whose ideographs sit low to where Noto CJK's
/// stand. A style missing here is drawn on its font's baseline.
#let lifts = (woodblock: 31.0, regular: 79.2)

#let _format = 1
#let _choices = "; the styles are " + styles.join(", ")

/// A drawing's key in the table: the sequence, then the characters it may not take, if any.
#let _key(ids, exclude) = if exclude == "" { ids } else {
  ids + "\u{1f}" + exclude.clusters().sorted().dedup().join()
}

/// The text of a sequence given as a string or as plain markup.
#let _text(ids) = {
  if type(ids) == str { return ids }
  if type(ids) == content and ids.has("text") { return ids.text }
  panic("han: the sequence must be a string or plain text, got " + repr(ids))
}

/// One path command as a curve segment, coordinates scaled from the drawing's units to `size`.
#let _segment(command, size) = {
  let k = command.at(0)
  let p(i) = (command.at(i) * size / _units, command.at(i + 1) * size / _units)
  if k == "M" {
    curve.move(p(1))
  } else if k == "L" {
    curve.line(p(1))
  } else if k == "Q" {
    curve.quad(p(1), p(3))
  } else if k == "C" {
    curve.cubic(p(1), p(3), p(5))
  } else if k == "Z" {
    curve.close(mode: "straight")
  } else {
    panic("han: unknown path command " + repr(k))
  }
}

/// The glyph, `size` wide and high, in `fill`.
#let _glyph(record, size, fill) = {
  if "path" in record {
    let segments = record.path.map(c => _segment(c, size))
    curve(fill: fill, stroke: none, fill-rule: "non-zero", ..segments)
  } else {
    // A drawing with a mask, an emoji or a PUA frame: drawn as its SVG, in black.
    image(bytes(record.svg), format: "svg", width: size, height: size)
  }
}

/// A relative length as an absolute one, its ratio and its `em` part both taken of `em`.
#let _absolute(value, em) = {
  let value = 0% + 0pt + value
  value.ratio * em + value.length.em * em + value.length.abs
}

/// The box a sequence nothing draws stands in.
#let _missing(ids, size, fill) = {
  // A gradient or tiling is kept as it is.
  let faint(amount) = if type(fill) == color {
    fill.transparentize(amount)
  } else { fill }
  block(
    width: size,
    height: size,
    stroke: (paint: faint(50%), thickness: size / 40, dash: "dashed"),
    align(center + horizon, text(size: size / 4, fill: faint(30%), ids)),
  )
}

/// Make a `han` function.
///
/// - glyphs (path, dictionary, none): a glyph table to take drawings from before the plugin: a
///   `path` to the JSON file `han-compose-typst` writes, its parsed contents, or `none` for the
///   plugin alone. Only a function with a table records its calls for `han-compose-typst sync`.
/// - style (str): the default style, one of `styles`.
/// -> function
///
/// ```typ
/// #import "@local/han-compose:0.1.0": han, han-compose
/// #han("⿰亻哥")
/// #let han-full = han-compose(glyphs: path("han-glyphs.json"))
/// #han-full("⿰亻哥", style: "serif")
/// ```
#let han-compose(glyphs: none, style: "sans") = {
  let table = if glyphs == none { none } else if type(glyphs) == dictionary {
    glyphs
  } else {
    json(glyphs)
  }
  if table != none and table.at("format", default: none) != _format {
    panic(
      "han-compose: the glyph table is of another format; run han-compose-typst sync",
    )
  }
  assert(
    style in styles,
    message: "han-compose: no style " + repr(style) + _choices,
  )
  let default-style = style

  /// Draw `ids` as one character of the surrounding text.
  ///
  /// - ids (str, content): the ideographic description sequence.
  /// - style (str): the style to draw in.
  /// - size (length): the character's em; the text size by default.
  /// - fill (color, gradient, tiling, auto): its paint; the text's by default.
  /// - baseline (relative, auto): how far the drawing's foot hangs below the baseline, a ratio
  ///   of the em; by default as far as sets it on the baseline of the style's font, undoing its
  ///   `lifts`. In the line it takes the em's width and the height of the text's own glyphs.
  /// - exclude (str): characters whose own glyphs the drawing may not take, as when an encoded
  ///   character is drawn from its sequence to compare with the font's glyph.
  /// -> content
  (
    ids,
    style: auto,
    size: 1em,
    fill: auto,
    baseline: auto,
    exclude: "",
  ) => {
    let ids = _text(ids)
    let style = if style == auto { default-style } else { style }
    assert(style in styles, message: "han: no style " + repr(style) + _choices)
    assert(
      type(exclude) == str,
      message: "han: exclude must be a string of characters",
    )
    let record = if table == none { none } else {
      table.glyphs.at(style, default: (:)).at(_key(ids, exclude), default: none)
    }
    if record == none and style in packed {
      record = compose(ids, style: style, exclude: exclude)
    }
    if table != none {
      [#metadata((ids: ids, style: style, exclude: exclude))<han-compose>]
    }
    context {
      let em = size.to-absolute()
      let ink = if fill == auto { text.fill } else { fill }
      let drawn = if record == none { _missing(ids, em, ink) } else {
        _glyph(record, em, ink)
      }
      let baseline = if baseline == auto {
        _descent + lifts.at(style, default: 0) / _units * 100%
      } else { baseline }
      // How far the drawing's foot hangs below the baseline.
      let hang = _absolute(baseline, em)
      // The box takes the height a glyph of the text takes, between its top and bottom edges, so
      // the drawing moves the lines around it no more than the font's own characters do.
      let edge(top, bottom) = {
        measure(text(
          size: em,
          top-edge: top,
          bottom-edge: bottom,
          "一",
        )).height
      }
      let rise = edge(text.top-edge, "baseline")
      let depth = edge("baseline", text.bottom-edge)
      box(
        width: em,
        height: rise + depth,
        baseline: depth,
        place(top + left, dy: rise + hang - em, drawn),
      )
    }
  }
}

/// Draws a sequence in the plugin's styles, with no glyph table: `han-compose()`'s function.
#let han = han-compose()
