/**
 * Measure the narrow protrusion depth (in font units) and max normalized span (`0..1`)
 * along one side (`'T' | 'B' | 'L' | 'R'`) of `parts` inside `box`.
 * @param {any[]} parts
 * @param {number[]} box
 * @param {'T' | 'B' | 'L' | 'R'} side
 * @param {number} [size]
 * @returns {{ depth: number, spanFrac: number }}
 */
export declare function measureEdgeProtrusion(parts: any[], box: number[], side: 'T' | 'B' | 'L' | 'R', size?: number): {
    depth: number;
    spanFrac: number;
};
/**
 * Compute optical clearance recovery (font units) for a protrusion of `depth` and `spanFrac`
 * given stroke width `stem`. Matches the 263-glyph BMP 厂/广 fit:
 * flat (`depth = 0`) -> 0; narrow protrusion -> `min(0.24 * stem, 0.28 * depth * (1 - spanFrac))`.
 * @param {number} depth
 * @param {number} spanFrac
 * @param {number} stem
 * @returns {number}
 */
export declare function protrusionClearanceGain(depth: number, spanFrac: number, stem: number): number;
/**
 * Relax closed-side clearance in a `⿸` enclosure (`厂`, `广`) when `inner` has a narrow top
 * protrusion (like `申`, `亠`, `十`, `山`) or excessive left clearance against the sweeping spine.
 * Mutates `inner` targets in place only if the expanded placement stays collision-free.
 * @param {any} composer
 * @param {string} op
 * @param {any[]} outer
 * @param {any[]} inner
 * @param {number[]} region
 */
export declare function relaxEnclosureProtrusion(composer: any, op: string, outer: any[], inner: any[], region: number[]): boolean;
