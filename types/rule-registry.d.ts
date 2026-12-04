export type RuleCategory = 'layout' | 'scaling' | 'donor' | 'yielding' | 'seating' | 'identity';
export type RuleEntry = {
    id: string;
    category: RuleCategory;
    ops: string[];
    witnesses: string[];
    retirable: boolean;
    description: string;
};
/** @typedef {'layout' | 'scaling' | 'donor' | 'yielding' | 'seating' | 'identity'} RuleCategory */
/**
 * @typedef {{
 *   id: string,
 *   category: RuleCategory,
 *   ops: string[],
 *   witnesses: string[],
 *   retirable: boolean,
 *   description: string,
 * }} RuleEntry
 */
/** @type {readonly RuleCategory[]} */
export declare const RULE_CATEGORIES: readonly RuleCategory[];
/**
 * Every toggleable special-case rule family wired into `Composer` and `componentFix`.
 * Adding a new special case requires an entry here with at least one witness sequence
 * (enforced by the ratchet test in `tests/ablation-bench.test.js`).
 * @type {readonly RuleEntry[]}
 */
export declare const RULES: readonly RuleEntry[];
/** @type {ReadonlyMap<string, RuleEntry>} */
export declare const RULES_BY_ID: ReadonlyMap<string, RuleEntry>;
/**
 * Whether any of `ids` is disabled in `disabledRules`.
 * @param {Set<string> | null} disabledRules
 * @param {...string} ids
 */
export declare function isRuleDisabled(disabledRules: Set<string> | null, ...ids: string[]): boolean;
/**
 * Record every fired rule id when tracing is active.
 * @param {Set<string> | null} ruleTrace
 * @param {...string} ids
 */
export declare function recordRuleFired(ruleTrace: Set<string> | null, ...ids: string[]): void;
