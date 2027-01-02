import { raster } from './geometry.js';
/** Whether `node` or any subtree inside it is a stacked kana block (used by `sketch()` so cold
 *  sketches load the kana glyph records they need). @param {any} node @returns {boolean} */
export declare function hasKanaStack(node: any): boolean;
export declare class LookupError extends Error {
    name: string;
}
/** The character a variation sequence varies, or null for any other key. Asked of every key the
 *  composer looks up, so a key of any other length is told at once. */
export declare const variantBase: (key: any) => string | null;
/** Share of a donor's overlap a nested stack closes by: at the root the seam closes fully, inside
 *  another node that same overlap crowds what it sits under (⿱一𧘇 under 罒 in ⿱宀⿳罒一𧘇). */
export declare const CLOSED_NESTED = 0.45;
/** `⿰亻⿱亠女` as ['⿰', '亻', ['⿱', '亠', '女']], each operator taking `arity(op)` operands.
 * An operator's zi.tools modifier is retained as the array's `note`. */
export declare function parseTree(sequence: any, arity: any, render?: boolean): any;
/** The text of each leaf of a tree in reading order, an empty slot as ⬚. @param {any} node @returns {string[]} */
export declare function leafTexts(node: any): string[];
/** A node written out again as a sequence, including crossing constraints. */
export declare const keyOf: (node: any) => string;
/** Whether `node` or any descendant carries a GA-IDS `[@…]` modifier. @param {any} node @returns {boolean} */
export declare const hasGA: (node: any) => boolean;
/** Copy `node` with all GA-IDS `[@…]` modifiers removed, preserving `.note` and crown metadata. @param {any} node @returns {any} */
export declare const stripGA: (node: any) => any;
/** Rebuild operands without losing their operator's crossing constraint, GA modifier, or cover crown. */
export declare const mapOperands: (node: any, visit: any) => any[] & {
    note?: any;
    ga?: any;
};
/** An empty slot, as the editor writes it (EMPTY in ids-input's core). The composer lays a tree with empty
 *  slots out as it would a whole one, each empty slot an operand it knows nothing of (the layout
 *  reads its place's defaults, its ink is the unknown operand's), and draws no ink there: the slot
 *  becomes a placeholder in the box its node gave it. han-compose itself draws no empty slots. */
export declare const EMPTY = "\u2B1A";
/** Whether a node is an empty slot, numbered in reading order (`⬚0`, `⬚1`, …) by `compose`. */
export declare const isEmpty: (node: any) => boolean;
/** The operators this port draws beyond the composer's, with rooms and turns of its own choosing: a
 *  preview using them is approximate, and no stored drawing has them. */
export declare const APPROXIMATE: string[];
/** The operators whose result no design can be checked against: a subtraction, an overlay, a
 *  mirrored or turned form, and the two enclosures that crush what they hold. A character built from
 *  one of these is only a guess, so a description carrying any of them is not composed at all.
 *  Repeated characters where the drawing is unreviewable; the rest the layout places predictably. */
export declare const UNPREDICTABLE: string[];
/** Whether `description` may be composed. The description is flat text, so this covers every layer
 *  without walking the tree. @param {string} description */
export declare const composableDescription: (description: string) => boolean;
/** The character whose designed glyph `sequence` is partitioned from, for a caller that must load
 *  its record before sketching. @param {string} sequence */
export declare const leafCutChar: (sequence: string) => any;
/** Donor records needed by both the drawing and its leaf boxes, including a nested enclosure. */
export declare const wheatFaceHosts: (sequence: any) => string[];
export declare const huiKin: (key: any) => string[];
/** Characters whose glyphs the tree's designed cuts are read from; the loader preloads them. */
export declare const designedSources: (tree: any, style?: string) => any[];
/** Lift an upper-right enclosed part (such as 朮/术's 丶 over 朩) clear of the outer bar and stem
 *  inside `region` using native dot clearance, nudging up (and slightly right if near the stem)
 *  before shrinking proportionally around its top edge (`_clear_upward`). */
export declare function clearUpward(outer: any, inner: any, region: any, stem: any, size?: number): number;
/** The box of `base` narrowed along `across` about its centre, a `narrow` share at a time, until
 *  `form` drawn in it crosses the ink of `others` no more than `base` does: 朩's bar, which spans
 *  its box, stays between 其's legs as 木's shorter bar does in 棊 (`_no_more_crossing`). Never past
 *  `stretch`; the least crossing found where no width crosses as little. With `clear` it stands
 *  that many cells clear of `others` instead, and there is no box where no width does. `source` is the
 *  box of `form` carried into the one found. */
