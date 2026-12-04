export declare const SHAPE_LEN = 71;
/**
 * Compute `{ o, f }` matching `compose_layout.py` (`outlines` and `shape`) from placed `parts`
 * and total stroke `ink`. Returns `null` when `parts` have no non-cut extent.
 * @param {any[]} parts
 * @param {number} ink
 * @param {number} [shapeLen]
 * @returns {{ o: number, f: number[] } | null}
 */
export declare function shapeFeaturesFromParts(parts: any[], ink: number, shapeLen?: number): {
    o: number;
    f: number[];
} | null;
/**
 * Blend `predictedBoxes` smoothly toward `fallbackBoxes` when the layout ensemble's RMS
 * seed disagreement `spread` (in font units) exceeds `low`.
 * @param {number[][]} predictedBoxes
 * @param {number[][]} fallbackBoxes
 * @param {number} spread
 * @param {number} [low]
 * @param {number} [high]
 */
export declare function blendByUncertainty(predictedBoxes: number[][], fallbackBoxes: number[][], spread: number, low?: number, high?: number): number[][];
