/** Kangxi 羽 spellings (two slant-left strokes ノノ per wing). */
export declare const KANGXI_YU: Set<string>;
/** Encoded 羽 compounds whose native Sans/Serif glyph draws plain 冫 (rather than Kangxi ノノ). */
export declare const SANS_SERIF_PLAIN_YU: Set<string>;
/** Encoded 羽 compounds whose native Pen-writing glyph draws plain 冫 (rather than Kangxi ノノ). */
export declare const PEN_PLAIN_YU: Set<string>;
/** Faces whose native 羽 glyphs draw Kangxi ノノ rather than plain 冫 in every position. */
export declare const KANGXI_YU_FACES: Set<string>;
/**
 * Plain-冫 host whitelist for mixed JP faces (`sans`/`serif`/`pen-writing`), or null when all hosts
 * share one form (`woodblock`/`fangsong`/`regular`).
 * @param {string} style
 */
export declare function plainYuHostSet(style: string): Set<string> | null;
/**
 * Whether an encoded whole glyph or host instance disagrees with a plain-羽 description.
 * @param {any} node
 * @param {string | null | undefined} encoded
 * @param {string} style
 */
export declare function yuGlyphDisagrees(node: any, encoded: string | null | undefined, style: string): boolean;
/** Whether `key` asks for plain 羽 (冫 ticks). @param {string} key */
export declare const isPlainYu: (key: string) => key is "羽";
/** Whether `key` asks for Kangxi 羽 (ノノ slants). @param {string} key */
export declare const isKangxiYu: (key: string) => boolean;
/**
 * Double a native 习 (all 3 contours: ㇆ + 冫) into twin wings for woodblock/fangsong 羽 (冫).
 * @param {any} xiPart
 * @param {boolean} [top]
 */
export declare function twinXiWings(xiPart: any, top?: boolean): {
    contours: any[];
    box: number[];
} | null;
/**
 * Double 习's outer ㇆ frame and seat 彡's top-2 ノノ slants inside each wing (for fangsong 羽󠄀).
 * @param {any} xiPart
 * @param {any} sanPart
 * @param {boolean} [top]
 */
export declare function twinXiSlants(xiPart: any, sanPart: any, top?: boolean): {
    contours: any[];
    box: number[];
} | null;
/**
 * Swap inner strokes of a 2-wing native 羽 (or top cut) to 彡's ノノ slants or 羽's 冫 ticks.
 * @param {any} hostPart
 * @param {any} donorPart
 * @param {'slants' | 'ticks'} mode
 * @param {number} [minY]
 * @param {number} [donorMinX]
 */
export declare function swapYuInners(hostPart: any, donorPart: any, mode: 'slants' | 'ticks', minY?: number, donorMinX?: number): {
    contours: any[];
    box: number[];
} | null;
/**
 * Replace 羽's inner 冫 ticks with two 180°-rotated copies of its own lower rising tick (exact 1:1 weight ノノ).
 * @param {any} yuPart
 */
export declare function yuSlantsFromTick(yuPart: any): {
    contours: any[];
    box: number[];
} | null;
/**
 * Preload donors needed to differentiate 羽 and 羽󠄀/羽︀/羽 on `style`.
 * @param {string} node
 * @param {string} style
 */
export declare function yuDonors(node: string, style: string): string[];
/**
 * Native top-position Kangxi 羽 cut from 翣 or 羿 in Sans/Serif/Pen-writing.
 * @param {any} composer
 * @param {number[]} box
 * @param {(src: number[], dst: number[]) => number} stretchOf
 * @param {(record: any) => any} partOf
 * @param {boolean} [penWriting]
 */
export declare function sansSerifKangxiYuTop(composer: any, box: number[], stretchOf: (src: number[], dst: number[]) => number, partOf: (record: any) => any, penWriting?: boolean): {
    record: {
        h: "羿" | "翣";
        op: string;
        wh: boolean;
    };
    piece: {
        contours: any[];
        box: number[];
    };
} | null;
