/**
 * Detect and locally yield protruding horizontal strokes between adjacent left (`a`) and right (`b`)
 * groups when their median clearance is healthy but a localized protrusion pinches below `least`.
 * Returns `true` if any contour was retracted.
 * @param {any[]} a
 * @param {any[]} b
 * @param {{ least?: number, stem?: number, size?: number }} [options]
 */
export declare function yieldFacingProtrusions(a: any[], b: any[], { least, stem, size }?: {
    least?: number;
    stem?: number;
    size?: number;
}): boolean;
