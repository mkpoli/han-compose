export type RenderNode = string | RenderArray;
export type RenderArray = Array<string | RenderArray>;
export type RecordEvidence = {
    e?: string;
    s?: string;
};
export type ParsedEvidence = {
    node: RenderNode | null;
    capped: boolean;
};
export type Limits = {
    records?: number;
    nodes?: number;
    depth?: number;
    work?: number;
};
export type RenderPlan = {
    /**
     * The original description, including its operator annotations.
     */
    source: string;
    /**
     * The resolved rendering key.
     */
    key: string;
    /**
     * The contracted rendering tree; unsuccessful expansions never replace it.
     */
    node: RenderNode;
    /**
     * The whole-node character proved by an export's e field.
     */
    encoded: string | null;
    /**
     * Plans for the original children, in source order.
     */
    children: readonly RenderPlan[];
    /**
     * Whether a limit prevented further resolution.
     */
    capped: boolean;
};
/** Characters drawn with an enclosing ⿸鹿 frame across faces whose J/K sequence in han-ids.tsv
 *  spells the frame stacked as ⿱鹿 (leaving truly stacked 麤 = ⿱鹿𱋁 untouched). */
export declare const ENCLOSED_DEER: Readonly<Set<string>>;
/** Whether `key` is a J/K stacked-deer (⿱鹿) spelling of an enclosing deer character.
 *  @param {string} key @param {string} char @returns {boolean} */
export declare function isStackedDeerSpelling(key: string, char: string): boolean;
/** Stacked (⿱) spellings corresponding to enclosure (⿸) twin frames at any depth in a key
 *  (⿸鹿米 → ⿱鹿米, ⿰月⿸鹿灬 → ⿰月⿱鹿灬); empty when the key has none or too many.
 *  Stacked frames (⿱鹿金) are never rewritten to ⿸, keeping them distinct from enclosed glyphs.
 *  @param {string} key @returns {string[]} */
export declare function spellingTwins(key: string): string[];
/**
 * Build a synchronous normalizer over one composer's export records. Positive records are shared
 * across calls; nulls are cached only within a call because their shards may still be loading.
 * The record callback owns that signal. Discard provisional plans while the store reports missing shards.
 *
 * The input is an already parsed composer tree. parse and keyOf must round-trip its modifiers,
 * variation selectors and marks. Only explicit e mappings contract a node. Source atoms resolve
 * through their own e mappings only. Compound evidence search may expand operands through s and
 * contract those descriptions, so an expanded operand can match beside a contracted one.
 *
 * records bounds record callbacks across the normalizer's lifetime (one composer/load pass).
 * nodes counts source and candidate tree visits; depth bounds nesting and rewrite distance; work
 * bounds resolution/search steps. These three budgets reset per resolve call and cover every source
 * child. A capped plan retains proven contractions; its last proved target may still have unread
 * outgoing e evidence. The caller can memoize plans for its load pass.
 *
 * @param {{ record: (key: string) => RecordEvidence | null | undefined,
 *   parse: (text: string) => RenderNode, keyOf: (node: RenderNode) => string,
 *   excluded?: (key: string) => boolean, limits?: Limits }} options
 * @returns {{ resolve: (node: RenderNode) => RenderPlan }}
 */
export declare function createRenderNormalizer({ record, parse, keyOf, excluded, limits }: {
    record: (key: string) => RecordEvidence | null | undefined;
    parse: (text: string) => RenderNode;
    keyOf: (node: RenderNode) => string;
    excluded?: (key: string) => boolean;
    limits?: Limits;
}): {
    resolve: (node: RenderNode) => RenderPlan;
};
