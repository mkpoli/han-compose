export declare const qiReference = "\u2FF3\u5405\u72AC\u5405";
export declare const gongReference = "\u2FF3\u5405\u5DE5\u5405";
export declare function qiOperands(node: any): any;
export declare function qiStack(node: any): any;
export declare function qiFamilyDonors(node: any): any[];
export declare function qiFamilyParts(composer: any, form: any, region: any, measure: any): {
    part: any;
    source: any;
    target: any;
    weight: number[];
    native: any;
    origin: any;
    fixed: boolean;
}[] | null;
