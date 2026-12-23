export type Contour = {
    light: ArrayLike<number>;
    ops: any[];
};
export type Glyph = {
    contours: Contour[];
};
export type TopErDonor = {
    char: string;
    op: string;
    ok: string[];
    mode: 'top' | 'mid';
    j: number;
};
/**
 * Compact footed 儿 donors cut from glyphs where the face draws a flat, hookless 儿 in a top or
 * middle stack (`沿`/`船`/`鉛` draw 㕣 with a top 儿 in Kai; `鎫` draws a flat 儿 between 𠬦 and 夊).
 * @type {readonly TopErDonor[]}
 */
export declare const TOP_ER_DONORS: readonly TopErDonor[];
/**
 * Locate the two contour indices of a compact right-side 儿 inside a donor glyph (`mode === 'top'`
 * for ⿰X㕣, `mode === 'mid'` for ⿰釒⿳𠬦儿夊). Returns null when the strokes do not separate cleanly.
 * @param {Glyph | null | undefined} glyph
 * @param {'top' | 'mid'} mode
 * @returns {{ indices: number[], box: number[] } | null}
 */
export declare function cutTopErDonor(glyph: Glyph | null | undefined, mode: 'top' | 'mid'): {
    indices: number[];
    box: number[];
} | null;
/**
 * The width across the foot of the rightmost top stroke in `glyph`'s `region`, as a share of the
 * region's ink width. Null where the region holds no ink.
 * @param {Glyph} glyph
 * @param {number[]} region
 * @returns {number | null}
 */
export declare function erFoot(glyph: Glyph, region: number[]): number | null;
/**
 * Whether the rightmost contour whose center falls inside `region` contains any curve command
 * (`Q` or `C`), as opposed to a sharp pure-polygon L-corner (`M1L1L1L1L1L1`, e.g. Plangothic's
 * `𱦎`). Returns `null` when no contour center falls inside `region`.
 * @param {Glyph} glyph
 * @param {number[]} region
 * @returns {boolean | null}
 */
export declare function erCurved(glyph: Glyph, region: number[]): boolean | null;
