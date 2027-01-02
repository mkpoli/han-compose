export declare const bowFrame = "\u2FF4\u2FFB\u5F13\uD840\uDCCA\u2FF4\u56D7\u2FFB\u2FF0\u4E3F\u4E3F\u4E36";
export declare const containsSpecimen: (key: any, style: any) => boolean;
export declare function specimenFor(node: any, style: any, keyOf: any): any;
export declare function jyuCorners(composer: any, run: any, region: any, lower: any): any;
export declare const BIANG_INTERIOR_IDS: Set<string>;
export declare function biangInteriorParts(composer: any, region: any, spelling?: string): {
    part: any;
    source: any;
    target: any;
    weight: number[];
    native: any;
    origin: any;
    fixed: boolean;
}[] | null;
export declare function specimenParts(composer: any, node: any, region: any, keyOf: any): any;
