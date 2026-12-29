/** The frames, and whether the lowest stroke of the inside is a bar that keeps its thickness. */
export declare const FILLED_FRAMES: Map<string, boolean>;
/** The stroke width of the held part, as a share of what a part of its size is drawn with, and how far
 *  it may be widened to fill the room. */
export declare const HELD_STROKE = 0.82;
/** The held part's `box` widened about its middle towards the width of `room`; a part much taller than
 *  wide keeps its width.
 *  @param {number[]} box @param {number[]} room */
export declare function heldBox(box: number[], room: number[]): number[];
/**
 * How the inside of a filled frame is raised, read from the frame's ink: `move(x, y, whole)` is how
 * far a point of its outlines moves right and up, `whole` for a point of an outline that is all inside
 * (`within`), and `room` the box left for the held part, between the legs and above the hook. Null where the ink shows no two legs under a
 * bar with something between them.
 * @param {ArrayLike<number>[]} rings The frame's outlines flattened, y up.
 * @param {boolean} barred Whether the inside ends in a bar that keeps its thickness.
 */
export declare function raisedInside(rings: ArrayLike<number>[], barred: boolean): {
    move: (x: number, y: number, whole?: boolean) => [number, number];
    within: (points: ArrayLike<number>) => boolean;
    room: number[];
} | null;
