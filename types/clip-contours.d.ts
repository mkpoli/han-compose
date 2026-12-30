/** Intersect `contours` against one or more rectangular clip boxes (in font coordinates), returning
 * polygonal contours matching the original winding sign. An optional `keepOuter(box)` predicate
 * filters each clipped outer polygon (and its holes) by bounding box.
 * @param {any[]} contours @param {number[][]} clipRects @param {((box: number[]) => boolean) | null} [keepOuter] */
export declare function clipContoursToRects(contours: any[], clipRects: number[][], keepOuter?: ((box: number[]) => boolean) | null): {
    ops: (string | number | boolean)[][];
    light: number[];
    heavy: number[];
}[];
