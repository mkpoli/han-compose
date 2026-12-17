export type SliceSpec = {
    kind: 'slice';
    start: number | null;
    end: number | null;
};
export type MatrixSpec = {
    kind: 'matrix';
    rows: string[];
};
export type OverlayHalf = SliceSpec | MatrixSpec;
export type OverlayModifier = {
    front: OverlayHalf;
    back: OverlayHalf | null;
};
export type Band = {
    x0: number;
    x1: number;
    cx: number;
    y0: number;
    y1: number;
    cy: number;
};
/**
 * Parse a `⿻[...]` modifier string (`1:`, `:-1`, `1:-1`, `x_,x_`, `1:|b`, etc.).
 * @param {string | undefined | null} note
 * @returns {OverlayModifier | null}
 */
export declare function parseOverlayModifier(note: string | undefined | null): OverlayModifier | null;
/**
 * Whether a parsed `⿻[...]` modifier is equivalent to an unconstrained default overlay (`[:]` or `[x]`).
 * Explicit multi-row/multi-column matrices such as `[xx,xx]` or `[,]` stay parameterized so they are
 * not replaced by an unrelated unparameterized host cut.
 * @param {OverlayModifier | null} parsed
 */
export declare function isTrivialOverlayModifier(parsed: OverlayModifier | null): boolean;
/**
 * Parse an enclosure pocket index (`0`, `1`, `2`, ...) for `⿴[k]`, `⿵[k]`, `⿶[k]`, `⿷[k]`, `⿼[k]`.
 * @param {string | undefined | null} note
 * @returns {number | null}
 */
export declare function parseEnclosureIndex(note: string | undefined | null): number | null;
/**
 * Detect horizontal bars in `parts`, ordered top to bottom (decreasing y in font coordinates).
 * @param {any[]} parts
 * @param {number[]} box
 * @param {number} [size]
 * @param {boolean} [fallback] When true (default), return a single full-extent band if no horizontal bars qualify.
 * @returns {Band[]}
 */
export declare function findHorizontals(parts: any[], box: number[], size?: number, fallback?: boolean): Band[];
/**
 * Detect vertical stems in `parts`, ordered left to right (increasing x in font coordinates).
 * @param {any[]} parts
 * @param {number[]} box
 * @param {number} [size]
 * @param {boolean} [fallback] When true (default), return a single full-extent band if no vertical stems qualify.
 * @returns {Band[]}
 */
export declare function findVerticals(parts: any[], box: number[], size?: number, fallback?: boolean): Band[];
/** Settle a stem overlay's white space after the enclosing layout and weight passes.
 * All horizontal bands share one gap budget; translating a band preserves its stroke weight.
 * @param {any[]} parts
 */
export declare function settleStemOverlays(parts: any[]): void;
/**
 * Parameterized overlay entry point for `⿻[note] A B`.
 * Returns placed parts, or `null` to fall back to standard overlay layout.
 * @param {any} composer
 * @param {any[]} children
 * @param {string | undefined} note
 * @param {number[]} region
 */
export declare function parameterizedOverlay(composer: any, children: any[], note: string | undefined, region: number[]): any[] | null;
/**
 * Find all distinct ink-separated enclosed/semi-enclosed pockets of `outer` for `op`,
 * ordered according to Bai-IDS §6.6.
 * @param {any} composer
 * @param {string} op
 * @param {any[]} outer
 * @param {number[]} region
 * @param {number} [size]
 * @param {boolean} [infer] Require walls across the center of an unnumbered opening.
 * @returns {number[][]}
 */
export declare function indexedEnclosureRooms(composer: any, op: string, outer: any[], region: number[], size?: number, infer?: boolean): number[][];
/**
 * Parameterized indexed enclosure entry point for `⿴[k]`, `⿵[k]`, `⿶[k]`, `⿷[k]`, `⿼[k]`.
 * Returns placed parts, or `null` to fall back to standard enclosure layout.
 * @param {any} composer
 * @param {string} op
 * @param {any[]} children
 * @param {string | undefined} note
 * @param {number[]} region
 */
export declare function indexedEnclose(composer: any, op: string, children: any[], note: string | undefined, region: number[]): any[] | null;
