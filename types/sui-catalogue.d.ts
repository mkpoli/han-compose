export declare const suiFamily: {
    id: string;
    subjects: string[];
    reference: string;
    axes: {
        id: string;
        property: string;
        locus: {
            path: never[];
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
        aliases?: string[] | undefined;
        traits: {
            shape: string;
        };
    }[];
};
