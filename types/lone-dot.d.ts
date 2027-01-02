/** Parts approved for corner-dot reseating; other held parts (e.g. 惠, 土, 庸) remain on the default path. */
export declare const DOT_HELD_PARTS: Set<string>;
/** The sizes and clearances tried in turn, as shares of a dot's own size and of the cell. */
export declare const TRIES: number[][];
/** Tighter reach used on the first pass so full-size dots land in a consistent corner across faces. */
export declare const TIGHT_REACH = 0.11;
/** The shares of the cell's width the other part is given in turn, until a dot fits beside it. */
export declare const WIDTHS: number[];
/** The grid a dot is seated on, and the one its own shape is read on. */
export declare const SEAT_GRID = 96, SHAPE_GRID = 24;
/** Whether `op` holds a dot at a corner of the part before it. */
export declare const holdsDot: (op: any) => boolean;
/** Whether the part in `box` was made smaller than the same part standing alone (`full`). */
export declare const squeezed: (box: any, full: any) => boolean;
/** The cell a part beside a dot is drawn in at `share` of the width, the dot's side left free. */
export declare const narrowed: (op: any, region: any, share: any) => any[];
/** Whether two inks on `SEAT_GRID` come within two cells of each other. */
export declare const touching: (one: any, two: any) => any;
/** Whether the middle of `box` is on its operator's side of the cell. */
export declare function onSide(op: any, box: any, region: any): boolean;
/** Whether a dot in `box` is of a dot's size and on its operator's side of the cell. */
export declare const wellSeated: (op: any, box: any, region: any) => boolean;
/** The box in `region` for a dot of the proportions of `source`, `shape` its ink on `SHAPE_GRID`: as near as it
 *  can stand to `near` (the operator's spot without one), clear of `ink`, the other part's on `SEAT_GRID`.
 *  Null where no dot fits. */
export declare function dotSeat(op: any, ink: any, shape: any, source: any, region: any, { near, last, tries, reach }?: {
    last?: boolean | undefined;
    near?: null | undefined;
    reach?: null | undefined;
    tries?: null | undefined;
}): any[] | null;
/** Redraws the placed `dot` from the face's own (`own`, inked over `source`, `ink` its density) in `target`. */
export declare function seatLoneDot(dot: any, own: any, source: any, target: any, ink: any, balances: any): void;
/** Legacy ⿺ oversized-dot redraw for held parts outside `DOT_HELD_PARTS`. */
export declare function seatLegacyLoneDot(parts: any, own: any, source: any, drawn: any, region: any, ink: any, balances: any): void;
