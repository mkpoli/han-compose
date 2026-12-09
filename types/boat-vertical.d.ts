export declare const BOAT_VERTICAL_KEY = "\u2FFB\uD841\uDD3E\u2FF1\u4E36\u4E28";
/** @param {string} key */
export declare const boatVerticalDonors: (key: string) => string[];
/** Locate the detached lower dot (and optional upper dot) inside a two-dot 舟 glyph or host cut.
 *  Native 舟 pieces that already draw a tall vertical stroke (h/w >= 2.5 or merged) return null.
 *  @param {{ contours: any[], box: number[] }} glyph */
export declare function findTwoDotBoatContours(glyph: {
    contours: any[];
    box: number[];
}): {
    boxes: number[][];
    lowerDotIndex: number;
    upperDotIndex: number;
} | null;
/** Whether explicit ⿻𠔾⿱丶丨 should bypass the 舟 identity alias so neither standalone two-dot 舟
 *  nor two-dot compounds like 盘 override the requested lower 丨.
 *  @param {import('./compose.js').Composer} composer @param {string} key */
export declare function needsBoatVertical(composer: import('./compose.js').Composer, key: string): boolean;
/** @param {import('./compose.js').Composer} composer @param {string} key @param {number[]} region */
export declare function boatVerticalParts(composer: import('./compose.js').Composer, key: string, region: number[]): {
    part: any;
    source: any;
    target: any;
    weight: number[];
    native: any;
    origin: any;
}[] | ({
    part: any;
    source: any;
    target: any;
    weight: number[];
    native: any;
    origin: any;
    rccLeaf: number;
} | {
    part: any;
    source: any;
    target: any;
    weight: number[];
    native: any;
    origin: any;
    fixed: boolean;
    rccLeaf: number;
})[] | null;
