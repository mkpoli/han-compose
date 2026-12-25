/** The stroke of `stroke-donor-cuts.json` cut at the head of 采. */
export declare const FALLING_TOP = "\u31D2T";
/** The stack `node` with the stroke at its head named ㇒, as the faces' cuts of it are, or null where
 *  no falling stroke heads it. Strokes on their own (彡, 乂) keep their description, and so does a stack
 *  over a stroke chain: 烏 and 島 are recorded in full, their 丿 the short tick on a bird's head.
 *  @param {any} node @param {(node: any) => boolean} isStroke @returns {any[] | null} */
export declare function fallingTop(node: any, isStroke: (node: any) => boolean): any[] | null;
/** Seats the parts of a stack headed by ㇒ in place. A stroke that came from the standing glyph,
 *  or that stands nearly as steeply over a narrow head, is redrawn from `stroke`, the face's own cut of
 *  it at a head, and the rest takes the room that leaves.
 *  Over a closing 一 the part between stands on the bar where it ends in one upright, as 車 does in 重.
 *  @param {any[]} parts @param {any[]} node @param {any} stroke @param {number} ink */
export declare function seatFallingTop(parts: any[], node: any[], stroke: any, ink: number): void;
