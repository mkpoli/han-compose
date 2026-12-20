export declare const silkBottomFamily: {
    id: string;
    subjects: string[];
    reference: string;
    axes: {
        id: string;
        property: string;
        locus: {
            path: number[];
        }[];
        values: string[];
    }[];
    related: {
        name: string;
        id: string;
        components: string;
        relation: string;
        source: string;
        url: string;
    }[];
    forms: {
        id: string;
        text: string;
        component: string;
        witnesses: string[];
        outline: {
            viewBox: string;
            d: string;
        };
        traits: {
            lowerPart: string;
        };
        design: {
            id: string;
            styleReference: string;
        };
        sources: {
            name: string;
            glyph: string;
            regions?: string[];
        }[];
    }[];
};
