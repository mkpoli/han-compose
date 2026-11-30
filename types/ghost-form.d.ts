export declare const usesGhostForm: (node: any, style: any) => boolean;
export declare function ghostParts(composer: any, node: any, region: any, atRoot?: boolean): {
    part: any;
    source: any;
    target: any;
    weight: number[];
    native: any;
    origin: any;
    fixed: boolean;
}[] | null;
