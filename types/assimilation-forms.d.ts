export type EvidenceTier = 'attested' | 'editorial';
export type AssimilationForm = {
    id: string;
    text: string;
    traits: {
        script: string;
    };
    relation: 'assimilation';
    tier: EvidenceTier;
};
export type AssimilationFamily = {
    id: string;
    kind: 'assimilation';
    subjects: string[];
    reference: string;
    axes: {
        id: 'script';
        property: 'assimilation';
        locus: {
            path: number[];
        }[];
        values: string[];
    }[];
    forms: AssimilationForm[];
    sources: string[];
};
/** @type {readonly AssimilationFamily[]} */
export declare const assimilationFamilies: readonly AssimilationFamily[];
/** Assimilation families containing `text`.
 * @param {string} text @returns {readonly AssimilationFamily[]} */
export declare const assimilationFamiliesFor: (text: string) => readonly AssimilationFamily[];
/** Cross-script assimilated counterparts of `text` (excluding `text` itself), for search expansion.
 * @param {string} text @returns {readonly string[]} */
export declare const assimilationEquivalents: (text: string) => readonly string[];
