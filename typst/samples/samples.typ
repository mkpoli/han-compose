// A sample sheet of han-compose in Typst: each sample drawn by the Typst package (from a glyph table
// the generator writes from the checkout composer), by the JS composer over the published exports and
// by the Python composer of the checkout, beside the style font's own glyph, with the overlap of their
// ink; then passages set in the font and composed character by character.
//
// `js/scripts/typst-parity.js` draws the glyph table and the parity data, then compiles this sheet.
#import "../lib.typ": han-compose, lifts, styles

#let samples = json("samples.json")
#let parity = json("parity.json")
#let glyphs = json("han-glyphs.json")
#let han = han-compose(glyphs: glyphs)
#let present = styles.filter(s => s in glyphs.glyphs)
#let selected = sys.inputs.at("styles", default: present.join(",")).split(",").filter(s => s in styles)
/// Whether the table holds a drawing for `ids`, keyed as `han-compose` keys it.
#let has-drawing(style, ids, exclude) = {
  let key = if exclude == "" { ids } else {
    ids + "\u{1f}" + exclude.clusters().sorted().dedup().join()
  }
  key in glyphs.glyphs.at(style, default: (:))
}

/// The fonts each style draws from, its main font first.
#let fonts = json("fonts.json")
#let labels = (
  sans: "Sans",
  serif: "Serif 明朝",
  woodblock: "Woodblock 刻本明體",
  fangsong: "Fangsong 仿宋",
  regular: "Regular 正楷",
  pen-writing: "Pen-writing 文楷",
)
#let sets = (qianziwen: "千字文", examples: "Examples", unencoded: "Unencoded")

#set document(title: "han-compose in Typst: sample sheet")
#set page(paper: "a4", margin: (x: 14mm, y: 14mm), numbering: "1")
#set text(font: ("Noto Sans", "Noto Sans CJK JP"), size: 8.5pt, lang: "en")
#show heading.where(level: 1): set block(below: 1em)
#show heading.where(level: 1): it => pagebreak(weak: true) + it

/// A drawing's key in the table and in the parity data.
#let key(row) = if row.char == "" { row.ids } else {
  row.ids + "\u{1f}" + row.char
}

/// An overlap as a percentage, shaded from red at 50% to the text colour at 100%.
#let score(value) = {
  if value == none { return text(fill: luma(60%), "–") }
  let shade = if value >= 0.98 { black } else if value >= 0.9 {
    orange.darken(30%)
  } else { red.darken(20%) }
  text(fill: shade, str(calc.round(value * 100, digits: 1)))
}
#let mean(values) = {
  let known = values.filter(v => v != none)
  if known.len() == 0 { none } else { known.sum() / known.len() }
}

#let cell = 9mm
#let svg-cell(svg) = if svg == none { text(fill: luma(60%), "–") } else {
  image(bytes(svg), format: "svg", width: cell, height: cell)
}
// The font's glyph in the composer's box: its baseline 880 units below the top, less the style's lift.
#let font-cell(style, char) = if char == "" { [] } else {
  box(width: cell, height: cell, place(
    dy: (880 - lifts.at(style, default: 0)) / 1000 * cell,
    text(
      font: fonts.at(style),
      fallback: false,
      size: cell,
      top-edge: "baseline",
      bottom-edge: "baseline",
      char,
    ),
  ))
}

#title()

Each sample is drawn four ways: the style font's own glyph; `#han` in this document (Typst curves from a
glyph table the generator writes from the checkout composer); the JS composer's SVG from the published
export; and the Python composer's SVG from the checkout. An encoded character is drawn from its sequence
without its own glyph. Scores are the intersection over union of the ink at 96 px: *T–P* compares Typst
with Python, *P–J* Python with the published JS export, *T–F* and *P–F* each composer with the font.

