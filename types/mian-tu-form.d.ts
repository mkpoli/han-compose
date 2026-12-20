/** Recognize 𭀠 / 𭀣 and their documented or alternate IDS spellings that replace 免/兔's top ⺈ with 𠂉.
 * @param {any} node @returns {'免' | '兔' | null} */
export declare function mianTuBase(node: any): '免' | '兔' | null;
/** A recognized spelling can share one layout identity only when this face can draw it whole.
 * @param {any} composer @param {any} node @returns {string | null} */
export declare function mianTuCanonical(composer: any, node: any): string | null;
/** @param {any} node @returns {boolean} */
export declare const usesMianTuForm: (node: any) => boolean;
/** Draw a recognized family spelling with a whole available glyph, or verified native cuts.
 * @param {any} composer @param {any} node @param {number[]} region @param {boolean} [atRoot] */
export declare function mianTuParts(composer: any, node: any, region: number[], atRoot?: boolean): any;
