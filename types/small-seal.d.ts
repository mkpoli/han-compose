export declare const hasSmallSeal: (text: any) => boolean;
export declare const hasSmallSealTemplate: (text: any) => boolean;
export declare const hasBundledSmallSealTemplate: (key: any) => boolean;
declare const loadOutlines: () => Promise<any>;
declare const loadTemplates: () => Promise<any>;
export declare function smallSealSource({ load, fallback }?: {
    fallback?: null | undefined;
    load?: typeof loadOutlines | undefined;
}): {
    manifest: null;
    readonly layout: any;
    ready(): any;
    modelFiles: (options: any) => any;
    load: (names: any) => any;
    filesOf: (keys: any, exclude?: any[]) => any;
    store(): {
        manifest: null;
        missing: any;
        readonly layout: any;
        identity: (key: any) => any;
        rec: (key: any, needGlyph?: boolean) => any;
        hosts: (key: any, place: any) => any;
        places: (key: any) => any;
        kin: () => any;
        siblings: () => any;
    };
};
export declare function smallSealTemplatesSource({ load, fallback }?: {
    fallback?: null | undefined;
    load?: typeof loadTemplates | undefined;
}): {
    manifest: null;
    readonly layout: any;
    ready(): any;
    modelFiles: (options: any) => any;
    load: (names: any) => any;
    filesOf: (keys: any, exclude?: any[]) => any;
    store(): {
        manifest: null;
        missing: any;
        readonly layout: any;
        identity: (key: any) => any;
        rec: (key: any, needGlyph?: boolean) => any;
        hosts: (key: any, place: any) => any;
        places: (key: any) => any;
        kin: () => any;
        siblings: () => any;
    };
};
export {};
