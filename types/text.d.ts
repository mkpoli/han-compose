/** A path with its outline moved outwards by `by`, or inwards where that is negative; corners keep
 *  their shape up to twice the move. Moving inwards, no point goes further than `THINNEST` of the ink
 *  before it, so that a fine tip stays one. @param {string} d @param {number} by */
export declare function grownPath(d: string, by: number): string;
/** The characters and descriptions of a line, in order; an operator without its operands stands
 *  alone. @param {string} line @returns {string[]} */
export declare function textUnits(line: string): string[];
/** How many characters a text sets: a sequence, a gloss's character and a line end each count as one.
 *  @param {string} text */
export declare const textLength: (text: string) => number;
export type TextDrawing = {
    /**
     * in pixels
     */
    width: number;
    /**
     * in pixels
     */
    height: number;
    /**
     * the characters no font and no description draws, each once; an empty frame stands where they would
     */
    missing: string[];
    /**
     * whether a part was cut along KanjiVG's groups: the drawing is then CC BY-SA 3.0
     */
    kanjivg: boolean;
    /**
     * the drawing as an SVG document
     */
    svg: () => string;
    /**
     * the drawing as a PNG file
     */
    png: () => Promise<Uint8Array>;
};
/**
 * @typedef {object} TextDrawing
 * @property {number} width in pixels
 * @property {number} height in pixels
 * @property {string[]} missing the characters no font and no description draws, each once; an empty frame stands where they would
 * @property {boolean} kanjivg whether a part was cut along KanjiVG's groups: the drawing is then CC BY-SA 3.0
 * @property {() => string} svg the drawing as an SVG document
 * @property {() => Promise<Uint8Array>} png the drawing as a PNG file
 */
/**
 * `text` drawn from one export, a line of it to a line of the drawing. `source` is the export's own
 * (`fromUrl`, `exportSource`), and `fontStyle` its style.
 *
 * `size` is the pixels of one character; `leading`, `spacing` and `margin` are in characters: from
 * line to line, between two characters, and round the whole. `wrap` breaks lines longer than that
 * many characters. `read` answers a bundled file's parsed JSON by its path under the package's
 * `data/` (`sources/text-marks/outlines.json.gz`), for a host that serves those files elsewhere.
 * @param {ReturnType<typeof import('./source.js').exportSource>} source
 * @param {string} text
 * @param {{ fontStyle?: string, title?: string, vertical?: boolean, size?: number, wrap?: number, leading?: number, spacing?: number, margin?: number, ink?: string, background?: string | null, read?: (path: string) => Promise<any> }} [options]
 * @returns {Promise<TextDrawing>}
 */
export declare function composeText(source: ReturnType<typeof import('./source.js').exportSource>, text: string, { fontStyle, title, vertical, size, wrap, leading, spacing, margin, ink, background, read }?: {
    fontStyle?: string;
    title?: string;
    vertical?: boolean;
    size?: number;
    wrap?: number;
    leading?: number;
    spacing?: number;
    margin?: number;
    ink?: string;
    background?: string | null;
    read?: (path: string) => Promise<any>;
}): Promise<TextDrawing>;
