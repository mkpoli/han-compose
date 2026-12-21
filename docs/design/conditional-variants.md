# Structure-conditioned component variants

Many Han components change shape depending on the IDS operator and operand slot they occupy. A standalone glyph such as `走` or `虍` cannot simply be scaled into an enclosure box: in `⿺走X` its final stroke sweeps under `X`, and in `⿸虍X` its hood opens wider to seat `X`. The composer treats these as **structure-conditioned variants** keyed by `(component, place)` and, where needed, by the enclosing or sibling component.

For explicit user-selectable variation families (IVD, UCV, `率`, `艹`, `天`), see [Variation registry](variation-registry.md). For two-part enclosures that expand into multi-part layouts (`⿴行X → ⿲彳X亍`), see [Split enclosure layouts](../split-enclosures.md).

## Slot model (`place`)

Every operand in an IDS tree receives a `place` matching `han-decompose`'s library index:

| Structure | Operand places | Example |
| --- | --- | --- |
| `⿰AB` | `L`, `R` | `金` at `L` in `⿰金皮` |
| `⿲ABC` | `L`, `C`, `R` | `亻` at `L` in `⿲亻丨久` |
| `⿱AB` | `T`, `B` | `竹` at `T` in `⿱竹毛` |
| `⿳ABC` | `T`, `M`, `B` | `火` at `B` in `⿳穴工火` |
| `⿴` `⿵` `⿶` `⿷` `⿸` `⿹` `⿺` `⿼` `⿽` `⿻` | `<op>0` (outer/first), `<op>1` (inner/second) | `走` at `⿺0` in `⿺走⿲青⿱衣竹谷`; `虍` at `⿸0` in `⿸虍⿰片里` |

## Resolution order

When drawing a component at `(component, place)`, the Python (`src/han_compose/compose.py`) and browser (`js/src/compose.js`) composers resolve its conditional form in this order:

1. **Explicit override.** A full-form entity (`&HC-u91d1-full;`) or an explicit IVS/variant spelling suppresses automatic positional substitution and draws the requested form directly.
2. **Native host library cuts at `(component, place)`.** When the export holds verified cuts of `component` at `place` (for example `走` at `⿺0` from `超`, `趙`, `赿`, or `虍` at `⿸0` from `慮`, `虜`, `虞`), the composer ranks and selects a host cut matching the sibling or enclosed operand.
3. **Designed enclosure donor cuts (`ENCLOSURE_FORMS`).** When no native host is available or a face needs an explicit opening, the composer draws the outer frame from a curated donor cut keyed by `(op, component)`.
4. **Kin-enclosure grafting (`_kin_outer` / `kin.json`).** When an enclosing component has no native hosts at `place` (such as `足` at `⿺0` in `䟳`), the composer grafts its upper part onto the enclosing sweep of the kin component with the most hosts at `place` (such as `走` for `足`).
5. **Linear positional radical forms (`L`, `R`, `T`, `B`).** Components listed in `data/vocab/han-component-forms.tsv` take their positional radical form (`金 → 釒` at `L`, `刀 → 刂` at `R`, `竹 → 𥫗` at `T`, `火 → 灬` at `B`).
6. **Inner-slot and sibling-conditioned adjustments.** Selected inner operands adapt to their enclosing or neighboring frame (for example rising bottom strokes at `⿹1` under halberd frames, or stroke yielding inside `門`/`门`/`鬥`).
7. **Standalone glyph fallback.** Only when none of the conditional rules apply does the composer fit the component's standalone glyph into the slot.

## Conditional variant categories

### Linear positional forms (`L`, `R`, `T`, `B`)

The 32 place-tagged rows of `data/vocab/han-component-forms.tsv` (sourced from `cjkvi-variants` `radical-variants.txt`) map a canonical component to its positional radical form only at the named place:

