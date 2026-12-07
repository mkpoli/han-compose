export type PuaItem = {
    /**
     * The PUA character (with any variation selector).
     */
    text: string;
    /**
     * Its canonical Unicode code point label, e.g. `U+E000`.
     */
    codePoint: string;
    /**
     * `[x, y, width, height]` in the drawing's 1000-unit box, y down.
     */
    box: number[];
    /**
     * The leaf's index in reading order.
     */
    leaf?: number;
    /**
     * Its index in `drawing.parts` when parts are tracked.
     */
    part?: number;
    /**
     * Whether `㇯` subtracts this item.
     */
    cut?: boolean;
};
/**
 * @typedef {object} PuaItem
 * @property {string} text The PUA character (with any variation selector).
 * @property {string} codePoint Its canonical Unicode code point label, e.g. `U+E000`.
 * @property {number[]} box `[x, y, width, height]` in the drawing's 1000-unit box, y down.
 * @property {number} [leaf] The leaf's index in reading order.
 * @property {number} [part] Its index in `drawing.parts` when parts are tracked.
 * @property {boolean} [cut] Whether `㇯` subtracts this item.
 */
/**
 * Whether `cp` falls in one of Unicode's three Private Use Areas:
 * BMP (`U+E000`–`U+F8FF`), Plane 15 (`U+F0000`–`U+FFFFD`), or Plane 16 (`U+100000`–`U+10FFFD`).
 * @param {number} cp
 * @returns {boolean}
 */
export declare function isPuaCodePoint(cp: number): boolean;
/**
 * Whether `text` is a single Private Use Area character (optionally with a variation selector).
 * @param {unknown} text
 * @returns {boolean}
 */
export declare function isPua(text: unknown): boolean;
/**
 * Canonical `U+XXXX` code point label for a PUA character, or `null` if `text` is not PUA.
 * @param {unknown} text
 * @returns {string | null}
 */
export declare function puaCodePoint(text: unknown): string | null;
/**
 * Frame geometry and label sizing for a PUA item in `box` (`[x, y, width, height]`, y down).
 * Gives the Unicode code point (`U+XXXX`) primary prominence alongside a balanced `PUA` tag.
 * @param {number[]} box
 * @param {number} [stroke]
 * @param {string} [codePoint]
 */
export declare function puaFrame(box: number[], stroke?: number, codePoint?: string): {
    x: number;
    y: number;
    width: number;
    height: number;
    rx: number;
    strokeWidth: number;
    cx: number;
    tagY: number;
    tagSize: number;
    codeLines: string[];
    codeSize: number;
    codeStartY: number;
    codeStep: number;
};
/**
 * Format a concise status notice for a drawing's unhandled PUA items, or `''` when none are present.
 * @param {readonly { codePoint?: string, text?: string }[] | null | undefined} items
 * @returns {string}
 */
export declare function formatPuaNotice(items: readonly {
    codePoint?: string;
    text?: string;
}[] | null | undefined): string;
