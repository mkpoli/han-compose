/** The 夂/夊/攵/文/攴 component forms linked by IRG UCV 92, 194, and 405, including hooked 夊 (&VR-5902-02;) and hooked 文 (&VR-5902-06;). */
export declare const suiForms: {
    id: string;
    text: string;
    aliases: string[];
    witnesses: string[];
}[];
/** @param {string} idOrText */
export declare const resolveSuiForm: (idOrText: string) => {
    id: string;
    text: string;
    aliases: string[];
    witnesses: string[];
} | undefined;
