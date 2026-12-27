/** The stroke of `stroke-donor-cuts.json` cut at the head of 舟, and the character it is cut from. */
export declare const TICK = "\u31D2F", TICK_HOST = "\u821F";
/** The frame under a falling stroke that heads `node`, or null where it heads anything else.
 *  @param {any} node @param {(node: any) => boolean} isFrame @returns {any} */
export declare function tickedFrame(node: any, isFrame: (node: any) => boolean): any;
/** The least and greatest coordinate along the other axis of the ink of `parts` at `value` on `axis`, or
 *  null where there is none.
 *  @param {any[]} parts @param {0 | 1} axis @param {number} value @returns {[number, number] | null} */
export declare function inkAcross(parts: any[], axis: 0 | 1, value: number): [number, number] | null;
/** The tick and the frame under it, in `region`. `legs` are the outer edges of the frame's two legs, `draw`
 *  draws the frame in a box, `tick` is the cut, `host` the box of the whole character it was cut from, `ink`
 *  that character's ink and `bar` how thick its bars are.
 *  @param {{ region: number[], legs: number[], draw: (box: number[]) => any[], tick: any, host: number[], ink: number, bar: number }} options
 *  @returns {any[] | null} */
export declare function seatTick({ region, legs, draw, tick, host, ink, bar }: {
    region: number[];
    legs: number[];
    draw: (box: number[]) => any[];
    tick: any;
    host: number[];
    ink: number;
    bar: number;
}): any[] | null;