export declare function noMoreCrossing(form: any, base: any, others: any, across: any, narrow: any, size: any, stretch: any, clear?: number, source?: any): any;
export declare class Composer {
    /** Whether stacked Bopomofo letters share their cell as other parts do, not as a block of their own size. */
    fillLetters: boolean;
    data: any;
    C: any;
    exclude: Set<any>;
    disabledRules: Set<any> | null;
    ruleTrace: Set<any> | null;
    footlessCuts: Map<any, any>;
    footlessPieces: WeakMap<WeakKey, any>;
    tianCuts: WeakMap<WeakKey, any>;
    doorCuts: Map<any, any>;
    ownTian: Map<any, any>;
    _forced: Map<any, any>;
    /** @type {boolean | undefined} Whether this face's own 艹 splits its head (`splitGrass`). */
    _splitGrass: boolean | undefined;
    /** How many drawings of a part beside its dot the one at work is nested in (`dotHeld`). */
    dotsDeep: number;
    /** @type {WeakMap<object, Map<string, boolean>>} Whether a host's cut has the grass heads a node names (`hostGrassAgrees`). */
    _hostGrass: WeakMap<object, Map<string, boolean>>;
    /** @type {WeakMap<object, Map<string, boolean>>} Whether a host's cut gives its topmost 儿 a foot (`hostErAgrees`). */
    _hostEr: WeakMap<object, Map<string, boolean>>;
    /** @type {WeakMap<object, Map<string, boolean>>} Whether a host's cut matches 小 (hooked) vs 𡭔 (hookless) (`hostXiaoAgrees`). */
    _hostXiao: WeakMap<object, Map<string, boolean>>;
    /** @type {WeakMap<object, boolean>} Whether a host's cut for 円 is one (`hostYenAgrees`). */
    _hostYen: WeakMap<object, boolean>;
    /** @type {any} 円 opened out from this face's 靑 (`yenGlyph`). */
    _yen: any;
    /** @type {{ mid: number, margin: number } | null | undefined} The lean between 兹's head and 茲's in this face (`headScale`). */
    _headScale: {
        mid: number;
        margin: number;
    } | null | undefined;
    /** @type {{ mid: number } | null | undefined} The foot width between 儿 and 八 in this face (`erScale`). */
    _erScale: {
        mid: number;
    } | null | undefined;
    /** @type {{ mid: number } | null | undefined} The hook threshold between 小 and 𡭔 in this face (`xiaoScale`). */
    _xiaoScale: {
        mid: number;
    } | null | undefined;
    /** @type {Map<string, string | null>} The head each character drawn as a leaf names (`headOf`). */
    _heads: Map<string, string | null>;
    spelled: Set<any>;
    rooms: any;
    AXIS: any;
    ENCLOSE: any;
    INSIDE: any;
    SLOTS: any;
    face: any;
    separate: boolean;
    carSlots: any[];
    fontStyle: string;
    extensions: any;
    keepBars: boolean;
    hosted: boolean;
    plain: boolean;
    measuringBends: boolean;
    weighted: any;
    staticFace: boolean;
    stem0: any;
    arities: Map<any, any>;
    crossingCache: Map<any, any>;
    subtreeFeatures: Map<any, any>;
    /** Boxes `predict` read from the cuts of a part rather than from the network. @type {WeakSet<number[]>} */
    fromCuts: WeakSet<number[]>;
    /** Each cut's verdict from `strokesKept`, by operand, place and the cuts weighed with it. */
    strokeVerdicts: Map<any, any>;
    _probingSubtrees: Set<any>;
    expanding: Set<any>;
    beside: WeakSet<WeakKey>;
    approximate: Set<any>;
    /** The sequence being drawn, as `keyOf` writes it. */
    writtenKey: string;
    /** What each subtraction took out where its record does not name the part once (`tookOut`). @type {Map<string, { sequence: string, how: 'exact' | 'similar' | 'cut' | 'none', took: string }>} */
    subtractions: Map<string, {
        sequence: string;
        how: 'exact' | 'similar' | 'cut' | 'none';
        took: string;
    }>;
    coverCache: Map<any, any>;
    missingGlyphs: Set<any>;
    pyramids: WeakMap<WeakKey, any>;
    bases: WeakMap<WeakKey, any>;
    nativeEnclosures: Set<any>;
    normalizer: {
        resolve: (node: import("./normalization.js").RenderNode) => import("./normalization.js").RenderPlan;
    };
    resolutions: Map<any, any>;
    chains: Map<any, any>;
    columns: any[];
    spaced: any[];
    interlocked: any[];
    joints: any[];
    /** The stacks headed by ㇒ that `node` is already drawing. @type {WeakSet<object>} */
    touched: WeakSet<object>;
    fallen: WeakSet<WeakKey>;
    sweeps: any[];
    /** How much smaller than it was laid out the character is drawn, beside marks that take a margin. */
    carried: number;
    framesLeft: Map<any, any> | undefined;
    rootDescription: any;
    _dragonCuts: any;
    handForms: boolean | undefined;
    leftColumn: any;
    huiColumn: any;
    pairing: any;
    stroke: any[] | undefined;
    /**
     * `data`: `{ manifest, layout, rec(key), hosts(key, place), places(key), identity?(key), kin?(), siblings?() }`; `exclude`: characters nothing is taken from (a
     * character redrawn to test, with its twins); `face`: the box a whole character fills, when those
     * characters change it (the manifest's is the median of `FULL` with none excluded); `separate`:
     * draw operands as individual pieces where possible, including cuts from a matching whole glyph,
     * so a view that changes one part can address its leaf; `plain`: draw every part at its own
     * weight, with no correction of its stroke.
     */
    constructor(data: any, { exclude, face, separate, fontStyle, keepBars, carSlots, disableRules, traceRules, plain, fillLetters }?: {
        carSlots?: never[] | undefined;
        disableRules?: null | undefined;
        exclude?: never[] | undefined;
        face?: null | undefined;
        fillLetters?: boolean | undefined;
        fontStyle?: string | undefined;
        keepBars?: boolean | undefined;
        plain?: boolean | undefined;
        separate?: boolean | undefined;
        traceRules?: boolean | undefined;
    });
    /** Whether a registered special-case rule is enabled; records it when tracing is active. */
    ruleOn(...ids: any[]): boolean;
    arity: (ch: any) => any;
    reviewedLeaves(node: any): any;
    standaloneYao(text: any): {
        id: string;
        text: string;
        witnesses: string[];
        aliases: string[];
    } | null;
    standaloneSilkBottom(text: any): {
        id: string;
        text: string;
        component: string;
        witnesses: string[];
    } | null;
    standaloneShiTop(text: any): {
        radical: string;
        id: string;
        text: string;
        component: string;
        aliases: readonly string[];
    } | null;
    surgicalYao(text: any): {
        host: string;
        paths: number[][];
        edits: import("./yao-surgical.js").SiteEdit[];
        bottomEdits: import("./yao-surgical.js").SiteEdit[];
        glyph: any;
    } | null;
    reviewedMetric(text: any): any;
    yaoChoice(text: any): {
        left?: string;
        right?: string;
    } | null;
    hasYaoChoice(node: any): any;
    reviewedParts(text: any, region: any, atRoot: any): {
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
    }[] | null;
    parse: (sequence: any) => any;
    yaoHostRecord(key: any): any;
    static NUMBERED_EQUIVALENTS: Map<string, string>;
    /** Cut a numbered component directly from a native donor glyph in the active face, keeping both
     *  weight masters and preserving variant stroke shapes that standalone Unicode glyphs alter:
     *  - {88} (&X-00087;): top of 合 (wide 𠆢 + short tucked 一, vs standalone 亼's full-width bar)
     *  - {20} (&X-00020;): right of 執 (hookless downward sweep ⺄, vs standalone 丸's upward hook 乚)
     *  - {43} (&X-00043;): bottom of 雪 when the face lacks U+2E95 ⺕ (Woodblock), keeping middle-bar protrusion. */
    nativeCutRecord(key: any, donor: any, metaChar: any, keepContour: any, needGlyph?: boolean, reframe?: boolean): any;
    nativeNumberedRecord(key: any, needGlyph?: boolean): any;
    rec: (key: any, needGlyph?: boolean) => any;
    /** The record of a component written in full (`&HC-u91d1-full;`): its character's outline and
     *  layout, without the sequence, the forms and the places that would draw it as a positional form. */
    fullRecord(key: any, needGlyph?: boolean): any;
    /** Native record differentiating plain 羽 (冫 ticks) and Kangxi 羽 (羽󠄀/羽︀/羽, ノノ slants)
     *  on brush faces that only carry one of the two standalone glyphs. */
    yuFormRecord(key: any, needGlyph?: boolean): any;
    /** The record of a 告 whose stem a form names (`gao-forms.js`): 告's own outline with that stem,
     *  laid out as 告 is. */
    gaoFormRecord(key: any, needGlyph?: boolean): any;
    /**
     * The record of a character under a variation selector: its own outline, laid out as its base is.
     * The export records a variation sequence's outline alone, so what the layout reads of it (its
     * features, its usual boxes, its places) is the base's. An absent 負󠄁 or 負󠄂 takes a single outline
     * cut from this face before the layout sees it.
     */
    variantRecord(key: any, needGlyph?: boolean): any;
    /**
     * A description naming one UCV form (`ucv-glyph-forms.js`) whose character's glyph draws the other:
     * the character it names stands for that glyph with its box's inside redrawn. ⿰口⿱黒土 is 嚜,
     * whose Japanese glyph holds 黑; ⿱⿰&X-00067;犬灬, which names no character, is 黙 ⿱⿰里犬灬
     * with 黑's dots in its 里. The redrawn glyph is keyed by a noncharacter of this drawing's own, its
     * identity naming nothing further, so the description never folds on to the glyph it replaces.
     */
    ucvSwap(key: any): {
        e?: undefined;
    } | {
        e: any;
    } | null;
    /** The character a description names once each part that names one is read as it: ⿰口⿱黒土 is
     *  ⿰口墨, which is 嚜. Each part is looked up as written before as read, as the identity table may
     *  hold either. Null where the whole names none. */
    ucvFolded(key: any): string | null;
    /** A part drawn from a glyph `ucvSwap` redraws names its character and the form drawn into it:
     *  `glyph 嚜 黒`. */
    nameUcvOrigins(parts: any): void;
    /** The record of a glyph `ucvSwap` redraws: its character's, with the outline redrawn once both
     *  glyphs are loaded, and the character's own outline where either cannot be swapped. */
    ucvRecord(key: any, needGlyph?: boolean): any;
    /** A component form's record, which stands in for the export's; a native form's does only where
     *  the export records nothing. */
    formRecord: (key: any) => any;
    /** What a description's identity is found by: a key's sequence (`s`) and the character it
     *  describes (`e`). A store with an identity table answers from it; without one, and for a
     *  component form, the key's record does. */
    identity: (key: any) => any;
    /** @param {string} key */
    lookupIdentity(key: string): any;
    /** The learned layout. A store reads it when a node first asks, so a lone character is drawn without it. */
    get layout(): any;
    excluded: (ch: any) => boolean;
    /** Whether a node holds a component whose form must replace its encoded outline, at any depth. */
    forced: (node: any, seen?: Set<any>) => any;
    slot: (op: any, i: any) => any;
    /**
     * The pyramid a node draws as, remembered for this drawing. A two-layer pyramid of one part keeps
     * the composer's designed forms for it (品, 森); a description or a slot has no designed form, so
     * its equal cells are the drawing, and every deeper pyramid draws in its cells.
     */
    pyramid(node: any): any;
    /**
     * The pyramid standing on a base that a node draws as, remembered for this drawing: rows of 1, 2,
     * … cells with one part under them, however the stack groups the rows. The rows are the drawing,
     * so a 品-shaped top spreads over the width in flat cells rather than stacking square ones.
     */
    pyramidWithBase(node: any): any;
    /**
     * The parts of a pyramid standing on a base: its cells in the top `layers` of `layers + 1` rows,
     * the base across the rest. The cells spread over the full width, so each is wider than it is
     * tall; the base is drawn as a cell too, so a 木 under a 品 spans the width instead of standing
     * thin in the middle of it. A pyramid of empty slots numbers its cells in reading order, as one
     * drawn alone does.
     */
    baseParts({ cell, layers, base }: {
        base: any;
        cell: any;
        layers: any;
    }, region: any): any[];
    /**
     * The base of a pyramid, drawn as a cell: a plain component fits its box with the wider stretch
     * a cell allows, so a wide, short base row fills its width. Anything else is drawn as usual.
     * @param {any} base @param {number[]} region */
    basePart(base: any, region: number[]): any;
    /** The character whose glyph draws `ch` in this face. Only the Sans and Serif fonts cover the CJK
     *  Strokes block; the other faces draw a stroke with their own glyph of its unified ideograph
     *  (㇐ with 一), where the bundled outline would be a Sans one. */
    faceStroke(ch: any): any;
    /** A stroke of the CJK Strokes block that a face without its glyph draws from a character that
     *  holds it (㇉ from 马), or null where the unified ideograph's own outline serves. Strokes joined
     *  end to end stand in only where the face has neither. */
    joinedStroke(ch: any, record: any): any;
    /** A stroke the face's own data or one of its characters supplies whole. */
    cutStroke(ch: any): any;
    glyphRecord(ch: any): any;
    /**
     * The character whose glyph draws `node`, given `encoded`, the one its sequence names, where the
     * grass heads agree: each head `node` writes as an operand is drawn the same way in the glyph,
     * split in two (⺿, 艹󠄂) or joined (艹 as this face draws it alone, 艹󠄀). A glyph whose head
     * differs is no drawing of `node`, which is then composed from its parts; a split head that names
     * no character takes the glyph of the sequence written with 艹, where that glyph splits its head.
     * A glyphless character and a description with no grass head keep `encoded`. Only the Sans face
     * reads its heads so: a serif's strokes can pass for two halves where the head is joined. The head
     * over 幺幺 is read the same way in every face that tells its own 兹 from its 茲 (`headIn`): a
     * description writing 兹 takes no glyph drawing 茲 there, and one writing 茲 takes the glyph of
     * the same description written with 兹 where that glyph draws 茲.
     * @param {any[]} node @param {string | null} encoded
     */
    grassGlyph(node: any[], encoded: string | null): any;
    /** Whether each grass head `node` writes is split or joined in `char`'s glyph as `node` writes it.
     *  A head is split where the glyph's outlines hold two halves of one (`grassPairs`) in the box the
     *  operand takes; an inward head (⻀) agrees with no glyph. @param {string} char @param {any[]} node */
    grassAgrees(char: string, node: any[]): boolean;
    /**
     * Whether `glyph`, drawn for `node`, has each grass head of `node` in the shape it names: a head
     * is split where two halves of one are centred in the box its operand takes in the glyph (the
     * boxes `replaceGlyph` reads) and reach its top, where a grass head stands. A pair lower down
     * belongs to another part (strokes of 彗 in 蔧).
     * @param {any} glyph @param {number[] | undefined} owned @param {any} node
     */
    grassAgreesIn(glyph: any, owned: number[] | undefined, node: any): boolean;
    /**
     * Whether a host's cut, drawn for `node`, has the grass heads `node` names (`grassAgreesIn`): a cut
     * of 楧 keeps the split head its glyph draws, which ⿱艹央 does not write. Sans only, as `grassGlyph`.
     * @param {any} h @param {any} node
     */
    hostGrassAgrees(h: any, node: any): boolean | undefined;
    /** The foot width between this face's 儿 and 八, or null where it does not tell them apart. */
    erScale(): {
        mid: number;
    } | null | undefined;
    /** Whether `node` has a 儿 at a reliably split top or left path: its own topmost (leftmost) path,
     *  or the topmost path of a compound operand beside or below it. @param {any} node */
    hasTopEr(node: any): any;
    /** Whether `encoded`'s glyph draws 朮 (𣎳+丶) rather than 术 (木+丶) when `node` explicitly
     *  writes 朮 on the right of ⿰ (`_shu_agrees`). */
    shuGlyph(node: any, encoded: any): any;
    /** Whether `glyph`, drawn for `node`, gives its topmost 儿 the foot this face draws 儿 with: a
     *  谷-top 八 or a 穴-top 八 in some faces has no foot and is no drawing of 儿. @param {any} glyph @param {any} node */
    erAgreesIn(glyph: any, node: any): boolean;
    /** `encoded` when its glyph gives the topmost 儿 `node` names the face's foot, else null.
     *  @param {any} node @param {string | null} encoded */
    erGlyph(node: any, encoded: string | null): string | null;
    /** Whether a host's cut, drawn for `node`, gives its topmost 儿 the face's foot (`erAgreesIn`).
     *  @param {any} h @param {any} node */
    hostErAgrees(h: any, node: any): boolean | undefined;
    /** The hook threshold between this face's 小 (hooked) and 𡭔 (hookless), or null where 小 has no hook. */
    xiaoScale(): {
        mid: number;
    } | null;
    /** Whether `node` contains a 小 or 𡭔 anywhere in its tree. @param {any} node */
    hasXiao(node: any): any;
    /** Approximate inner sub-box of an enclosure operator for whole-glyph 小/𡭔 checking.
     *  @param {string} op @param {number[]} box @returns {number[] | null} */
    enclosureInnerBox(op: string, [x0, y0, x1, y1]: number[]): number[] | null;
    /** Whether `glyph`, drawn for `node`, gives every 小 a leftward hook and every 𡭔 none.
     *  @param {any} glyph @param {any} node */
    xiaoAgreesIn(glyph: any, node: any): any;
    /** `encoded` when its glyph matches every 小 (hooked) / 𡭔 (hookless) that `node` names, else null.
     *  @param {any} node @param {string | null} encoded */
    xiaoGlyph(node: any, encoded: string | null): string | null;
    /** Whether a host's cut, drawn for `node`, matches 小 (hooked) vs 𡭔 (hookless) (`xiaoAgreesIn`).
     *  @param {any} h @param {any} node */
    hostXiaoAgrees(h: any, node: any): boolean | undefined;
    /** Whether a host's cut, drawn for a 円, is one: a face writing 青 with 月 has none to give.
     *  @param {any} h @param {any} node */
    hostYenAgrees(h: any, node: any): boolean | undefined;
    /** Whether a host's cut, drawn for `node`, keeps the flat door the node asks for (`flatDoorAgrees`).
     *  @param {any} h @param {any} node */
    hostDoorAgrees(h: any, node: any): boolean;
    /** `flatDoorAgrees` in the face the records were drawn from, whatever style the caller names.
     *  @param {string} key @param {string} char */
    doorAgrees(key: string, char: string): boolean;
    /** Whether `box` is near enough the shape of the 円 opened out from 靑 to take it whole; a flat cell
     *  takes the foot of 靑 as cut. @param {number[]} box */
    yenFits(box: number[]): boolean;
    /** 円 of a face without one, opened out from the foot of its own 靑 to the size of its 冂. */
    yenGlyph(): any;
    /**
     * This face's own 兹 and 茲 read by `headLean`: the lean between their heads and how far from it a
     * head is read as either, or null where the two do not stand apart (a face whose bars slope or whose
     * head is one brush stroke). Null until both glyphs are loaded.
     */
    headScale(): {
        mid: number;
        margin: number;
    } | null;
    /** The head over 幺幺 `glyph` draws in `region`: 兹 (dots), 茲 (grass), or null where it cannot be
     *  read. @param {any} glyph @param {number[]} region */
    headIn(glyph: any, region: number[]): "兹" | "茲" | null;
    /** The head a leaf names: 兹 and 茲 their own, a character holding either (慈, 滋) the one its
     *  glyph draws here, else null. @param {string} leaf */
    headOf(leaf: string): string | null;
    /** Whether `ch` is written with 兹 or 茲, at most two characters down, as the identity table
     *  spells it: reading it loads no record. @param {string} ch */
    holdsHead(ch: string, depth?: number): any;
    /** The leaves of `node` that name a head over 幺幺 (`headOf`). @param {any} node @returns {string[]} */
    twinHeads(node: any): string[];
    /** Whether this face's own 艹 splits its head in two. */
    splitGrass(): boolean;
    /** A forced component replaced in the native glyph: the glyph without the component's outlines,
     *  and the form placed where they were. The rest of the glyph keeps its own design and weight. */
    replaceGlyph(native: any, char: any, tree?: null): any[];
    glyph(ch: any): any;
    /** Fangsong lacks a native standalone 耂 glyph; cut 耂 cleanly from its native 考 outline. */
    fangsongLao(ch: any): {
        contours: any[];
        box: number[];
    } | null;
    /** Use one transform for both editable sides of the joint, within the original stack's ink. */
    joinGu(parts: any): void;
    /** Both editable components of a native 耂 compound, with its joined strokes partitioned. */
    laoDonor(char: any): {
        glyph: any;
        upper: {
            contours: any[];
            box: number[];
        };
        lower: {
            contours: any[];
            box: number[];
        };
        char: any;
    } | null;
    /** The reusable cover, without the small joined lower-stroke cap in Pen-writing 考. */
    laoCover(): {
        glyph: any;
        upper: {
            contours: any[];
            box: number[];
        };
        lower: {
            contours: any[];
            box: number[];
        };
        char: any;
    } | null;
    /** Preserve native contacts and proportions when both written leaves belong to one donor. */
    laoComposition(op: any, children: any, region: any): any;
    /** An ideograph of `FOOTLESS` cut from the face's own character, or null where the face draws
     *  the ideograph itself, lacks the character, or the character's foot cannot be found. */
    footless(ch: any): any;
    /** Bridge the two middle horizontal bars of a 辰 glyph or host cut with an unscaled-width 丨. */
    bridgeChenTo2e77e(chen: any, gun: any): {
        contours: any[];
        box: number[];
    } | null;
    /** Synthesize 𮝾 (⿸厂⿱工{25}) from the face's own 辰 plus an undistorted vertical stem 丨
     *  bridging 辰's two middle horizontal bars when the face lacks a native 𮝾 glyph. */
    native2e77e(): {
        contours: any[];
        box: number[];
    } | null;
    /** The glyph a whole character is drawn with: a body the font drew as another shape is replaced
     *  by `BODY_FORMS` where the export carries the glyph that cut was made for. A cut of the glyph
     *  (`pieceOf`) keeps the font's own contours. */
    /** Native ⻌ (1-dot), ⻍ (2-dot), and ⻎ (1-dot double-bend) synthesized from the face's own 辶/⻌
     *  (and 廴 for ⻎) when the face lacks a native glyph (Fangsong), carries a mismatched non-Kai
     *  codepoint (Regular), or draws ⻎ as a single-bend ⻌ clone (Pen Writing). @param {string} ch */
    chuoVariantGlyph(ch: string): any;
    drawnGlyph(ch: any, contain?: boolean): any;
    /** The outline a hook is taken from, unless the character is excluded. @param {string} key */
    hookDonor(key: string): any;
    /** 夊 or 文 with a hooked ㇏ (`HOOKED_BASES`). @param {string} ch @param {boolean} contain */
    hookedForm(ch: string, contain: boolean): any;
    /** The outline another face's font drew for a character this face lacks, which `glyphRecord`
     *  withholds: what draws the character when its sequence, hosts and designed cut all fail. */
    borrowedGlyph(ch: any, contain?: boolean): any;
    /** A piece drawn for `key`, a glyph or a host cut, with the bar rule of `CONTAINED_MIDDLE_BARS`
     *  applied. */
    pieceFor(key: any, piece: any): any;
    /** Whether the variable font draws `ch`: its strokes can be weighted. */
    own(ch: any): boolean;
    /** A source occurrence's rendering identity. A composer is recreated after each loading pass. */
    resolution(node: any): any;
    /** Shared lookup key and metrics for descriptions that name the same form. */
    renderKey(node: any): any;
    /** The encoded glyph supported by the description's normalization evidence. */
    /** `node` with each operand that spells a drawn character replaced by that character, from the
     *  innermost out: ⿱艹⿰口南 as ⿱艹喃 (`_joined`). */
    joined(node: any): any;
    bySequence(key: any): any;
    /** A character's sequence: the export's, else the bundled one of an Extension J ideograph, which
     *  the exports' source table does not reach. */
    sequenceOf(ch: any): any;
    missingDescription(ch: any): string | null;
    /** The cells of the sequence of a character this style has only as a bundled outline of another
     *  design, or null where the style draws it or its sequence cannot be drawn whole. */
    describedCells(ch: any, region: any): any[] | null;
    /** Sets the characters reported as missing back to `before`, after an expansion that is not drawn.
     *  @param {string[]} before */
    restoreMissing(before: string[]): void;
    atomic(ch: any): boolean;
    /** Outline length: a glyph's, or for an excluded or glyphless character its sequence's operands'. */
    ink(node: any, seen?: Set<any>): any;
    /** Permitted outline count; zero when an operand is unknown. */
    outlines(node: any, seen?: Set<any>): any;
    /** Whether a compound operand has no permitted glyph encoding. */
    unknown(node: any): boolean;
    /** An unreadable linear compound, optionally expanding along a particular axis. */
    unknownAligned(node: any, axis?: null): boolean;
    /** The most strokes a line along `axis` crosses in an operand: down a column for a stack, along a
     *  row for a row, counted on its glyph at 64 px. A sequence with no glyph to read adds its
     *  operands' along that axis, and takes the most of operands side by side across it; an enclosed
     *  or overlaid part adds to its enclosing one. Unknown analyses count as 永. */
    crossings(node: any, axis: any, seen?: Set<any>): any;
    /** The shares of a row or stack: crossed shares of `SHARES` for ternary rows/stacks (`⿲`/`⿳`)
     *  and nested unreadable linear compounds; `SHARES_OLD` otherwise. An export from before the
     *  crossed shares keeps the old pair in `SHARES`. */
    sharesOf(op: any, children: any, axis: any, atRoot: any): {
        power: any;
        crossed: any;
        middle: any;
        gap: any;
    };
    /** Whether a sequence names a bare stroke among its operands. */
    stroked(node: any): any;
    place(part: any, target: any, native: any, origin: any): {
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
    };
    /** A stroke chain (`#(-𠃌㇉)`) joined from the face's own strokes, or null for anything else. */
    chainStroke(ch: any): any;
    recordedParts(node: any, region: any, key: any, atRoot: any): {
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
    }[] | null;
    chain(node: any): any;
    /** A registered native cut takes precedence over the bundled form at every placement. */
    declaredParts(key: any, region: any, atRoot?: boolean, allowBundled?: boolean): any;
    /** A cut form drawn in the cell `box` of a row or stack, at `at` of `count`. A cut is a static
     *  outline, its strokes widened as far as the cell stretches it (リ of ⿰リ巾 cut from 𲃀): it keeps
     *  its proportions within `CUT_STRETCH`. Stretched along the row or stack, it gives up the room on
     *  the side away from its neighbour; stretched across it while the row keeps its size, it stands
     *  where its hosts write it. */
    cutInCell(key: any, parts: any, box: any, op: any, at: any, count: any): any;
    /** The face's own 天 set into `region` as a component, its first stroke the length `key` asks for. Its
     *  two masters let the strokes keep their weight when the region is small. */
    weightedTian(key: any, region: any): any;
    chainParts(node: any, region: any, atRoot?: boolean): any;
    /** A chain holding a part, or such an enclosure holding another (岛 as ⿹⿴#(-𠃌㇉)丶山): each inner
     *  part goes into the cell of the chain its operator names. Null for any other enclosure. */
    chainEnclosure(node: any, region: any): any;
    /** The parts drawing `sequence`, weighted, and the loose `marks` its text carries after it. */
    /** `node` with each Extension J ideograph the face does not draw written out as its bundled
     *  sequence, so its parts are laid out as the same sequence written by hand is. */
    writtenOut(node: any, seen?: Set<any>): any;
    /** What one drawing gathers as it goes, emptied before it starts. */
    resetDrawing(): void;
    /** Ink boxes for a crown, a pair of rows or a narrow neighbour, in the primary face. */
    extensionLayout(sequence: any): any;
    compose(sequence: any, marks?: string): any;
    /** Measure the chain in its ordinary layout, then fit the joined stroke and
     *  its neighbours together so the contact survives the change of scale. */
    keepBentExtent(sequence: any, parts: any, tree: any): void;
    /** Whether `tree` is drawn in cells (`compose`'s `layout: 'auto'`): no character spells it as a
     *  whole, it has at least `CELL_LEAVES` leaves, every leaf is a glyph or an empty slot, and every
     *  node is an axis or an enclosure this layout splits without approximation. A description this
     *  dense has no designed host forms; drawn in place, its parts overlap each other. */
    cellsFor(tree: any, marks?: string): boolean;
    /** The shares of a row's width where single parts stand beside a dense one (月 beside 戊 round ten
     *  parts): each takes a little less than the width the font usually gives it on that side, and no
     *  more than an equal share; the rest goes to the dense parts. Null for any other row. */
    sideShares(kids: any): any;
    /** The parts of `tree` drawn in cells: one glyph (or empty slot) per leaf, in a cell its operator
     *  gives it. An alignment axis below the top shares its cells by the ink of its parts, or by leaf
     *  count when it holds an empty slot; an enclosure always shares by leaf count. Parts keep the
     *  tree's reading order on an axis chosen for the cell's shape, so no cell overlaps another.
     *  `region` is the box the grid fills (the frame's opening for an inner grid); a grid drawn as
     *  part of a larger drawing passes `leafIndices: false`, since its leaves are not its own. */
    cellLayout(tree: any, region?: any, { leafIndices }?: {
        leafIndices?: boolean | undefined;
    }): any[];
    /**
     * Where each leaf of `sequence` goes before anything of it is drawn, from the layout alone: the
     * learned boxes where the composer would ask the network (reading whatever records are loaded, a
     * place's defaults for the rest), even shares of the axis elsewhere, and for an enclosure the
     * region and its `INSIDE`. Answers `{ index, box, empty }` per leaf in reading order, boxes in
     * font units, y up.
     */
    sketch(sequence: any, marks?: string): any;
    /** The face a character takes beside its outbound marks: the whole face where none needs room. @param {string} marks */
    faceBeside(marks: string): any;
    /** The leaves of `sequence` laid out in the current face. */
    sketched(sequence: any, yuLeaves?: null): any;
    /** An empty slot's placeholder: no ink, in the box its node gives it, with the slot's number. */
    placeholder(node: any, region: any): {
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
        empty: number;
    };
    /** An unhandled PUA character's placeholder: no ink, in the box its node gives it. */
    puaPlaceholder(node: any, region: any): {
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
        pua: any;
        fixed: boolean;
    };
    /** A blank space operand: no ink, in the box its node gives it. */
    spacePlaceholder(node: any, region: any): {
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
        space: any;
        fixed: boolean;
    };
    /** The forms the export lists for `part` in `place`, without its base's form there (`siblingForm`).
     *  @param {string} part @param {string} place @returns {string[]} */
    formsIn(part: string, place: string): string[];
    /** Preferred host keys: try a spelled-out sequence's literal key before its contracted
     *  character (matching Python's `alternatives`: 𬞑 indexes ⿰口南 under ⿰口南). */
    alternatives(node: any, place: any): any[];
    /** The host pieces of `written` in `place`; with `uncut`, also the entries the export lists without
     *  a piece, which the composer weighs before finding it cannot cut them; with `borrowed` false, no
     *  other place's cuts. */
    hostsOf(written: any, place: any, uncut?: boolean, borrowed?: boolean): any[];
    /** For a frame none of whose cuts is sound, its uncut hosts with what stays of their glyph when the
     *  strokes of the part they hold are taken out: Zhuque Fangsong joins 木 to 𢦏 in 栽 and 火 to 屵 in
     *  炭, which leaves these frames no cut of their own. Only the first few are read. */
    leftFrames(written: any, place: any): any[];
    /** Of the frames hosts leave (`leftFrames`), the closest that opens as far as the box the part it holds
     *  is given: Fangsong 虎 leaves 虍 low over its 几, and 膚 leaves it open for a tall part like 言. */
    openFrame(op: any, children: any, box: any, held: any, region: any, isPlaced: any): any;
    /** The hosts that write a frame's head over the rest of it: 屵 is 山 over 厂, so 岸 (⿱山厈) and 崖 (⿱山厓)
     *  draw it round 干 and 圭. They come before the hosts listed for it, as 炭 draws 𠂇 below its 山. */
    stackedFrames(written: any, op: any): any[];
    /** A host's entry with what stays of its glyph without the part it holds (`left`), or null where the
     *  export did not name the part in it. */
    frameLeft(h: any): any;
    /** Whether the export lists a host for a node's operands in their places. An export that names
     *  its host places (`files.hosts.places`) can carry some operands only; a node without a list
     *  takes the plain shares. An export without the list is taken to cover what it carries. */
    hasHosts(op: any, children: any): any;
    /** What a host entry's cut is known by before its outlines are read: its box and its contour
     *  count; null for an entry the composer could not cut. An entry carries its piece's outlines
     *  (`p`), or the indices of the host glyph's contours it keeps (`k`). */
    cutOf(h: any): {
        box: any;
        count: any;
    } | null;
    /** A host entry's piece: its own outlines, or the contours it keeps of its host's glyph, read from
     *  the host's record when the piece is chosen. */
    pieceOf(h: any): any;
    /** The contours in a host entry's cut that are dots of the dotted part beside it. */
    lentDots(h: any, glyph: any, { part, place }: {
        part: any;
        place: any;
    }): any[];
    finishPenParts(parts: any): void;
    /** A ranked host as the callers take it: the entry, and its piece read when first asked for. */
    chosen(h: any): {
        record: any;
        readonly piece: any;
    };
    /** `parts` with two dots on their walk, where they are a character's own glyph that joins the walk to what it holds
     *  (近 in Fangsong): the character is drawn from its parts instead. */
    walkApart(node: any, parts: any, region: any, atRoot: any, sideBySide: any): any;
    woodblockCart(node: any, region: any, atRoot: any): {
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
        fixed: boolean;
    }[] | null;
    /** The parts drawing `node` in `region`, with the correction its description carries, where the
     *  component is one the font cuts wrong (`COMPONENT_FIXES`). */
    node(node: any, region: any, atRoot?: boolean, sideBySide?: boolean): any;
    /** The `parts` of a part and the dot it holds at a corner (⿺光丶, ⿸中丶), the dot kept the size of one and the
     *  other part the size it has alone (`dotSeat`). */
    dotHeld(node: any, parts: any, region: any, atRoot: any): any;
    /** The drawing `dotHeld` asks for, `own` the face's own dot. */
    dotSeated([op, held, char]: [any, any, any], parts: any, own: any, region: any, atRoot: any): any;
    /** The parts a nested construct draws `node` with in `region`: null for a description that is no
     *  such construct, and for one left to the composer, where a glyph it is drawn from is excluded or
     *  missing or the export draws another. */
    constructed(node: any, region: any, atRoot?: boolean): any[] | null;
    fitMetricKeInterior(parts: any, tree: any): void;
    /** A narrow borrowed cut of 口 or 日 may have been stretched already. Use
     * the leaf's native proportions when fitting it in the space taken by 百. */
    baiSeat(inner: any, room: any): any[] | null;
    /** The right-side 口 of TW-Kai 加 is slightly taller than wide. */
    baiMouth(inner: any, target: any): {
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
    } | null;
    counterInFrame(node: any, region: any, nested: any): {
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
    }[] | null;
    /** The enclosed form of 首 keeps its native head, shoulder and eye together. */
    enclosedShou(): {
        part: {
            contours: any[];
            box: number[];
        };
        heightShare: number;
    } | null;
    /** When a lower-left enclosure (⿺) outer glyph has native ⿺0 hosts in the export without
     *  pre-cut contour indices (e.g. 风 in 飐/飓/飏/飕, 瓜 in 瓟/瓞/㼎, 尺 in 咫, 文 in 彣),
     *  geometrically separate the native outer frame (sweeping floor + left body contours matching
     *  the outer glyph's contour count) and its inner bay directly from a non-excluded ⿺0 host. */
    cutLowerLeftHost(node: any, region: any, atRoot: any): {
        parts: {
            part: any;
            source: any;
            target: any;
            weight: number[];
            native: any;
            origin: any;
        }[];
        room: any[];
    } | null;
    /** The frame and the bay of the whole ⿺ among `hosts` that leaves its inner part the most room,
     *  taken from the host's own outline: the stroke that runs under the part, and the contours left of
     *  it. `edge` is the share of the width the host's inner part has to start beyond, and `merged` takes
     *  hosts that draw the frame in fewer contours than the glyph alone. */
    cutSweptFrame(own: any, hosts: any, region: any, atRoot: any, edge?: number, merged?: boolean): {
        parts: {
            part: any;
            source: any;
            target: any;
            weight: number[];
            native: any;
            origin: any;
        }[];
        room: any[];
    } | null;
    /** A hook frame pressed to `share` of its width, its stems brought to the width the font gives a
     *  part at that scale (`PART_STEMS`). Done before anything is seated in the bay, so clearances
     *  are measured from the stems that are drawn. */
    liftPressedStems(hook: any, share: any): any;
    /** Select a verified low hook only after the face's contextual forms have had priority. */
    hookFrame(node: any, region: any, atRoot: any): {
        parts: {
            part: any;
            source: any;
            target: any;
            weight: number[];
            native: any;
            origin: any;
        }[];
        openStem: boolean;
        weighs: boolean;
        expanded: boolean;
        previous: any[];
        room: any[];
        counterFit?: undefined;
    } | {
        parts: {
            part: any;
            source: any;
            target: any;
            weight: number[];
            native: any;
            origin: any;
        }[];
        openStem: boolean;
        weighs: boolean;
        expanded: boolean;
        previous: any[];
        room: any;
        counterFit: {
            part: any;
            source: any;
            ink: any;
            origin: string;
            weighed: boolean;
        };
    } | {
        parts: {
            part: any;
            source: any;
            target: any;
            weight: number[];
            native: any;
            origin: any;
            fixed: boolean;
            sharedFrame?: string | undefined;
            balanceWeight?: boolean | undefined;
        }[];
        room: any[];
        previous: any[];
        openStem: boolean;
        weighs: boolean;
        counterFit: {
            part: {
                contours: any[];
                box: number[];
            };
            source: number[];
            origin: string;
        };
    } | {
        parts: {
            part: any;
            source: any;
            target: any;
            weight: number[];
            native: any;
            origin: any;
            fixed: boolean;
            sharedFrame?: string | undefined;
            balanceWeight?: boolean | undefined;
        }[];
        room: any[];
        previous: any[];
        counterFit: {
            part: {
                contours: any[];
                box: number[];
            };
            source: any[];
            factor: number;
        };
        openStem: boolean;
        weighs: boolean;
    } | {
        parts: {
            part: any;
            source: any;
            target: any;
            weight: number[];
            native: any;
            origin: any;
            fixed: boolean;
            sharedFrame?: string | undefined;
            balanceWeight?: boolean | undefined;
        }[];
        openStem: boolean;
        weighs: boolean;
        room: any;
        previous: any;
        counterFit: {
            part: any;
            source: any;
            origin: string;
            ink: any;
        };
        expanded?: undefined;
    } | {
        parts: {
            part: any;
            source: any;
            target: any;
            weight: number[];
            native: any;
            origin: any;
            fixed: boolean;
            sharedFrame?: string | undefined;
            balanceWeight?: boolean | undefined;
        }[];
        openStem: boolean;
        weighs: boolean;
        previous?: undefined;
        counterFit?: undefined;
        room: any[];
        expanded: boolean;
    } | {
        previous?: undefined;
        counterFit?: undefined;
        parts: {
            part: any;
            source: any;
            target: any;
            weight: number[];
            native: any;
            origin: any;
            fixed: boolean;
            sharedFrame?: string | undefined;
            balanceWeight?: boolean | undefined;
        }[];
        room: any[];
        openStem: boolean;
        weighs: boolean;
    } | null;
    /** Where a part stands in `bay`, the ink box of the part a native frame encloses. A single glyph
     *  fills it with its ink, as itself or as its cut from beside another part, whichever is bent less;
     *  any other part is given the bay as its cell. Both are cleared of the frame here, since the cells
     *  of an editable drawing are not refitted once weighted. */
    seatInNativeBay(child: any, outer: any, { parts, room: bay }: {
        parts: any;
        room: any;
    }, region: any): {
        room: any[];
        counterFit?: undefined;
    } | {
        room: any;
        counterFit: {
            part: any;
            source: any;
            ink: any;
            origin: string;
            weighed: boolean;
        };
    };
    /** Seat a non-counter inner operand inside the full vertical bay of a hook frame:
     *  1) a host cut proportioned for the bay, fitted within `STRETCH` and lowered toward the floor;
     *  2) its IDS description composed into the bay when standalone proportions would crush it;
     *  3) otherwise null to keep the 1.15 floor-pinned standalone seat. */
    seatInHookBay(frameParts: any, hook: any, frameBox: any, outer: any, child: any, own: any, fullRoom: any, floorRoom: any, region: any): {
        room: any;
        previous: any;
        counterFit: {
            part: any;
            source: any;
            origin: string;
            ink: any;
        };
        expanded?: undefined;
    } | {
        previous?: undefined;
        counterFit?: undefined;
        room: any[];
        expanded: boolean;
    } | null;
    /** Keep the established root ink extent, including overshoot after stroke weighting.
     * A fresh composer isolates the ordinary layout's joints and weight adjustments.
     * The result is local to this loader pass, since more source shards can arrive. */
    ordinaryInkBounds(node: any): any;
    /** Whether an enclosing lower-left operand has a usable native `⿺0` host library. */
    hasNativeLowerLeftHost(outer: any): boolean;
    /** Place the enclosing strokes and map their opening into the same cell. */
    lowerLeftFrame(node: any, region: any, counterEntry?: null): {
        frame: {
            part: any;
            source: any;
            target: any;
            weight: number[];
            native: any;
            origin: any;
        };
        room: any[];
    } | null;
    /** Place a designed ⿹ halberd frame (戈, 戋, 㦮, 弋) and map its lower-left cavity into the cell. */
    rightTopFrame(node: any, region: any): {
        frame: {
            part: any;
            source: any;
            target: any;
            weight: number[];
            native: any;
            origin: any;
        };
        room: any[];
    } | null;
    /** Reuse the 木 and the opening from the manuscript form. The dot in 术 sits
     * beside an ordinary 木 and keeps the export's existing glyph or layout. */
    woodFrame(node: any, region: any): {
        frame: {
            part: any;
            source: any;
            target: any;
            weight: number[];
            native: any;
            origin: any;
            fixed: boolean;
            dotMaster?: any;
        };
        room: any[];
    } | null;
    /** Digest-pinned donor cuts for the wheat enclosure in Zhuque, TW-Kai and Nôm Na Tống.
     *  The cut catalogue carries each face's placement, decomposed stroke bodies and explicit weights. */
    wheatFaceParts(node: any, region: any): any[] | null;
    /** 吉祥如意: 陈坚, 2011-01-12 (https://news.fznews.com.cn/kjww/2011-1-12/2011112ql7wk9qCih23027.shtml).
     *  Sets top 士 (host 吉) directly over the shared 口 beside left-radical 女 (host 如), with
     *  lower wings 女 and 意, and a narrow, tall 祥 descending beneath the shared mouth. */
    auspiciousInscription(node: any, region: any): {
        part: any;
        source: any;
        target: any;
        native: any;
        origin: any;
        weight: number[];
        fixed: boolean;
    }[] | null;
    /** Native brush drawings at the operand bounds recorded for a particular character. */
    referenceParts(node: any, region: any): ({
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
        fixed: boolean;
        dotMaster?: any;
    } | {
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
        empty: number;
    })[] | null;
    sharedMouthInscription(node: any, region: any): {
        part: any;
        source: any;
        target: any;
        native: any;
        origin: any;
        weight: number[];
        fixed: boolean;
    }[] | null;
    koreanPair(node: any, region: any, atRoot?: boolean): {
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
        fixed: boolean;
    }[] | null;
    specimen(node: any, region: any): any;
    /** Keep the face's own form of 同 in the crown (IRG N2978, UCV 321, p. 161). */
    cuanParts(node: any, region: any, atRoot: any): any;
    dragonCuts(): any;
    dragonParts(node: any, region: any, atRoot: any): {
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
        fixed: boolean;
    }[] | null;
    /** R+06D8, 出土文獻與古文字教程 p. 15. The two sides of 棘 flank a shorter 企. */
    thornRowParts(node: any, region: any): {
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
        fixed: boolean;
    }[] | null;
    /** Fit the two editable operands in the opening of the face's own む. */
    muKoParts(node: any, region: any): {
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
        fixed: boolean;
    }[] | null;
    diamondSyllable(node: any, region: any): {
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
        fixed: boolean;
    }[] | null;
    /** Keep each copy of a repeated glyph at the same size across both rows. */
    penGrid(node: any, region: any, atRoot: any): any;
    /** Preserve the weight of the encoded pyramid when extracting its six editable leaves. */
    yuanParts(node: any, region: any): {
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
    }[] | null;
    /** Use the native vessel or its lower rows inside the ordinary stack’s ink bounds. */
    qiParts(node: any, region: any): any;
    drawNode(node: any, region: any, atRoot?: boolean, sideBySide?: boolean, regroup?: boolean): any;
    /** The letters of one Bopomofo syllable stacked in the block, centered and separated by a small
     *  gap. The letters come from the bundled Bopomofo outlines; without this a three-letter spelling
     *  shares by ink and the ㄙ, ㄨ and ㄥ fill the cell unevenly.
     *  @param {(string | any[])[]} children @param {number[]} region */
    bopomofoBlock(children: (string | any[])[], region: number[]): any[];
    /** Stacked kana (`⿱` / `⿳`) spaced evenly with a clear vertical gap and natural aspect ratios,
     *  then optically tightened where tapered or slanted kana (e.g. `ア` over `イ`) leave excess
     *  ink-to-ink whitespace, so the Han neural layout never crams or overlaps them (e.g. `⿴囗⿱エン`).
     *  @param {string[]} children @param {number[]} region */
    kanaBlock(children: string[], region: number[]): {
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
    }[] | null;
    /** Two syllables in one block, set at the split the manuscript's blocks keep: the upper takes
     *  the top 54%, the lower the rest, and the lower reaches a little into the upper's band so the
     *  pair closes up rather than standing apart as two characters. @param {(string | any[])[]} children @param {number[]} region */
    hangulBlock(children: (string | any[])[], region: number[]): any[];
    /** Balance stroke weights of a dense stacked Hangul column (e.g. ᄃᆞ륵) so top, bottom, bar ㅡ,
     *  and araea dot ᆞ share harmonious vertical/horizontal stroke thickness in every face. */
    balanceHangulColumn(columnStrokes: any, fw: any): void;
    /** A run of conjoining jamo that no glyph spells, stood in its syllable's 配置: the initial
     *  above a horizontal vowel or beside a vertical one, the final below, and the 아래아 a dot of
     *  its own under the initial. Every letter is drawn from its own outline, so the run carries the
     *  drawing's ink and weight like any other component.
     *  @param {string} run @param {number[]} region */
    runLeaf(run: string, region: number[]): any;
    /** A syllable carrying tone marks: it keeps only the part of the box the marks leave free, at the
     *  right, and the marks stand at the left as the tone of the syllable is written.
     *  @param {string} base @param {string} tones @param {number[]} region */
    toneLeaf(base: string, tones: string, region: number[], cell?: boolean): any[];
    /** The brush exports have no 𮇇. The two upper strokes of their own 米
     * sit on either side of the tall stem of their enclosing 木. */
    brushRiceFrame(rice: any, [left, right]: [any, any]): {
        record: {
            h: string;
        };
        piece: any;
    } | null;
    /** Noto Serif CJK 𮇇 has a narrow, chopped right foot. Build the enclosing 米
     * from native 米 (dropping its short right diagonal) and 咫's unscaled sweeping foot. */
    serifRiceFrame(rice: any, indices: any): {
        record: {
            h: string;
        };
        piece: any;
    } | null;
    /** 戶 or 户 raised over the part it frames, in a face whose cuts draw another door. */
    doorForm(op: any, node: any): {
        record: {
            h: any;
        };
        piece: any;
    } | null;
    /** A designed enclosing form of a whole operand, where the export has no cut of it: 电 as ⿺'s
     *  enclosing part from 𫌷. Answers a host-like `{ record, piece }`, or null. */
    enclosureForm(op: any, node: any, counterEntry?: null): any;
    /** Add one (戋) or two (㦮) horizontal bars to 戴/戒's 戈 frame, matching bar weight and angle. */
    addHalberdBars(glyph: any, basePiece: any, contours: any, extra: any): {
        contours: any[];
        box: number[];
    } | null;
    /** Set the lower-left cavity of a ⿹ donor frame, keeping full baseline height and clear right edge. */
    clearRightTopRoom(piece: any, char: any): any;
    /** Intersect a donor's interior with the ink-free space above its foot on the closed sides
     *  (left, bottom), while keeping the full ink-free opening on the open sides (right, top)
     *  with a small sweep-tip allowance on the right. Keep 尅's shoulder-aligned cap so 口/日
     *  in 克 stay proportional; let 𮇇/米 use the full opening without 亡's narrow left inset. */
    clearLowerLeftRoom(piece: any, char: any): any;
    /** The kin an enclosing part is drawn as (`_kin`): of the characters written over the same lower
     *  part that many hold in that place (走 for 足, 麥 for ⿱𡗗夂), the one with most hosts there, as
     *  `{ char, own }` with the outer's own tree; null when the outer is written otherwise, has no such
     *  kin, or the export has no kin table (`data.kin`). */
    kin(op: any, outer: any): {
        char: any;
        own: any[];
    } | null;
    /** An enclosing part drawn as its kin's (`_kin_outer`): 足 round 羽 in 䟳 as 走's sweep, cut from a
     *  host, under 口 in 土's place; ⿱𡗗夂 round 面 as 麥's sweep, under 𡗗 in 來's place. Null when
     *  no host cuts. */
    kinOuter(op: any, outer: any, kin: any, inner: any, box: any, innerBox: any): any[] | null;
    /** An upper part drawn into a kin's upper room, its foot lowered as far as it stands short of the
     *  lower part where the kin's own upper part stands (`_settled`): 𡗗's 人 ends above 夊 where 來's
     *  legs reach into it in 麥. Each part's own gap counts, so a part ending lower than its
     *  neighbours is not lowered into the sweep by their median. Its proportions stay within `STRETCH`.
     *  The parts move in place, so a joint or sweep recorded on them follows. */
    settle(upper: any, kinTop: any, lower: any): void;
    /** Horizontally tuck a sweeping foot whose upper stroke leans past `limit` (serif/regular 𬼂):
     *  linearly compresses `[leftInk, topMaxX]` into `[leftInk, limit]` and stretches the bottom
     *  tail `[topMaxX, rightInk]` across `[limit, rightInk]` so straight strokes stay straight and
     *  brush curves keep their form. Returns null when no tuck is needed. */
    tuckSweepUpper(parts: any, low: any, innerLeft: any, limit: any): any;
    /** A described lower-left enclosing part no kin draws (⿱日⿽𬼂丶 round 頁, R+1C14): its upper part in the
     *  column left of the enclosed part's box, its lower part along the foot where the stack sets it,
     *  so the enclosed part stands beside the upper part over the foot: the parts, and the enclosed
     *  part's box cut to the room they leave it. Null for any other outer. */
    describedSweep(op: any, outer: any, box: any, innerBox: any, region: any): {
        parts: any[];
        held: any;
    } | null;
    /** The upper part of an enclosing character written over a lower part (`_upper`), as the first
     *  character holding it on the left draws it, narrow as it stands over a sweep (⻊'s 口), cut along
     *  KanjiVG: `{ part, source }`, or null. */
    upperOf(outer: any): any;
    /** Seat the inner group where the designed character sets its own: ⿺爪口's 口 in 巴's place in
     *  爬, so the inner part keeps clear of the sweep. */
    seatInDesignedFrame(op: any, children: any, groups: any): void;
    /** Whether the face draws `ch` as one turned stroke `turnedSweep` presses round another part. */
    turned(ch: any): boolean;
    /** The designed tail of `node`'s pressed enclosure, or null where the face draws none. */
    tailForm(node: any): {
        contours: any[];
        box: number[];
    } | null;
    /** Preserve the font's designed shape while retaining one adjustable piece per leaf. */
    enclosureParts(node: any, region: any): any;
    /** The leaf boxes of a partitioned designed glyph, in the sketch's own units, so a document view
     *  frames each piece by the box the drawing gives it. */
    leafCutSketch(sequence: any): any;
    /** The designed glyph of a description whose operands interlock, partitioned one piece per leaf;
     *  a face the partition does not name draws the whole glyph, which still reads as the character. */
    leafParts(node: any, region: any): any;
    /** The font's designed glyph of a description written with a variant component, partitioned one
     *  piece per leaf. The export has no cut for it: the operands' strokes overlap, so the parts do
     *  not separate into contours the way a host cut expects. */
    variantParts(node: any, region: any): any;
    /** Place an arbitrary inner operand in the room designed for these native enclosures. */
    yanStackedDays(outer: any, contents: any): "" | boolean | undefined;
    /** Any ⿸ whose contents begin ⿱儿: the native legs join the enclosing bar. */
    legEnclosure(children: any, region: any): any[] | null;
    /**
     * ⿸ whose upper-left operand is a bare stroke no character is described with there (丿, 丶, 丨).
     * Such a stroke's glyph runs across the whole face and encloses nothing, so the layout a real
     * enclosure gets sets it over the cell and its operand wherever the stroke leaves room. Here the
     * stroke goes to the upper left and the operand, drawn smaller, to the lower right.
     * @param {(string | any[])[]} children @param {number[]} region
     */
    strokeEnclosure(children: (string | any[])[], region: number[]): any;
    /**
     * A falling stroke at the upper left, as 久, 夂 and 𫝄 draw it: the face's own such stroke,
     * falling from the top of the cell down the left side of the part at the lower right. Where the
     * part's top edge starts as a bar (ス, 口, 日, a frame) the stroke runs through that corner.
     * @param {string} outer @param {any} glyph The stroke's own glyph.
     * @param {string | any[]} inner @param {number[]} region
     * @param {(room: number[]) => number[]} held
     */
    fallingEnclosure(outer: string, glyph: any, inner: string | any[], region: number[], held: (room: number[]) => number[]): any;
    /** The stroke this face draws by itself in one of the donors, as [donor, piece]: a donor's
     *  stroke that is an outline of its own.
     *  @param {(string | number)[][]} donors Each a character and its stroke's number. */
    strokeOf(donors: (string | number)[][]): (string | number | {
        contours: any[];
        box: number[];
    })[] | null;
    yanEnclosure(children: any, region: any): any[] | null;
    leafOwners(tree: any, cells?: boolean): {
        owners: any;
        split: boolean;
    } | null;
    /** Two reflections restore the subtree, and turns in a row are one turn, before lookup and layout. */
    cancelTransforms(node: any): any;
    /** The same yan enclosure can put its contents inside 厂 before grouping the upper strokes. */
    normalizeYan(node: any): any;
    /** Whole-character lookup for attested overlays; nested editing keeps its leaves. */
    standaloneExpandedOverlay(node: any): any;
    /** Whole-character lookup for attested expanded pyramid-glyphs; nested editing keeps its leaves. */
    standalonePyramid(node: any): string | null;
    /** A complete attested grid uses its designed glyph, including separated previews. */
    standaloneRepeatedGrid(node: any): string | null;
    /** Canonicalize attested grids before lookup; preserve the editor's tree and leaf order. */
    normalizeRepeatedGrids(node: any): any;
    /** The 𭀠/𭀣 family shares one operand identity across layout, hosts and editor previews. */
    normalizeMianTu(node: any): any;
    repeatedGrid(node: any): {
        tree: (string | string[])[];
        order: number[];
    } | null;
    /** These host aliases use their expanded form for glyph lookup and parent layout features. */
    requestedEnclosure(node: any): {
        tree: any[];
        innerIndex: number;
    } | null;
    /** A cover holds the part below it, whatever stands above the cover: ⿱⿱士冖亚 (壸) is laid out as
     *  士 over ⿱冖亚, so the 亚 is drawn inside the 冖's legs as it is under a 冖 alone, rather than
     *  as a band below the whole crown. Leaf order is unchanged. A compound above the cover is a crown
     *  the font closes on it as one (⿴𦥑同 over 冖 in 爂, as 爨 draws it), and where the cover and the
     *  part below it spell a character of their own (⿱冖儿 is 㓁, in 売) the writer named no such
     *  character: these stacks stay as written. The bundled ⿱士冖 crown stands over a part only where
     *  the two make a form of their own (⿱⿱士冖一); elsewhere it would set the part below its legs. */
    coverHolds(node: any): any;
    /** A description the font draws as a variation sequence (`IVD_FORMS`) is that sequence's glyph,
     *  where the export holds it: the dotted ⿻者丶 is 者 U+E0101, laid out among its siblings as the
     *  character it is and weighted like any glyph of the face. A separated drawing keeps the written
     *  leaves, so each part still answers to its own. */
    variationLeaves(node: any): any;
    /** A flat stack or row holding a pair the faces draw as one prepared form takes that pair as one
     *  operand: ⿳八⿻王丷X draws 金 with its roof opened into 八 (the form ⿱八⿻王丷) over X. A
     *  sequence that is itself a form or an encoded character keeps its own drawing. Leaf order is
     *  unchanged, so editable leaf indices still hold. */
    normalizeFormRuns(node: any): any;
    /** Normalize the rendering tree only; the source tree still owns editable leaf indices. */
    normalizeRequestedEnclosures(node: any): any;
    /** Base-normalized surround `[op, outerBase, inner]` when an IVS or compatibility outer is split. */
    baseSurround(node: any): any[] | null;
    /** Layout and first inner leaf for two-part descriptions with a disconnected outer part. */
    splitEnclosure(node: any): {
        tree: any[];
        innerIndex: any;
    } | null;
    /**
     * An enclosure round a character that two parts spell and no character is written round: a whole
     * character leaves no room inside it, so the enclosed part stands between its two parts or beside
     * the one on the open side (⿴排字 as ⿲扌字非, ⿸早一 as ⿱日⿰十一, ⿸𰮤言 as ⿰月⿱龹言). A right half
     * that is a frame holds the part itself (⿸㕧毛 as ⿰口⿸尸毛). Strokes spell a frame (勹 as
     * ㇒𠃌, 厂 as 一丿), which stays whole, as does a character with a part the face cannot draw, and
     * one whose pocket the sequence numbers.
     */
    splitBetween(node: any): {
        tree: any[];
        innerIndex: any;
    } | null;
    /**
     * How often the export cut `key` out of a character as one body, by its own key and by the name
     * of the character that spells it. Cuts on the left or the top are not counted, as `instance`
     * cannot use them, nor is the spelling character's own glyph: that a pair is a character of its
     * own (沐 for 氵木) says nothing about whether a font sets it as one body inside a wider one.
     */
    bodySupport(key: any): any;
    /** A bare bar: one contour, far wider than it is tall. A stack's bar spans the whole character
     *  (the 一 of 寅, the base 一 of 𡩬), so it belongs to no narrower body inside it. */
    isBar(node: any): boolean;
    /**
     * A flat stack holding a run the export cuts as one body (亠厶 of ⿳亠厶十, the 𠫓 of 充 and 育),
     * regrouped so that run is one operand. The run then shares the stack as one body and divides its
     * own row, instead of each of the three operands taking a third of the stack and the body's two
     * halves standing as far apart as the operand beside them. Answers the rewritten node, or null
     * where no run is more of a body than the whole stack.
     */
    groupedStack(node: any): any[] | null;
    /** Rendering rewrites for split enclosures and compound corners (原 in 愿). */
    respelled(node: any): any;
    /** Whether `node` is a row (⿰ or ⿲) writing an enclosing description. Such a row keeps the row's
     *  layout: the enclosure takes its share of the cell and frames what it holds there, and the
     *  other operand keeps its own column. A host's piece is a whole row in the donor's proportions,
     *  which give the enclosure the donor's frame and the partner the donor's column. */
    rowHoldsEnclosure(node: any): boolean;
    /** Whether a host cut would replace a row that writes an enclosing description, or the enclosing
     *  description written in that row. */
    keepsRowLayout(op: any, node: any): boolean;
    /** ⿲亻丨X, the row `⿸攸X` opens into: 亻 and its short 丨 are cut together from one character
     *  that writes them so (攸, 修, 條, 倏 …) and keep that character's spacing; X takes the room the
     *  host's own right column fills. Cut one by one, 丨 came from any middle column and was stretched
     *  to the full height and width of its cell. Null without such a host. */
    personBarRow(node: any, region: any): any[] | null;
    /** A row writing an enclosing description laid out where a donor drew the same row: the donor's
     *  row frame gives the row's width, its cuts give each operand's share, and each operand is drawn
     *  from its own description. The rows the learned boxes would draw for such a description are the
     *  export's defaults (it has no glyph shape to read), which give the enclosure more of the cell
     *  than the font gives it beside its partner. Falls back when no one donor holds every operand. */
    enclosureRow(op: any, children: any, region: any): any;
    /** Differentiated 羽 (冫) / Kangxi 羽 (ノノ) host cut across all six faces and all positions.
     *  Returns `{ cut }` to short-circuit `host()` (where `cut` may be `null` to fall back to standalone),
     *  or `null` to let ordinary `host()` ranking run. */
    yuHostCut(op: any, index: any, node: any, siblings: any, box: any, isPlaced: any): {
        cut: any;
    } | null;
    /** Whether a cut keeps only a scrap of `node`: fewer outlines than the face's own glyph of it, and
     *  under `FRAGMENT` of their points. FangSong's 錢 joins its two 戈, and the cut of one is its dot.
     *  @param {any} node @param {{contours:{light:ArrayLike<number>}[]}} piece */
    fragment(node: any, piece: {
        contours: {
            light: ArrayLike<number>;
        }[];
    }): boolean;
    /** The drawn part closest to what `node` needs at `index` of `op` inside `box`, as [record, piece]. */
    host(op: any, index: any, node: any, siblings: any, box: any, isPlaced?: boolean): any;
    /** A described character that holds 天, drawn from its own two parts where it has them, with the first
     *  stroke of 天 the length its spelling asks for. */
    tianCharacter(op: any, children: any, region: any, atRoot: any): {
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
    }[] | null;
    /** The two parts of one of the face's own glyphs the export records no cuts of, where 天 is one contour
     *  standing about where the layout puts it. */
    tianApart(glyph: any, op: any, children: any): {
        contours: any[];
        box: number[];
    }[] | null;
    /** Whether the frame of a ⿺ leaves its part much more room in the font's characters (是 in 匙, 走 in 超)
     *  than in its own glyph. 辶 and 廴 are drawn open and leave as much in both. */
    opensInCuts(op: any, [frame, inner]: [any, any]): boolean;
    /** The shares of its frame 天 takes inside 門, 门 or 鬥, measured on the face's own characters. 鬥
     *  has few of them and is seated as 門; the Regular face draws none with 门 and follows Fangsong. */
    gateSeat(op: any, [frame, inner]: [any, any]): any;
    /** The face's 天 whose last stroke is a dot, with the first stroke `text` asks for: from a character
     *  that sets it under a frame, or else 迗's. `{ char, piece }`, or null. */
    yieldingTian(text: any): {
        char: any;
        piece: any;
    } | null;
    /** 天 inside 門, 门 or 鬥, seated as the face seats its own flat-topped parts there, in the form whose last
     *  stroke yields to the hook where the face has one. A top that meets the frame's bars is lowered and a
     *  foot that meets its hook raised. */
    tianInGate(children: any, outer: any, box: any, region: any): any[] | null;
    /** Weights are settled after the seats: 天 that has grown onto its 門 gives up height, then weight. */
    clearGate(parts: any): void;
    /** A designed form from a character's glyph, for a component whose host cuts the export lacks: the
     *  outlines listed, or all that stays when the named part is taken out. */
    designedCut(node: any, cutsByPart?: {
        氵: (string | {
            '500f4b5545915759a7c2ee1fb7ac57de5a7a27df76c921e72ad4faa87e6d4670': number[];
        })[];
        䒑: (string | {
            '944784fcc3c2f59cbd51c006369b17afc69a488c0d17071f0d61d9afbecae8dc': number[];
        })[];
        𦉪: (string | {
            '7b1f46cb5acd8f84cc63e192b10864b960b0904d7f2dcd6ddde8d0ee17fc35ce': number[];
        })[];
        臱: (string | {
            b51c27e52cb5f1ddf5f8c54b4e8a7eb427ab7dc048eae32f0f701f94aad6c642: {
                without: string;
            };
        })[];
    }): any;
    /** Whether the export carries the left column's 身, cut from 射, 躬 or 躭. */
    hasLeftBody(node: any, place?: string): boolean;
    ranked(op: any, index: any, node: any, siblings: any, box: any, isPlaced?: boolean): any;
    /** Whether the face's own glyph of `ch` is strokes that all run along the axis its place shares
     *  (level strokes in a row, upright ones in a stack), each no thicker than `ACROSS_THICK` of its
     *  length. */
    strokesAlong(ch: any, axis: any): any;
    /** Cuts that lost a stroke of their operand or took one of their neighbour's are left out
     *  (`Composer._strokes_kept`): a cut stays when it holds the strokes of the operand's own glyph, or
     *  those of enough other hosts' cuts of it ranked beside it (`TYPICAL_SHARE` of them, at least
     *  `TYPICAL_AGREE`), so that a positional form most hosts share stands. A cut with neither
     *  reference stays. The export draws its fellows from the whole index; a drawing takes the cuts it
     *  ranks, whose records it loads anyway. */
    strokesKept(ranked: any, written: any, place: any): any;
    /** Truncated native cuts (missing strokes vs standalone without peer consensus) and fallback
     *  cuts missing structure or carrying a detached bar the native cuts lack are left out (`_native_shapes`). */
    nativeShapes(ranked: any, written?: null, place?: null): any;
    /** Encoded character whose learned layout profile and shape features match a designed operand. */
    shapeProxy(child: any): any;
    /** Bottom-up shape record `{ o, f }` for an unseen compound operand whose export record lacks `f`. */
    subtreeRecord(child: any, baseRec: any): any;
    /**
     * A component's record with its usual box in `place`. An export can hold the cuts of a component in a
     * place without the mean of their boxes (Pen's 𡗗 is cut from 奉, 奏 and 秦 and has no usual box as a
     * top), and the layout then reads the default box of the place, which is no taller than a roof. The
     * mean, spread and count of the cuts' own boxes stand in.
     * @param {string} key @param {string} place @param {any} record @returns {any}
     */
    withUsual(key: string, place: string, record: any): any;
    /** The whole-character hosts of `key` in `place` the drawing may cut from; a nested host's box and foot
     *  belong to its own parent, and another place's cut is not measured in this place.
     *  @param {string} key @param {string} place */
    cutHosts(key: string, place: string): any[];
    /** Geometric ink-share fallback boxes along `axis` in `this.face` for uncertainty blending. */
    inkShareBoxes(axis: any, children: any): any[][];
    /** The unified ideograph a CJK stroke is laid out as in `place` where the layout has no usual box
     *  for the stroke itself (㇐ as 一), or null. */
    strokeProxy(child: any, place: any): string | null;
    /** The character a form is laid out as in `place` where the layout has no usual box for the form
     *  itself (`LAYOUT_ALIASES`: 𤣩 below as 王), or null. */
    layoutAlias(child: any, place: any): any;
    /** The operand whose record the learned layout reads for `child` at `i` under `op`. */
    layoutKey(op: any, i: any, child: any): any;
    /** Whether the learned layout has a usual box for `child` at `i` under `op`; without one its box is a guess. */
    laidOut(op: any, i: any, child: any): boolean;
    /** Both operands' boxes in the em, as the learned layout sets them. A construct that is drawn has
     *  no character of its own, and is read as the character it is a shape of (`like`). */
    predict(op: any, children: any): number[][];
    /**
     * The description of a character the font draws as a rectangular grid of parts: a stack of rows,
     * each a row of the same length, as 㸚 is ⿱⿰㐅㐅⿰㐅乂. A designer may draw one row of such a grid
     * smaller than another, and inside a frame that reads as two rows out of balance; drawing the
     * description gives every row its own cell.
     * @param {any} node @returns {any[] | null}
     */
    gridTree(node: any): any[] | null;
    /**
     * A frame the font draws as a left half and a right half cut down the middle: each half takes a
     * side of the cell and the enclosed part takes the space between them.
     * @param {any} glyph @param {string} char @param {number[]} region @returns {any[] | null}
     */
    frameHalves(glyph: any, char: string, region: number[]): any[] | null;
    /** The outline `frameHalves` splits: a declared open-bottom form (such as non-Noto 𦥑) when
     *  available, otherwise an open-bottom 𦥑 lifted from native 興/輿/舉/譽 (so 輿/舆/舉 share
     *  興's open-bottom outer form instead of standalone 𦥑's closed mortar bottom), else own glyph. */
    splitFrameGlyph(char: any): any;
    /** A frame drawn as two halves with its inner part between them (𦥑 in ⿴𦥑囟 reads as ⿲), or
     *  null for any other enclosure. */
    splitFrame(op: any, children: any, region: any): any[] | null;
    /** Whether `op` over `children` is a frame `splitFrame` draws as two halves. */
    splitsFrame(op: any, children: any): boolean;
    /** The boxes the learned layout gives a node's operands (`_learned_boxes`), carried into `region`
     *  when nested; null when one has no extent. */
    learnedBoxes(op: any, children: any, region: any): number[][] | null;
    /** `crown` is what stands above a cover that holds the part below it (`coverHolds`): the part's
     *  donors are weighed against the crown and cover together, as the part stood when written. */
    learned(op: any, children: any, region: any, ownParts?: boolean, crown?: undefined, contact?: null): any;
    /** Re-pair a ⿰ node's top-ranked donors when independent selection creates a facing-edge
     *  pinch or an excessively wide seam (`_pair_horizontal_donors`). */
    pairHorizontalDonors(children: any, boxes: any, groups: any, region: any): void;
    /** The bases an operand stands for when it is a positional form the learned layout has hardly
     *  seen in its place (木 for 朩 below or enclosing ⿺), in the table's order; none for any other
     *  operand (`_form_bases`). A form the layout has seen written there (訁 on the left) is laid out
     *  by it, and a compatibility ideograph (U+FA5D 艹) is the unified character it equals. */
    formBases(op: any, index: any, child: any): any;
    /** The character a compound written with a rare positional form stands for in the learned
     *  layout (朩 for ⿺朩丶 so outer rows keep 朩's bar clearance, 棊 for ⿱其朩), or null
     *  (`_form_proxy`). */
    formProxy(child: any): any;
    /** 木 or 朩 at the foot of a stack, whose bar runs into or against the legs of the part above it (其,
     *  共), narrowed about its centre until it stands clear of them: as it was cut, or in the face's own
     *  glyph where that cut is too flat. Left as laid out where neither does, and where it meets no legs
     *  (`_clear_of_legs`). */
    clearOfLegs(op: any, children: any, groups: any): void;
    /** `form`, or the face's own glyph of `child` where a cut from under a wide part is too flat for the room
     *  between two legs, with the box of `base` narrowed until it stands clear of `above` (`_stood_clear`). */
    stoodClear(form: any, source: any, child: any, base: any, above: any): {
        part: any;
        target: any;
    } | null;
    /** A row or ⿺ enclosure with one operand written in a positional form the learned layout has
     *  hardly seen there (朩, 木 written below or in ⿺朩丶) laid out as the character that writes the
     *  base form instead (棊 for ⿱其朩, 朮/术 for ⿺朩丶, `_form_sibling`): its other operands as its
     *  designer drew and placed them, the form in the box of the base it stands for. */
    formSibling(op: any, children: any, region: any, atRoot: any): any;
    /** A whole character's operands each taken unscaled from where a designer put them (`_transplant`). */
    transplant(op: any, children: any): any;
    /** The box a short two-part stack takes at the top of a tall column (`SHORT_STACK_PART`,
     *  `SHORT_STACK`), leaving the rest of the column empty; null for a stack that fills its column.
     *  The stack is drawn in the top `SHORT_STACK` of the column, where the layout gives its parts
     *  room, rather than stretched down the whole column. */
    shortStackBox(node: any, box: any): any[] | null;
    /** The lower part of a short stack (`shortStackBox`) drawn `SHORT_STACK_GAP` of the column's
     *  height under the upper one. The layout spaces the two over a full column, so the gap has to
     *  close with them at the top, and the stack's own pair opens to the gap 徵 sets. */
    closeShortStack(parts: any, column: any): void;
    /** 戊 as it stands round another part, and the room it leaves that part; null where the face's
     *  donor is not to be used. A dense part gets a wider opening. `stretch` is the most the frame
     *  may change its proportions. @param {any} node @param {number[]} region */
    halberdFrame(node: any, region: number[], stretch?: any): {
        frame: {
            part: any;
            source: any;
            target: any;
            weight: number[];
            native: any;
            origin: any;
        };
        room: number[];
        tall: any;
    } | null;
    /** The cut of a lone part as characters draw it at the right of a row (吴 in 娱), narrower and
     *  taller than its glyph, where the glyph is too flat for the seat; null where there is none.
     *  @param {any} node @param {number[]} seat */
    tallCut(node: any, seat: number[]): any;
    /** The part 戊 holds, moved clear of its strokes. A lone part whose feet meet them is drawn narrower
     *  where it stands taller for it. @param {{ frame: any, room: number[] }} halberd @param {any} node
     *  @param {any[]} inner @param {number[]} region */
    fitHalberd({ frame, room }: {
        frame: any;
        room: number[];
    }, node: any, inner: any[], region: number[]): void;
    /** The enclosing operand as `shares` draws it over `region`: its designed form where it has one,
     *  its own drawing otherwise. */
    enclosing(op: any, children: any, region: any): any;
    /** The 円 a part of this face stands on: the foot of its 靑 where that is one, or its own glyph. */
    yenForFeet(): any;
    /** Wherever `tree` stands a part on 円 and the glyph or the cut drawing it stands on 月 instead
     *  (箐 and 精 in several faces), its foot becomes 円, so that every face draws what is written. */
    standOnYen(tree: any, parts: any): void;
    /** What a lid under 冂 or 𰀃 draws (`jiongLid`), where this face has every part of it. */
    drawnLid(node: any): any;
    /** A lid under 冂 or 𰀃, or a stack on 円 or ⿵冂亠, drawn as `drawNode` draws it in one piece but with
     *  every written operand apart. Null where the drawing cannot be divided among them. */
    yenLeafParts(node: any, region: any, atRoot: any): any;
    /** The operands above the foot of `stack`, apart: the strokes of the whole drawing where they can be
     *  told from one another, else each as it is drawn alone, together filling the same box. */
    yenAbove(twin: any, stack: any, region: any, atRoot: any): any;
    /** Whether every part a lid under 冂 or a stack on one is drawn from may be used. */
    yenAllowed(): boolean;
    /** ⿵冂亠, or a stack on it, as its twin on 円 is drawn whole (⿱艹⿱龶⿵冂亠 beside 菁): the parts
     *  above the foot, the box the foot fills, how high in it the bar stands, and the 円 itself. Null
     *  where the lowest part neither is a 円 nor stands on one. */
    yenStack(twin: any, region: any, atRoot: any): {
        parts: any;
        before: any;
        after: any;
        top: any;
        box: any[];
        bar: number | null;
        yen: any;
    } | null;
    /** The 円 of `stack` as 冂, with its legs and roof as thick, round the operands of a dotted foot. */
    dottedFoot(foot: any, { box, bar, yen }: {
        bar: any;
        box: any;
        yen: any;
    }): any;
    /** ⿵冂亠 as large as 円, and a stack on it with the strokes and the proportions of its twin. */
    yenFootParts(node: any, region: any, atRoot: any): any;
    /** Simple top frames keep the incoming in their opening, including a bar's full width.
     *  丹 holds it below its crossing bar; the empty corner beside its upper dot is not a seat.
     *  `barAt` is how high in 冂 a bar under a dot stands, where a glyph tells it. */
    topFrameInner(op: any, children: any, outer: any, region: any, barAt?: null): any;
    /** Rearrange the interior without changing the established visible size at the same em. */
    preserveEnclosureInk(tree: any, rendered: any, parts: any, cellRegion?: null): void;
    /** A glyph round the lower left of another part, pressed left and its foot drawn out under that
     *  part from the box the layout gives it: the swept pieces and that box mapped into `region`.
     *  Null where `outer` is no single glyph, the layout places nothing, or the glyph has no foot to
     *  sweep. */
    sweptUnder(children: any, outer: any, region: any): any;
    /** Round the lower left where `outer` leaves the part no room: 是 cut from the foot of a stack (翨), drawn
     *  in two halves, or in one outline that no sweep parts. Its own glyph swept, else the 是 of a character
     *  that draws it round a part (匙), with the box the layout gives that part.
     *  @param {any[]} children @param {any[]} outer @param {number[]} region */
    framedFoot(children: any[], outer: any[], region: number[]): any;
    /** The box the layout gives the part a lower-left surround holds, in `region`; null where it places nothing.
     *  @param {any[]} children @param {number[]} region */
    heldBox(children: any[], region: number[]): any[] | null;
    /** `sweptUnder` for an outer part that is one glyph. */
    sweptGlyph(children: any, outer: any, region: any): {
        swept: any[];
        held: any[];
    } | null;
    /** A part under the raised inside of a frame that its own strokes fill (⿵両林): the frame with
     *  that inside flattened under its bar, and the part in the room below. */
    filledFrame(children: any, region: any): any[] | null;
    /** Operands sharing the region along an aligned operator by `SHARES`; an enclosed one in the room its
     *  enclosing part leaves. */
    shares(op: any, children: any, region: any, atRoot?: boolean, crown?: undefined, contact?: null): any;
    /** Collect GA-annotated subnodes and their approximate regions inside a native glyph box. */
    collectGANodes(node: any, box: any, out?: any[]): any[];
    /** Whether a native glyph already satisfies all GA-IDS enclosure contact constraints in `node`. */
    nativeSatisfiesGA(glyph: any, node: any): boolean;
    detachSansGu(inner: any, drop: any): boolean;
    /** Adjust only the separable inner contours of a native glyph to satisfy GA-IDS enclosure contact
     *  constraints, keeping the outer frame and surrounding components (e.g. 亠 + 丷 + 冂 of 啇)
     *  bit-for-bit identical to the bare glyph. A single narrow stem may share the ceiling outline. */
    adjustNativeGA(glyph: any, node: any): {
        contours: any[];
        box: number[];
    } | null;
    barGaps(c: any, stem: any): Generator<number[], void, unknown>;
    contourArc(c: any, start: any, end: any): any;
    stemBody(c: any, stem: any): any;
    strokeEntry(shu: any, body: any, top: any, aspect: any): any[] | null;
    replaceStemTop(contours: any, indices: any, top: any, stem: any, attach: any, aspect?: number): boolean;
    /** Apply GA-IDS [@…] contact geometry to placed operand groups (`groups = [outer, inner]` or `[a, b]`). */
    applyContact(op: any, groups: any, frameOf: any, contact: any): void;
    /** `child` drawn into `box` as one of the aligned operands of a row; in a narrow row
     *  (`narrowRow`) it fills its cell (`fillCell`). */
    row(child: any, box: any, narrow: any, sideBySide: any, pair?: boolean): any;
    /** Whether the cells of the aligned operands `children` are as narrow as a row of three's: three
     *  operands, or a pair written as an operand of a row along its own axis (the four columns of
     *  ⿰⿰週末⿰農場). A pair in a stack beside a row, or in the room of an enclosure, is neither. */
    narrowRow(children: any): boolean;
    /** A compound row of bare strokes uses the face allocation. Feeding its own rendered shape
     *  back into a learned whole-character layout would change the outer extent when a stroke joins. */
    compoundStrokeRow(op: any, children: any): any;
    /** A bottom turn facing an upright stroke ends at that stroke's ink, measured at the foot.
     *  Only the horizontal reach changes; the vertical start and the pair's outer edges stay put. */
    joinCornerStrokes(children: any, groups: any, region: any): boolean;
    /** What `node` drew for `child` in a narrow row's cell, filling the cell: a whole glyph may
     *  change its proportions up to `ROW_STRETCH`. A character is drawn from its description where
     *  the cell would squeeze its glyph; in a pair beside another part, when those parts cover under
     *  `CELL_FILLED` of the cell (辶 under 周 in a quarter column, 曲 and 辰 apart in theirs), the glyph
     *  fills it after all, so one column of the row is not smaller than the next. */
    fillCell(child: any, group: any, box: any, pair?: boolean, sideBySide?: boolean): any;
    /** A whole glyph a stack's middle band cannot compress: bars and covers (一, 冖, 丷) lie flat
     *  enough to be one, a full character such as 六 or 水 does not. */
    middleWhole(child: any): boolean;
    /** @param {string} op @param {any} outer */
    enclosedRoomShare(op: string, outer: any): any;
    /** `box` brought inside the room the characters written `op` round `outer` give what they enclose,
     *  under an enclosing part cut from a host (`_enclosed_room`); null where the export gives that
     *  part no room or the part is drawn another way. */
    keptRoom(op: any, outer: any, drawn: any, box: any): number[] | null;
    /** Let a narrow descending bottom stem (such as 十 in 率/畢/奉/卓/軍) under a ⿺ sweep descend
     *  to normal stem clearance above the sweep directly beneath it, leaving wide-bottom parts high. */
    descendEnclosureStem(outer: any, inner: any, region: any, stem: any): void;
    /** When a compound with leaves from a sibling variant group (巳/己/已/㔾 or 夂/夊/攵/文/攴) has
     *  no glyph of its own, borrow the native frame and unchanged pieces of a sibling character that
     *  differs only in those leaves, placing each changed leaf into its sibling's exact slot box. */
    siSibling(node: any, region: any): any[] | null;
    /** @param {string} op @param {number} slotI @param {string} want @param {any[]} siblings @param {number[]} target
     *  @param {any} [before] the part already placed to the left */
    placeSiblingLeaf(op: string, slotI: number, want: string, siblings: any[], target: number[], before?: any): {
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
    } | null;
    /** The first of `trees` the export's sibling table cuts: its character, frame, pieces and the
     *  pieces inside each operand. False when it cuts none, null where the host lists answer
     *  instead (an export without the table, a cut it could not index), undefined while a file it needs loads.
     *  @param {any[]} trees */
    siblingCut(...trees: any[]): false | {
        char: any;
        frame: any;
        pieces: any[];
        inner: {
            [k: string]: any[];
        };
    } | null | undefined;
    /** @param {any} node @param {number[]} region @param {{ path: number[], leaf: string }[]} sites @param {readonly string[]} group */
    siblingForGroup(node: any, region: number[], sites: {
        path: number[];
        leaf: string;
    }[], group: readonly string[]): any[] | null;
    /** A sequence drawn whole somewhere in the font, in any place but the left or the top (`_instance`). */
    instance(node: any, region: any): {
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
    } | null;
    /** Overlays the export holds both pieces of, sharing an operand of comparable ink. */
    overlayTeachers(children: any): {
        ch: any;
        pieces: any[];
        written: any[];
        frame: any;
    }[];
    /** An overlay drawn whole in another character, where KanjiVG groups exactly its components and
     *  draws its two operands across each other (`kanjivg_cuts.groups_like`): the top of 脊 in 鶺 for
     *  ⿻人⿰二二, 束 in 整 for ⿻木口. The export lists such groups under `OVERLAY_GROUPS` by their
     *  components, sorted and joined, with each component's box as KanjiVG draws it (`gb`); a group
     *  whose operands do not cross is a stack or a row of them (呆 for ⿻木口) and is passed over. The
     *  one needing the least stretch is taken, if within `STRETCH`. Null where the export lists none.
     *  @param {(string | any[])[]} children @param {number[]} region */
    overlayGroup(children: (string | any[])[], region: number[]): {
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
    } | null;
    /** A row flanks the upright of 土 or 士 above its crossbar, as in 坐. */
    earthRow(row: any, base: any): any;
    /** Horizontal bar bands and upper stem edges of a 土/士 outline from its rasterized ink. */
    earthBands(part: any, size?: number, master?: string): {
        box: any;
        botBar: number[];
        midBar: number[];
        stemX: any[];
        crossNorm: number;
    } | null;
    /** Lower the middle crossbar of standalone 土 or 士 to 坐's level while keeping both bars' native thickness. */
    lowerEarthBar(part: any, targetNorm: any): any;
    /** Designer-drawn low-crossbar 土 and flanking room proportions measured directly from native 坐. */
    earthReference(): {
        tuPart: {
            contours: any[];
            box: number[];
        };
        crossNorm: number;
        leftNorm: number[];
        rightNorm: number[];
    } | null;
    earthRooms(base: any, region: any): {
        frame: {
            part: any;
            source: any;
            target: any;
            weight: number[];
            native: any;
            origin: any;
        };
        rooms: (any[] | null)[];
    } | null;
    /** Flanking paired dots for 丷 over 土/士, cut from native 半/米/丷 with aspect preserved. */
    earthDots(rooms: any, frame: any): {
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
    }[] | null;
    earthCorners(children: any, region: any): any[] | null;
    /** The repetition mark in 日本的汉字 (2019), p. 95, has two turns offset vertically
     *  by three tenths of the total ink height. Their opposed diagonals cross once. */
    doubleTurnParts(node: any, region: any): any;
    /** Normalized horizontal center of 乚's vertical stem inside its own bounding box. */
    yinStemShare(part: any, size?: number): number;
    /** Whether the face holds the own glyph of every character in `node`.
     *  @param {any} node @returns {boolean} */
    hasGlyphs(node: any): boolean;
    /** Whether `node` is 乚 through such a body, in either order. */
    isYinPierced(node: any): any;
    /** Whether `body` is a component, frame, or vertical stack pierced down the center by 乚. */
    isYinPierceBody(body: any): any;
    /** Whether `box` sits at the top of the middle column of 彳 and 攵 being drawn. */
    atHuiTop(box: any): boolean;
    /** Whether `box` sits at the bottom of a left-facing column (⿰ or ⿲ first operand). */
    atLeftColumnFoot(box: any): boolean;
    /** 山 placed in `box` from the first of `HUI_KIN` whose glyph draws its 凵 as one outline in the
     *  top of its middle column, kept to its own proportions and at most its own size, or null. */
    kindredShan(box: any): {
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
    } | null;
    /**
     * Draw ⿲彳⿱山糸攵 (and ⿰彳⿰⿱山糸攵) from native 徽's own 彳, 山, 糸 and 攵, leaving out its 一.
     * Both side columns stay exactly where 徽 has them; 山 and 糸 grow into the bar's room until they meet.
     * Another left part (女 in 𪦩) is drawn as it is elsewhere into the room of 徽's 彳, and another
     * right part (力 in ⿲彳⿱山糸力) into the room of its 攵.
     */
    huiFrame(node: any, region: any): any[] | null;
    /** `side` in the room of 徽's 彳, ending at `right`: cut from a character that draws it on the
     *  left, else as it is drawn alone. */
    huiSidePart(side: any, room: any, right?: any): any;
    /** Draw ⿴行个 and ⿲彳个亍 using 銜's 彳/亍 frame tightened for sparse 个, centering both
     *  the wide roof (~42% width) and 丨 stem on the visual midpoint between 彳 and 亍's uprights
     *  with a tight ~0.65-stem-width roof-to-stem gap (#616). */
    xingGe(node: any, region: any): any;
    /** Target boxes for 丄 piercing 𬺣 (⿱口一) so the lower half forms 土 (口 + upper bar from 𬺣
     *  pierced by 丄's full-height vertical stem and wider bottom bar, as in zi.tools ⿱艹⿻丄𬺣). */
    shangPierceBoxes(children: any, region: any): any[][] | null;
    /** Draws ⿻丄𬺣 (and symmetric ⿻𬺣丄 / ⿻丄⿱口一) with 丄 piercing from top to bottom to form 土. */
    shangPierce(children: any, region: any): any;
    /** Target boxes for ⿵冂⿱丄X (such as ⿵冂⿱丄乂) where 丄's vertical stem penetrates
     *  upward through 冂's top horizontal bar while 丄's crossbar and X sit inside 冂's cavity. */
    shangJiongPenetrateBoxes(children: any, region: any): any[][] | null;
    /** Draws ⿵冂⿱丄X (such as ⿵冂⿱丄乂) with 冂 in the lower 85% of `region`, 丄 penetrating
     *  upward through 冂's top bar into the top of `region`, and X seated in 冂's lower cavity. */
    shangJiongPenetrate(children: any, region: any): any;
    /** Target boxes for 久 piercing through the top bar of 冂 (⿻久冂 / ⿻冂久, the 肉 variant 𮌇):
     *  冂 sits in the lower 87% of the region while 久 spans from the top of the region into 冂's
     *  interior cavity so its first 撇 pierces above 冂's top bar and its ㇇/乀 stay inside 冂. */
    jiuJiongPierceBoxes(children: any, region: any): any[][] | null;
    /** Draws ⿻久冂 (and symmetric ⿻冂久) with 久 seated inside 冂's measured cavity and its first
     *  撇 piercing upward through 冂's top horizontal bar. */
    jiuJiongPierce(children: any, region: any): any;
    /** Target boxes for 乚 piercing vertically through the center of a body (⿻乚口, ⿻口乚,
     *  ⿻日乚, ⿻臼乚, ⿻吕乚, ⿻乚昌, ⿻二乚, ⿻木乚, etc.), shared by `overlay` and `sketch`. */
    yinPierceBoxes(children: any, region: any): any[][] | null;
    /** Placed parts drawn on a `size` by `size` grid over `span`, its top row first.
     *  @param {any[]} parts @param {number[]} span @param {number} [size] */
    inkGrid(parts: any[], span: number[], size?: number): Uint8Array<ArrayBuffer> | null;
    /** Columns of placed parts as shares of their ink height, over `size` columns of `span`.
     *  @param {any[]} parts @param {number[]} span @param {number} [size] */
    inkColumns(parts: any[], span: number[], size?: number, grid?: Uint8Array<ArrayBuffer> | null): number[] | null;
    /** The vertical line 乚 follows through a drawn body: the body's own stem where strokes cross it
     *  (木), or the gap between two stems (北, 日), whichever lies nearest the middle of its ink. A
     *  stem with ink on one side only (the 匕 of 比) would vanish under 乚, so it is followed only
     *  where there is no gap. `gap` is the clear width at that line, null on a stem. With `tight`,
     *  for a body whose gap has no room for 乚, any stem or the middle between two will do.
     *  @param {any[]} parts @param {number[]} span @param {boolean} [tight] @returns {{ at: number, gap: number | null } | null} */
    yinAxis(parts: any[], span: number[], tight?: boolean): {
        at: number;
        gap: number | null;
    } | null;
    /** Where the foot of 乚 runs level between its stem and its hook, as shares of its width.
     *  @param {any} hook @returns {number[] | null} */
    levelFoot(hook: any): number[] | null;
    /** 乚 placed wider than it is tall for its design, with the added width all in its level foot, so
     *  its stem and hook keep the thickness they have at its height. @param {any} hook */
    widenFoot(hook: any): any;
    /** A body drawn in two halves beside the line at `axis`, set apart until `need` is clear between
     *  them over the width the body already has, with the middle of that gap. Null where there is room
     *  already, the body is too narrow or a contour runs across the line.
     *  @param {any} body @param {number} axis @param {number} gap @param {number} need
     *  @returns {{ body: any, at: number } | null} */
    openAt(body: any, axis: number, gap: number, need: number): {
        body: any;
        at: number;
    } | null;
    /** 乚 piercing vertically through the center of a body. */
    yinPierce(children: any, region: any): any;
    /** 黽-frame layout for ⿷⿹(⿻乚口 / ⿻口乚)<left><right> (e.g. ⿷⿹⿻乚口&X-00070;𫜹):
     *  口 spans the top, 乚 bisects it from its top bar down to the bottom hook, and <left> and
     *  <right> meet the stem from either side below, in the proportions of the faces' own 黽. */
    minFrameBoxes(node: any, region: any): any[][] | null;
    /** Draws a 黽-frame ⿷⿹(⿻乚口 / ⿻口乚)<left><right> as four operands under a full-width top 口. */
    minFrame(node: any, region: any): any[] | null;
    /** Shared host carrying both 亻 (L) and a short vertically-inset 丨 (C) in a ⿲亻丨X character
     *  (攸, 修, 倏, 條, 絛, 脩, …), chosen to match the right operand's ink density. */
    renGunHost(right: any): {
        r0: any;
        r1: any;
        cut0: {
            box: any;
            count: any;
        };
        cut1: {
            box: any;
            count: any;
        };
        fr: any;
        native: boolean;
        exact: boolean;
        score: number;
    } | null;
    /** Layout boxes for ⿲亻丨X: 亻 on the left, a short vertically-inset 丨 tucked beside 亻's stem
     *  (as in 攸, 修, 條, 倏), and X fitted into the remaining right side of `region`. */
    renGunBoxes(node: any, region: any): {
        host: {
            r0: any;
            r1: any;
            cut0: {
                box: any;
                count: any;
            };
            cut1: {
                box: any;
                count: any;
            };
            fr: any;
            native: boolean;
            exact: boolean;
            score: number;
        };
        native: any;
        boxes: any[][];
    } | {
        native?: undefined;
        host: {
            r0: any;
            r1: any;
            cut0: {
                box: any;
                count: any;
            };
            cut1: {
                box: any;
                count: any;
            };
            fr: any;
            native: boolean;
            exact: boolean;
            score: number;
        };
        boxes: any[][];
    } | {
        native?: undefined;
        host: null;
        boxes: any[];
    } | null;
    /** A mouth keeps its counter proportions; other glyphs allow the usual component stretch. */
    renGunRightBox(right: any, box: any): any;
    /** Draws ⿲亻丨X using a shared 攸/修-family host for 亻 and short inset 丨 so 丨 is never
     *  stretched into a full-height pillar and X keeps its right-side proportion. */
    renGunTriple(node: any, region: any): any;
    /** What ㇯ leaves of a character, cut from its own glyph, and the box of what went; null where it is drawn another way. */
    remnant(node: any): {
        base: string;
        box: any;
        part: any;
        gone: number[];
        leafSpan: any;
    } | null;
    /** What is left of two characters, drawn across each other, where one has lost a component: it keeps the place it
     *  has in its own character, and the other stands in the gap, as the foot of 丈 does where 东 had its 小. One that
     *  has lost a bar is set with the place of it on the bar that crosses the gap. Null where neither lost as much. */
    remnants(children: any, region: any): {
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
        leafSpan: any;
    }[] | null;
    remnantPair(children: any, region: any): {
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
        leafSpan: any;
    }[] | null;
    /** Operands drawn across each other (⿻): whole from a character that draws them so
     *  (`overlayGroup`), else where characters overlaying like operands put them. */
    overlay(children: any, region: any, note?: string): any;
    /** Native X-00103 ({104} / U+ECF9 = ⿰夕⿺乀𰀪) for faces whose export lacks it: combines
     *  the face's own top-left arch-postured 夕 cut from 桀 (exact half-width scale and stroke
     *  weight) with the right half (⿺乀𰀪) cut from 癸, preserving native brushwork, calligraphic
     *  slant, and natural 癶 proportions. */
    x00103Parts(region: any, atRoot?: boolean): {
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
    }[] | null;
    /** One frame of a barred row drawn to fill `box`. A face with no ⺆ draws 冂 for it, and one with
     *  no 𦉫 sets two stems (丨) in 冂. Null where the glyphs are excluded or missing. */
    barredFrame(ch: any, box: any): any;
    /** `frame` with the hook of its right leg drawn in to stop short of the stem beside it, as in 冊. */
    clearHook(frame: any, stem: any): any;
    /** How wide the face draws the uprights (`axis` 0) or the bars (1) of the glyph of `ch`. */
    strokeWidth(ch: any, axis: any): any;
    /** The height at which a stem at `x` hangs from the top bar of `frame`: inside the bar, whose top a brush
     *  draws rising to the right. */
    hangFrom(frame: any): (x: any) => number;
    /** `box` from the outer edge of one leg of `frame` to that of the other. */
    between(frame: any, box: any): any;
    /** Upright stems (丨) at `shares` of the width of `box`, from `foot` up to `top` (or `top(x)`), as heavy as the stems
     *  of the face's own 冊 at `press` of its width. Null where 丨 is excluded or missing. */
    innerStems(shares: any, box: any, foot: any, top: any, press: any): any;
    /** 𮕜 (⿱丆皿) shares the short falling stroke of 血. Seat 一 on its tip before
     *  the stack under 宀 is spaced, so the cover cannot open either joint. */
    barredBlood(region: any): {
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
    } | {
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
        rccGroup: {
            key: string;
        };
        rccLeaf: number;
        rccLeafCount: number;
        leafParts: (final: any) => (string | {
            contours: any[];
            box: number[];
        })[][];
    } | null;
    /** Whether a falling stroke over `child` is the short tick of 舟 and 鬼.
     *  @param {any} child @returns {boolean} */
    takesTick(child: any): boolean;
    /** A falling stroke over a frame drawn as the short tick the face gives 舟, or null for any other node
     *  and where the face's 舟 has no cut or is excluded. */
    headTick(node: any, region: any): any;
    /** Two stems laid over a part whose legs they stand between (`stemPair`), which are otherwise
     *  spread over its full width and land on the legs. */
    stemsBetween(children: any, region: any): any;
    /** Frames open to one side, crossed by horizontal bars (⿻⿰冂冂𠄠, the left of 𠛹): the frames stand
     *  level in equal cells, and each bar runs through every leg and past the outer two, as in 册 and
     *  冄. A character that is such frames and bars already takes the new bars among its own (⿻册一). */
    barredFrames(children: any, region: any, found?: {
        frames: any;
        bars: any;
        barsFirst: boolean;
        whole: any;
        held: boolean;
    } | null): any[] | null;
    /** 𠀃 for a face without it: the face's own 且 with its rooms opened into one, or null where 且 is excluded
     *  or not drawn as one outline round its rooms. */
    standFrame(region: any): {
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
    }[] | null;
    /** Bare bars that run from leg to leg of the frame round them (`JOINED_BARS`), evenly under its top bar, or
     *  null for any other enclosure. Each starts and ends in the middle of a leg at its own height, so that
     *  it meets a slanted leg too. */
    joinedBars(op: any, children: any, region: any): any[] | null;
    /** 月 under 𠂇: as low as the ⺝ of 有, its swept leg beginning beside the sweep of 𠂇. */
    seatMoon(frame: any, moon: any, leg: any): void;
    /** 甚: the legs of 艹 with 二 between them stand on the bar of the 匸 or 匚 right under it, which reaches out
     *  on both sides. Null for any other node. */
    grassOnBar(node: any, children: any, region: any): any[] | null;
    /** `node` laid out from its parts, never as one piece out of a character that holds it whole. */
    apart(node: any, region: any): any;
    /** The body of 具 and 眞 in a stack: 三 in 冂 with a 一 right under it, whose legs stand on that bar. The frame
     *  is the face's 𠀃 without the ends of its base, which has no hook and leaves the bar its reach on both
     *  sides. Null for any other node, or where the face has no such frame. */
    barredStand(node: any, children: any, region: any, atRoot: any): any[] | null;
    /** 艹 with its bar raised to leave room between its stems, or null where the face draws none. A face that
     *  writes 艹 as two crosses lends its 卄, which has one bar. */
    raisedGrass(region: any): {
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
    }[] | null;
    /** An enclosure whose inner part starts on the frame (`TOUCHING`) or, at the foot of what 冂 holds, is a 丅
     *  whose bar runs from leg to leg (鬲), laid out as any other and then drawn out to the middle of the leg it
     *  meets; null for any other node. */
    touchingInner(node: any, children: any, region: any, atRoot: any): any;
    /** 𠕁 for a face without it: two stems hung in a frame whose one bar ends at the legs, which fill `region`. */
    heldFrame(region: any): any[] | null;
    /** ⿻火丷 / ⿻丷火 (癶-like variant in 𧔶, ⿱⿻火丷豆, ⿱⿻火丷目): central 人 arch flanked by
     *  two stacked dots along the left sweep and two stacked ticks along the right sweep, drawn from
     *  each face's own 人 and 丷 contours so the four dots never pile on top of each other. */
    fireBaOverlay(children: any, region: any): {
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
    }[] | null;
    /** A side-by-side pair drawn across a part with one stem down its middle (⿻丅⿰ab), spelled as
     *  its halves seated either side of the stem: under a T's bar (⿸⿹丅ab), over a ⊥'s (⿺⿽丄ab),
     *  or beside a bare stem (⿲a丨b), so that both spellings are drawn alike. Null for any other
     *  overlay. */
    stemSeated(children: any, region: any): any[] | null;
    /** Four flanking 人 around a smooth native frame. 𠁊 supplies its own four people;
     *  faces without it use the two compact people in 夾 and the unwarped curves of 夫.
     *  Bars and rows stay with the leaves that write them, including separate drawings. */
    flankedPeopleOverlay(children: any, region: any): any[] | null;
    /** How the space beside a part's middle stem opens (Python's `_stem_rooms`): `shape` "T" below a bar the
     *  stem hangs from, "⊥" above one it stands on, "|" all along a bare stem; the part drawn in
     *  `region`; and the rooms left and right of the stem. Null where the stem is closed in, off
     *  centre or absent. A cross (十) opens both ways and takes the larger side. */
    stemRooms(stem: any, region: any): {
        shape: string;
        outer: any;
        rooms: null;
    } | {
        shape: string | string[];
        outer: any;
        rooms: (any[] | null)[];
    } | null;
    /** A side-by-side pair in the two cells a stroke down the middle of an opening makes (山's in 幽). */
    cells(op: any, outer: any, region: any, inner: any): any[] | null;
    /** ⿾ its operand mirrored left to right, ⿿ turned half round, about the region's centre. */
    flipped(op: any, child: any, region: any, atRoot: any): any;
    /** ⿿ with an angle: its operand composed in a room that fills the region once turned, then turned.
     *  @param {number} angle @param {string | any[]} child @param {number[]} region @param {boolean} atRoot */
    turnedPart(angle: number, child: string | any[], region: number[], atRoot: boolean): any;
    /** ㇯ a character less a component or a stroke KanjiVG names in it (鹿 less 比, 兵 less 丶): its
     *  own glyph without the outlines the export lists for that name (`G.ls`, written by
     *  `kanjivg_cuts.Cutter.taken`), or a precomputed overlapping-stroke cut (`G.lo`, written by
     *  `kanjivg_cuts.Cutter.taken_overlap`, including 1-based indexed cuts `name@k`), fitted to the
     *  region inside the host glyph's box. Null where the export lists none. Part by part, the
     *  drawing is the one part that is left, as it is for a remainder.
     *  @param {(string | any[])[]} children @param {number[]} region @param {number} [index] */
    less(children: (string | any[])[], region: number[], index?: number): any;
    /** The `ls` outline indices for `taken` on `record`, preferring the canonical KanjiVG stroke key
     *  for single strokes whose ideograph key was radical-variant aliased in pre-fix exports.
     *  @param {any} record @param {string} taken @returns {number[] | null} */
    listedOutlines(record: any, taken: string): number[] | null;
    /** The outlines a character keeps without `taken`, as the export names the part in it: all but the
     *  part's own (`ls`), or those of the glyph cut where the part joins them (`lo`). Null where it names none.
     *  @param {string} base @param {string} taken @param {number} [index] */
    keptWithout(base: string, taken: string, index?: number): any;
    /** ㇯ where nothing names the second operand's strokes in the character (KanjiVG has no 乌 or 鸟):
     *  the character's glyph without the one piece of it that touches no other and is shaped as the
     *  second operand's glyph is (the 一 of 乌), or without its one 艹 (`withoutGrass`). Null where no piece is, or more than one, and where
     *  the character's description lists its parts: 汨 is 氵 and 日, so no 口 is taken out of it.
     *  @param {(string | any[])[]} children @param {number[]} region */
    lessFree([base, taken]: (string | any[])[], region: number[]): {
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
    }[] | null;
    /** Whether a character may hold a 艹: its description leads to one, it has none, or one
     *  of its parts has no record loaded. 甘 and 冓 lead to 卄 and 𠀎, which a cut at the necks would take a 艹 out of.
     *  @param {string} ch @param {Set<string>} [seen] */
    mayHoldGrass(ch: string, seen?: Set<string>): any;
    /** Older synthetic masters turn back at some concave joints. Carry the stem's
     *  displacement through those joints before cutting either branch. */
    pigStem(glyph: any, ranges: any): {
        contours: any[];
        box: number[];
    };
    /** Replace the branch by a cubic following the stem's incoming and outgoing tangents.
     *  The detached stroke closes along exactly the same curve in reverse. */
    splitPigBranch(glyph: any, [first, last]: [any, any]): {
        contours: any[];
        box: number[];
    }[];
    /** 𧰧 lacks the middle left branch of 豕. Its lower branch is the second cut.
     *  Use the same native outline for the source and both cuts. */
    pigStroke(region: any, mode?: string): ({
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
    } | {
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
        cut: boolean;
        operandOnly?: boolean | undefined;
    })[] | null;
    /** A series of one or more ㇯ operations on a stroke the export numbers.
     *  Null means there is no series. An empty list means a requested cut
     *  is missing, so neither another occurrence nor an ink estimate will do. */
    numberedStrokes(node: any, region: any): {
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
    }[] | null;
    /** ㇯ the first operand less the second: its own outlines where the export cut them, else the
     *  glyph without what KanjiVG names so (`less`, including precomputed overlapping cuts `G.lo`
     *  and 1-based indexed occurrences), else what is left of its description, else the glyph
     *  without the strokes most like it (`erased`). */
    subtracted(node: any, region: any, atRoot: any): any;
    /** What has been noted of the drawing so far; calling the result forgets what a drawing given up noted since. */
    drawingState(): () => void;
    /** `draw` with what it took out of the parts of `node` told of `node` itself, unless they were written so. */
    toldAs(node: any, draw: any): any;
    /** Tell what a subtraction took out where it is not the part as written: `how` is `similar` for a
     *  stroke or part like it, `cut` for a place in the ink where it would sit, `none` where nothing went. */
    tookOut(node: any, how: any, took: any): void;
    /**
     * ㇯ where the character's record does not name the part once and for all. Its strokes are looked for in the
     * character, then in each component of its description, down to their strokes: first by name, then by
     * the shape of the contours, then in the ink. Only a part that is no few strokes, or that is
     * nowhere in the ink, is cut out where its own outline sits best.
     * @param {any[]} node @param {number[]} region @param {boolean} [atRoot] @returns {any[]}
     */
    erased(node: any[], region: number[], atRoot?: boolean): any[];
    /** The plain strokes a character's description leads to, last first, or null. @param {any} part @returns {string[] | null} */
    strokesIn(part: any, depth?: number): string[] | null;
    /**
     * A character's glyph without `strokes`, looked for `by` name, shape or ink in the character itself
     * and then in the components of its description, last written first; the component is drawn from
     * its own glyph in its place, the rest from the character's outlines.
     * @param {string} char @param {string[]} strokes @param {string} by @param {number} [depth] @param {boolean} [first] Whether the first of several alike goes, as a description counts them.
     * @returns {{ part: any, how: string, took: string } | null}
     */
    erase(char: string, strokes: string[], by: string, depth?: number, first?: boolean): {
        part: any;
        how: string;
        took: string;
    } | null;
    /** A character's glyph without the strokes of `taken` looked for together (`groupedStrokes`): 小 in 东.
     *  The one drawn as one contour with other strokes is cut out of it where the others say it stands.
     *  @param {string} base @param {any} taken */
    withoutGroup(base: string, taken: any): {
        contours: any[];
        box: number[];
    } | null;
    /** `erase` in the components of a character. */
    eraseWithin(char: any, glyph: any, strokes: any, by: any, depth: any): {
        how: string;
        part: {
            contours: any[];
            box: number[];
        };
        took: string;
    } | null;
    /** A description with each of `strokes` taken out of the last operand that is it or holds it, or null.
     *  @returns {{ tree: any, how: string, took: string } | null} */
    peeled(tree: any, strokes: any): {
        tree: any;
        how: string;
        took: string;
    } | null;
    /** A description with the strokes taken out of the last operand that names them, else of the last
     *  that draws them, or null. @returns {{ tree: any[], how: string, took: string } | null} */
    lentStroke(tree: any, strokes: any): {
        tree: any[];
        how: string;
        took: string;
    } | null;
    /**
     * A description whose operands hold a subtraction, where a character is written the same without it
     * (愼 for ⿰忄㇯眞丶): that character's own outlines, the strokes gone from the operand they are taken
     * out of. Null where the character's record does not name them inside that operand.
     * @param {any} node @param {number[]} region
     */
    lessNative(node: any, region: number[]): (({
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
    } & {
        leafSpan?: undefined;
    }) | ({
        part: any;
        source: any;
        target: any;
        weight: number[];
        native: any;
        origin: any;
    } & {
        leafSpan: number;
    }))[] | null;
    /**
     * A row or stack whose operands hold a subtraction, laid out as it is with those operands whole
     * (⿰忄眞 for ⿰忄㇯眞丶), so that what stands beside keeps its form. Null where an operand is not one
     * part of its own glyph there.
     * @param {any} node @param {number[]} region @param {boolean} [atRoot]
     */
    lessSeated(node: any, region: number[], atRoot?: boolean): any[] | null;
    /**
     * What is left of a character when parts are taken out of it (㇯馬灬, ㇯㇯卿𠂎卩, ㇯[1]王一), drawn from the
     * character's own outlines: each part that stays is the cut the export made of it in that
     * character, set where it lies there. A part that lies inside one of the character's operands
     * is taken out of that operand in the same way, in the operand's place. Where the export has no
     * cut of a part that stays, the glyph without what KanjiVG names so is drawn (`less`), and
     * failing that what is left of the description is composed, the place of each part taken out
     * left empty. Null where the character has no description or does not hold
     * the part.
     * @param {any[]} node @param {number[]} region @param {boolean} [atRoot]
     * @returns {any[] | null}
     */
    remainder(node: any[], region: number[], atRoot?: boolean): any[] | null;
    /** What is left of a description, the place of each part taken out (null) left empty. */
    opened(tree: any, region: any, atRoot: any): any;
    /**
     * A description with a part written `key` taken out, as [description, whether it was found, how
     * many more to pass]: the parts written `key` are counted in reading order, into the characters
     * that hold one, and the one `skip` of them passes is taken. Its place is left null, and a
     * character that holds it in its own description becomes that character less the part, the
     * index counted inside it.
     * @param {any} tree @param {string} key @param {any} part @param {number} [skip]
     * @returns {[any, boolean, number]}
     */
    without(tree: any, key: string, part: any, skip?: number): [any, boolean, number];
    /** How many parts written `key` a character's description holds, in itself or in an operand's,
     *  a part that is `key` counted once and not looked into. */
    count(ch: any, key: any, depth?: number): any;
    get partial(): boolean;
    fit(outer: any, inner: any, region: any, stem: any, C: any, options: any): boolean;
    collide(outer: any, inner: any, region: any, size: any): number;
    youOverlay(node: any): (string | string[])[] | null;
    /** Join 乚 to the falling stroke of ㇇ before seating the upper-right operand.
     *  The two strokes remain separate leaves. Proportions follow the reference in #685. */
    hookedStrokeFrame(run: any, region: any, foot: any): any;
    /** Measure every opening against the bare frame before drawing any contents.
     * Otherwise the counter of a placed 口 can become the next operand's room. */
    sharedRooms(node: any, region: any): any;
    /** A cross or T keeps its full glyph while the operand fits proportionally in its open quadrant.
     * Enclosure teachers and swept feet describe frames; two crossing bars use their actual opening.
     */
    quadrantSurround(op: any, children: any, region: any): any[] | null;
    /** The largest inscribed rectangle inside the sole closed counter of `outer`, clear of its ink.
     *  Returns null when `outer` has zero or multiple closed counters (ambiguous for ⿴). */
    singleClosedCavity(outer: any, region: any, size?: number): any[] | null;
    /** The largest empty box inside `region` the placed enclosing part closes on its closed sides,
     *  `ROOM_MARGIN` stroke widths clear of its ink (`_room`). On an open side the box stops at the
     *  part's own ink, so an enclosed part sits between the arms (凵, 門) rather than over their tips. */
    room(op: any, outer: any, region: any, size?: number): any[] | null;
    roomFromInk(op: any, outer: any, region: any, size?: number, corner?: null): any[] | null;
    /** `room` opened out over the sides `op` closes, where it is short of `FIT_FLOOR` of the region: a
     *  part centred in the room alone would sit away from a short arm. */
    held(room: any, op: any, region: any, size?: number): any[];
    /** Whether `ch` is a chevron roof in a ⿵ rather than an enclosing frame: 入, 人, 𠆢 and 八
     *  have no enclosing walls, so the operand below hangs under them as a stack rather than sitting
     *  between their legs. Other ⿵ outers (such as 戊, 戌, 几, 齊, 齐, 网, 乃, 内, 冇, 冈, 夙) are
     *  enclosing frames even when their standalone glyph has a narrow pocket or no host cuts. */
    roof(ch: any): boolean;
    /** A stack's neighbouring operands, remembered so their ink can be settled after weighting. */
    recordJoints(op: any, groups: any): void;
    /** Two stacked operands whose bands share an edge but whose ink, lightened by `balance`, leaves a
     *  seam: raise the lower one until its ink meets the upper's. A gap wider than `FACING` down the
     *  stack is the layout's own, and stays. */
    settleJoints(): void;
    /** A part held over a swept foot is fitted before the drawing is weighted. In a small cell
     *  `balance` thickens both and the clearance closes: where the part's ink then comes within
     *  `ROOM_MARGIN` of a stroke of the swept glyph's, or `SWEEP_CLEAR` of a foot drawn out under it, the part is fitted again, no larger than it
     *  stood and inside the box its ink stood in. Returns whether a part was made smaller, so that the
     *  caller can weight it again at its new size. Runs before `settleJoints`, which closes a stack
     *  on the ink this leaves. */
    settleSweeps(): boolean;
    /** The height a cut keeps in a stack band the layout has no usual box for: the height its own
     *  proportion gives at the band's width, where the band is taller than `HOST_EXTENT` times that;
     *  zero where the band already fits it. */
    cutBand(box: any, source: any): number;
    /** Neighbouring parts moved apart where they face each other closer than `FACING` (`_space`), or,
     *  down a stack, closed on each other where the donor drew them into each other: two cuts from
     *  different glyphs meet where the layout put their boxes, which leaves the seam 芙 has no 夫 for
     *  and the gap below the 一 of ⿱一𧘇. The gap the donor itself drew says which stacks the designer
     *  closed, and the pair is settled one way or the other, never squeezed apart and then drawn back.
     *  A median gap can look clear while one stroke reaches into the other (𠂊's hook into 巾's bar);
     *  the closest strokes keep the style's least gap as well, and an export without one settles
     *  overlapping ink by the overlap. */
    /** Per-style least gap at the closest facing strokes (`Style.facing_least` in `compose.py`),
     *  resolved per axis when an export omits or partially specifies `FACING_LEAST`. */
    facingLeast(axis: any): any;
    /** When stacked operands place sparse vertical stem bottoms (丨, e.g. 𦥑+同 in 興, 𠔿 in 㒷,
     *  𦥑+車 in 輿) directly over a wide flat horizontal bar (一), extend the upper group's bottom
     *  to plug cleanly into the bar instead of pushing them apart with a floating air gap. */
    connectStemsToBar(a: any, b: any): boolean;
    space(axis: any, groups: any, nested?: boolean, yieldEnabled?: boolean, children?: any[]): void;
    /** The style's least gap kept between neighbouring parts once they carry their weights (`_clear`):
     *  `space` measures them as laid out, and a part weighted afterwards grows into the gap. */
    clear(out: any): void;
    /** Stand what an arch holds as clear of one sweep as of the other.
     *  @param {any[]} a @param {any[]} b @returns {boolean} Whether `b` moved. */
    centreUnderArch(a: any[], b: any[]): boolean;
    /** An arch and what it holds are fitted as laid out; heavier strokes can bring them back together.
     *  A static face draws its parts only as heavy as its own strokes, so any contact there is a new one,
     *  and the strokes are then parted until a gap shows between them, the held part staying between the sweeps. */
    clearInterlocks(out: any): void;
    /** The shallow 𦉪十 under 羔口. In the single-outline faces the frame's two legs
     *  share the lintel and the 十 occupies the full opening below. */
    gaoMouthFoot(box: any, style: any): any;
    /** The parts of each operand, flattened, each part remembering the operand it came from in
     *  `branch`: the index within this node first, then the indices of the nodes below it. A caller
     *  that needs a node's own operands reads `branch[0]` before this runs on the node above. */
    flatten(groups: any): any;
    /** The cover root a component ends in (one of `COVER_ROOTS`), or `null` if it is not a cover. */
    coverRoot(ch: any, seen?: Set<any>): any;
    /** Whether a component is 冖-shaped: a root, or a sequence ending in one. */
    isCover(ch: any, seen?: Set<any>): boolean;
    /** A roof below a stacked part (冖, 雨) sits on it: the roof's bar is its upper edge, and the part
     *  above rests on the bar, as 學 and 覺 set the 冖 on the 𦥑. Raise the roof where the layout left
     *  a seam narrower than `FACING`; a wider gap is the layout's own. */
    closeUnderCover(op: any, children: any, groups: any): void;
    /** Seat unfamiliar operands against the native diagonal, using 者's lower ink as a ruler. */
    fitUnderLao(groups: any, lower: any, cover: any, region: any): void;
    /** Clear the diagonal by yielding height, retaining the lower form's width and baseline. */
    clearLaoSeat(top: any, bot: any, frame: any, narrow: any): void;
    /** A low wave below a group leaves the rest of the column for the upper ink. */
    fitAboveWave(groups: any, bent: any, region: any, head: any): void;
    /** A lying bent stroke over `groups[1]`: as wide as the top bar under it and no higher than a
     *  written one, the part below growing into the room it leaves. Its last leg, where it falls, comes
     *  down on the right end of that bar, as the wave over 平 is printed (吳德壽 1997, p. 111). */
    fitUnderWave(groups: any, head: any): void;
    /** An upright bent stroke beside a part: as high as that part's ink. */
    fitBesideBent(children: any, groups: any): void;
    fitUnderCover(op: any, children: any, groups: any, region: any): void;
    /** The parts of the child's topmost operand, when the child is a vertical stack drawn as more
     *  than one operand. A child drawn as one piece has no operand to read, and a row (⿰, ⿲) has no
     *  single top. */
    topOperand(child: any, parts: any): any;
    /** Under a cover (宀, 冖) the component the child leads with carries the cover's width, the way
     *  the net 罒 does under the roof of 𡩲 and the block 旧 under the roof of 𭓿: a leading component
     *  with a wide flat top is drawn at `COVER_BAR` of the cover's width, centred on it, keeping the
     *  proportions it was drawn with: it loses as much height as width and stays against the cover.
     *  The rest of the child grows up into the room it gives up, from the child's own foot, so the
     *  stack reaches the cover as it does in the glyph and nothing passes below the child. 穴 and 雨
     *  hang a middle stroke where a component meeting it is drawn as it is. */
    clearUnderCover(op: any, children: any, groups: any): void;
    /** The last operand of the child under a cover closed on to the one above it, where it tapers to
     *  a point at the top, so it tucks under what it meets rather than running into it. The operand is
     *  the one cut the stack placed itself, read from its own stack's gap. */
    hang(rest: any): void;
    /** `below` raised until its top reaches the bottom of `above` by the overlap the donor drew, where
     *  it is a single cut a designer drew overlapping the component above it (`gap` below zero: 夫 as
     *  芙 cuts it, the lower half of 衣 as 袁 does). The overlap a donor records comes from either side,
     *  so a flat-topped operand stays where it is: there the gap is as likely to be a 艹 or a 亠
     *  hanging into the component below it, and raising a bar on to the bar above it welds the two. It
     *  grows no further than `STRETCH` allows: a wide gap is a sign the stack is not the one the donor
     *  drew. Two cuts whose boxes already meet still take the overlap, so a peak that merely touches a
     *  bar above it tucks under it. Letters above are no component the donor joined, so a 魚 stays clear
     *  of the 0.9 over it. Answers whether the pair is settled. */
    closed(below: any, above: any, share?: number): boolean;
    /** A cover shortens what it covers, and the designer's own drawing leaves a band of white between
     *  the operands of the stack it holds: the 心 of 𡩬 stands clear of the 皿 under it. A pair drawn
     *  with less than `COVER_CLEAR` of the stack's height between them is drawn back until the band
     *  opens, each operand giving up no more than `COVER_TRIM` of its own height however many of its
     *  neighbours ask. The stack keeps the top and bottom the layout gave it, so only the crowding
     *  goes. Three kinds of pair are left alone: one whose boxes already cross, where there is no
     *  band to open and drawing back would only shrink both; one whose lower operand tapers to a
     *  point — the 八 of 㝙 — which stands clear of the bar above it already; and the pair the join
     *  is about to close. */
    openUnderCover(op: any, children: any, groups: any): void;
    /** A cover's side strokes mark how far what it covers may reach beside them: where the child
     *  rises alongside them — the 爿 of 㝲, the 爪 of 𭓹 — it stays within the cover's own ink. Only
     *  ink that high is measured, so the splayed foot of 木 in 宋 asks for nothing and that drawing
     *  stands; where a child does ask, the whole of it narrows about the cover's middle, foot
     *  included, rather than shearing at the line the measurement was taken on. Covers lower in a
     *  stack hold their children the same way. */
    containUnderCover(op: any, children: any, groups: any): void;
    /** A description often names the halves of one shape apart: the ⿳罒一𧘇 of 𡩲 ends in a 衣 drawn
     *  without its dot, whose middle bar the 一 spells on its own. Where the foot and the bar above it
     *  are one body by `joinedPair`, the foot is drawn over the whole of that bar rather than hung
     *  below it. A flat-topped foot — the base 一 of 𡩬 — keeps the room the stack gave it, so does a
     *  foot its donor drew clear, and so does one hanging from an operand with a body of its own
     *  rather than from a bar. */
    joinUnderCover(op: any, children: any, groups: any): void;
    /** A static face has one weight; a part shrunk into a compound keeps its own and thins. The
     *  export's grown heavy master can lift such a part to the stroke the parts at their own size
     *  draw, so only thinner parts take a weight and none is thinned below the face's 400. */
    staticBalance(group: any): void;
    balanceStatic(group: any): void;
    /** Each part's strokes brought to the width the face gives a part of its scale. */
    balance(group: any): void;
    balanceScaled(group: any): void;
    /** Parts of one character held within the font's own spread of a common stroke width
     *  (`Composer._even`): the common width is the mean of the parts' widths by their ink, and a part
     *  outside the spread about it is weighted to its edge. */
    even(drawn: any, spread: any): void;
}
/** The three bands a three-band stack over a compound foot takes, after the dictionary glyph's 羔
 *  over 口 over 𦉪十: the top 0.64 of the region wide and 0.38 of its height, the mouth 0.30 and
 *  0.15 meeting the top, the foot the same width and the rest. */
