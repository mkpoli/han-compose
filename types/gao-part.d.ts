export type Stem = {
    left: number;
    right: number;
    barTop: number;
    barFoot: number;
    mouth: number;
    inner: number;
};
export type Edge = [light: number, heavy: number];
/** `part`, a cut of 告, with the stem the form asks for; null where the cut does not draw the
 *  stem stopping on the bar and so lends no form.
 *  @param {any} part @param {string} id @param {string} style */
export declare function gaoStem(part: any, id: string, style: string): any;
