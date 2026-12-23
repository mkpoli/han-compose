/** Encoded characters with a documented path to 巳, 己, 已, or 㔾, in code point order. */
export declare const siCharacters: readonly string[];
/** The sourced decomposition used when an edit opens this operand.
 * @param {string} host */
export declare function siDecomposition(host: string): {
    ids: string;
    regions: string;
    source: {
        title: string;
        licence: string;
        url: string;
        sha256: string;
    };
} | null;
export type SiOccurrence = {
    path: number[];
    text: string;
    form: string;
};
export type Span = {
    text: string;
    start: number;
    end: number;
};
/** Each separately addressable 巳, 己, 已, or 㔾 in the written IDS and reachable encoded operands.
 * Paths descend through the source IDS of encoded characters. Unrelated and unsupported operands
 * remain opaque. An invalid draft has no editable sites.
 * @param {string} ids @returns {SiOccurrence[]} */
export declare function siOccurrences(ids: string): SiOccurrence[];
/** Write a form (by canonical ID or character: `si`/`巳`, `ji`/`己`, `yi`/`已`, `jie`/`㔾`) at
 * exactly one source operand path. Passing `null` leaves the current form unchanged. Expand only
 * ancestors of the requested occurrence, leaving existing entity spellings, selectors, modifiers,
 * slots and marks intact.
 * @param {string} ids @param {readonly number[]} path @param {string | null} form */
export declare function selectSi(ids: string, path: readonly number[], form: string | null): string | undefined;
