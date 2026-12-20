export type StemCut = {
    yCut: number;
    stemX0: number;
    stemX1: number;
};
export type YaoGroup = {
    indices: number[];
    box: number[];
    score: number;
    rawScore: number;
    stemCut?: StemCut;
};
export type SiteEdit = {
    index: number;
    path: number[];
    formId: string;
};
export type CollapsedYaoHost = {
    host: string;
    paths: number[][];
    edits: SiteEdit[];
    bottomEdits: SiteEdit[];
};
/** Fast check before parsing whether a sequence contains any explicit 幺 variant token.
 * @param {string} text */
export declare function containsYaoVariant(text: string): boolean;
/** Fast check before parsing whether a sequence contains any explicit 糹/糸 lower-part variant token.
 * @param {string} text */
export declare function containsSilkBottomVariant(text: string): boolean;
/** Collect every documented host character (including `幺`) that any subtree of `text` collapses to,
 * so the loader can prefetch their native glyph shards in the initial pass.
 * @param {string} text @returns {string[]} */
export declare function collectYaoHosts(text: string): string[];
/** If `text` is an edited spelling of an encoded host character `H`, recover `H` and each edited 幺
 * and/or 糹/糸 lower-part site's occurrence index, path, and canonical form ID.
 * @param {string} text @param {((seq: string) => string | null) | null} [lookupEncoded]
 * @returns {CollapsedYaoHost | null} */
export declare function collapseYaoHost(text: string, lookupEncoded?: ((seq: string) => string | null) | null): CollapsedYaoHost | null;
/** Detect up to `expectedCount` 幺 contour groups in `part` (handles both stroke-separated and merged fonts).
 * @param {{ contours: any[], box: number[] }} part @param {number} expectedCount
 * @param {{ nativeYao?: { contours: any[], box: number[] } | null, sites?: { center: [number, number], hasBelow: boolean }[] }} [opts]
 * @returns {YaoGroup[]} */
export declare function findYaoGroups(part: {
    contours: any[];
    box: number[];
}, expectedCount: number, opts?: {
    nativeYao?: {
        contours: any[];
        box: number[];
    } | null;
    sites?: {
        center: [number, number];
        hasBelow: boolean;
    }[];
}): YaoGroup[];
/** Fit `yaoPart(formId, fontStyle)` (or an environment-specific face-native 幺 outline from
 * `silk-yao-env.json` when available) to `targetBox` and adjust its stroke weight isotropically in
 * target coordinates to match the ink density of `originalPart`.
 * @param {string} formId @param {{ contours: any[], box: number[] }} originalPart @param {number[]} targetBox
 * @param {string} [fontStyle] @param {string} [env] */
export declare function matchedYaoForTarget(formId: string, originalPart: {
    contours: any[];
    box: number[];
}, targetBox: number[], fontStyle?: string, env?: string): any;
/** Look up `han-decompose`-verified contour indices for `host` on primary Source Han Serif glyphs,
 * returning site-aligned groups without running geometric search, or null when uncatalogued.
 * @param {{ contours: any[], box: number[] }} glyph @param {string} host @param {number} siteCount
 * @param {string} [fontStyle] @param {boolean} [isPrimary] @returns {YaoGroup[] | null} */
export declare function decomposedYaoGroups(glyph: {
    contours: any[];
    box: number[];
}, host: string, siteCount: number, fontStyle?: string, isPrimary?: boolean): YaoGroup[] | null;
/** Separate Zhuque Fangsong 0.212's fused 幺–士 junction in 結 along its shared edge.
 * The complete coordinate signature gates this source-specific cut. Both pieces retain
 * every native Bezier segment, and together have exactly the original outline.
 * @param {any} glyph @param {string} host @param {string} fontStyle */
