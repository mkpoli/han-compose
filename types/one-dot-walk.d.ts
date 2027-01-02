/** The walk with one dot. */
export declare const ONE_DOT_WALK = "\u2ECC";
/** The walk with two dots. */
export declare const TWO_DOT_WALK = "\u2ECD";
/** The indices of the walk's two dots among contours of the boxes `boxes`, the upper one first, and of the scraps
 *  beside them, or null where it has not two. */
export declare function walkDots(boxes: any): any[] | null;
/** `part` with one dot halfway between its walk's two, or null where it has not two. */
export declare function oneDotWalk(part: any): {
    contours: any[];
    box: number[];
    reverse?: boolean | undefined;
} | null;
/** Leaves one dot to the walk of `parts`, a walk and what it holds. The walk comes first; the strokes of what it
 *  holds are never its dots. */
export declare function seatOneDot(parts: any): void;
/** `part` with its walk's one dot set twice, one over the other, or null where it has not one or no room for two. */
export declare function twoDotWalk(part: any): {
    contours: any[];
    box: number[];
    reverse?: boolean | undefined;
} | null;
/** Gives two dots to the walk of `parts`, a walk and what it holds. Returns whether it has two now. */
export declare function seatTwoDots(parts: any): boolean;
/** The character `parts` draw whole, by its own glyph, or null. */
export declare const wholeGlyph: (parts: any) => string | null;
