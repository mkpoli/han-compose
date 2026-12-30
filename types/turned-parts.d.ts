/** The room a part is composed in so that it fills `region` once turned: on its side for a quarter turn.
 *  @param {number[]} region @param {number} angle */
export declare function turnedRoom(region: number[], angle: number): number[];
export type Turn = {
    m: number[];
    size: number;
    from: number[];
    to: number[];
};
/** The box round a box once turned. @param {Turn} turn @param {number[]} box */
export declare const boxOf: (turn: Turn, [x0, y0, x1, y1]: number[]) => number[];
/** The box of an empty slot once turned: what stands in it turns with it, so it keeps its size.
 *  @param {Turn} turn @param {number[]} box */
export declare function slotOf(turn: Turn, box: number[]): number[];
/** The turn of `boxes` into the region. @param {number[]} region @param {number} angle @param {number[][]} boxes */
export declare function turnInto(region: number[], angle: number, boxes: number[][]): Turn;
/** The placed parts turned by `angle` degrees clockwise within the region, in place.
 *  @param {any[]} parts @param {number[]} region @param {number} angle */
export declare function turnParts(parts: any[], region: number[], angle: number): void;
/** A part as its weight is changed: a turned one stands upright, `turned` lays what comes of it back.
 *  @param {any} p @returns {{ contours: any[], weight: number[], turned: (contours: any[]) => any[] } | null} */
export declare function standing(p: any): {
    contours: any[];
    weight: number[];
    turned: (contours: any[]) => any[];
} | null;
/** Whether a part carries a weight; one turned between the axes has taken it into its outlines.
 *  @param {any} p */
export declare const isWeighted: (p: any) => boolean;
/** Neighbours kept apart, `[axis, first, second]`, the first on the left or above, once `parts` are turned by
 *  `angle`, or mirrored left to right (`angle` 0). A quarter turn stands them along the other axis; between
 *  the axes no gap is kept.
 *  @param {[number, any[], any[]][]} spaced @param {any[]} parts @param {number} angle @returns {[number, any[], any[]][]} */
export declare function turnedSpacing(spaced: [number, any[], any[]][], parts: any[], angle: number): [number, any[], any[]][];
/** `balance` with every turned part shown to it upright: a stem lying down keeps a stem's width.
 *  @param {any[]} group @param {(group: any[]) => void} balance */
export declare function balanceUpright(group: any[], balance: (group: any[]) => void): void;