export declare function splitYaoHostContours(glyph: any, host: string, fontStyle: string): any;
/** Cached site-aligned 幺 groups for `glyph`: prefers `han-decompose`'s verified contour cuts on
 * primary Source Han Serif glyphs, falling back to geometric detection on uncatalogued hosts or
 * other faces (supporting both separate 幺 contours and stem-fused 糸/系 contours).
 * @param {{ contours: any[], box: number[] }} glyph @param {string} host @param {number} siteCount
 * @param {string} [fontStyle] @param {boolean} [isPrimary] @param {{ contours: any[], box: number[] } | null} [nativeYao]
 * @returns {YaoGroup[] | null} */
export declare function alignedYaoGroups(glyph: {
    contours: any[];
    box: number[];
}, host: string, siteCount: number, fontStyle?: string, isPrimary?: boolean, nativeYao?: {
    contours: any[];
    box: number[];
} | null): YaoGroup[] | null;
/**
 * Identify the 5 separate Noto Serif strokes of a native detached 幺 (`bar`, `dot`, `midDiag`,
 * `topDiag`, `shortDot`). Returns null for merged/non-5-contour or non-detached faces so callers
 * fall back cleanly to whole-幺 replacement.
 * @param {{ contours: any[] }} glyph @param {number[]} indices @param {number[]} box
 */
export declare function classifyDetachedYao5(glyph: {
    contours: any[];
}, indices: number[], box: number[]): {
    bar: {
        ci: number;
        c: any;
        b: number[];
        nx0: number;
        ny0: number;
        nx1: number;
        ny1: number;
        nw: number;
        nh: number;
    };
    dot: {
        ci: number;
        c: any;
        b: number[];
        nx0: number;
        ny0: number;
        nx1: number;
        ny1: number;
        nw: number;
        nh: number;
    };
    midDiag: {
        ci: number;
        c: any;
        b: number[];
        nx0: number;
        ny0: number;
        nx1: number;
        ny1: number;
        nw: number;
        nh: number;
    };
    topDiag: {
        ci: number;
        c: any;
        b: number[];
        nx0: number;
        ny0: number;
        nx1: number;
        ny1: number;
        nw: number;
        nh: number;
    };
    shortDot: {
        ci: number;
        c: any;
        b: number[];
        nx0: number;
        ny0: number;
        nx1: number;
        ny1: number;
        nw: number;
        nh: number;
    };
    box: number[];
} | null;
/** Classify the native 糹/糸 lower-part form (`'small'`, `'straight'`, or `'dots'`) already drawn by
 * `glyph` under `group`, or `null` when ambiguous. Allows surgical replacement to preserve native
 * lower contours verbatim whenever the host already matches the requested VR/7CF9 form.
 * @param {{ contours: any[], box: number[] }} glyph @param {YaoGroup} group @param {number[][]} allBoxes
 * @returns {'small' | 'straight' | 'dots' | null} */
export declare function classifyNativeSilkBottom(glyph: {
    contours: any[];
    box: number[];
}, group: YaoGroup, allBoxes: number[][]): 'small' | 'straight' | 'dots' | null;
/** Replace only the edited 幺 and/or 糹/糸 lower-part occurrence(s) inside `glyph`, keeping every
 * other stroke and layout proportion native to `host`.
 * @param {{ contours: any[], box: number[] }} glyph @param {string} host
 * @param {number[][]} paths @param {SiteEdit[]} edits
 * @param {number[]} region @param {boolean} atRoot
 * @param {{ fontStyle?: string, isPrimary?: boolean, nativeInk?: number | null, nativeYao?: { contours: any[], box: number[] } | null, bottomEdits?: SiteEdit[] }} [opts] */
export declare function replaceYaoInPart(glyph: {
    contours: any[];
    box: number[];
}, host: string, paths: number[][], edits: SiteEdit[], region: number[], atRoot: boolean, opts?: {
    fontStyle?: string;
    isPrimary?: boolean;
    nativeInk?: number | null;
    nativeYao?: {
        contours: any[];
        box: number[];
    } | null;
    bottomEdits?: SiteEdit[];
}): {
    part: any;
    source: any;
    target: any;
    weight: number[];
    native: any;
    origin: any;
}[] | {
    part: any;
    source: any;
    target: any;
    weight: number[];
    native: any;
    origin: any;
    fixed: boolean;
}[] | null;
