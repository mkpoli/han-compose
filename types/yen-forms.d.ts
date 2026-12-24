export type Contour = {
    light: ArrayLike<number>;
    heavy: ArrayLike<number>;
    ops: any[];
};
export type Glyph = {
    contours: Contour[];
    box: number[];
};
/** How far a cell may press the opened-out 円 before the foot of 靑 is cut for it instead. */
export declare const YEN_STRETCH = 1.35;
/**
 * Whether a cut is a 円: one bar under the roof, where 月 has two, and a left leg that stands.
 * @param {Glyph} glyph
 * @param {number[]} region
 */
export declare function drawsYen(glyph: Glyph, region: number[]): boolean;
/**
 * The contours of 円 at the foot of a 靑 whose frame closes over two counters, opened out to `frame`.
 * The strokes, the corners and the hook keep their size; only the lengths between them grow.
 * Null where the glyph is not drawn so.
 * @param {Glyph | null | undefined} glyph
 * @param {number[]} frame
 * @returns {Contour[] | null}
 */
export declare function yenFromQing(glyph: Glyph | null | undefined, frame: number[]): Contour[] | null;
/**
 * What a lid under 冂 or 𰀃 draws, in every face: ⿵冂丄 is 円 and ⿵冂亠 holds a dot over a bar;
 * under 𰀃 each stands below 一. Null for any other description.
 * @param {any} node
 * @returns {any}
 */
export declare function jiongLid(node: any): any;
/**
 * A stack standing on ⿵冂亠, with 円 in its place, and the foot it is to stand on: ⿱𥫗⿱龶⿵冂亠 as
 * 箐 is written. 𦬒 over 𰀃 draws the strokes of 艹 over 龶 over 冂 and is read so. Null for any other node.
 * @param {any} node
 * @returns {{ twin: any, foot: any } | null}
 */
export declare function yenTwin(node: any): {
    twin: any;
    foot: any;
} | null;
/**
 * The 円 or 月 a glyph stands on: the contours above it and of it, the box its frame fills (from
 * the shoulder, where a leg sweeps out) and how high in it the bar of 円 stands, null under 月.
 * `among` names the contours the foot may be made of, all unless given; it holds the lowest of them.
 * @param {Glyph} glyph
 * @param {number[]} [among]
 * @returns {{ top: number[], foot: number[], box: number[], bar: number | null } | null}
 */
export declare function yenFoot(glyph: Glyph, among?: number[]): {
    top: number[];
    foot: number[];
    box: number[];
    bar: number | null;
} | null;
/** Where in a character, as shares of its width and height (y up), a description stands a part on 円.
 * @param {any} node @param {number[]} [cell] @returns {number[][]} */
export declare function yenCells(node: any, cell?: number[]): number[][];
/**
 * `glyph` with the 月 (or the 円 with a swept leg) it stands on replaced by 円: `yen`'s contours in
 * the box of the foot, weighted to its strokes. Null where either cannot be measured.
 * @param {Glyph} glyph
 * @param {{ top: number[], foot: number[], box: number[] }} cut
 * @param {{ contours: Contour[], box: number[] }} yen
 * @returns {Contour[] | null}
 */
export declare function onYen(glyph: Glyph, cut: {
    top: number[];
    foot: number[];
    box: number[];
}, yen: {
    contours: Contour[];
    box: number[];
}): Contour[] | null;
/**
 * The bar of 円 for a frame already placed: a plain stroke as thick and as sloped as the face's own
 * 一, without its serif, from the middle of one leg to the middle of the other.
 * @param {Glyph} stroke 一
 * @param {any[]} frame the placed parts of 冂
 * @param {number[]} box their bounds
 * @param {number} y the height of the bar's middle
 * @param {number} press the frame's height as a share of a whole character's
 */
export declare function wallBar(stroke: Glyph, frame: any[], box: number[], y: number, press: number): {
    part: {
        contours: any[];
        box: number[];
    };
    target: number[];
} | null;
/** The characters a description holding 円 or a lid under 冂 is drawn from, for the loader to fetch first.
 * @param {any} node @returns {string[]} */
export declare function yenSources(node: any): string[];
/** Which contour of 丹 is its dot: small, solid and in the middle of the upper half; -1 where none stands alone.
 * @param {Glyph} dan @returns {number} */
export declare function danDot(dan: Glyph): number;
/** The opening of ⿸ let out to a part's own seat over its two open sides: the outer part ends
 *  there, and what it covers need not.
 * @param {number[]} room @param {number[]} box */
export declare const openedRoom: (room: number[], box: number[]) => number[];
