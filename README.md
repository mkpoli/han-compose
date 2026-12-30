# han-compose

han-compose draws a Han character from its ideographic description sequence (IDS), such as
`⿰亻哥`, as font outlines. Use it to draw a character no font has, one with no code point, or a
regional form the font does not draw. Each part comes from a character the font already draws,
cut out of it (along KanjiVG's component groups where KanjiVG has that kanji), set where the
font's designers put parts like it. The sans and serif styles then bring the parts to one stroke weight;
woodblock gives a part drawn smaller than its glyph the stem its font gives such a part; fangsong, regular and pen-writing keep the weight each part has in its font. The result is an SVG path in
a 1000-unit em, in a sans style from Noto Sans CJK JP, whose ideographs GenZui Sans takes unchanged;
a serif (明朝) style from Noto Serif CJK JP; a woodblock (刻本明體) style from Nôm Na Tống alone; a fangsong (仿宋) style from Zhuque Fangsong; a regular
(正楷) style from TW-Kai, the CNS 11643 Kai, whose Extension B and G faces draw what its BMP face
lacks; or a pen-writing (文楷) style from Kureedo Full, the Klee One design with historical kana and
LXGW WenKai Light for the characters Klee lacks. Plangothic supplies the sans parts
Noto lacks, WenJin Mincho (then Jigmo) the serif ones, Jigmo the ideographs Zhuque lacks, and GenZui
Sans the characters Kureedo Full lacks.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/composed-dark.png">
  <img src="docs/images/composed-light.png" alt="Seven sequences composed in sans and serif, each above the font's own glyph: ⿰口馬 嗎, ⿰亻每 侮 in its Chinese form beside the font's Japanese 侮, ⿵門身 𨉖, ⿲亻丨久 𠇉, the Chữ Nôm ⿰宁字 𡨸, and ⿰亻哥 and ⿻木⿰口口, which have no code point and no font glyph">
</picture>

Each composed glyph above is drawn from its sequence with the character's own glyph left out; the
row below it is the font's glyph. 侮 is composed in the Chinese form, ⿰亻每, while the Japanese
font draws ⿰亻毎. Composed glyphs that use KanjiVG cuts are CC BY-SA 3.0 (see [Sources](#sources)),
so the image is shared under CC BY-SA 3.0.

han-compose lays out ⿰ ⿱ ⿲ ⿳, the enclosures ⿴ to ⿺ and ⿼ ⿽, the overlay ⿻, the reflection ⿾
and the half-turn ⿿. The right-hand enclosures ⿼ and ⿽ use the enclosing outline's opening or a
default box when no opening is found; their placement is approximate and can differ substantially
from a designed glyph. A side-by-side pair overlaid on a part with one stem down its middle
is drawn either side of the stem: ⿻丅⿰ab as ⿸⿹丅ab, ⿻丄⿰ab as ⿺⿽丄ab and ⿻丨⿰ab as ⿲a丨b.
〾 draws its operand as it is.

An angle after ⿿ turns the operand by that many degrees clockwise, as in ⿿[90]足 and ⿿[-90]足; ⿿ alone
and ⿿[±180] are the half-turn. The notation is 鹏鹏喵's (对于⿿这一IDS的补充, V1.0.2, 2024-07-02), whose
slides draw 90 clockwise without naming a direction.

A number after ⿴ ⿵ ⿶ ⿷ ⿼ names the gap of the frame to fill, from 0, as in ⿴[1]日丶. ⿵ and ⿶ count
columns from the left, each from the top; ⿷ and ⿼ count rows from the top, each from the left; ⿴
counts columns from the top, with the middle one first where there are three or more. The order for ⿴,
and that of ⿵ from left to right, follow section 6.6 of the
[Bai-IDS introduction](https://nightfurysl2001.github.io/bai-ids/#6.6); the rest extends it.

Prefer a structural IDS when it describes the result directly. Use ㇯ to remove a component
(㇯鹿比) or a stroke. A bare stroke selects the last match in writing order, so ㇯舌一
removes the bottom of 口. Only strokes of the requested type count, starting at zero.

| Stroke in 日 | IDS | Equivalent |
| --- | --- | --- |
| Middle horizontal | ㇯[0]日一 | ㇯[首]日一 |
| Bottom horizontal | ㇯[1]日一 | ㇯[末]日一 or ㇯日一 |

The optional Python `overlap` extra cuts strokes that share outlines. An unavailable numbered
cut leaves the glyph whole. Older Python descriptions counted from one, so subtract one from
each written index when migrating them.

Marks written after a sequence are drawn
with it: a combining mark over or under the drawing (⿰木口́), a spacing accent, a kana voicing
mark or a superscript at its upper right (⿰木口¹). A Hangul syllable written as conjoining jamo
is one component: the syllable itself where a code point spells it, else its letters set as a
syllable sets them. Its fonts have no Tangut.
Chữ Nôm characters are Han characters and are drawn like
any other.

## Run

```sh
uv sync
uv run scripts/compose_ids.py draw ⿰亻哥 > 亻哥.svg
uv run scripts/compose_ids.py bench
uv run scripts/compose_ids.py draw --style serif ⿰亻哥 > 亻哥-serif.svg
uv run scripts/compose_ids.py draw --style woodblock ⿰亻哥 > 亻哥-woodblock.svg
uv run scripts/compose_ids.py draw --style fangsong ⿰亻哥 > 亻哥-fangsong.svg
uv run scripts/compose_ids.py draw --style regular ⿰亻哥 > 亻哥-regular.svg
uv run scripts/compose_ids.py draw --style pen-writing ⿰亻哥 > 亻哥-pen-writing.svg
uv run scripts/compose_ids.py draw-many sequences.txt out/
```

`draw-text` sets a whole text of ordinary characters and sequences as one SVG or PNG, in lines or in
vertical columns, and `{base|gloss}` adds a small gloss:

```sh
uv run scripts/compose_ids.py draw-text poem.txt --out poem.png --style regular --title 清明 --vertical
```

`draw-many` draws every sequence in a file, one a line, into `out/` as `<sha256 of its NFC form>.svg`,
with CJK compatibility ideographs kept as written (艹 U+FA5E is the split grass head), and lists those
it cannot draw.

Every command takes `--style sans` (the default), `--style serif`, `--style woodblock`, `--style fangsong`,
`--style regular` or `--style pen-writing`. Each style has its own fonts and models: a style's model is cached as
`<name>-<style><ext>` beside the sans one, and `learn --style regular` and `learn-alone --style regular`
build it. In every style a part drawn smaller than its glyph takes the stroke width the font gives such
a part in its own characters, by the law `calibrate-parts` measures on the font. TW-Kai, Kureedo,
Zhuque Fangsong and Nôm Na Tống are static, and their parts are grown from the one weight they have.

`bench` redraws characters from their own sequences with nothing taken from them, and scores each
against the font's real glyph: the overlap of their ink (intersection over union, at 96 px), the same
with each drawing stretched to fill the raster, which scores the shape wherever it stands, how many
come out with their outline length within 15% of the real glyph's, and the ratio of their stroke
widths. By default it runs the benchmark sets in `data/bench/sets.json`, scored apart: `tracking`
estimates a style's average, and `hard` holds the characters that came out worst in every style, for
catching regressions. `--chars joyo` and `--chars all` run wider sets. `draw` accepts any sequence, including one no character is
encoded for.

Drawing needs two models under `cache/`, which `learn` and `learn-alone` build from the font itself
and need `uv sync --extra train`:

```sh
uv run --extra train scripts/compose_ids.py learn
uv run --extra train scripts/compose_ids.py learn-alone
```

The composer's mask and ring kernels are in Rust (`rust/`), so installing needs a Rust toolchain; `uv sync`
builds them.

Drawing with the guide needs `onnxruntime`, and training needs `torch`. `uv sync --all-extras --group dev`
keeps both: syncing one extra alone drops the other.

`export-web` writes what a browser port of the composer reads: the learned layout, the records of
every character and sequence and the host lists of every place and operand, a manifest with the
composer's version, its constants and the licence notices, and the licence texts. Records and host
lists are packed into gzipped shards named by the first hex digits of their SHA-256, each a JSON
object from the key to the record or list: four digits for a record (`g/<hh>/<hhhh>.json`, at most
65,536 shards of a few records each) and three for a host list (`p/<hhh>.json`, at most 4,096). A
drawing reads a few dozen records, each from another shard, so a small shard keeps it to little more
than the records it uses. `identity.json` holds every character's sequence and the character each
sequence describes, so a page finds what a description names without reading a record for each
spelling it tries. `--parity N` adds N reference
drawings of compound jōyō kanji whose hosts join the export, and `--held-out M` M more whose hosts
do not, for the port's parity test.

Workers write one file per record and host list under `out/.work/`, which a stopped run resumes
from, and the export builds the shards from them at the end. `export-web-pack` builds the shards
again from a finished folder's `.work/`, and brings its manifest, parity files and `.export` stamp
to format 7, so a format-6 folder, and a format-4 or format-5 folder whose `g/` and `p/` are moved
under `.work/`, becomes the folder a format-7 export writes. A rerun resumes from `.work/` only under the same version, which names
the commit: from another commit `export-web` starts afresh. Every host's glyph and KanjiVG
ownership are read once before the workers fork, and the workers share them. Host cutting releases
cut geometry after each batch of 64 records and at the end of each list. Every candidate, its rank and failed-cut
entry remain in the export; candidate selection depends on the character being composed.

Records hold every letter and digit of an alphabet or syllabary the style's fonts draw (Latin,
IPA, Greek, Cyrillic, kana, Hangul, the full- and half-width forms), so a sequence such as
`⿸广⿰KO` draws in a port. `export-web OUT --add letters` writes those records into a finished
folder made before they were part of the export, after checking that the folder's fonts, layout and
KanjiVG are the ones in use and that this commit records 40 of the folder's characters exactly as
the folder holds them. `export-web-pack` then rebuilds only the shards the new records fall in,
and the folder takes a new version, the old one with `+letters` after it, in its manifest, parity
files, `.export` and `.complete`: ports serve the files immutable by URL, so changed bytes need a
new name, and the folder is uploaded whole under it. The manifest's `added` names the commit, the
set, the count and the shards changed. Adding the same set again keeps the name. `--dry-run`
reports how many keys and shards an addition would take and writes nothing.

Records also hold every variation sequence the style's main font draws with a glyph of its own
(者 U+8005 U+E0101, the dotted 者), under the character and its selector, and `variants.json` lists
each character's selectors. `export-web OUT --add variants` writes them into a finished folder the
same way, and the folder's version gains `+variants`.

`kin.json` holds what drawing an enclosing part as its kin's reads beyond the host lists (麥's sweep
for ⿱𡗗夂 round 面 in Sans, Serif and Pen Writing): the kins of each lower part by place with their host counts, each kin's hosts
with its node cut along KanjiVG into an upper and a lower piece, and the upper parts cut from
characters holding an enclosing part on the left, each piece as indices of its host glyph's
contours. The export writes it from the host lists the folder holds. `export-web OUT --add kin`
writes it into a finished folder made before it, after the same checks of fonts, layout and
KanjiVG, and after checking that every host list it reads lists the hosts the composer's index
lists, in its order; it needs no `.work/`. `export-web-pack` publishes it, and the folder's version
gains `+kin`.

`siblings.json` holds the characters a sequence differing only in its 夂, 夊, 攵, 文 or 攴 (or 巳, 己,
已 or 㔾) takes its frame and other parts from, each cut into the operands of its sequence.
`export-web OUT --add siblings` writes it into a finished folder made before it, leaving out any
character whose glyph the folder records differently, and the folder's version gains `+siblings`.

`.work/` must never be uploaded: each of its files would be one more object written. Exclude it
when copying the folder out:

```sh
uv run scripts/compose_ids.py export-web out/ --parity 500 --held-out 300
uv run scripts/compose_ids.py export-web-pack out/
uv run scripts/compose_ids.py redraw-parity out/ --style pen-writing   # the parity rows again, after a composer change
rclone copy out/ <remote>:<bucket>/<version>/ --exclude '.work/**'
```

`export-web-compare OLD NEW` compares two packed exports of one style key by key, leaving out what
names the export (its version and commit), and prints what differs as JSON. It exits 0 when every
record, host list and top-level file reads the same, so the new folder need not be uploaded or pinned:

```sh
uv run scripts/compose_ids.py export-web-compare published/ out/
```

In Typst, the package in [`typst/`](typst/README.md) sets a composed character inline as text:
`#han("⿰亻哥")`. `han-compose-typst` draws the document's sequences from a checkout's Python
composer when run in one (or with `--python-project`), and from the public exports otherwise;
`--published` forces the exports.

Fonts download to `cache/fonts/` on first use. `$HAN_COMPOSE_CACHE` points the cache elsewhere.
`COMPOSE_GUIDE` points at a folder of `guide-*.onnx`.

## Variants

```sh
uv run scripts/compose_ids.py variants 釁 --style serif --out 釁/
```

`variants` writes the forms of one character into a folder: `variants.json`, each form with its
label, the text that selects it, its font, glyph and outline, and `variants.svg`, one sheet of them.
`--style` is `sans` or `serif`.

| Kind | Forms | Drawn from |
|---|---|---|
| `regional` | the character in Noto CJK's JP, KR, SC, TC and HK faces | the Regular collection of Noto Sans CJK 2.004 or Noto Serif CJK 2.002 |
| `ivs` | each sequence the Ideographic Variation Database of 2026-08-03 registers, with its collection and identifier (`Adobe-Japan1 CID+1481`) | the first font that maps the sequence: the collection's faces, IPAmj Mincho, Jigmo |
| `svs` | each sequence of Unicode 16.0.0's `StandardizedVariants.txt` | the same fonts |
| `compatibility` | each compatibility ideograph Unihan 16.0.0's `kCompatibilityVariant` gives the character | the first of those fonts that maps its code point |

The regional forms are Noto's own designs for each region, labelled with the face's name. They are
not the IRG source glyphs of the Unicode code charts. `irg_sources` lists the character's
`kIRG_*Source` values from Unihan as data, and no drawing is a source's glyph.

A form whose outline an earlier form already has is kept in the JSON with `same_as`, that form's
label. The sheet names it beneath the earlier form, and `--all` draws it as well. Outlines are
compared exactly, in a 1000-unit em, so two fonts' drawings of one shape stay apart. A registered
sequence no font maps is listed with `"outline": null`. `glyph` is the font's own glyph name: Noto's
`cid` numbers count its own glyphs, not Adobe-Japan1's.

Given a sequence, `variants` composes it once for each way to write its components with the
variation sequences the style's font draws with a glyph of their own, in any style:

```sh
uv run scripts/compose_ids.py variants ⿰氵者 --out 氵者/
```

Each drawing is labelled by the components it writes with a selector (`者 Adobe-Japan1 CID+13349`),
a component the sequence holds more than once with its place among the components (`者[5]`), and
`parts` lists where the composer took each part from. At most 24 ways are drawn; `combinations`
gives how many there are.

The Noto collection is read from `cache/fonts/`, else from `/usr/share/fonts/opentype/noto/`, where
Debian's `fonts-noto-cjk` installs it. It is checked against that package's digest and never
downloaded. IPAmj Mincho, Jigmo and the data files download on first use. `docs/licensing.md` lists
each input with its URL, digest and terms.

## Checks

```sh
uv run pytest tests -q
uv run ruff check
```

`ruff check` lints the Python; the repository is not formatted with `ruff format`.

## Layout

| Path | |
|---|---|
| `src/han_compose/compose.py` | the composer: hosts, cuts, layout, weight |
| `src/han_compose/compose_layout.py` | where a character's two operands go, learned from the font |
| `src/han_compose/compose_standalone.py` | the size a part takes when it stands alone |
| `src/han_compose/kanjivg_cuts.py` | cutting a host along KanjiVG's component groups |
| `src/han_compose/vocab.py` | the vocab tables and the cache |
| `src/han_compose/variants.py` | a character's regional designs, variation sequences and compatibility ideographs |
| `src/han_compose/web_export.py` | the layout and drawing data for the browser engine |
| `scripts/compose_ids.py` | `draw`, `draw-many`, `draw-text`, `variants`, `bench`, `calibrate`, `calibrate-parts`, `learn`, `learn-alone`, `export-web`, `export-web-pack` |
| `tests/` | tests over cutting, layout, drawn output and the web export |
| `js/` | `han-compose`, the same composer in the browser, with its own tests |
| `data/` | the vocab tables, and the outlines the engine draws a part from when no export has it |
| `docs/design/ids-composer.md` | the method, its measurements, and what did not help |
| `docs/design/browser-composer.md` | the browser engine, and where the editor it serves meets it |
| `docs/design/stroke-weight.md` | how parts are brought to one stroke weight, and what a new font needs for it |

## Sources

`docs/licensing.md` states what the code, the fonts and the tables are under. In short: Noto Sans CJK
JP and Plangothic (SIL OFL 1.1) supply every sans outline, Noto Serif CJK JP, WenJin
Mincho (SIL OFL 1.1) and Jigmo (CC0 1.0) every serif one, Nôm Na Tống (MIT) every woodblock one, TW-Kai (Open Government Data License 1.0) every regular one; BabelStone IDS and cjkvi-variants supply the
sequences and the radical forms; editorial sequences replace a BabelStone sequence that draws the
character wrongly ([`data/vocab/han-ids-drawn.tsv`](data/vocab/han-ids-drawn.tsv));
hfhchan/ids (MIT) supplies the list of ideographs left
undecomposed; KanjiVG (CC BY-SA 3.0) supplies component ownership when a host is cut. Glyphs drawn
from KanjiVG-assisted cuts are shared alike, with its notice kept. The `export-web` manifest carries
the same notices for the data it writes.

A local [han-decompose v0.1.0 release](https://github.com/mkpoli/han-decompose/releases/tag/v0.1.0)
supplies accepted contour partitions before KanjiVG and geometry; the CLI reads
`HAN_DECOMPOSE_RELEASE` or `~/.cache/han-decompose/release/v0.1.0` when present.
Cuts require the exact font file, variation selector and expanded tree, with the composer's
variant and host checks; exports include the release's source attributions and licence texts.

[KAGE](https://github.com/kamichikoichi/kage-engine), created by Koichi Kamichi, and the
[GlyphWiki](https://glyphwiki.org/) contributors developed a system for drawing characters from
reusable strokes and components. Their work is a predecessor to character composition here. The
serif style also uses [Jigmo](https://kamichikoichi.github.io/jigmo/), generated with KAGE from
GlyphWiki glyph data and released under CC0 1.0, for parts Noto Serif CJK does not draw; the fangsong
style uses it the same way for ideographs [Zhuque Fangsong](https://github.com/TrionesType/zhuque)
does not draw. The woodblock style reads [Nôm Na Tống](https://github.com/nomfoundation/font) and no other font.

## Related neural approaches

han-compose takes a component- and rule-based route, cutting outlines from existing fonts and
placing them by IDS structure. Neural generative models explore the same problem from learned
representations of IDS strings, components, and reference glyphs:

- **IM-Font** (*IDS-Guided Multi-Stage Diffusion for One-Shot Chinese Font Generation*, Liu et al., *The Visual Computer*): IDS structural embeddings guiding multi-stage diffusion for one-shot font generation ([paper](https://doi.org/10.1007/s00371-026-04694-6), [code](https://github.com/ZhangRan-lucky/IM-Font)).
- **IF-Font** (*Ideographic Description Sequence-Following Font Generation*, Chen et al., NeurIPS 2024): hierarchical IDS encoding paired with discrete token prediction ([paper](https://proceedings.neurips.cc/paper_files/paper/2024/hash/19ded4cfc36a7feb7fce975393d378fd-Abstract-Conference.html), [code](https://github.com/Stareven233/IF-Font)).
- **Component-composition vector font generation** (*Efficient and Scalable Chinese Vector Font Generation via Component Composition*, Song et al., 2024): spatial transformer networks predicting affine transformations over reusable Bézier components ([paper](https://arxiv.org/abs/2404.06779)).
- **FontDiffuser** (*One-Shot Font Generation via Denoising Diffusion with Multi-Scale Content Aggregation and Style Contrastive Learning*, Yang et al., AAAI 2024): denoising diffusion with multi-scale content aggregation and style contrastive refinement ([paper](https://arxiv.org/abs/2312.12142), [code](https://github.com/yeungchenwa/FontDiffuser)).
- **Diff-Font** (*Diffusion Model for Robust One-Shot Font Generation*, He et al., IJCV): diffusion conditioned on stroke- and component-level attributes ([paper](https://arxiv.org/abs/2212.05895), [code](https://github.com/Hxyz-123/Font-diff)).
