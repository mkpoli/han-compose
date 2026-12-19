import { FONT_STYLES } from './font-mix.js';
/** The glyph table's format; the package refuses a table of any other. */
export declare const TABLE_FORMAT = 1;
/** The public export of each style. An export's files never change under its URL. */
export declare const PUBLIC_EXPORTS: Record<string, string>;
export { FONT_STYLES };
/**
 * SVG path data as absolute commands: `['M', x, y]`, `['L', x, y]`, `['Q', cx, cy, x, y]`,
 * `['C', c1x, c1y, c2x, c2y, x, y]` and `['Z']`. Relative, shorthand, horizontal and vertical
 * commands are written out. Returns null for path data with an arc or anything unreadable.
 * @param {string} d
 * @returns {(string | number)[][] | null}
 */
export declare function pathCommands(d: string): (string | number)[][] | null;
/**
 * The record a drawing keeps in the glyph table: `{ path }` where its ink is one outline, else
 * `{ svg }`, the drawing as an SVG in black.
 * @param {import('./drawing-svg.js').DrawingForSvg & { slots?: unknown[] }} drawing
 * @returns {{ path: (string | number)[][] } | { svg: string }}
 */
export declare function glyphRecord(drawing: import('./drawing-svg.js').DrawingForSvg & {
    slots?: unknown[];
}): {
    path: (string | number)[][];
} | {
    svg: string;
};
/**
 * The record for a drawing that comes as SVG: its outline where the SVG holds plain paths whose
 * commands are curves, else the SVG itself.
 * @param {string} svg
 * @returns {{ path: (string | number)[][] } | { svg: string }}
 */
export declare function svgRecord(svg: string): {
    path: (string | number)[][];
} | {
    svg: string;
};
/** The characters a drawing may not take: its grapheme clusters, each once, in code point order, as the package writes them. @param {string | undefined} exclude */
export declare const excludedChars: (exclude: string | undefined) => string[];
/**
 * A drawing's key in the table: the sequence, then the characters it may not take, after U+001F.
 * The package's `_key` writes the same.
 * @param {string} ids @param {string} [exclude]
 */
export declare const tableKey: (ids: string, exclude?: string) => string;
/**
 * The drawings a document asks for that its table does not hold, each once, by style.
 * @param {{ ids: string, style: string, exclude?: string }[]} wanted
 * @param {{ glyphs?: Record<string, Record<string, unknown>> }} table
 * @returns {Map<string, { ids: string, exclude: string[], key: string }[]>}
 */
export declare function missingSequences(wanted: {
    ids: string;
    style: string;
    exclude?: string;
}[], table: {
    glyphs?: Record<string, Record<string, unknown>>;
}): Map<string, {
    ids: string;
    exclude: string[];
    key: string;
}[]>;
/** Whether JSON text is a glyph table of the format the package reads. @param {string | null} text */
export declare function isTable(text: string | null): boolean;
/**
 * Runs `task` on every item, at most `limit` at once, and resolves once all have run; the first
 * task that throws stops the rest from starting and rejects with its error. Drawings
 * from one source share its loads, and a drawing waits on the network far longer than it computes,
 * so drawing several at once overlaps their waits.
 * @template T
 * @param {T[]} items @param {number} limit @param {(item: T) => Promise<void>} task
 */
export declare function eachLimited<T>(items: T[], limit: number, task: (item: T) => Promise<void>): Promise<void>;
/**
 * A glyph table read from its JSON text: an empty one where there is none, or where it was drawn
 * from other exports, so that nothing drawn from another export stays in a style.
 * @param {string | null} text
 * @param {Record<string, string>} bases the export each style draws from
 */
export declare function readTable(text: string | null, bases: Record<string, string>): {
    format: number;
    bases: Record<string, string>;
    glyphs: Record<string, Record<string, unknown>>;
};
