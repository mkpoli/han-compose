/** The frame 戊 makes round another part (⿵戊口). Standing alone, 戊 runs its long stroke and the sweep
 *  across it through the space such a part needs; round one, each face draws both nearer the edge. The
 *  frame is cut from a native character that holds a full part, and that part's box is the seat it gives.
 *
 *  Per face: the character, the digest of its outline, the contours of its frame, and as shares of the
 *  frame's box, y up, the seat and the underside of the bar over its middle. */
export declare const HALBERD_FRAMES: {
    sans: {
        char: string;
        digest: string;
        contours: number[];
        seat: number[];
        bar: number;
    };
    serif: {
        char: string;
        digest: string;
        contours: number[];
        seat: number[];
        bar: number;
    };
    woodblock: {
        char: string;
        digest: string;
        contours: number[];
        seat: number[];
        bar: number;
    };
    fangsong: {
        char: string;
        digest: string;
        contours: number[];
        seat: number[];
        bar: number;
    };
    regular: {
        char: string;
        digest: string;
        contours: number[];
        seat: number[];
        bar: number;
    };
    'pen-writing': {
        char: string;
        digest: string;
        contours: number[];
        seat: number[];
        bar: number;
    };
};
/** Whether `node` is 戊 round a part. @param {any} node @returns {boolean} */
export declare const holdsInHalberd: (node: any) => boolean;
/** Whether `node` is so full that 戊 opens wider round it. @param {any} node */
export declare const isDense: (node: any) => boolean;
/** The room `node` takes: a dense part the whole seat, a simple one no more height than its own shape
 *  asks for, halfway up the `opening` between the foot of the frame and its bar.
 *  @param {any} node @param {number[]} room @param {number[]} opening @param {(leaf: string) => number[] | undefined} boxOf */
export declare const roomFor: (node: any, room: number[], [foot, bar]: number[], boxOf: (leaf: string) => number[] | undefined) => number[];
/** Whether a part of this shape cannot be stretched to the height of the seat.
 *  @param {number[]} own @param {number[]} room */
export declare const isFlat: (own: number[], room: number[]) => boolean;
/** The widths a lone part is tried at, and how much taller it must come out at a narrower one. */
export declare const NARROWER: number[], GAINED = 1.05;
/** Whether `node` is a box, which keeps its own drawing. @param {any} node */
export declare const isBox: (node: any) => boolean;
/** A box alone, drawn in evenly from where it was fitted. @param {any} node @param {number[]} box */
export declare const insetBox: (node: any, box: number[]) => number[];
/** The box under another part, with its top lowered where the two nearly meet.
 *  @param {any} node @param {number[]} room @param {number[]} upper @param {number[]} lower */
export declare const airedBox: (node: any, room: number[], upper: number[], lower: number[]) => number[];
/** The frame with its opening widened, as print draws it round a dense part: the long stroke leans
 *  less, and the head and the sweep right of it close up. The left sweep keeps its place.
 *  @param {number} edge the right edge of the seat
 *  @returns {(share: number) => number} where a share of the width goes */
export declare const openedAcross: (edge: number) => (share: number) => number;
