export type Glyph = {
    contours: {
        light: ArrayLike<number>;
        ops: any[];
    }[];
};
export type Raster = {
    mask: Uint8Array;
    size: number;
    x0: number;
    y1: number;
    unit: number;
};
/**
 * How far the two strokes over the first bar in `region` ([x0, y0, x1, y1], y up) of `glyph` lean,
 * as the mean shift of each stroke's middle from its top to its foot over its height: near 0 for
 * grass, whose uprights stand straight, and larger for 䒑's dots. Null where no bar spans half the
 * region, or fewer than two strokes stand over it.
 * @param {Glyph} glyph @param {number[]} region @returns {number | null}
 */
export declare function headLean(glyph: Glyph, region: number[]): number | null;
