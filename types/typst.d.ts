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
 * The sequences a document asks for that its table does not hold, each once, by style.
 * @param {{ ids: string, style: string }[]} wanted
 * @param {{ glyphs?: Record<string, Record<string, unknown>> }} table
 * @returns {Map<string, string[]>}
 */
export declare function missingSequences(wanted: {
    ids: string;
    style: string;
}[], table: {
    glyphs?: Record<string, Record<string, unknown>>;
}): Map<string, string[]>;
/** Whether JSON text is a glyph table of the format the package reads. @param {string | null} text */
export declare function isTable(text: string | null): boolean;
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
