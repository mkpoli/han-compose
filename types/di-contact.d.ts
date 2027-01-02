/** @param {string} key */
export declare function diContact(key: string): boolean | null;
/** A verified enclosure can stand alone or occupy a complete set of leaves
 * in a larger character. A ligature or a transformation breaks that mapping.
 * @param {import('./compose.js').Composer} composer @param {any} tree @param {any[]} parts
 * @param {(node: any) => string} keyOf */
export declare function fitContactDonors(composer: import('./compose.js').Composer, tree: any, parts: any[], keyOf: (node: any) => string): void;
/** Zhuque has 啇 only inside compounds. Its lower two leaves also supply
 * 冂 and 古 under other crowns.
 * @param {import('./compose.js').Composer} composer @param {string} key @param {any[]} parts */
export declare function fitDiContact(composer: import('./compose.js').Composer, key: string, parts: any[]): void;
