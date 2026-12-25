# Stroke-decomposed KAGE-style assembly

When a composite glyph's component cannot be fitted into its target room by whole-component scaling—because non-uniform scaling crushes stroke weights, distorts aspect ratios, or fuses into neighbouring parts—`han-compose` can assemble the component from individual strokes extracted from the font's own donor glyphs, placed independently in KAGE style, and stored as a digest-pinned `part_record` body (`{ b, p, w }`).

## When to use this approach

Use stroke-decomposed assembly when:

1. **Whole-component cuts distort weights or proportions.** Scaling a full-width top radical (`秦` `𡗗`) or standalone sweep (`処` `夂`) into a narrow enclosure pocket thins horizontals, bloats verticals, or leaves necks and collisions.
2. **Cross-donor stroke mixing is needed.** One donor carries the traditional stroke topology (such as `榛`'s `𡗗`, where `㇏` starts at the second horizontal and crosses the third to form an interior counter), while another carries a cleaner individual stroke (such as `秦`'s unpinched `丿`).
3. **Semantic leaf granularity must stay intact.** Grouping the placed strokes of each semantic component into a single `part_record` body preserves 1-to-1 leaf mapping for `sketch`, per-part fills, and interactive editing.

## Two pipelines by font grain

### 1. Variable contour-grain fonts (Noto Sans CJK JP, Noto Serif CJK JP)

In variable fonts where every stroke is already an independent contour with native `light` and `heavy` masters:

1. **Decode donor contours** from the pinned export via `web_export.decode_part`.
2. **Apply per-stroke master weight compensation** along the native `heavy - light` delta (`lo += (heavy - light) * [wx, wy]`, `hi = lo + delta`) to counter anisotropic scaling before fitting.
3. **Fit each stroke contour** independently into its target em-box (`[x0, y0, x1, y1]`) across both masters. Original quadratic/cubic Bézier curves and variable weight interpolation remain intact with zero rasterization.
4. **Bundle the strokes of each semantic leaf** into one `Part` and serialize with `web_export.part_record`.

### 2. Static fused-contour fonts (Nôm Na Tống Woodblock, Fangsong, Kai)

In static fonts where intersecting strokes are merged into a single closed outline:

1. **Decompose strokes** from the donor contour polygon using `han_compose._overlap_cut.extract_strokes_unguided(poly, raster_size=512)` (clean-room medial-axis + notch-cut reconstruction shared with `han-decompose`).
2. **Preserve compound corners unbroken.** Strokes that share an expressive serif or shoulder (such as `夂`'s `㇇`, where the top horizontal meets the diagonal shoulder) must be unioned back together (`unary_union([h, curve])`) before scaling. Splitting across a shoulder creates stair-step artifacts when the two halves are scaled or grown differently.
3. **Fit and grow strokes anisotropically with sharp miters.** Scale each stroke to its KAGE target box, then restore thickness with a mitered anisotropic polygon buffer (`join_style=2`, `mitre_limit=100.0`). Low miter limits clip acute brush peaks into flat caps when `dx` and `dy` differ strongly.
4. **Unify strokes per semantic leaf.** Run `unary_union(strokes).buffer(0)` on each leaf's placed strokes before converting back to `compose.Contour` via `overlap_subtract._polygon_to_contours`. Unifying eliminates overlapping-stroke seams and yields a minimal outer-plus-counter outline (typically 2 contours per leaf) with synthesized `light` and `heavy` masters (`STATIC_GROW`).
5. **Serialize with `web_export.part_record`.**

## Catalogue format and runtime integration

Entries live in data catalogues such as `src/han_compose/wheat-face-cuts.json` (synced to `js/data/` by `bun run data`). Each cut carries:

```json
{
  "host": "榛",
  "label": "榛 𡗗",
  "digest": "<outlineDigest of host glyph>",
  "body": { "b": [35, 326, 503, 880], "p": [["ML...", "...", "..."]], "w": [85.0, 56.0] },
  "box": [35, 326, 503, 880],
  "weight": [0, 0]
}
```

- **Digest pinning:** `digest` is `outlineDigest(record.p)` (SHA-256 of pen commands and weight-400 points, independent of heavy-master deltas). If an export draws a different glyph for `host`, or `host` is excluded, the construct falls back cleanly to standard composition.
- **Weight locking:** Setting `"weight"` sets `fixed: true` on the placed part in both JS (`js/src/constructs.js`) and Python (`src/han_compose/compose.py`), preventing automatic weight balancers from overriding calibrated stroke weights.
- **Parity:** Both `constructParts` (JS) and `_wheat_face` (Python) accept either `body` (pre-assembled `part_record`) or `contours` (live contour indices cut from `host`).

## Verification checklist

1. **Ink density and weight harmony:** Compare left/right ink density against a native reference glyph in the same face (for example `麵` for `⿺⿱𡗗夂面`).
2. **4x zoom inspection:** Inspect acute tips (top of `丿`, uroko serifs) and stroke junctions (`㇇` shoulder, `㇏` crossings) at 4x magnification for bevel clips, steps, or protruding corners.
3. **Weight-axis separation:** Verify zero ink collision between adjacent leaves across `w = 0`, `w = 0.5`, and `w = 1`.
4. **Cold-export leaf parity:** Confirm `sketch` and `compose(..., { separate: true })` produce identical leaf boxes and semantic origin counts from a cold export.
