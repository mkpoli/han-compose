/** The four 巳/己/已/㔾 component forms linked by IRG UCV 120–123. */
export declare const siForms: {
    id: string;
    text: string;
    aliases: string[];
    witnesses: string[];
}[];
/** @param {string} idOrText */
export declare const resolveSiForm: (idOrText: string) => {
    id: string;
    text: string;
    aliases: string[];
    witnesses: string[];
} | undefined;
