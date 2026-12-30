/** The source IDS and regions behind an encoded occurrence.
 * @param {string} host */
export declare function twentyDecomposition(host: string): {
    ids: string;
    regions: string;
    source: {
        title: string;
        licence: string;
        url: string;
        sha256: string;
    };
} | null;
export declare const twentyCharacters: readonly string[];
/** Sites inside encoded hosts name their corpus spelling. Native fonts may draw a different bar. */
export declare const twentyOccurrences: (ids: string) => import("./component-occurrences.js").Occurrence[];
/** Select either bar explicitly. Pass null to leave the text intact. */
export declare const selectTwenty: (ids: string, path: readonly number[], form: string | null) => string | undefined;
