export declare function hookFloor(glyph: any, stemOnly?: boolean, bodyShare?: number): any;
/**
 * `hook` with the stems its body was pressed out of drawn `lift` of the way to the heavy master
 * across x, inside the footprint it had. The bay gives up what the stem beside it grows by.
 * @param {{ part: any, room: number[] }} hook
 * @param {number} lift
 * @param {number} share The share of its width the body was pressed to.
 * @param {number} growth How far the stem beside the bay moves into it.
 */
export declare function liftHookStems(hook: {
    part: any;
    room: number[];
}, lift: number, share: number, growth: number): {
    part: {
        contours: any[];
        box: number[];
    };
    room: number[];
};
