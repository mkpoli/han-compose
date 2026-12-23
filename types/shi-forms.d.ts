/** One choice per top-stroke construction of 礻 (U+793B): dotted top (`dot`) or horizontal-bar top (`bar`, ⿱一⿸㇇卜). */
export declare const shiTopForms: {
    id: string;
    text: string;
    component: string;
    aliases: readonly string[];
}[];
/** @param {string} idOrText */
export declare const resolveShiTopForm: (idOrText: string) => {
    id: string;
    text: string;
    component: string;
    aliases: readonly string[];
} | undefined;
