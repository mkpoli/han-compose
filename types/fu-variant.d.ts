export type Part = import('./stroke-donors.js').OutlinePart;
/** @param {import('./compose.js').Composer} composer */
export declare function fuVariant(composer: import('./compose.js').Composer): {
    v: number;
    b: number[];
    p: any[];
    _part: {
        contours: any[];
        box: number[];
    };
} | null;
