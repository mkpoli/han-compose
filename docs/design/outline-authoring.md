# Outline Authoring: CFF Cubics vs Hand-Written Quadratics

## The Failure Mode

Synthetic or variant glyph outlines authored by hand with quadratic Bézier (`Q`) commands repeatedly look rough, pinched, or hand-drawn next to native CJK font glyphs. Two geometric mismatches cause this:

1. **Asymmetric opposing control points**: On a stroke bounded by two curves, hand-picked `Q` off-curve points rarely share matching curvature or tangent direction across the outer and inner edges. One side bows far off the chord while the opposite side stays nearly flat, producing uneven stroke thickness and wavy silhouettes.
2. **Inconsistent corner vs off-curve handling**: Mixing sharp `L` corners with far-off `Q` control points breaks G1/C1 continuity at joins. When `han-compose` later weight-matches or scales the outline inside a compound host (such as `紅`, `結`, or `絲`), those tangent discrepancies amplify into visible kinks or spurs.

TrueType (`.ttf` / variable font) extractions also emit `Q` commands, but foundry-engineered TrueType splines maintain implicit on-curve midpoints and consistent tangent symmetry. Hand-authored `Q` paths do not.

## Historical Incidents

This same root cause has recurred across multiple `han-compose` fixes:

- **`#645` (`feat/returning-yao-all-faces`) → `90b67d4c` → `7a095938` → `#839` (`b653452b`) → `#853`**: Returning `幺` (`VR/5E7A-03`) required four separate redraws across Sans, FangSong, Regular, Woodblock, and Pen Kai because initial hand-written `Q` paths had mismatched opposing handles (for example, +94 px bow on the outer main diagonal vs +12 px on the inner edge in Sans).
- **`#752` (`9790db34`)**: CFF fallback `curveTo` outlines needed proper `Cu2QuPen` conversion when exporting into quadratic pipelines rather than ad-hoc curve rewriting.
- **`#736` (`69c78ad1`)**: Outline loops with mismatched corner/handle geometry developed spurs under heavier weight-matching.

## Standing Authoring Rule

1. **Start from the face's native font outline**: Extract the closest native glyph from the face's CFF OpenType master (`C` cubics, e.g. `NotoSansCJK-Regular.ttc`, `NotoSerifCJK-Regular.ttc`) or foundry TrueType master (`TW-Kai.ttf`, `Kureedo.ttf`), rather than authoring a fresh `Q` path from scratch.
2. **Edit only the differing stroke**: Keep all shared native contours verbatim. When joining a new stroke into an existing native cubic curve, compute the exact intersection and split the native cubic with de Casteljau's algorithm so the surviving sub-curve preserves the foundry's exact tangent and curvature.
3. **Keep separate per-stroke contours for weighted compound donors**: When `matchedYaoForTarget` runs `prepareWeight` on a single unioned contour, offsetting inward/outward at sharp concave stroke crossings digs rounded indentations (`凹陷`) into every junction. Storing compound donors (`silk-yao-env.json`) as separate foundry-native stroke contours eliminates concave crossing vertices completely.
4. **Match natural stroke slant when cutting calligraphic faces (`Regular`, `Pen`, `Fangsong`)**: Unlike Sans, Serif, and Woodblock, `TW-Kai` (`Regular`), `Kureedo` (`Pen`), and `ZhuqueFangsong` (`Fangsong`) have slanted horizontal strokes (~4°–12° upward left-to-right). Never subtract an axis-aligned horizontal rectangle across a horizontal bar or counter on these faces — it bites into the left entry and leaves hanging tips on the right. Instead, either splice exact font contour vertices or compute a slope-extrapolated polygon directly from the target bar's own left and right vertices, and transplant a native `橫折` corner (e.g. from `同`'s `口`) when exposing a new brush turn.
5. **Verify at 2× in compound hosts (and 4× zoom on surgical cuts)**: Always inspect standalone and horizontally compressed compound renders (`紅`, `幼`, `結`, `絲`, `率`, `𢛀`, `𱨷`) in both light and dark modes, plus zoomed cut regions, before merging.

## Acknowledgements (鳴謝)

鳴謝 **UTAI物代**（`IDS工坊`，2026-12-20）指出 Sans 迴筆「幺」（`VR/5E7A-03`）上部筆畫呈現手繪粗糙感，並準確定位問題源自硬控制點與遠離曲線控制點處理不一致及貝塞爾切線方向錯位。