| Place | Examples (`canonical → conditional form`) | Full-form override |
| --- | --- | --- |
| `L` | `人 → 亻`, `水 → 氵`, `手 → 扌`, `示 → 礻`, `衣 → 衤`, `金 → 釒`/`钅`, `言 → 訁`/`讠`, `食 → 飠`/`饣`, `糸 → 糹`/`纟`, `玉 → 𤣩`, `犬 → 犭`, `牛 → 牜`, `足 → 𧾷` | `fullFormFamilies` (`&HC-uXXXX-full;`) |
| `R` | `刀 → 刂`, `攴 → 攵`, `邑 → 阝` | `fullFormFamilies` (`&HC-uXXXX-full;`) |
| `T` | `艸 → 艹`/`䒑`, `竹 → 𥫗`, `爪 → 爫`, `网 → 罒`/`㓁`, `襾 → 覀`, `人 → 𠆢`, `羊 → 𦍌` | `fullFormFamilies` (`&HC-uXXXX-full;`) |
| `B` | `火 → 灬`, `水 → 氺`, `心 → 㣺`, `木 → 朩` | `fullFormFamilies` (`&HC-uXXXX-full;`) |

Rows in `data/vocab/han-component-forms.tsv` without a place tag (such as `忄`, `王`, `才`) never trigger automatic positional substitution.

### Enclosure outer frames (`⿺0`, `⿸0`, `⿵0`, `⿹0`)

Outer operands of directional enclosures require stretched sweeps or opened pockets that their standalone glyphs lack:

| Place | Components | Mechanism and canonical donors |
| --- | --- | --- |
| `⿺0` | `走`, `米`, `克`, `电`, `尺`, `爪`, `毛` | Native `⿺0` hosts when present (e.g. `走` from `超`, `趙`); `ENCLOSURE_FORMS['⿺']` donors (`走 ← 趄`, `米 ← 𮇇`, `克 ← 尅`, `电 ← 𫌷`, `尺 ← 咫`, `爪 ← 爬`, `毛 ← 毡`) with counter-box seating |
| `⿺0` (kin) | `足`, `麥`, and other lower-left frames lacking native hosts | `_kin_outer` (`kin.json`) combines the component's upper part with the kin's enclosing sweep (e.g. `走` for `足`) |
| `⿸0` | `虍` | Native `⿸0` cuts from `慮`, `虜`, `虞`, plus `hu-room` opening; `{84}` (`㇯㇯虍⺊七`) and `{13}` (`⿱⺊{84}`) cuts in `js/src/component-forms.js` |
| `⿵0` | `乃`, `冂`, `齊`, `齐`, `网` | `ENCLOSURE_FORMS['⿵']` donors (`乃 ← 夃`, `冂 ← 𭰲`, `齊 ← 齎`, `齐 ← 斎`, `网 ← 罔`) |
| `⿹0` | `戈`, `弋`, `戋`, `㦮` | `DAI_GE_FRAME` (`戈 ← 戴`), `YI_FRAME` (`弋 ← 貳`), and right-top host cuts |

### Inner-slot and sibling-conditioned forms

Some variants depend on both the slot and the neighboring component:

| Condition | Component | Behavior |
| --- | --- | --- |
| `⿹1` under `HALBERD_ENCLOSURES` (`戈`, `弋`, `𢦏`, `𢦒`, `戉`, `戊`, `戌`, `戋`, `㦮`, `㦰`, `或`) | Inner operand (`工` in `式`, `⿱口䒑` in `鐡`) | Prefers hosts whose bottom horizontal rises like a left-side positional form (`underHalberd`) |
| `⿵1` inside `門`, `门`, `鬥` | `天` | Last stroke yields to the enclosing hook as a dot (避讓), cut from `迗`, `関`, `癸`, or `𨳨` |
| `⿰` sibling (`L` of `⿰天天`) | `天` | Left `天` borrows the short diagonal of `夫` in `規` so the right `天` can sweep underneath |

## Coordination with `han-decompose`

`han-decompose` stores component cuts indexed by `(class, style, place)` using the same place vocabulary (`L`, `C`, `R`, `T`, `M`, `B`, `⿺0`, `⿸0`, `⿵0`, `⿹0`, `⿹1`, …). Structure-conditioned variants recorded in `han-decompose` flow into `han-compose`'s host libraries so both decomposition and composition agree on which shape a component takes in a given structure.

## Sources

- `src/han_compose/compose.py` (`_kin_outer`, enclosure placement, positional form lookup) and `js/src/compose.js` (`ENCLOSURE_FORMS`, `HALBERD_ENCLOSURES`, `enclosureForm`, `kinOuter`, `hu-room`).
- `data/vocab/han-component-forms.tsv` and `js/src/full-forms.js` (`fullFormFamilies`, built from `cjkvi-variants` `radical-variants.txt` at `e4f1da2`).
- `docs/design/variation-registry.md` and `docs/split-enclosures.md`.
