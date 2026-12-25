/** The foot of a mask (row 0 at the top) followed from its tip toward the stem or the crossing it
 *  leaves: the column it starts at, the column its hook starts at, and the cells it covers. */
export declare function footOf(mask: any): {
    start: number;
    end: number;
    tip: number;
    cells: Uint8Array<ArrayBuffer>;
} | null;
/**
 * A glyph round the lower left of another part: everything but its foot pressed left of `edge`, the
 * foot drawn out from where it leaves the pressed strokes to where the glyph ended. Null where the
 * glyph has no foot falling or turning to its lower right.
 */
export declare function sweptFoot(p: any, edge: any, C: any): {
    part: any;
    source: any;
    target: any;
    weight: number[];
    native: any;
    origin: any;
}[] | null;
/** The points an outline passes through, without the control points that bend it; all of them where it
 *  states none. */
export declare function passed(points: any, ops: any): any;
/** Whether an outline runs round every point of another (even-odd, over its control polygon). A stroke
 *  that overlaps it has points outside. */
export declare function holds(outer: any, inner: any): boolean;
