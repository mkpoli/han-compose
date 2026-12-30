export type ContactSides = {
    top: boolean | null;
    bottom: boolean | null;
    left: boolean | null;
    right: boolean | null;
};
export type ContactSpec = {
    raw: string;
    flags: string[];
    sides: ContactSides;
    vector: string | null;
    boundaries: string[];
    pairs: Array<[number, number]>;
};
/** Whether `text` (without `[@` and `]`) is a valid GA-IDS modifier body. @param {string} text */
export declare function isGAModifier(text: string): boolean;
/**
 * Read a GA-IDS `[@…]` modifier starting at `chars[at]`, returning its inner body (without `[@`
 * and `]`), or `''` if none starts there.
 * @param {string[]} chars
 * @param {number} at
 * @returns {string}
 */
export declare function gaModifierAt(chars: string[], at: number): string;
/**
 * Parse a GA-IDS modifier body (without `[@` and `]`) into a structured contact specification.
 * Returns `null` when `ga` is empty or has no contact flags.
 * @param {string | undefined | null} ga
 * @returns {ContactSpec | null}
 */
export declare function parseContactModifier(ga: string | undefined | null): ContactSpec | null;
