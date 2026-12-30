export declare const CUSTOM_FORMS = "custom-forms.json.gz";
/** Whether a sequence names a component the file may hold: an `&X-NNNNN;` custom component, a CHISE
 *  entity (&CDP-8958;), or a zi.tools stroke chain (#(丿𠃊)) the grammar gives no character. @param {string} text */
export declare function hasCustomComponent(text: string): boolean;
/** A description with each kana zi.tools names a Han component by (リ of ⿰リ帚 for 帰) spelled as that
 *  component, where the component's hosts write it and a Han part stands beside it. A kana beside
 *  no Han part keeps its form (⿱コト is the kana ligature, in ⿰⿱コト帚 too), and so does a kana
 *  where the component is never written or the face has no cut for it. A missing `fontStyle` asks
 *  whether any face can spell it.
 *  @param {string} text @param {string | null} [fontStyle] */
export declare function spellKanaComponents(text: string, fontStyle?: string | null): string;
/** Clear the cached custom-forms read and any cut forms it registered. */
export declare function resetCustomForms(): void;
/**
 * A source over `fallback` that answers the hosts of the components the file holds, in `style`, and
 * names their places in the manifest's host list; everything else is the fallback's. A description
 * that needs none of them still draws when the file cannot be read.
 * @param {{ fallback?: any, load?: () => Promise<any>, style?: string }} options
 */
export declare function customFormsSource({ fallback, load, style }?: {
    fallback?: any;
    load?: () => Promise<any>;
    style?: string;
}): {
    manifest: null;
    readonly layout: any;
    ready: () => any;
    modelFiles: (options: any) => any;
    load: (names: any) => any;
    filesOf: (keys: any, exclude?: any[]) => any;
    store(): {
        manifest: null;
        missing: any;
        readonly layout: any;
        rec: (key: any, needGlyph?: boolean) => any;
        hosts: (key: any, place: any) => any;
        places: (key: any) => any;
        kin: () => any;
        siblings: () => any;
    };
};
