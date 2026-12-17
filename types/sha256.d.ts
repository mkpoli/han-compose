/** The SHA-256 digest of `data` (bytes). */
export declare function sha256(data: any): Uint8Array<ArrayBuffer>;
/** The SHA-256 of a text's UTF-8, in hex. */
export declare const hexOf: (text: any) => string;
/** The SHA-256 of one exported contour's pen commands and weight-400 points, without its heavy delta. */
export declare const contourDigest: ([ops, light]: [any, any]) => string;
/** The SHA-256 of a glyph record's outlines (`record.p`) without their heavy deltas: names a glyph by
 *  the font's own outline, whatever the heavy weight grown from it. Python's `outline_digest`. */
export declare const outlineDigest: (contours: any) => string;
