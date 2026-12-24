/** Whether the description `key` holds a part `style` draws with 戸. @param {string} style @param {string} key */
export declare function holdsFlatDoor(style: string, key: string): boolean;
/** Whether `char`'s glyph can stand for, or lend a part to, the description `key`: one that asks for
 *  戸 takes it only from a glyph that draws 戸. @param {string} style @param {string} key @param {string} char */
export declare const flatDoorAgrees: (style: string, key: string, char: string) => boolean;
