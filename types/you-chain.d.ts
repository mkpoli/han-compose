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
    room?: number;
};
/** @param {string} chain @param {string} style */
export declare function youChainDonors(chain: string, style: string): string[];
/** Attach the face's rising entry onto a native positional cut of `又` (R of 叹, B of 受, L of 欢), at
 *  the head of its own descending stroke. The entry ends just past the bar's left end, clear of the part
 *  beside it. A cut its face already draws with the entry is returned as it is.
 *  @param {import('./compose.js').Composer} composer @param {any} cut
 *  @param {{ apart?: boolean, within?: boolean }} [place] `apart`: `乀` may be a short `丶` below the bar, as on
 *    the left of 欢; `within`: the entry stays under the bar where
 *    its least length allows, as beside the enclosing stroke of 反 */
export declare function youHookPiece(composer: import('./compose.js').Composer, cut: any, { apart, within }?: {
    apart?: boolean;
    within?: boolean;
}): any;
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
