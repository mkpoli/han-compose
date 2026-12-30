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
export declare const siOccurrences: (ids: string) => import("./component-occurrences.js").Occurrence[];
export declare const selectSi: (ids: string, path: readonly number[], form: string | null) => string | undefined;
