/**
 * Whether `node` is a single literal letter (or digit) from a baseline-metric script.
 * @param {unknown} node
 * @returns {boolean}
 */
export declare function isMetricLetter(node: unknown): boolean;
/** Whether every part is the glyph of a letter, a digit or the punctuation of a row.
 *  @param {{ origin: string }[]} parts */
export declare const lettersOnly: (parts: {
    origin: string;
}[]) => boolean;
/**
 * Flatten a horizontal (`⿰` / `⿲`) tree whose every leaf is a baseline-metric letter or the
 * punctuation between them (the full stop of ⿲0.9), returning its leaves in reading order, or `null`
 * when any operand is neither or no operand is a letter.
 * @param {any} node
 * @returns {string[] | null}
 */
export declare function alphabeticRun(node: any): string[] | null;
/**
 * Parse a horizontal run (`⿰`/`⿲`) or vertical stack (`⿱`/`⿳`) whose leaves are all
 * baseline-metric letters into lines of letters (top to bottom, left to right), or `null`.
 * @param {any} node
 * @returns {string[][] | null}
 */
export declare function alphabeticLines(node: any): string[][] | null;
/**
 * Whether `node` or any subtree inside it is a metric alphabetic block (used by `sketch()` so cold
 * sketches load the letter shards they need to measure native case heights).
 * @param {any} node
 * @returns {boolean}
 */
export declare function hasAlphabeticBlock(node: any): boolean;
/**
 * Fit `source` into `region` keeping aspect distortion within `[1 / MAX_EXTEND, MAX_CONDENSE]`.
 * @param {number[]} source
 * @param {number[]} region
 * @returns {number[]}
 */
export declare function fitMetricFrame(source: number[], region: number[]): number[];
/**
 * Lay out one or more horizontal lines of metric letters inside `region` at a single shared
 * `(sx, sy)` scale, preserving each line's native baseline and relative case heights.
 * Returns `null` if any letter is excluded, forced, or has no drawable glyph.
 * @param {any} composer
 * @param {string[][]} lines
 * @param {number[]} region
 * @param {boolean} atRoot
 * @returns {any[] | null}
 */
export declare function alphabeticBlockParts(composer: any, lines: string[][], region: number[], atRoot?: boolean): any[] | null;
