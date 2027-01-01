// @ts-check
// Central registry of special-case composition rules so each rule can be traced,
// ablated individually in the JS benchmark, and retired once a general mechanism replaces it.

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
export const RULE_CATEGORIES = Object.freeze([
  'layout',
  'scaling',
  'donor',
  'yielding',
  'seating',
  'identity',
])

/**
 * Every toggleable special-case rule family wired into `Composer` and `componentFix`.
 * Adding a new special case requires an entry here with at least one witness sequence
 * (enforced by the ratchet test in `tests/ablation-bench.test.js`).
 * @type {readonly RuleEntry[]}
 */
export const RULES = Object.freeze([
  {
    id: 'pen-canopy-weight',
    category: 'scaling',
    ops: ['⿳'],
    witnesses: ['⿳⺈冖⿰𢑑⿺乚日'],
    retirable: true,
    description: 'Match the pen strokes of a repeated hook body to its compact head and inner leaf.',
  },
  {
    id: 'canopy-head',
    category: 'layout',
    ops: ['⿳'],
    witnesses: ['⿳⺈冖⿰𢑑⿺乚日', '⿳⺈冖木'],
    retirable: true,
    description: 'Keep a knife head compact and centred above a full-width middle canopy.',
  },
  {
    id: 'bare-hook-row',
    category: 'layout',
    ops: ['⿰'],
    witnesses: ['⿰𢑑⿺乚日', '⿰⿱彐彐⿺乚目'],
    retirable: true,
    description: 'Balance a repeated vertical stack against the stem and open bay of a bare hook.',
  },
  {
    id: 'bare-hook-layout',
    category: 'seating',
    ops: ['⿺'],
    witnesses: ['⿺乚日', '⿳⺈冖⿰𢑑⿺乚日'],
    retirable: true,
    description: 'Seat contents beside the native stem of 乚 and above its returning floor.',
  },
  {
    id: 'crossed-parts',
    category: 'layout',
    ops: ['⿱', '⿻', '⿺', '⿵', '⿴'],
    witnesses: ['⿱丿⿻⿵冂丿一', '⿱一⿻⺌⿵冂㸚', '⿻丆⿱日乀', '⿳匕⿺丄目八', '⿵乃多', '⿴四土'],
    retirable: true,
    description: 'Fit crossing strokes and enclosed parts to the open space between the frame strokes.',
  },
  {
    id: 'middle-canopy',
    category: 'layout',
    ops: ['⿳'],
    witnesses: ['⿳⺈冖⿰𢑑⿺乚日'],
    retirable: true,
    description: 'Allocate enough height for a middle 冖 donor to span its compound body.',
  },
  {
    id: 'corner-enclosures',
    category: 'seating',
    ops: ['⿸', '⿹', '⿺', '⿽', '⿻'],
    witnesses: ['⿱吅⿹⿺尤口口', '⿱吅⿻尤吅', '⿸⿺十口日', '⿹⿸牛口口'],
    retirable: true,
    description: 'Fit successive corner operands into separate openings of one glyph.',
  },
  {
    id: 'rou-overlay',
    category: 'donor',
    ops: ['⿻'],
    witnesses: ['⿻口禸', '⿻禸口'],
    retirable: true,
    description: 'Join 口 to the central stroke of 禸 using the outline of 禺.',
  },
  {
    id: 'hooked-stroke-frame',
    category: 'seating',
    ops: ['⿸', '⿺'],
    witnesses: ['⿸⿺㇇王乚', '⿺⿸㇇乚王'],
    retirable: true,
    description: 'Join ㇇ and 乚 around the upper-right operand of consecutive left corners.',
  },
  {
    id: 'yu-specimen',
    category: 'donor',
    ops: ['⿺', '⿹'],
    witnesses: ['⿹⿺㇉一卄'],
    retirable: true,
    description: 'Use the designed JYN00001 form of ㇉, 一 and 卄.',
  },
  {
    id: 'yu-stroke-frame',
    category: 'donor',
    ops: ['⿺', '⿹'],
    witnesses: ['⿹⿺㇉一口', '⿺⿹㇉卄一'],
    retirable: true,
    description: 'Join ㇉ and 一 as in 与 above the lower-left operand.',
  },
  {
    id: 'multiple-openings',
    category: 'seating',
    ops: ['⿴', '⿵', '⿶', '⿷', '⿼', '⿸', '⿹', '⿺', '⿽'],
    witnesses: ['⿴⿴日口口', '⿶⿶山口口', '⿷⿼井口口', '⿸⿸丰口口'],
    retirable: true,
    description: 'Assign successive operands to distinct openings of the original frame.',
  },
  {
    id: 'top-enclosure-layout',
    category: 'layout',
    ops: ['⿵'],
    witnesses: ['⿵内人', '⿵冈古', '⿵夙玉', '⿵凢口', '⿵丹丶', '⿵冇一', '⿵乃又', '⿵𦉪十'],
    retirable: true,
    description: 'Share filled top frames between stacked interiors and seat simple interiors in their measured openings, preserving root ink extent.',
  },
  {
    id: 'component-fixes',
    category: 'yielding',
    ops: ['⿰', '⿱', '⿲', '⿳', '⿴', '⿵', '⿶', '⿷', '⿸', '⿹', '⿺', '⿻'],
    witnesses: ['⿱𦰩口', '⿰柬鳥'],
    retirable: true,
    description: 'Per-sequence contour clipping, lowering, and respanning in COMPONENT_FIXES (individually toggleable via component-fixes:<seq>).',
  },
  {
    id: 'wang-left',
    category: 'layout',
    ops: ['⿰'],
    witnesses: ['⿰王里'],
    retirable: true,
    description: 'Hard-coded 28% left column and 𤣩 glyph swap for root ⿰王… compounds.',
  },
  {
    id: 'gao-mouth',
    category: 'layout',
    ops: ['⿳', '⿵'],
    witnesses: ['⿳羔口⿵𦉪十'],
    retirable: true,
    description: 'Hard-coded band splits, custom 口 cut, and weight limits for ⿳羔口⿵𦉪十.',
  },
  {
    id: 'hu-room',
    category: 'layout',
    ops: ['⿸'],
    witnesses: ['⿸虍口', '⿱艹⿸虍口'],
    retirable: true,
    description: 'Hard-coded opening rectangle and donor frame swap for nested ⿸虍… enclosures.',
  },
  {
    id: 'shape-proxy',
    category: 'layout',
    ops: ['⿰', '⿱', '⿴', '⿵', '⿶', '⿷', '⿸', '⿹', '⿺'],
    witnesses: ['⿰云⿱田⿺儿厶', '⿰木⿽弋十'],
    retirable: true,
    description: 'Maps designed compound operands (鬼, 器, 爨, 𢦏) to encoded proxy characters for predict().',
  },
  {
    id: 'designed-cuts',
    category: 'donor',
    ops: ['⿰', '⿱', '⿲', '⿳', '⿴', '⿵', '⿶', '⿷', '⿸', '⿹', '⿺'],
    witnesses: ['⿱䒑干', '⿰龸口'],
    retirable: true,
    description: 'Digest-pinned contour cuts (DESIGNED_CUTS) when export host cuts are absent or unsuitable.',
  },
  {
    id: 'constructs',
    category: 'identity',
    ops: ['⿰', '⿱', '⿲', '⿳', '⿴', '⿵', '⿶', '⿷', '⿸', '⿹', '⿺', '⿻'],
    witnesses: ['⿱艹𰀁'],
    retirable: false,
    description: 'Declarative constructed components in CONSTRUCTS whose shapes cannot be recovered from placement alone.',
  },
  {
    id: 'learned-short-stack-fallback',
    category: 'layout',
    ops: ['⿱'],
    witnesses: ['⿱⿱㇒𭕄𠙻'],
    retirable: true,
    description: 'Aborts learned() on nested top-heavy ⿱ pairs when top band > 50% height with < 40% ink.',
  },
  {
    id: 'cover-stack-adjustments',
    category: 'seating',
    ops: ['⿱', '⿳'],
    witnesses: ['⿱宀子', '⿱艹早'],
    retirable: true,
    description: 'Post-layout under-cover adjustments (close/fit/clear/open/contain/joinUnderCover).',
  },
])

/** @type {ReadonlyMap<string, RuleEntry>} */
export const RULES_BY_ID = new Map(RULES.map(rule => [rule.id, rule]))

/**
 * Whether any of `ids` is disabled in `disabledRules`.
 * @param {Set<string> | null} disabledRules
 * @param {...string} ids
 */
export function isRuleDisabled(disabledRules, ...ids) {
  if (!disabledRules || disabledRules.size === 0) return false
  for (const id of ids) if (disabledRules.has(id)) return true
  return false
}

/**
 * Record every fired rule id when tracing is active.
 * @param {Set<string> | null} ruleTrace
 * @param {...string} ids
 */
export function recordRuleFired(ruleTrace, ...ids) {
  if (!ruleTrace) return
  for (const id of ids) ruleTrace.add(id)
}
