export declare const isNumberedReference: (text: any, style: any) => boolean;
/** Faces drawn with a brush or a pen, whose strokes the brush-specific seats and cuts are measured on. @param {string} style */
export declare const brushFace: (style: string) => style is "fangsong" | "pen-writing" | "regular";
/** Faces whose bundled forms come only from their own font: Noto's must not stand in for them. @param {string} style */
export declare const ownFormsOnly: (style: string) => style is "fangsong" | "pen-writing" | "regular" | "woodblock";
export declare const containsComponentForm: (text: any, style?: string) => boolean;
/** The first stroke a spelling of 天 asks for, `longer` or `shorter`; undefined for anything else. */
export declare const tianLength: (text: any) => string | undefined;
/** Whether 天 is the only component form in `text`, with no two of them set as a pair. Its layout and
 *  the cuts of its neighbours are then the ones the face gives 天. */
export declare function onlyTianForms(text: any, style?: string): boolean;
/** A neighbour's cut of 天 with its first stroke the length `text` asks for. The ends of the stroke move
 *  whole, keeping their serifs, to the share of the second stroke the face's own form has. */
export declare function tianCut(piece: any, text: any, style: any): any;
/** The trims of the first stroke of a piece drawing 天: called with the share of its reach from the stem
 *  each end gives up. The ends move whole and the stroke between closes up. Null for any other piece. */
export declare function firstStrokeTrims(piece: any): ((shares: any) => {
    contours: any[];
    box: number[];
}) | null;
export declare const isAtomicForm: (text: any, style: any) => boolean;
export declare const isGroupedForm: (text: any, style?: string) => boolean;
export declare const isComponentForm: (text: any, style?: string) => boolean;
/** Whether `text` has a native form in `style`: one that keeps what the export knows of it. */
export declare const isNativeForm: (text: any, style?: string) => any;
/** Whether `text` holds a component whose form replaces the encoded character's own outline. */
export declare const hasForcedForms: (style: any) => boolean;
export declare const containsForcedForm: (text: any, style?: string) => any;
/** A character whose own glyph is kept, with only a component replaced. */
export declare const isForcedCharacter: (text: any, style?: string) => any;
export declare function componentRecord(text: any, style?: string): any;
/**
 * Forms cut from characters for components no code point names (`&X-NNNNN;`, a zi.tools stroke
 * chain, a CHISE entity), loaded with `custom-forms.json.gz` once a sequence names one. A form
 * written above stays where both have one; every face loads only entries explicitly cut for it.
 * @param {{ forms?: Record<string, Record<string, { g: any[], from: string, face: string, record?: object }>>, aliases?: Record<string, string> }} data
 */
export declare function addCutForms(data: {
    forms?: Record<string, Record<string, {
        g: any[];
        from: string;
        face: string;
        record?: object;
    }>>;
    aliases?: Record<string, string>;
}): void;
/** Whether `text` is drawn from a cut `addCutForms` registered: a static outline, whose strokes widen
 *  as far as its cell stretches it. */
export declare const isCutForm: (text: any, style?: string) => any;
/** Remove every form previously registered by `addCutForms`, leaving built-in forms untouched. */
export declare function resetCutForms(): void;
export declare function componentParts(text: any, region?: number[], style?: string, atRoot?: boolean, exclude?: undefined): {
    part: any;
    source: any;
    target: any;
    weight: number[];
    native: any;
    origin: any;
    fixed: boolean;
    dotMaster?: any;
}[] | null;
export declare function tianPair(op: any, children: any, region: any, style: any, exclude: any): {
    part: any;
    source: any;
    target: any;
    weight: number[];
    native: any;
    origin: any;
    fixed: boolean;
    dotMaster?: any;
}[][] | null;
export declare function componentDrawing(text: any, style?: string): {
    d: string;
    approximate: never[];
} | null;
/** A native contextual cut fitted to a caller's placement, with its own stroke weights. */
export declare function componentPosition(name: any, target: any, style?: string, designHeight?: null): {
    part: any;
    source: any;
    target: any;
    weight: number[];
    native: any;
    origin: any;
    fixed: boolean;
    inkLength: any;
} | null;
export declare const componentPositionBox: (name: any, style?: string) => any;
