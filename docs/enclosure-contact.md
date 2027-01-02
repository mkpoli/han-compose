# Stem contact inside a frame

A contact mark belongs to the local enclosure. In [啇](../data/vocab/han-ids.tsv#L8470) and [𠜦](../data/vocab/han-ids.tsv#L29436), it controls where the stem of 古 ends under 冂.

| Enclosure | Equivalent vector | Stem |
| --- | --- | --- |
| `⿵[@ct]冂古` | `⿵[@c:1000]冂古` | Meets the roof |
| `⿵[@c0]冂古` | `⿵[@c:0000]冂古` | Stops below the roof |

## Choosing a drawing

1. Look up the unmarked description in the same face. Preserve a native glyph that satisfies the requested contact. When the interior can be isolated, adjust the stem within the native frame and check the clearance above 口 and beside the hook.
2. For a missing glyph, find the same structure in a compound from that face. [Zhuque Fangsong](licensing.md) supplies the full right side of [滴](../data/vocab/han-ids.tsv#L15043). An expanded 啇 uses all four leaves. A different crown such as 刀 uses only 冂 and 古 from the cut.
3. Match the marked subtree wherever it occurs. For example, expand the 啇 of [摘](../data/vocab/han-ids.tsv#L12327) as `⿰扌⿳亠丷⿵[@c0]冂古`. The stroke change stays inside the four leaves assigned to 啇. The same grouping applies to [嫡](../data/vocab/han-ids.tsv#L9904) and [適](../data/vocab/han-ids.tsv#L23608).

## Registering another native cut

Record both masters and verify the primary outline digest before using contour indices. In the [shared cut data](../js/src/di-contact.json), each stroke run names its contour and endpoints. Keep the attached joint from the compound. For a detached stem, fit the brush entry of the face’s standalone component to both shaft edges in each master. Move the crossbar ends together and carry the adjoining curve control so the tip and the box stay fixed.

Stretch the spaces between uprights, applying the same limits to dots and their supports. Map the group back to its original ink bounds. The Zhuque cut declines a fit that would thin the uprights by more than one eighth. Exclusions, changed outlines, transformed or subtracted groups and mismatched leaf counts retain the existing layout.

Check [JavaScript](../js/tests/di-contact.test.js) and [Python](../tests/test_di_contact.py) at both masters and an intermediate weight. Compare the roof gap, stem lengths above and below 一, width of 口, ink bounds, editable layers and untouched neighbours. Include a narrow column and a transformed enclosure in the rejection cases.
