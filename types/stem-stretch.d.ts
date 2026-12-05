/** Print/geometric faces where 3-zone horizontal warping preserves clean turns. */
export declare const STEM_STRETCH_FACES: Set<string>;
/**
 * Detect a clean 2-wall frame (`[x0..xL]` left wall, `(xL..xR)` open horizontal span,
 * `[xR..x1]` right wall) from a glyph `part`'s column ink profile.
 * Returns `{ xL, xR }` in `part.box` coordinates, or `null` if the glyph is not a 2-wall frame.
 * @param {any} part
 * @param {number} [size]
 * @returns {{ xL: number, xR: number } | null}
 */
export declare function detectTwoWallFrame(part: any, size?: number): {
    xL: number;
    xR: number;
} | null;
/**
 * Warp a placed 2-wall frame horizontally in-place (cloning its `part` contours without mutating
 * cached glyphs) so that when `source -> target` is drawn, the side walls scale by
 * `min(sx, sy * 1.15)` and the extra width goes into the interior horizontal span.
 * Applies the identical mapping to `light` and `heavy` points so `balance()` keeps working.
 * Returns `true` if the part was warped.
 * @param {any} placedPart
 * @param {string} fontStyle
 */
export declare function applyStemPreservingStretch(placedPart: any, fontStyle: string): boolean;
