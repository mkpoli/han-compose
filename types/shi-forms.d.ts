/** Top-stroke constructions of 礻 (U+793B): slanted dot (`dot`, ⿱丶⿸㇇卜), small vertical stroke (`vertical`, ⿱丨⿸㇇卜), or horizontal bar (`bar`, ⿱一⿸㇇卜). */
export declare const shiTopForms: {
    radical: string;
    id: string;
    text: string;
    component: string;
    aliases: readonly string[];
}[];
/** Top-stroke constructions of 衤 (U+8864): slanted dot (`dot`), small vertical stroke (`vertical`), or horizontal bar (`bar`). */
export declare const yiTopForms: {
    radical: string;
    id: string;
    text: string;
    component: string;
    aliases: readonly string[];
}[];
/** @param {string} idOrText */
export declare const resolveShiTopForm: (idOrText: string) => {
    radical: string;
    id: string;
    text: string;
    component: string;
    aliases: readonly string[];
} | undefined;
