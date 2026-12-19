# han-compose for Typst

Sets a Han character drawn from its ideographic description sequence (IDS) inline in Typst text,
such as `#han("⿰亻哥")`. The character is a native vector outline the size of the text's em, on its
baseline and in its colour.

```typ
#import "@local/han-compose:0.1.0": han

歌の#han("⿰亻哥")を書く。
```

A plain `typst compile` (or `typst watch`, or the web app) draws it: a WebAssembly plugin composes
the sequence from a style pack inside Typst, reading only the parts of the pack it needs. The pack
holds the sans style.

For the full composer's drawings, and for the other five styles, give `han-compose` a glyph table.
`han-compose-typst` fills it from the calls of every `han` function made with a table; a drawing the
table holds is taken before the plugin's, and a sequence neither draws is a dashed box.

```typ
#import "@local/han-compose:0.1.0": han, han-compose

#let han-full = han-compose(glyphs: path("han-glyphs.json"))

#han("⿰亻哥") #han-full("⿰亻哥") #han-full("⿵門⿰亻哥", style: "serif")
```

## Install

The plugin and the style pack are built, not kept in git. A `typst-v*` release carries the package
with both (`han-compose-typst.zip`); from a checkout, build them once and link this folder as a
local package:

```sh
scripts/build_typst_package.sh
mkdir -p ~/.local/share/typst/packages/local/han-compose
ln -s "$PWD/typst" ~/.local/share/typst/packages/local/han-compose/0.1.0
```

The build needs cargo with the `wasm32-unknown-unknown` target and bun with the JS dependencies
installed (`bun install`). `--bundle DIR` also copies the package as Typst installs it into `DIR`.

## Compile with a glyph table

`han-compose-typst` is a binary of the npm package in `js/`; from a checkout, run it
as `node js/bin/han-compose-typst.js`. It needs Node 20.16 or later (or Bun) and `typst` 0.15 on the
`PATH`.

```sh
han-compose-typst compile paper.typ                  # draw what is missing, then compile
han-compose-typst watch paper.typ                    # the same on every change
han-compose-typst sync paper.typ                     # draw what is missing, no compile
han-compose-typst compile paper.typ out.pdf -- --root .. --font-path fonts
han-compose-typst compile paper.typ --python-project .. # use the checkout's Python composer
```

Options after `--` go to Typst; `eval`, which reads the calls, gets the ones it shares with
`compile`. `--glyphs FILE` names the table (default: `han-glyphs.json` beside the document), and
`--export STYLE=URL` draws a style from another export. Unused glyphs are pruned unless `--keep`
is given. Export files are cached under `~/.cache/han-compose/exports`, since an export's files
never change under its URL.

Run inside a han-compose checkout (or any of its subdirectories), the CLI draws every missing style
from that checkout's Python composer (`uv run scripts/compose_ids.py draw-json`, needing `uv` and the
checkout's fonts and models); `--python-project DIR` names another checkout, while `--published` or
passing `--export` draws from the public exports instead. `--python-project` cannot be combined with
`--export` or `--published`. The table records the checkout's commit and a digest of its sources, data
and cached fonts/models, so a changed checkout draws its styles again.

## API

`han-compose(glyphs: none, style: "sans")` returns a `han` function. `glyphs` is a `path` to the
table, its parsed contents, or `none` for the plugin alone. The package's own `han` is
`han-compose()`.

`han(ids, style: auto, size: 1em, fill: auto, baseline: auto, exclude: "")` draws one character. `ids` is a
string or plain markup (`#han[⿰亻哥]`). `style` is one of `styles`: `sans`, `serif`, `woodblock`,
`fangsong`, `regular`, `pen-writing`. `fill` defaults to the text's colour, which may be a gradient.
`exclude` names characters whose own glyphs the drawing may not take, so `#han("⿰口馬", exclude: "嗎")`
composes 嗎 from its parts.
The drawing's 1000-unit box spans the ideographic em, ascender 880 to descender −120, so its foot
hangs 12% below the baseline. The composer lifts woodblock and regular glyphs to where Noto CJK's
stand (`lifts`, in thousandths of the em); by default `baseline` lowers them by the same amount,
which sets them level with their own font's glyphs. In the line a drawing takes the em's width and the
height the text's own glyphs take, so it leaves the line spacing as it is.

A drawing that needs a mask (a ㇯ removal that falls back to masking), an emoji or a PUA frame is
kept as an SVG and set in black.

## Plugin and style packs

The plugin is the Rust crate in `plugin/`, built for `wasm32-unknown-unknown` and copied to
`han-compose.wasm`. A pack is built from a public export by `js/scripts/typst-pack.js`, from the base
characters in `pack/base.txt` (`scripts/build_typst_pack_base.py`) and the host ranking in
`pack/rank-sans.json.gz` (`js/scripts/typst-pack-rank.js`). `js/scripts/typst-plugin-parity.js`
compares the plugin with the JS composer reading the same pack.

`scripts/build_typst_package.sh` runs both builds.

## Sample sheet

`typst/samples/samples.typ` draws each sample four ways: the style font's own glyph, `#han` (from a
glyph table the generator writes from the checkout's Python composer), the JS composer's SVG from the
published exports and the Python composer's SVG from the checkout, with the overlap of their ink at
96 px. Encoded characters are drawn from their sequences without their own glyphs, and passages of the
千字文 and two Tang poems are set in the font and composed. Build the package first
(`scripts/build_typst_package.sh`), then build the sheet from `js/`; Python draws from the checkout's
fonts and models:

```sh
bun scripts/typst-parity.js [--styles sans,serif] [--python-project ..]
```

`--styles` limits the sheet and its glyph table to those styles; a direct compile shows the styles
the table holds.

The samples in `samples.json` come from the IDS Workshop's font comparison: the opening of the
[千字文](https://zh.wikisource.org/wiki/千字文) and 靜夜思 and 江雪 from Wikisource, the first basic
examples of the IDS Workshop's example list, and unencoded-db records without a code point (exported
2026-11-28). Each encoded character's sequence is the one the Python composer draws it from.

## Licence

The package is MIT. Composed glyphs that use KanjiVG cuts are CC BY-SA 3.0; the fonts and their
licences are listed under [Sources](https://github.com/mkpoli/han-compose#sources).
