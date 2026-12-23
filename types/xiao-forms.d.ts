export type Contour = {
    light: ArrayLike<number>;
    ops: any[];
};
export type Glyph = {
    contours: Contour[];
};
/**
 * Leftward hook protrusion at the bottom of the center vertical stroke of 小/𡭔 in `region`, as a
 * share of the ink width. Traces the center vertical stem row by row and stops before any
 * horizontal crossbar (such as 冋's top bar in 尙) that extends to the right of the stem.
 * Null when `region` holds no center vertical stem.
 * @param {Glyph} glyph
 * @param {number[]} region
 * @returns {number | null}
 */
export declare function xiaoHook(glyph: Glyph, region: number[]): number | null;
