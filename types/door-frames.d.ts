export type Frame = {
    y: number[][];
    under: number;
    beside?: number;
    lean?: number[];
    leg?: {
        x: number;
        y: number[][];
    };
    held?: number[];
};
/** @typedef {{ y: number[][], under: number, beside?: number, lean?: number[], leg?: { x: number, y: number[][] }, held?: number[] }} Frame */
/** @param {string} style @param {any} node @returns {Frame | null} */
export declare const doorFrame: (style: string, node: any) => Frame | null;
/** @param {any} glyph @param {Frame} frame */
export declare function raisedDoor(glyph: any, frame: Frame): any;
/** The box of a part framed by a raised door: its own right and foot, its head under the lower bar.
 *  @param {number[]} box @param {Frame} frame @param {number[]} source @param {number[]} target */
export declare function underDoor(box: number[], frame: Frame, source: number[], target: number[]): number[];
