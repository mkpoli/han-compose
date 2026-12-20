/** The side of the frame a piece is measured in, in pixels. */
export declare const SIZE = 64;
/** The largest patch, in squared stroke widths, one drawing may hold that the other lacks; a dot is
 *  about two. */
export declare const LIMIT = 1;
/** The same, against the operand's own glyph when too few other cuts stand beside a piece: the glyph
 *  is drawn for no place, and its strokes run longer or shorter than a placed part's (夫 under 艹). */
export declare const GLYPH_LIMIT = 2;
/** The most other cuts of a place a piece is compared with. */
export declare const PEERS = 12;
export type Outlined = {
    contours: {
        light: ArrayLike<number>;
    }[];
    box: number[];
};
/** @typedef {{ contours: { light: ArrayLike<number> }[], box: number[] }} Outlined */
/** The aspect (width over height) of a part's box. @param {Outlined} part */
export declare const aspectOf: (part: Outlined) => number;
/** A part's ink stretched to a frame of `aspect` centred in a SIZE × SIZE square.
 *  @param {Outlined} part @param {number} aspect */
export declare function framed(part: Outlined, aspect: number, size?: number): Uint8Array<ArrayBuffer>;
/** A mask grown by `by` pixels along rows and columns. @param {Uint8Array} mask @param {number} by */
export declare function widen(mask: Uint8Array, by: number, size?: number): Uint8Array<ArrayBufferLike>;
/** A mask shrunk by `by` pixels along rows and columns; the border counts as empty. @param {Uint8Array} mask @param {number} by */
export declare function narrow(mask: Uint8Array, by: number, size?: number): Uint8Array<ArrayBufferLike>;
/** The mean width of a drawing's strokes, in pixels: twice its area over its edge. @param {Uint8Array} mask */
export declare function strokeWidth(mask: Uint8Array, size?: number): number;
/** The pixel count of the largest 8-connected patch of a mask. @param {Uint8Array} mask */
export declare function largestPatch(mask: Uint8Array, size?: number): number;
/** The largest patch of `a` outside `bWide` that stays half a stroke thick, in squared stroke widths;
 *  0 when all of what lies outside is no more than `below` squared stroke widths.
 *  @param {Uint8Array} a @param {Uint8Array} bWide @param {number} width */
export declare function uncovered(a: Uint8Array, bWide: Uint8Array, width: number, size?: number, below?: number): number;
/** A piece or reference drawn in a frame, with its stroke width and its widened ink. */
export declare class Drawing {
    mask: Uint8Array<ArrayBufferLike>;
    width: number;
    /** @type {Map<number, Uint8Array>} */
    wide: Map<number, Uint8Array>;
    /** @param {Uint8Array} mask @param {number} [width] */
    constructor(mask: Uint8Array, width?: number);
    /** @param {number} by */
    widened(by: number): Uint8Array<ArrayBufferLike>;
}
/** The narrower stroke width of two drawings: a bolder piece cannot hide a patch by its weight.
 *  @param {Drawing} piece @param {Drawing} reference */
export declare function pairWidth(piece: Drawing, reference: Drawing): number;
/** The largest patch of the reference the piece lacks, and of the piece the reference lacks, in
 *  squared stroke widths of the narrower drawing. @param {Drawing} piece @param {Drawing} reference */
export declare function defects(piece: Drawing, reference: Drawing): number[];
/** Whether neither drawing holds a stroke the other lacks. @param {Drawing} piece @param {Drawing} reference */
export declare function agrees(piece: Drawing, reference: Drawing, limit?: number): boolean;
/** A part drawn in a frame of the aspect `key` names, kept with the part.
 *  @param {Outlined} part @param {number} key */
export declare function drawingOf(part: Outlined, key: number): any;
/** An aspect in steps of 5%, so that the cuts of one place share their references' drawings. @param {number} aspect */
export declare const aspectKey: (aspect: number) => number;
/** The aspect `aspectKey` names. @param {number} key */
export declare const keyedAspect: (key: number) => number;
/** Whether a piece holds the strokes of its operand's own glyph `own`, or those of enough of the
 *  other cuts of its place (`share` of them and at least `agree`; of fewer than `few`, `agree` or
 *  all), so that a positional form its hosts share stands. With no glyph of its own and fewer than
 *  `few` other cuts it stays; a lone cut unlike its glyph does not.
 *  @template P @param {P} piece @param {P | null} own @param {P[]} others
 *  @param {(part: P, key: number) => Drawing} drawing @param {number} aspect
 *  @param {{ few: number, agree: number, share: number }} rule */
export declare function kept<P>(piece: P, own: P | null, others: P[], drawing: (part: P, key: number) => Drawing, aspect: number, { few, agree, share }: {
    few: number;
    agree: number;
    share: number;
}): boolean;
