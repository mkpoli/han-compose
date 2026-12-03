export type DonorPiece = {
    char: string;
    digest: string;
    indices: number[];
    box?: number[];
};
export type DonorCut = {
    char: string;
    digest: string;
    indices?: number[];
    box: number[];
    variant?: 'jian-birang';
    dots?: {
        char: string;
        digest: string;
    };
} | {
    parts: DonorPiece[];
    box?: number[];
};
/** @param {any} node @param {string} style */
export declare function referenceLayout(node: any, style: string): {
    encoded: string;
    donors?: Record<string, DonorCut>;
    cells: [string, number[], [number, number]?, string?][];
} | null;
/** @param {[string, number[], [number, number]?, string?][]} cells @param {number[]} region */
export declare function referenceBoxes(cells: [string, number[], [number, number]?, string?][], region: number[]): any[][];
/** @param {string} char @param {string} style */
export declare const referenceSources: (char: string, style: string) => [string, number[]][];
