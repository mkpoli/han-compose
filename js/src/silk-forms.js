// @ts-check
/** One choice per construction of the lower part of 糹/糸: hooked 小, hookless 𡭔 (U+21B54), or three dots ({86}). */
export const silkBottomForms = [
  { id: 'small', text: '&VR-7CF9-01;', component: '小', witnesses: ['u7cf8', 'u5c0f'] },
  { id: 'straight', text: '&VR-7CF9-02;', component: '𡭔', witnesses: ['u21b54'] },
  { id: 'dots', text: '&VR-7CF9-03;', component: '{86}', witnesses: ['u7cf9'] },
]

const byName = new Map(silkBottomForms.flatMap(form =>
  [form.id, form.text].map(key => /** @type {const} */ ([key, form]))))

/** @param {string} idOrText */
export const resolveSilkBottomForm = idOrText => byName.get(idOrText)
