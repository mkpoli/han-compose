/** How the stem of 告 (U+544A) ends: on its lower bar (`plain`), below the bar and clear of 口 (`gap`), or on 口 (`joined`). UCV 70. */
export declare const gaoForms: readonly [{
    readonly id: 'plain';
    readonly text: '&VR-544A-01;';
    readonly component: '告';
}, {
    readonly id: 'gap';
    readonly text: '&VR-544A-02;';
    readonly component: '吿';
}, {
    readonly id: 'joined';
    readonly text: '&VR-544A-03;';
    readonly component: '吿';
}];
/** @param {unknown} text @returns {(typeof gaoForms)[number] | undefined} */
export declare const resolveGaoForm: (text: unknown) => (typeof gaoForms)[number] | undefined;
