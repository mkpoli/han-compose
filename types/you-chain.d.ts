/** Whether `node` is the Korean hooked `又` chain (`#(-㇝x1㇇)` or its legacy spelling).
 * @param {any} node */
export declare const isYouChain: (node: any) => boolean;
export type Lift = {
    range: number[];
    bottom: number;
    top: number;
    offset: number[];
};
export type FaceSpec = {
    digest: string;
    join: number[];
    lift?: Lift;
    normal?: number;
    dx?: number;
    dy?: number;
};
/** @param {string} chain @param {string} style */
export declare function youChainDonors(chain: string, style: string): string[];
/** Attach the face's rising entry hook onto an existing native positional cut of `又`
 *  (e.g. an R cut from 叹/汉, a B cut from 受/友, or an L cut from 欢/双) in its own
 *  uncompressed coordinate space.
 *  @param {import('./compose.js').Composer} composer @param {any} piece */
export declare function youHookPiece(composer: import('./compose.js').Composer, piece: any): {
    contours: any[];
    box: number[];
} | null;
/** @param {import('./compose.js').Composer} composer @param {string} chain @param {number[]} region @param {boolean} atRoot */
export declare function youChainParts(composer: import('./compose.js').Composer, chain: string, region: number[], atRoot: boolean): {
    part: any;
    source: any;
    target: any;
    weight: number[];
    native: any;
    origin: any;
    fixed: boolean;
}[] | null;
