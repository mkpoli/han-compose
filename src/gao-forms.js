// @ts-check
/** How the stem of 告 (U+544A) ends: on its lower bar (`plain`), below the bar and clear of 口 (`gap`), or on 口 (`joined`). UCV 70. */
export const gaoForms = /** @type {const} */ ([
  { id: 'plain', text: '&VR-544A-01;', component: '告' },
  { id: 'gap', text: '&VR-544A-02;', component: '吿' },
  { id: 'joined', text: '&VR-544A-03;', component: '吿' }
])

const byText = new Map(gaoForms.map((form) => /** @type {const} */ ([form.text, form])))

/** @param {unknown} text @returns {(typeof gaoForms)[number] | undefined} */
export const resolveGaoForm = (text) =>
  typeof text === 'string' ? byText.get(/** @type {any} */ (text)) : undefined
