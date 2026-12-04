/**
 * Rasterize `parts` into `box` (subtracting `cut` parts), matching Python `compose.raster`.
 * @param {any[]} parts
 * @param {number} [size]
 * @param {number[]} [box]
 */
export declare function rasterInBox(parts: any[], size?: number, box?: number[]): Uint8Array<ArrayBuffer>;
/**
 * Union of drawn boxes of non-cut `parts`, or null when empty.
 * @param {any[]} parts
 * @returns {number[] | null}
 */
export declare function inkBox(parts: any[]): number[] | null;
/**
 * Fixed-em IoU between `drawnParts` and `truthParts`.
 * Keeps position and scale errors visible (unlike aligned IoU).
 * @param {any[]} drawnParts
 * @param {any[]} truthParts
 * @param {number} [size]
 * @param {number[]} [box]
 */
export declare function fixedIoU(drawnParts: any[], truthParts: any[], size?: number, box?: number[]): number;
/**
 * Aligned IoU: stretches each drawing to its own ink box before rasterizing, scoring shape alone.
 * @param {any[]} drawnParts
 * @param {any[]} truthParts
 * @param {number} [size]
 */
export declare function alignedIoU(drawnParts: any[], truthParts: any[], size?: number): number;
/**
 * Ratio of drawn outer width to reference outer width.
 * @param {any[]} drawnParts
 * @param {any[]} truthParts
 */
export declare function frameWidthRatio(drawnParts: any[], truthParts: any[]): number;
/**
 * Inner ink occupancy relative to an enclosing cavity box `[x0, y0, x1, y1]`.
 * @param {any[]} innerParts
 * @param {number[] | null} cavityBox
 */
export declare function innerCavityOccupancy(innerParts: any[], cavityBox: number[] | null): {
    widthRatio: number;
    heightRatio: number;
    areaRatio: number;
} | null;
/**
 * Median horizontal and vertical stroke run lengths in font units from a raster mask.
 * @param {Uint8Array} mask
 * @param {number} size
 * @param {number} [span]
 * @returns {[number, number]}
 */
export declare function stemWidths(mask: Uint8Array, size: number, span?: number): [number, number];
/**
 * Drawn vs reference stroke-width ratio `[horizontalRunRatio, verticalRunRatio]`.
 * @param {any[]} drawnParts
 * @param {any[]} truthParts
 * @param {number} [size]
 * @returns {[number, number]}
 */
export declare function strokeWidthRatio(drawnParts: any[], truthParts: any[], size?: number): [number, number];
/**
 * Minimum box-level clearance between disjoint non-cut parts, normalized by `stem`.
 * Returns `null` for single-part drawings.
 * @param {any[]} parts
 * @param {number} [stem]
 */
export declare function minInterPartClearance(parts: any[], stem?: number): number | null;
/**
 * Quantile `q` in `[0, 1]` of numeric array `values`.
 * @param {number[]} values
 * @param {number} q
 */
export declare function quantile(values: number[], q: number): number;
/** @param {number[]} values */
export declare const median: (values: number[]) => number;
/**
 * Aggregate per-character benchmark rows into summary statistics.
 * @param {Array<{
 *   ok: boolean,
 *   fixedIoU?: number,
 *   alignedIoU?: number,
 *   frameWidthRatio?: number,
 *   strokeRatio?: [number, number],
 *   minClearance?: number | null,
 * }>} rows
 */
export declare function summarizeMetrics(rows: Array<{
    ok: boolean;
    fixedIoU?: number;
    alignedIoU?: number;
    frameWidthRatio?: number;
    strokeRatio?: [number, number];
    minClearance?: number | null;
}>): {
    count: number;
    drawn: number;
    coverage: number;
    fixedMean: number;
    fixedP10: number;
    alignedMean: number;
    alignedP10: number;
    frameWidthMedian: number;
    strokeRatioMedian: number[];
};
/**
 * Evaluate whether `candidate` (with a rule disabled) passes the deletion gate against `baseline`.
 * @param {ReturnType<typeof summarizeMetrics>} baseline
 * @param {ReturnType<typeof summarizeMetrics>} candidate
 * @param {{ fixedMean?: number, fixedP10?: number, alignedMean?: number, alignedP10?: number }} [tolerances]
 */
export declare function ablationVerdict(baseline: ReturnType<typeof summarizeMetrics>, candidate: ReturnType<typeof summarizeMetrics>, tolerances?: {
    fixedMean?: number;
    fixedP10?: number;
    alignedMean?: number;
    alignedP10?: number;
}): {
    pass: boolean;
    reasons: string[];
    deltas: {
        drawn: number;
        fixedMean: number;
        fixedP10: number;
        alignedMean: number;
        alignedP10: number;
    };
};
