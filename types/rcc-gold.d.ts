export type DotSpec = {
    x: number;
    y: number;
    sx?: number;
    sy?: number;
    s?: number;
    w?: number;
    anchor?: number | 'center';
};
export type SansTwinFace = {
    donors: string[];
    hashes: string[];
    mode: 'sans-twin';
    gold: number[];
    cover: number[];
    arch: {
        x0: number;
        x1: number;
        topY: number;
        legBot: number;
    };
    mouth: number[];
    slash: number[];
    hook: number[];
    lowerBox: {
        mouthBot: number;
        mouthTop: number;
        mouthInsetX: number;
        shiftX: number;
        barT: number;
    };
    slashTopX: number;
    dots: number[];
    dotSpecs: [DotSpec, DotSpec];
};
export type SerifTwinFace = {
    donors: string[];
    hashes: string[];
    mode: 'serif-twin';
    gold: number[];
    cover: number[];
    roofShift: [number, number];
    slash: number[];
    mouth: number[];
    hook: number[];
    bodyLift: number;
    slashTopX: number;
    mouthTopY: number;
    dots: number[];
    dotSpecs: [DotSpec, DotSpec];
};
export type WoodblockBody = {
    dropY: number;
    footY: number;
    topY: number;
    mcx: number;
    sx: number;
    shiftX: number;
    slashExtY: number;
    slashMinY: number;
    hookExtY: number;
    hookMinY: number;
};
export type WoodblockTwinFace = {
    donors: string[];
    hashes: string[];
    mode: 'woodblock-twin';
    gold: number[];
    cover: number[];
    roofScale: [number, number];
    roofShift: [number, number];
    lower: number[][][][];
    body: WoodblockBody;
    slashTopX: number;
    dots: number[];
    dotSpecs: [DotSpec, DotSpec];
};
export type BrushFace = {
    donors: string[];
    hashes: string[];
    mode: 'brush';
    gold: number[];
    cover: number[];
    dots: number[];
    tips: [number, number];
    join: [number, number, number];
    lower: (number | number[][])[][];
    frame: number[];
};
/** @param {string} key @param {string} style */
export declare function goldDonors(key: string, style: string): string[];
/** @param {import('./compose.js').Composer} composer @param {string} key @param {number[]} region */
export declare function goldParts(composer: import('./compose.js').Composer, key: string, region: number[]): {
    part: any;
    source: any;
    target: any;
    weight: number[];
    native: any;
    origin: any;
    rccLeaf: number;
    fixed: boolean;
}[] | null;
