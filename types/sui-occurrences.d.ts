/** Encoded characters with a documented path to 夂, 夊, 攵, 文, or 攴, in code point order. */
export declare const suiCharacters: readonly string[];
/** The sourced decomposition used when an edit opens this operand.
 * @param {string} host */
export declare function suiDecomposition(host: string): {
    ids: string;
    regions: string;
    source: {
        title: string;
        licence: string;
        url: string;
        sha256: string;
    };
} | null;
export type SuiOccurrence = {
    path: number[];
    text: string;
    form: string;
};
export type Span = {
    text: string;
    start: number;
    end: number;
};
/** Each separately addressable 夂, 夊, 攵, 文, or 攴 in the written IDS and reachable encoded operands.
 * Paths descend through the source IDS of encoded characters. Unrelated and unsupported operands
 * remain opaque. An invalid draft has no editable sites.
 * @param {string} ids @returns {SuiOccurrence[]} */
export declare function suiOccurrences(ids: string): SuiOccurrence[];
/** Write a form (by canonical ID or character: `zhi`/`夂`, `sui`/`夊`, `pu`/`攵`, `wen`/`文`,
 * `pu-full`/`攴`) at exactly one source operand path. Passing `null` leaves the current form
 * unchanged. Expand only ancestors of the requested occurrence, leaving existing entity spellings,
 * selectors, modifiers, slots and marks intact.
 * @param {string} ids @param {readonly number[]} path @param {string | null} form */
export declare function selectSui(ids: string, path: readonly number[], form: string | null): string | undefined;
