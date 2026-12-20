/** Lower a fitted leaf toward the hook floor while keeping its strokes clear of the bend and tip. */
export declare function lowerHookSeat(frame: any, frameBox: any, inner: any, innerBox: any, seat: any, region: any, floor: any, openStem?: boolean): any;
export declare function fitHookDonor(frame: any, frameBox: any, { part, heightShare }: {
    heightShare: any;
    part: any;
}, seat: any, region: any, outer: any, fontStyle: any): any[] | null;
export declare const isHookCounter: (char: any) => boolean;
export declare function openHookCounters(frame: any, frameBox: any, inner: any, box: any, seat: any, region: any, char: any, fontStyle: any, openStem?: boolean): {
    part: {
        contours: any[];
        box: number[];
    };
    source: any[];
    factor: number;
} | null;
