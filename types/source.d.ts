export declare function traitsOf(sequence: any): {
    empty: boolean;
    loose: boolean;
    tangut: boolean;
    bopomofo: boolean;
    seal: boolean;
    sealTemplates: boolean;
    newKorean: boolean;
    shuishu: boolean;
    jurchen: boolean;
    regularLatin: boolean;
    woodblockKatakana: boolean;
    palette: boolean;
    custom: boolean;
    entity: boolean;
    variation: boolean;
};
/** Rendition modes available for `sequence` in `fontStyle`: `['matched', 'native']` when the face
 *  has a paired style overlay for at least one leaf, or `[]` when there is nothing to toggle.
 *  @param {string} sequence @param {string} [fontStyle]
 *  @returns {('matched' | 'native')[]} */
export declare function styleRenditions(sequence: string, fontStyle?: string): ('matched' | 'native')[];
/** A cache key for the traits a source depends on. @param {ReturnType<typeof traitsOf>} traits @param {string} [fontStyle] @param {'matched' | 'native'} [rendition] */
export declare const traitKey: (traits: ReturnType<typeof traitsOf>, fontStyle?: string, rendition?: 'matched' | 'native') => string;
/**
 * The source `sequence` draws from over the export at `base`. `loaders` gives the URL each bundled
 * file is served at, by its path under the package's `data/` (`sources/tangut/outlines.json.gz`),
 * for a page that serves them elsewhere; left out, the page fetches them beside the package.
 * `bundled` draws without the export, as a page does when the export could not be read; `remote`
 * keeps the export even for a sequence bundled outlines would cover, as warming does. `fetch`
 * replaces how the export is read, and `read` how a bundled file is: a page that reads its own assets
 * (a Worker over its deployment's files) answers by path, wherever `loaders` puts them. `exported`
 * is the export's own source (`exportSource`) where the caller keeps one for every sequence it draws
 * from `base`, so the export's files are read once however the sequences differ; how that source
 * reads the export was said when it was built, and `fetch` and `read` here reach the bundled files alone.
 * @param {string} sequence
 * @param {{ base?: string, fontStyle?: string, rendition?: 'matched' | 'native', separate?: boolean, bundled?: boolean, remote?: boolean, loaders?: Record<string, string>, traits?: ReturnType<typeof traitsOf>, exported?: ReturnType<typeof exportSource> | null, fetch?: typeof globalThis.fetch, read?: (path: string, url?: string) => Promise<Response> }} [options]
 */
export declare function sourceFor(sequence: string, { base, fontStyle, rendition, separate, bundled, remote, loaders, traits, exported, fetch: get, read }?: {
    base?: string;
    fontStyle?: string;
    rendition?: 'matched' | 'native';
    separate?: boolean;
    bundled?: boolean;
    remote?: boolean;
    loaders?: Record<string, string>;
    traits?: ReturnType<typeof traitsOf>;
    exported?: ReturnType<typeof exportSource> | null;
    fetch?: typeof globalThis.fetch;
    read?: (path: string, url?: string) => Promise<Response>;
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
/**
 * The export at `base` as a source, its own Unicode fallback reading its shards where the host says
 * they are. A caller drawing many sequences from one export keeps this and hands it to `sourceFor`; one
 * that may not keep it, as a Worker may not between requests, hands it `kept` (`createSource`).
 * @param {string | undefined} base
 * @param {{ loaders?: Record<string, string>, fetch?: typeof globalThis.fetch, read?: (path: string, url?: string) => Promise<Response>, kept?: { get(name: string): any, set(name: string, value: any): unknown } | null }} [options]
 */
export declare function exportSource(base: string | undefined, { loaders, fetch: get, read, kept }?: {
    loaders?: Record<string, string>;
    fetch?: typeof globalThis.fetch;
    read?: (path: string, url?: string) => Promise<Response>;
    kept?: {
        get(name: string): any;
        set(name: string, value: any): unknown;
    } | null;
}): {
    manifest: null;
    readonly layout: any;
    ready(): any;
    modelFiles: (options: any) => any;
    load(names: any): Promise<void>;
    filesOf(keys: any, exclude?: any[]): any;
    store(): {
        manifest: null;
        missing: any;
        readonly layout: any;
        identity: (key: any) => any;
        rec(key: any, needGlyph?: boolean): any;
        hosts: (key: any, place: any) => any;
        places: (key: any) => any;
        kin: () => any;
        siblings: () => any;
    };
};
