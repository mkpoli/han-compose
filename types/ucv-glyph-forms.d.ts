export type Contour = {
    ops: any[];
    light: Float64Array;
    heavy: Float64Array;
};
export type Part = {
    contours: Contour[];
    box: number[];
    reverse?: boolean;
};
export type Form = [string, 'L' | 'R'];
/** Whether `style` has measured glyphs. @param {string} style */
export declare const hasUcvForms: (style: string) => boolean;
/** The forms a description names by its members, by entry; an entry named both ways names none.
 *  With `apart`, 里 names 黒's form, as it does over 灬 (黙 ⿱⿰里犬灬) and as a cut of it does
 *  anywhere: 黑's top is no 里. @param {string} key @param {boolean} [apart] @returns {Map<string, 'L' | 'R'>} */
export declare function namedForms(key: string, apart?: boolean): Map<string, 'L' | 'R'>;
/** The description with each named member written in its other form; 黑's top, spelled as 黑 less
 *  灬 (㇯黑灬), is written 里. @param {string} key */
export declare function partnerKey(key: string): string;
/** The form `char`'s glyph draws for `entry` in `style`, and its box's inside, or null where unmeasured.
 *  @param {string} style @param {string} char @param {string} entry */
export declare function glyphForm(style: string, char: string, entry: string): {
    side: 'L' | 'R';
    inside: number[];
} | null;
/** The character a description names where it writes 黑's top as ids-input does (㇯黑灬, or
 *  &X-00067; or U+F0043), which BabelStone writes {68}: ⿱⿰㇯黑灬占灬 is 㸃. @param {string} key */
export declare function spelledCharacter(key: string): string;
/** The face's glyphs that can lend the inside of their box for `side` of `entry`, the closest
 *  in shape to `host`'s box first: 黙's narrow top-left takes 點's 黑, which the font already drew
 *  narrow, before the standalone 黑 squeezed into it. Without a host, the entry's own donor.
 *  @param {string} style @param {string} entry @param {'L' | 'R'} side @param {string} [host] */
export declare function insideDonors(style: string, entry: string, side: 'L' | 'R', host?: string): string[];
/** The face's own glyph for `side` of `entry`, the one its measurement took as the form.
 *  @param {string} style @param {string} entry @param {'L' | 'R'} side */
export declare function insideDonor(style: string, entry: string, side: 'L' | 'R'): string;
/** Where a glyph's own form for an entry differs from the one a description names, or null.
 *  @param {string} style @param {string} char @param {Map<string, 'L' | 'R'>} named
 *  @returns {{ entry: string, side: 'L' | 'R' } | null} */
export declare function formToSwap(style: string, char: string, named: Map<string, 'L' | 'R'>): {
    entry: string;
    side: 'L' | 'R';
} | null;
/** The contours that draw the inside of a box: centred in it and lying within it but for a stroke's
 *  reach into its walls. Counters, dots and the line of a cell all are; the outline of the walls,
 *  which runs round the whole box, and a stem that runs on past it are not. @param {Part} part @param {number[]} inside */
export declare function insideContours(part: Part, inside: number[]): Contour[];
/**
 * `host` with the inside of its box drawn as `donor` draws the inside of its own. The host's
 * counters give way to the donor's, stretched to the host's box; ink inside it keeps its
 * proportions where it is small (dots) and spans the box where the donor's does (a line). A stem
 * the host's outline runs between its cells stays, and where the host has no counters to replace
 * the donor's rows come as lines. Null where either box has nothing inside or the two wind apart.
 * @param {Part} host @param {number[]} hostInside @param {Part} donor @param {number[]} donorInside
 */
export declare function swappedInside(host: Part, hostInside: number[], donor: Part, donorInside: number[]): {
    contours: any[];
    box: number[];
} | null;