#let summary-row(style) = {
  let entries = parity.styles.at(style, default: (:)).values()
  let get(name) = mean(entries.map(e => e.iou.at(name, default: none)))
  (
    labels.at(style),
    str(entries.len()),
    ..("typst-python", "python-js", "typst-font", "python-font").map(n => score(
      get(n),
    )),
  )
}
#table(
  columns: (auto, auto, 1fr, 1fr, 1fr, 1fr),
  align: (left, right, right, right, right, right),
  stroke: (x, y) => if y == 0 { (bottom: 0.6pt) } else {
    (bottom: 0.2pt + luma(85%))
  },
  table.header([Style], [Samples], [T–P], [P–J], [T–F], [P–F]),
  ..selected.map(summary-row).flatten(),
)

#text(size: 7.5pt, fill: luma(35%))[
  JS draws from the public exports named in `parity.json`; Typst and Python draw from this checkout's
  fonts and models, so P–J measures how far the exports are behind the checkout. Samples: the opening of the
  #link(samples.sources.qianziwen.url)[千字文] (#samples.sources.qianziwen.author), the first examples of
  the IDS Workshop's example list, and records of unencoded-db without a code point.
]

#for style in selected [
  = #labels.at(style)
  #let data = parity.styles.at(style, default: (:))
  #for group in samples.sets [
    == #sets.at(group.id)
    #table(
      columns: (auto, 1fr, ..(cell + 7pt,) * 4, ..(3.2em,) * 4),
      align: (
        right + horizon,
        left + horizon,
        center + horizon,
        center + horizon,
        center + horizon,
        center + horizon,
        right + horizon,
        right + horizon,
        right + horizon,
        right + horizon,
      ),
      inset: (x: 3.5pt, y: 2pt),
      stroke: (x, y) => if y == 0 { (bottom: 0.6pt) } else {
        (bottom: 0.2pt + luma(88%))
      },
      table.header(
        [], [Sequence], [Font], [Typst],
        [JS], [Python], [T–P], [P–J],
        [T–F], [P–F],
      ),
      ..group
        .rows
        .enumerate()
        .map(((i, row)) => {
          let entry = data.at(key(row), default: (
            js: none,
            python: none,
            iou: (:),
          ))
          (
            text(fill: luma(50%), str(i + 1)),
            text(
              font: (
                "Noto Sans",
                "Noto Sans CJK JP",
                "Plangothic P1",
                "Plangothic P2",
              ),
              row.ids,
            )
              + if row.char != "" { text(fill: luma(45%), " = " + row.char) },
            font-cell(style, row.char),
            {
              // The composer's box, as the JS and Python drawings and the font cell stand in it.
              set text(top-edge: 0.88em, bottom-edge: -0.12em)
              han(
                row.ids,
                style: style,
                exclude: row.char,
                size: cell,
                baseline: 12%,
              )
            },
            svg-cell(entry.js),
            svg-cell(entry.python),
            ..("typst-python", "python-js", "typst-font", "python-font").map(
              n => score(entry.iou.at(n, default: none)),
            ),
          )
        })
        .flatten(),
    )
  ]
]

= Passages

The same text set twice in each style: in the style's fonts, then with every character that has a
drawing in the table set by `#han`, without its own glyph. Characters without a drawing stay in the font.

#let composed(style, line) = {
  let drawn(c) = {
    let ids = samples.sequences.at(c, default: none)
    if ids == none or not has-drawing(style, ids, c) { c } else { han(ids, style: style, exclude: c) }
  }
  line.clusters().map(drawn).join()
}

#let passage(style, lines) = {
  set text(font: fonts.at(style), size: 13pt, lang: "zh", region: "TW")
  set par(leading: 0.7em, spacing: 0.9em)
  grid(
    columns: (1fr, 1fr),
    column-gutter: 8mm,
    row-gutter: 3mm,
    text(size: 7pt, font: "Noto Sans", fill: luma(45%), [Font]),
    text(size: 7pt, font: "Noto Sans", fill: luma(45%), [Composed]),

    lines.join(linebreak()),
    lines.map(l => composed(style, l)).join(linebreak()),
  )
}

#for style in selected [
  == #labels.at(style)
  #passage(style, samples.passage.qianziwen)
  #for poem in samples.passage.poems [
    #v(0.4em)
    #text(size: 7.5pt, fill: luma(40%))[#poem.title · #poem.author]
    #passage(style, poem.lines)
  ]
]
