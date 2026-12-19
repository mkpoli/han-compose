/**
 * The share of `b`'s ink that lies on `a`'s, as both are drawn with their present weights.
 * @param {any[]} a
 * @param {any[]} b
 */
export declare function inkOverlap(a: any[], b: any[]): number;
/**
 * Draw in the free ends of the top of a part an arch holds, as a font shortens the bar of 天 in 奏: the
 * bar of 石 under 𡗗 runs out past its 丿 and 口 toward the sweeps. Points in the part's top `TAPER_TOP` that
 * lie outside the span of the outline in the band as tall below it keep `TAPER_KEEP` of their reach past
 * it, or less down to `TAPER_LEAST` where that clears the sweeps. Only an end that reaches out further
 * than it stands tall is a bar's: a top no wider than its body, or a corner a stroke runs down from, as of
 * 口 or 刀, keeps its outline. Both masters move alike.
 * @param {any[]} a
 * @param {any[]} b
 * @param {{ size?: number, tol?: number, reach?: number }} [options] `reach` demands a bar end reaching at least
 *   that far past the body.
 * @returns {boolean} Whether the top was drawn in.
 */
export declare function taperTopUnderArch(a: any[], b: any[], { size, tol, reach: leastReach }?: {
    size?: number;
    tol?: number;
    reach?: number;
}): boolean;
/**
 * Fit what an arch holds with its top drawn in before it is narrowed or lowered.
 * @param {any[]} a
 * @param {any[]} b
 * @param {{ stem?: number }} [options]
 * @returns {boolean} Whether `b` was adjusted.
 */
export declare function fitUnderArch(a: any[], b: any[], { stem }?: {
    stem?: number;
}): boolean;
/**
 * Whether drawing in the top of what an arch holds would bend an outline that runs on down the part, as
 * the bar of 石 runs on into its 丿: drawn in, such a bar slants off its stroke.
 * @param {any[]} a
 * @param {any[]} b
 * @param {{ reach?: number }} [options] passed to `taperTopUnderArch`
 */
export declare function drawsInJoined(a: any[], b: any[], { reach }?: {
    reach?: number;
}): boolean;
/**
 * Whether drawing in the top bar of what an arch holds would end it inside a wall it caps, as cutting the
 * bar of 石 back past the side of its 口. A bar over a wider stroke or a slant, as the top of 天 or 禾, is
 * drawn in as the fonts draw it.
 * @param {any[]} a
 * @param {any[]} b
 * @param {number} stem
 * @returns {boolean}
 */
export declare function cutsWall(a: any[], b: any[], stem: number): boolean;
/**
 * Draw an arch cut as one piece at the tallest of `WHOLE_HEIGHTS`, its top kept, that leaves what it
 * holds clear of it by `WHOLE_GAP` of a stem where neither is moved otherwise. Leaves both as they were
 * where none does.
 * @param {any[]} a
 * @param {any[]} b
 * @param {number} stem
 * @returns {'clear' | 'shortened' | null} `'clear'` where it already clears, `'shortened'` where the arch
 *   was drawn shorter, null where it fails to or is not one piece.
 */
export declare function archOver(a: any[], b: any[], stem: number): 'clear' | 'shortened' | null;
/**
 * The sideways clearance from what an arch holds to the sweep on each side of it, in em units: over the
 * rows where a sweep faces the held part, the one a tenth of the way up from the closest. Null on a side
 * no sweep faces.
 * @param {any[]} a
 * @param {any[]} b
 * @returns {[number | null, number | null]}
 */
export declare function sideClearance(a: any[], b: any[]): [number | null, number | null];
/**
 * Slide what an arch holds until it stands about as clear of one sweep as of the other, which is where
 * the faces draw it (拳, 奏, 豢, 春). It moves by no more than `most`, and stays where a sweep faces it on
 * one side only.
 * @param {any[]} a
 * @param {any[]} b
 * @param {number} most
 * @returns {boolean} Whether `b` was moved.
 */
export declare function balanceUnderArch(a: any[], b: any[], most: number): boolean;
/**
 * Whether vertical pair `(a, b)` is a genuine arch-pocket interlock:
 * 1. The learned boxes interlock deeply (`boxB[3] - boxA[1] >= max(95, 1.2 * stem, 1.5 * facingY)`).
 * 2. `a`'s raster mask actually forms an open pocket flanked by ink legs on BOTH sides of `b`'s
 *    horizontal centre inside the overlap band (so non-arch stacks like 蜝 fall through to normal
 *    spacing).
 * 3. The pocket is open downward at `b`'s horizontal centre, which a closed counter like 口 is not.
 * @param {any[]} a
 * @param {any[]} b
 * @param {{ facingY?: number, stem?: number, size?: number }} [options]
 */
export declare function isInterlockedVerticalPair(a: any[], b: any[], { facingY, stem, size }?: {
    facingY?: number;
    stem?: number;
    size?: number;
}): boolean;
/**
 * Shrink a T/丁-style topmost horizontal bar (or slanted top stroke like 禾 in 秦) on `b` when
 * `a`'s arch legs flank it and crowd or collide with its ends. Handles both separate top-bar
 * contours and welded single-contour glyphs (like serif 豕 in 豢) without mutating cached glyphs.
 * @param {Uint8Array} maskA
 * @param {any[]} b
 * @param {{ stem?: number, size?: number }} [options]
 */
export declare function shrinkTopBarUnderArch(maskA: Uint8Array, b: any[], { stem, size }?: {
    stem?: number;
    size?: number;
}): boolean;
/**
 * Shorten the slanted stroke `b` leads with (天 under 𡗗 in the brush faces) until each end stands
 * clear of `a`'s leg. No raster row holds the whole of such a stroke, so its ends are moved as
 * strokes. An end gives up at most half its reach from the stem, and only where that helps.
 * @param {any[]} a
 * @param {any[]} b
 * @param {{ size?: number }} [options]
 * @returns {boolean} Whether the stroke was shortened.
 */
export declare function trimFirstStroke(a: any[], b: any[], { size }?: {
    size?: number;
}): boolean;
/**
 * Resolve collisions on an interlocked vertical pair:
 * 1. If `b` has a T/丁-style topmost horizontal bar (separate or welded) or slanted top stroke
 *    flanked by `a`'s arch legs, clamp the protruding non-corner side(s) to fit the arch opening.
 * 2. If 2D ink still welds or encroaches inside dilated clearance (`radius = 1` cell ≈ 8 units),
 *    apply the cheapest bottom-anchored lowering or narrowing (`sx >= 0.90`) to `b`, with tighter
 *    bounds when only one side touches. One-sided narrowing holds the uncrowded edge fixed if
 *    this clears the contact; unresolved contacts and two-sided squeezes keep `b` centred.
 * Moves `a` only to draw an arch cut as one piece shorter over what it holds. Returns `true` if `b`
 * was adjusted.
 * @param {any[]} a
 * @param {any[]} b
 * @param {{ tol?: number, stem?: number, size?: number, centred?: boolean }} [options] `centred` keeps
 *   `b`'s centre where it is however it is narrowed, lets it narrow to 0.80 before it is lowered, and holds
 *   it within `HELD_ASPECT` of its own proportions, lowering it onto its foot where it cannot narrow or
 *   drawing a one-piece arch shorter over it where that costs less.
 */
export declare function resolveInterlockCollision(a: any[], b: any[], { tol, stem, size, centred }?: {
    tol?: number;
    stem?: number;
    size?: number;
    centred?: boolean;
}): boolean;
