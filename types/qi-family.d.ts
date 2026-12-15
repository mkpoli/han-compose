export declare const qiReference = "\u2FF3\u5405\u72AC\u5405";
export declare function qiOperands(node: any): any[] | null;
export declare function qiFamilyDonors(node: any): string[];
export declare function qiFamilyParts(composer: any, operands: any, region: any, measure: any): {
    part: any;
    source: any;
    target: any;
    weight: number[];
    native: any;
    origin: any;
    fixed: boolean;
}[] | null;
