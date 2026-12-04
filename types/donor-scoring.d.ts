/**
 * Log aspect ratio `log(width / height)` of a `[x0, y0, x1, y1]` box.
 * @param {number[]} box
 */
export declare function logAspect(box: number[]): number;
/**
 * Continuous penalty when fitting `cutBox` into `targetBox` exceeds `stretchLimit`.
 * Zero within `stretchLimit`, so undeformed cuts outrank cuts that would distort or abort `learned()`.
 * @param {number[]} cutBox
 * @param {number[]} targetBox
 * @param {number} stretchLimit
 */
export declare function stretchPenalty(cutBox: number[], targetBox: number[], stretchLimit: number): number;
/**
 * Consensus median log-aspect of native (`v === 1`) candidate cuts, or `null` when fewer than 3 exist.
 * @param {Array<{ v: number, box: number[] }>} entries
 */
export declare function consensusLogAspect(entries: Array<{
    v: number;
    box: number[];
}>): number | null;
/**
 * Mild outlier penalty when a cut deviates from the slot's consensus aspect AND is farther from
 * `targetLogAspect` than the consensus itself is.
 * @param {number} cutLogAspect
 * @param {number} targetLogAspect
 * @param {number | null} consensus
 */
export declare function consensusAspectPenalty(cutLogAspect: number, targetLogAspect: number, consensus: number | null): number;
/**
 * Whether an operand's own native glyph should beat the best host cut because the host cut
 * exceeds `stretchLimit` while the own glyph fits within `stretchLimit`.
 * @param {number[]} hostBox
 * @param {number[]} ownBox
 * @param {number[]} targetBox
 * @param {number} stretchLimit
 */
export declare function preferOwnOverStretchedHost(hostBox: number[], ownBox: number[], targetBox: number[], stretchLimit: number): boolean;
