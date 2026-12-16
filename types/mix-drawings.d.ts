export type Drawing = import('./index.js').Drawing;
export type SerifRenderer = (drawing: Drawing, factor: number) => Drawing;
/** Mix the composer's y-down outlines before the preview restores any text emoji.
 * @param {Drawing[]} drawings @param {number[]} shares @param {number} weight
 * @param {(import('./index.js').SketchLeaf[] | null)[]} [sketches]
 * @param {(SerifRenderer | undefined)[]} [serif]
 * @returns {Drawing} */
export declare function mixDrawings(drawings: Drawing[], shares: number[], weight: number, sketches?: (import('./index.js').SketchLeaf[] | null)[], serif?: (SerifRenderer | undefined)[]): Drawing;
