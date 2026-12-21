#import "../lib.typ": han-compose, styles

#set page(width: 130mm, height: auto, margin: 8mm)
#set text(font: "Noto Serif CJK JP", lang: "ja", size: 14pt)

#let han = han-compose(glyphs: path("han-glyphs.json"))

= han-compose

歌の#han("⿰亻哥")を#han("⿵門⿰亻哥")で書く。#han("⿰口馬")と嗎。

#text(
  size: 28pt,
)[#han("⿰口馬", style: "serif")嗎 #han("⿰亻每")侮 #han("⿻木⿰口口")]

#table(
  columns: styles.len(),
  stroke: 0.4pt + luma(70%),
  inset: 4pt,
  table.header(..styles.map(s => text(size: 7pt, s))),
  ..styles.map(s => text(size: 30pt, han("⿰亻哥", style: s))),
)

#text(fill: blue.darken(20%))[色も文字に従う：#han("⿱艹⿰氵告")]、記号付き#han("⿰木口́", size: 2em)
