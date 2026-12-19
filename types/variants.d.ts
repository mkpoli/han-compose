/**
 * Every character of the export at `base` with the variation sequences it draws, the plain character
 * left out: 者 → [者 U+8005 U+E0101]. Read once a page; an export without the file answers an empty map.
 * @param {string} base The folder holding the export.
 * @param {{ fetch?: (url: string) => Promise<Response> }} [options]
 * @returns {Promise<Map<string, string[]>>}
 */
export declare function variationSequences(base: string, { fetch: get }?: {
    fetch?: (url: string) => Promise<Response>;
}): Promise<Map<string, string[]>>;
/** The CJK compatibility ideograph a standardized variation sequence stands for: 艹 U+8279 U+FE01 is
 *  艹 U+FA5E, 勺 U+52FA U+FE01 is 勺 U+2F828. StandardizedVariants.txt gives each compatibility
 *  ideograph its unified ideograph with U+FE00 onward, counted in code point order among the
 *  compatibility ideographs of that unified ideograph. Null for any other key.
 *  @param {string} key */
export declare function compatibilityIdeograph(key: string): string | null;
export declare const grassIVS: Readonly<{
    connected: "艹󠄀";
    split: "艹󠄂";
    inward: "艹󠄁";
}>;
/** Contextual drawing key for a single grass radical token. @param {string} text */
export declare const grassShape: (text: string) => string | undefined;
/** Minimum contour count required for a host cut of a split/inward grass part (rejects 1-contour 艹 cuts). */
export declare const MIN_VARIANT_CONTOURS: Map<string, number>;
/** Parts with dots that stand apart, by the place their hosts hold them in, with how many dots make
 *  a row and how many a column (0 where the dots form no columns). Some hosts give such a dot to the
 *  neighbouring part: the lower right dot of 雨 in Nôm Na Tống's 靄 goes to 謁, both lower dots in
 *  Zhuque Fangsong's 霏 to 非, and the fourth dot of 魚 in Kureedo's 魞 to 入.
 *  @type {ReadonlyMap<string, { place: string, row: number, column: number }>} */
export declare const DOTTED_PARTS: ReadonlyMap<string, {
    place: string;
    row: number;
    column: number;
}>;
/** Compositional part key for form/cut lookup (`卝` -> `⻀`, `⺅` -> `亻`, Kangxi Radicals U+2F00..U+2FD5 -> Unified Ideographs, grass variants -> `艹`/`⺿`/`⻀`). @param {string} text */
export declare const partKey: (text: string) => string;
/** Attested spellings of the grass radical, grouped by the contextual shape used by the
 * composer. The literal drawings are feature values. Look up each exact sequence in the
 * IVD catalogue for its collection-specific glyph identifiers. */
export declare const grassFamily: {
    id: string;
    subjects: string[];
    reference: string;
    axes: {
        id: string;
        property: string;
        locus: {
            path: never[];
        }[];
        values: string[];
    }[];
    forms: {
        id: string;
        text: string;
        kind: string;
        traits: {
            crossbar: string;
            shape: string;
        };
    }[];
    sources: string[];
};
/** Compare the horizontal span of stroke 1 with stroke 2. Only the longer
 * form has a registered IVS in the 2026-08-03 IVD. */
export declare const tianFamily: {
    id: string;
    subjects: string[];
    reference: string;
    axes: {
        id: string;
        property: string;
        locus: {
            path: never[];
            strokes: number[];
        }[];
        values: string[];
    }[];
    forms: ({
        id: string;
        text: string;
        kind: string;
        traits: {
            firstHorizontal: string;
        };
        sources: ({
            author: string;
            edition: string;
            collection: string;
            identifier: string;
            url: string;
            retrieved?: undefined;
        } | {
            edition?: undefined;
            collection?: undefined;
            identifier?: undefined;
            author: string;
            retrieved: string;
            url: string;
        })[];
        aliases?: undefined;
    } | {
        id: string;
        text: string;
        kind: string;
        aliases: string[];
        traits: {
            firstHorizontal: string;
        };
        sources: {
            author: string;
            retrieved: string;
            url: string;
        }[];
    })[];
};