export declare function stackBands(region: any): {
    top: any[];
    mouth: any[];
    foot: any[];
};
/** The middle band of a three-band stack, narrowed to `MIDDLE_ACROSS` of the region when it is an
 *  enclosed box; bars and covers own the full width the way the font draws them. */
export declare function narrowMiddleBand(child: any, groups: any, region: any): void;
/** Parts drawn at full size, set into `region` whole; the points they are mirrored about go with them.
 *  @param {any[]} parts @param {number[]} region @returns {any[]} */
export declare function setInto(parts: any[], region: number[]): any[];
/** `part` with the middle horizontal of a `CONTAINED_MIDDLE_BARS` character cut back to its right vertical:
 *  the font lets 丑's third stroke run past that vertical, and the textbooks keep it inside. Answers
 *  `part` itself where it holds no separate middle bar and vertical to cut. */
/** Where a 丑's middle bar starts and ends across the glyph, as shares of its ink width: the font
 *  draws it from 222 to 764 in a glyph spanning 62 to 938. */
export declare const BAR_FROM = 0.18;
export declare const BAR_TO = 0.8;
/** How far inside the right vertical's outer edge the bar is cut, as a share of the part's width:
 *  the font ends 丑's bar at 764 with the vertical reaching 783, about 2% of the glyph. */
