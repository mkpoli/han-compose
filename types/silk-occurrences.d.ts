export type SilkOccurrence = {
    path: number[];
    text: string;
    defaultBottom: '⿲丶丶丶' | '{86}' | '小';
    form: string | null;
};
export type Span = {
    text: string;
    start: number;
    end: number;
};
/** Each separately addressable 糹/糸 lower-part site in `ids` and its reachable encoded operands.
 * @param {string} ids @returns {SilkOccurrence[]} */
export declare function silkOccurrences(ids: string): SilkOccurrence[];
/** Write a 糹/糸 lower-part form (`small`, `straight`, `dots`, or `null` for default) at one operand path.
 * Expands only ancestors of the requested occurrence, leaving existing 幺 variants and surrounding tokens intact.
 * @param {string} ids @param {readonly number[]} path @param {string | null} form */
export declare function selectSilkBottom(ids: string, path: readonly number[], form: string | null): string;
