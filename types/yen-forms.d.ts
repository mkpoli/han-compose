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
 * ⿵冂亠, or a stack standing on it, with 円 in its place, and the foot it is to stand on:
 * ⿱𥫗⿱龶⿵冂亠 as 箐 is written. 𦬒 over 𰀃 draws the strokes of 艹 over 龶 over 冂 and is read so. Null for any other node.
 * @param {any} node
 * @returns {{ twin: any, foot: any } | null}
 */
export declare function yenTwin(node: any): {
    twin: any;
    foot: any;
} | null;
/**
 * A stack standing on 円, written 円 or ⿵冂丄, in the shape `yenTwin` returns. Null for any other node.
 * @param {any} node
 * @returns {{ twin: any[], foot: string } | null}
 */
export declare function yenStanding(node: any): {
    twin: any[];
    foot: string;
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
/** How high the bar of a 円 stands in it, null for any other drawing. @param {Glyph} glyph */
export declare function yenBar(glyph: Glyph): number | null;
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
/** 円 as its frame and the 丄 inside it, for a view that addresses them apart. A face that writes 円
 * in strokes is divided between them; one that draws it in a single outline takes its own `frame`
 * 冂 and has the bar and the stem drawn where 円 has them. Null where neither can be read.
 * @param {Glyph} yen @param {Glyph | null} frame @param {Glyph | null} stroke 一 of the face
 * @returns {Contour[][] | null} */
export declare function splitYen(yen: Glyph, frame: Glyph | null, stroke: Glyph | null): Contour[][] | null;
/** 龶 as the strokes above its lowest bar and that bar, for 𦬒 over 𰀃, which divide it so. Null
 * where no line between the two lowest bars crosses the stem alone.
 * @param {Glyph} glyph @returns {Contour[][] | null} */
export declare function splitLowestBar(glyph: Glyph): Contour[][] | null;
/** The strokes a glyph writes above its foot as those of the lower of two operands and those of the
 * upper: what touches the lowest of them, and the rest. Null where the two touch or do not stand
 * one over the other.
 * @param {Contour[]} contours @returns {number[][] | null} the upper's and the lower's contours */
export declare function splitStack(contours: Contour[]): number[][] | null;
/** The seat of a 円 at the foot of a stack whose cut is narrower than its cell: the few characters
 * standing on 円 tell little of its width, which is set midway between theirs and the cell's.
 * @param {number[]} own the cut @param {number[]} cell @returns {number[]} */
export declare function yenSpread(own: number[], cell: number[]): number[];
/** The share of the counter over a bar its dot is high: more where the counter is only a few
 * strokes high, so that the dot is still read as one. @param {number} strokes @returns {number} */
export declare const dotShare: (strokes: number) => number;