export declare const BAR_INSET = 0.02;
/**
 * Where the top edge of the placed parts starts, when it starts as a bar (`BAR_BAND` and the
 * constants beside it): the left end of a box's or a frame's top stroke, or of a bar that leads
 * the part. Null for a part led by a stem, a dot or a slanted stroke, and for an edge that starts
 * in the right half.
 * @param {any[]} parts @param {number[]} box
 * @param {number[]} stems The drawing's upright and level stroke widths.
 * @returns {number[] | null} The edge's left end, the bar's top and the top of the corner at that
 *   end, which may stand over the bar, as [x, y, tip].
 */
export declare function topEdgeStart(parts: any[], box: number[], [upright, level]: number[], size?: number): number[] | null;
/** The left and right ends of a placed stroke's ink where it crosses the line `share` of the way
 *  down its box: the box's own sides where the line meets no ink. */
export declare function strokeCross(part: any, share: any, size?: number): any[];
/** The middle of that crossing. */
export declare function strokeMiddle(part: any, share: any, size?: number): number;
/** Whether the inner parts' ink comes within `reach` of the enclosing part's. */
export declare function near(outer: any, inner: any, region: any, reach: any, size?: number): boolean;
/** The share of the inner parts' ink lying on the enclosing part's. */
export declare function collision(outer: any, inner: any, region: any, size?: number): number;
/** A glyph of another design has no heavy master: its outline is pushed out by one amount, which
 *  shuts the counters of a dense character squeezed into a narrow column (𮍄 in ⿰臟𮍄). Its weight is
 *  lowered until the white runs between its strokes stay open, across and down. */
