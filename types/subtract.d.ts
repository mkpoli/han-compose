export type Paths = {
    X: number;
    Y: number;
}[][];
export type Part = {
    contours: any[];
    box: number[];
    reverse?: boolean;
};
export type Found = {
    took: string;
    how: 'exact' | 'similar' | 'cut';
    at?: number;
    gone?: Paths;
};
/** Whether two names are of one stroke (一 and ㇐). @param {string} a @param {string} b */
export declare const sameStroke: (a: string, b: string) => boolean;
/** The strokes a part is written with, last first, or null for one that is not a few plain strokes.
 *  @param {any} part A leaf, or a description as nested arrays. @returns {string[] | null} */
export declare function strokesOf(part: any): string[] | null;
/** The ink of `whole` that `kept` no longer holds. @param {any[]} whole @param {any[]} kept @returns {Paths} */
export declare const lost: (whole: any[], kept: any[]) => Paths;
/**
 * `glyph` without the ink of `gone`: contours it does not reach stay as they are, and those it does
 * are cut, each new point moving toward the heavy master as the outline beside it does. What is left
 * thinner than a stroke (`thin` units) beside the cut goes with it.
 * @template {Part} P
 * @param {P} glyph @param {Paths} gone @param {number} thin @param {boolean} [bare] Whether a glyph with nothing left is given as one without contours.
 * @returns {P | null} Null where nothing is left, or nothing goes.
 */
export declare function carve<P extends Part>(glyph: P, gone: Paths, thin: number, bare?: boolean): P | null;
/** What a glyph's record (`G`) takes out for a name: contours by index (`ls`), or the glyph as cut
 *  before (`lo`). @param {any} record @param {number} count How many contours the glyph has. @param {(cut: any) => any[]} outlines */
export declare function listing(record: any, count: number, outlines: (cut: any) => any[]): {
    at: (name: string) => {
        name: string;
        touches: number[];
        cut: any[] | null;
    } | null;
    all: (name: string) => {
        name: string;
        touches: number[];
        cut: any[] | null;
    }[];
    middle: (entry: {
        touches: number[];
        cut: any[] | null;
    }, contours: any[]) => number[];
};
/**
 * The strokes `wanted` (last first) as a glyph's record names them, each a different one: the one of
 * that name, else the last of several, else a near one. Null where one of them is not named.
 * Of several strokes, the later ones are those nearest the one found first: a part stands together.
 * @param {ReturnType<typeof listing>} names @param {string[]} wanted @param {any[]} contours The glyph's.
 * @param {{ allowed?: (touches: number[]) => boolean, first?: boolean, index?: number }} [options] `first` takes the first of several, `index` the one so numbered or none.
 */
export declare function namedStrokes(names: ReturnType<typeof listing>, wanted: string[], contours: any[], { allowed, first, index }?: {
    allowed?: (touches: number[]) => boolean;
    first?: boolean;
    index?: number;
}): {
    name: string;
    touches: number[];
    cut: any[] | null;
    stroke: string;
    how: string;
    near: boolean;
}[] | null;
/** The strokes `wanted` among the contours a glyph draws apart, by their shape. Null where one is not there.
 *  @param {Part} glyph @param {string[]} wanted @param {boolean} [first] @returns {Found[] | null} */
export declare function shapedStrokes(glyph: Part, wanted: string[], first?: boolean): Found[] | null;
/**
 * The strokes `wanted` in ink drawn as one contour. The ink that a line of a few stem widths fits in, in
 * the directions the stroke runs, is that stroke; where it crosses strokes that run otherwise, the
 * crossing stays with them. `stem` is the width of a stroke.
 * @param {Part} glyph @param {string[]} wanted @param {number} stem @param {boolean} [first] @returns {Found[] | null}
 */
export declare function inkStrokes(glyph: Part, wanted: string[], stem: number, first?: boolean): Found[] | null;
/**
 * Where a part no stroke of the glyph answers to would sit: its outline at the size and place that lies
 * most on the glyph's ink. @param {Part} glyph @param {Part} part @returns {Paths}
 */
export declare function seated(glyph: Part, part: Part): Paths;
/**
 * The contours of a glyph that together are drawn as a part is, or null: a part of several strokes
 * drawn apart from the rest (舀 in 𠚡) goes as it is. A counter goes with the outline around it.
 * @param {Part} glyph @param {Part} part @returns {number[] | null}
 */
export declare function likeContours(glyph: Part, part: Part): number[] | null;
/** Several finds as one. @param {Paths[]} each @returns {Paths} */
export declare const joined: (each: Paths[]) => Paths;
/**
 * The outlines of `part` among those `glyph` draws apart, looked for together: each runs as the part's own
 * does and stands to the others as it does there (the dots of 小 in 东). One of three or more may be missing,
 * being drawn as one contour with other strokes; `missing` names it and `room` is where it would stand.
 * @param {Part} glyph @param {Part} part
 * @returns {{ at: number[], missing: number | null, room: number[] | null } | null}
 */
export declare function groupedStrokes(glyph: Part, part: Part): {
    at: number[];
    missing: number | null;
    room: number[] | null;
} | null;
/** The box of the ink of `whole` that `kept` no longer holds, or null. @param {any[]} whole @param {any[]} kept */
export declare function lostBox(whole: any[], kept: any[]): number[] | null;
/**
 * The place of an upright taken out of `glyph`, with the bars it crosses given back their own edges: each goes
 * straight on from one side of the stem to the other. @param {Part} glyph @param {Paths} gone @returns {Paths}
 */
export declare function besideBars(glyph: Part, gone: Paths): Paths;
