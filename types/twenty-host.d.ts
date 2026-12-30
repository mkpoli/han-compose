/** @param {string} key @param {string} style */
export declare function twentyDonors(key: string, style: string): any[];
/** @param {import('./compose.js').Composer} composer @param {string} key @param {number[]} region */
export declare function twentyParts(composer: import('./compose.js').Composer, key: string, region: number[]): ({
    part: any;
    source: any;
    target: any;
    weight: number[];
    native: any;
    origin: any;
    finishOutline: (placedHost: any) => {
        part: any;
        weight?: undefined;
    } | {
        part: {
            contours: any[];
            box: number[];
        };
        weight: number[];
    };
} | {
    part: any;
    source: any;
    target: any;
    weight: number[];
    native: any;
    origin: any;
    rccLeaf: number;
    rccLeafCount: number;
    leafParts: (final: any) => any[][];
    finishOutline: (placedHost: any) => {
        part: any;
        weight?: undefined;
    } | {
        part: {
            contours: any[];
            box: number[];
        };
        weight: number[];
    };
})[] | null;