export declare function keepOpen(part: any): void;
/**
 * The enclosed parts moved and scaled together to the largest size at which their ink fits the
 * enclosing part's opening, clear of its ink by `ROOM_MARGIN` stems, nearest where they stand
 * (`_fit_inside`). Answers whether a placement was found.
 */
export declare function fitInside(outer: any, inner: any, region: any, stem: any, C: any, { size, room, anchor, bounds }?: {
    anchor?: null | undefined;
    bounds?: null | undefined;
    room?: null | undefined;
    size?: number | undefined;
}): boolean;
/**
 * A glyph drawn round the lower left of another part as a designer draws it there (`_swept`): its
 * strokes pressed left of `edge`, the stroke sweeping along its foot drawn out under the other part.
 */
export declare function sweptPart(p: any, edge: any, C: any, tail?: null): any[] | null;
/**
 * A glyph drawn as one outline with its counters (Klee One's 电), pressed as a designer presses a
 * box round another part: the box keeps `share` of the width and the foot is drawn out to the right
 * edge, as Kureedo draws 巴 round 三 in 𠀧 (⿺巴三). Every contour takes the same x map, so the
 * counters stay inside the outline and the box keeps its windows.
 */
export declare function pressedEnclosure(p: any, sweep: any, share?: number, tail?: null): {
    part: any;
    source: any;
    target: any;
    weight: number[];
    native: any;
    origin: any;
} | null;
/** The Möbius map along a pressed enclosure's foot: `s` runs from 0 at the box's right edge to 1 at
 *  the glyph's right, and the stretch starts `FOOT_RATIO` times its mean, easing to the reciprocal
 *  at the tip. */
export declare const footMap: (s: any, ratio?: number) => number;
export { raster };
