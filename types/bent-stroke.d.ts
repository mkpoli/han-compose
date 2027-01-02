export type Bent = {
    kind: 'up' | 'lie' | 'step' | 'three';
    wave: boolean;
    first: number;
    bends: number;
};
export type Point = [number, number];
export type Pen = {
    N: number[];
    P: number[];
    T: number[];
    H: number;
    S: number;
    head: number;
    tail: number;
    cap: number;
    shoulder: number;
    slope: number;
    weight: number;
    three: number[];
};
/** @typedef {{ kind: 'up' | 'lie' | 'step' | 'three', wave: boolean, first: number, bends: number }} Bent */
/** @typedef {[number, number]} Point */
/** @typedef {{ N: number[], P: number[], T: number[], H: number, S: number, head: number, tail: number, cap: number, shoulder: number, slope: number, weight: number, three: number[] }} Pen */
/** The 3 of 布依 characters: two legs, then a bowl. */
export declare const THREE = "#(\u31C7\u25DD\u25DE)";
/** What a chain bends like, or null where it is no such stroke or a character already is one (㇅ ㇎).
 *  @param {any} text @returns {Bent | null} */
export declare function bentStroke(text: any): Bent | null;
/** A round horizontal chain, distinct from a sharp zigzag. @param {Bent | null} bent */
export declare const lyingWave: (bent: Bent | null) => boolean;
/** A bent stroke filling `box` (y up), `width` a stem at the light and at the heavy weight. `fall` draws
 *  the last leg out to a point under the box.
 *  @param {Bent} bent @param {string} style @param {number[]} box @param {number[]} width @param {number[]} [fall] @param {number[]} [upright] */
export declare function bentPart(bent: Bent, style: string, box: number[], width: number[], fall?: number[], upright?: number[]): any;
/** Whether a lying stroke's last leg falls. @param {Bent} bent */
export declare const endsLow: (bent: Bent) => boolean;
/** The room a bent stroke takes of `region`: it runs the region's length, and swings no wider than a
 *  written one does. @param {Bent} bent @param {number[]} region */
export declare function bentRoom(bent: Bent, region: number[]): number[];
/** Where a part held by the 3 stands: in its upper bowl, clear of the legs. @param {number[]} region */
export declare function bentSeat(region: number[]): number[];
/** A bent stroke as a component. @param {any} composer @param {string} key @param {number[]} region
 *  @param {string} [written] */
export declare function bentStrokeParts(composer: any, key: string, region: number[], written?: string): {
    part: any;
    source: any;
    target: any;
    weight: number[];
    native: any;
    origin: any;
}[] | null;
/** The 3, where its cell is no narrower than one is written: in the narrow left of 𭥟 it keeps the
 *  recorded drawing that mirrors the right. @param {any} composer @param {string} key
 *  @param {number[]} region @param {string} [written] */
export declare const bentThreeParts: (composer: any, key: string, region: number[], written?: string) => {
    part: any;
    source: any;
    target: any;
    weight: number[];
    native: any;
    origin: any;
}[] | null;
