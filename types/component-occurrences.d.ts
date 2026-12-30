export type Occurrence = {
    path: number[];
    text: string;
    form: string;
};
export type Span = {
    text: string;
    start: number;
    end: number;
};
/** Expand only the ancestors of a selected site. An explicit choice can force
 * an encoded host open even when its nominal form matches the requested form.
 * @param {Record<string, [string,string,number]>} hosts
 * @param {(text: string) => {id: string, text: string} | undefined} resolve
 * @param {string} label @param {boolean} [explicit] */
export declare function componentOccurrences(hosts: Record<string, [string, string, number]>, resolve: (text: string) => {
    id: string;
    text: string;
} | undefined, label: string, explicit?: boolean): {
    occurrences: (ids: string) => Occurrence[];
    select: (ids: string, path: readonly number[], form: string | null) => string | undefined;
};
