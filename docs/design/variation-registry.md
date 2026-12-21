# Variation registry

A **family** groups documented drawings for a character, a component or a specified position in a larger glyph. Each **form** has an exact IDS spelling. Each **axis** records one observable difference at a specified place in a reference drawing or IDS.

For independent choices inside nested components, see [Recursive variant expressions](variation-expressions.md). For automatic shape selection conditioned on IDS operator and slot (`L/R/T/B`, `⿺0`, `⿸0`, `⿵0`, `⿹0`, `⿹1`), see [Structure-conditioned component variants](conditional-variants.md).

## Choose a form

```js
import { createVariationRegistry } from 'han-compose/variation-registry'
import { rateVariationFamilies } from 'han-compose/rate-forms'
import { grassFamily } from 'han-compose/variants'

const registry = createVariationRegistry([...rateVariationFamilies, grassFamily])
const original = '⿰率率'
const choices = registry.at(original, [1]).find(hit => hit.family.id === 'rate/率')
const selected = choices.family.forms.find(form => form.text === '率󠄁')
const saved = registry.select(original, [1], choices.family.id, selected.id)
// ⿰率率󠄁
const reopened = registry.at(saved, [1])
```

The path starts at the root (`[]`), and each operand is numbered from zero. The example changes only the right 率. Save the returned string unchanged, including its selector or entity terminator.

For 率, the center construction and the direction of the flanking strokes give four reviewed combinations. Two have structural IDS spellings. The other two can be identified across sources by their Adobe glyph numbers.

| Spelling | Code points or IDS | IRG N2978, criterion 30 | Adobe-Japan1 registration |
| --- | --- | --- | --- |
| 率󠄀 | U+7387 U+E0100 | Position 1, `aj1-03952` | CID+3952 |
| 率󠄁 | U+7387 U+E0101 | Position 2, `aj1-14085` | CID+14085 |
| ⿱亠⿱⿲冫幺⿱丿丶十 | Structural IDS | — | — |
| ⿱亠⿱⿲𰀪幺⺀十 | Structural IDS | — | — |

