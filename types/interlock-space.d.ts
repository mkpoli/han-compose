/**
 * The share of `b`'s ink that lies on `a`'s, as both are drawn with their present weights.
 * @param {any[]} a
 * @param {any[]} b
 */
export declare function inkOverlap(a: any[], b: any[]): number;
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
 * Never mutates `a`. Returns `true` if `b` was adjusted.
 * @param {any[]} a
 * @param {any[]} b
 * @param {{ tol?: number, stem?: number, size?: number, centred?: boolean }} [options] `centred` keeps
 *   `b`'s centre where it is however it is narrowed, and lets it narrow to 0.80 before it is lowered.
 */
export declare function resolveInterlockCollision(a: any[], b: any[], { tol, stem, size, centred }?: {
    tol?: number;
    stem?: number;
    size?: number;
    centred?: boolean;
}): boolean;