The two identifiers in each of the first two rows name the same Adobe glyph. A source claim on that 率 component belongs to that occurrence. Enclosing it in `⿰虫…` produces a spelling for 蟀 without asserting a registration for the whole compound. [IRG, N2978, 2026-10-20](https://www.unicode.org/irg/docs/n2978-Complete.pdf) · [Unicode, IVD sequences, 2026-08-03](https://www.unicode.org/ivd/data/2026-08-03/IVD_Sequences.txt)

The grass radical catalogue retains the encoded radical forms, two compatibility ideographs, two standardized variants and six IVSes as distinct spellings. For example, `艹︀` and `艹` share the same contextual drawing, and reopening either one recovers the original text. Plain `艹` leaves the drawing unspecified. [Unicode, StandardizedVariants.txt, 16.0](https://www.unicode.org/Public/16.0.0/ucd/StandardizedVariants.txt)

## First horizontal of 天

Import `tianFamily` from `han-compose/variants` to choose the length of the first horizontal relative to the second. All six faces use a shorter first stroke for plain 天 and a longer one for 天󠄀. The [Unicode IVD](https://www.unicode.org/ivd/data/2026-08-03/IVD_Sequences.txt) registers one sequence for 天. The short default is a project choice. [UTS #37, §2](https://www.unicode.org/reports/tr37/tr37-16.html#Description) leaves the appearance of the base character open.

| Choice | Spelling | Witness |
| --- | --- | --- |
| `longer` | 天󠄀 (U+5929 U+E0100, VS17) | [Unicode Consortium, IVD 2026-08-03](https://www.unicode.org/ivd/data/2026-08-03/IVD_Sequences.txt), Adobe-Japan1 CID+3121 · [GlyphWiki contributors, IVS alias](https://glyphwiki.org/api/glyph?name=u5929-ue0100@7) and [u5929-j, revision 2](https://glyphwiki.org/api/glyph?name=u5929-j@2) |
| `shorter` | 天 (U+5929) | [GlyphWiki contributors, u5929-g, revision 4](https://glyphwiki.org/api/glyph?name=u5929-g@4) · alias `&GW-u5929-g;` |

The [outline builder](../../scripts/build_tian_forms.py) takes the short top stroke from the Chinese `hani/ZHS` localized glyph in [Noto Sans CJK 2.004](https://github.com/notofonts/noto-cjk/tree/Sans2.004/Sans) and [Noto Serif CJK 2.003](https://github.com/notofonts/noto-cjk/tree/Serif2.003/Serif). It aligns the stroke’s crown with the Japanese original, preserving the other strokes and ink bounds. The longer [TW-Kai](https://www.cns11643.gov.tw/opendata/Fonts_Kai.zip) form uses the first stroke of 不. The three remaining faces adjust the ends of the original stroke.

In ⿰天天, the left 天 borrows the short diagonal of 夫 in 規 from the same [pinned font](../../scripts/build_tian_forms.py). The stroke branches below the second horizontal, leaving room for the right 天 to sweep underneath. This editorial placement follows 𭑈 in [Plangothic P1 2.9.5795](https://github.com/Fitzgerald-Porthmouth-Koenigsegg/Plangothic-Project/releases/tag/V2.9.5795) and [Jigmo 2025-09-12](https://kamichikoichi.github.io/jigmo/).

The stems stay in place in both ⿰ and ⿱ when either first stroke changes length.

Beside any other component, 天 takes the place and the shape the face gives it there, as in 吴 and 吞. Its first stroke then moves at both ends to the length the spelling asks for. Inside 門, 门 and 鬥 its sides, foot and top follow the characters the face draws there, measured by [`enclosure-seats.js`](../../js/scripts/enclosure-seats.js), and its last stroke yields to the hook as a dot (避讓), cut from the face's own 迗, 関, 癸 or 𨳨.

## A component in full

A radical takes a positional form in one place: 金 on the left is drawn as 釒, 竹 on top as 𥫗. `fullFormFamilies` (`han-compose/full-forms`) has one family for each such component and place, `full/L/金` for 金 on the left, built from the 32 positional rows of `data/vocab/han-component-forms.tsv`. Its forms are the positional forms, each written as its own character, and the component in full, written as the entity `&HC-u91d1-full;` (the code point in lowercase hexadecimal).

```js
import { createVariationRegistry } from 'han-compose/variation-registry'
import { fullFormFamilies } from 'han-compose/full-forms'

const registry = createVariationRegistry(fullFormFamilies)
registry.select('⿰金皮', [0], 'full/L/金', 'full')
// ⿰&HC-u91d1-full;皮
```

| Spelling | Drawn on the left as |
| --- | --- |
| `⿰金皮` | the composer's choice, the positional form 釒 |
| `⿰釒皮` | 釒 |
| `⿰&HC-u91d1-full;皮` | 金 as it stands alone, fitted to the place |

A family carries its `place` (`L`, `R`, `T` or `B`). The registry finds a family by spelling alone, so a host offers it only at an operand standing in that place. Both composers read the entity: the Python one as a component in `parse`, the browser one through the record of its character without that character's sequence and hosts. The full form is a local design of this project. No source registers it, and whether a given character was ever written so is not claimed.

## Describe another difference

| Field | Meaning |
| --- | --- |
| Family `id`, `subjects` | An identifier in the publisher's namespace and the spellings from which the family can be found. |
| `reference` | The exact IDS against which the feature locations are read. |
| Axis `id`, `property`, `values` | A key within the family, the feature under comparison and the documented values. |
| Axis `locus` | One or more operand paths. An optional `strokes` list numbers strokes from one in the cited witness. |
| Form `id`, `text`, `traits` | The source or local identity, an exact savable spelling, and the observed axis/value pairs. |
| Source and witness fields | Record the edition, catalogue or font, glyph identifier and relevant evidence. Preserve the version of the outline when measuring geometry. |

Use a feature consistently across families. An axis can carry a `unit`, a `witness` and an `examples` map from each value to a documented form ID. Both axes of 率 have paired examples that hold the other axis constant. For example, `count` can distinguish one dot from two, `continuity` can distinguish a joined horizontal from a divided one, and `direction` can distinguish the direction of a stroke. For a difference in a gap or angle, cite the glyph and face, identify the two strokes, and specify the unit, reference points and scale. A missing observation stays absent from `traits`. A query such as `registry.match(grassFamily.id, { crossbar: 'divided' })` returns witnessed spellings that meet the stated condition.

A spelling can be a registered sequence, an explicit IDS, or a component such as `&GW-u58ec-t;`. An independently catalogued drawing can use a stable entity in the publisher's own namespace with a host-supplied outline. This also represents a visible difference for which the stroke analysis is incomplete. To reproduce such a drawing elsewhere, carry its catalogue, outline and attribution with the text. [Host outlines](../../js/README.md#outlines-of-the-hosts-own)

## Import published sources

`ivdFamilies(text, edition)` reads `IVD_Sequences.txt`. Pass `ivdCollections(collectionsText)` as the third argument to include the published identifier pattern and URL for each collection. Each base and selector keeps **all** its collection and glyph identifiers. U+7387 U+E0102, for example, is registered as Hanyo-Denshi JA4608 and Moji_Joho MJ017116. Registration identifies the glyph collection's constraints and supplies no automatic decomposition. [Unicode, UTS #37](https://www.unicode.org/reports/tr37/) · [Unicode, IVD sequences, 2026-08-03](https://www.unicode.org/ivd/data/2026-08-03/IVD_Sequences.txt)

`ucvFamilies(catalogue)` preserves the ordered glyph witnesses, group, criteria, notes and exceptions for each UCV and NUCV entry. The imported criteria are evidence records. Applying an individual witness as a deliberate component replacement requires the explicit `asReplacement` option. A glyph name whose drawing cannot be written exactly as Unicode text becomes a GlyphWiki entity. Use the criterion to examine its stated context before applying it to a different character. [IRG, Working Document Series](https://www.unicode.org/irg/IWDS.html) · [IRG, N2978 source XML](https://github.com/yi-bai/iwds/blob/8302302d615ff1c1f60ae335b118b10060be0ed4/iwds.xml)

From the repository root, these commands import and check the pinned editions.

```sh
curl -fLO https://www.unicode.org/ivd/data/2026-08-03/IVD_Sequences.txt
curl -fLO https://www.unicode.org/ivd/data/2026-08-03/IVD_Collections.txt
curl -fLO https://raw.githubusercontent.com/yi-bai/iwds/8302302d615ff1c1f60ae335b118b10060be0ed4/iwds.xml
python3 scripts/import_iwds.py iwds.xml --edition N2978 > iwds.json
bun js/scripts/data.mjs
bun js/scripts/check-variation-catalogues.mjs IVD_Sequences.txt 2026-08-03 iwds.json IVD_Collections.txt
```

The check covers 39,509 registrations for 29,642 distinct IVSes and 1,663 source glyph positions in 599 UCV and 14 NUCV entries. These counts measure import coverage. Component-level analyses are curated separately.
