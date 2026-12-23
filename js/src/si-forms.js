// @ts-check
/** The four 巳/己/已/㔾 component forms linked by IRG UCV 120–123. */
export const siForms = [
  { id: 'si', text: '巳', aliases: ['⺒'], witnesses: ['u5df3'] },
  { id: 'ji', text: '己', aliases: ['⼰'], witnesses: ['u5df1'] },
  { id: 'yi', text: '已', aliases: [], witnesses: ['u5df2'] },
  { id: 'jie', text: '㔾', aliases: ['⺋'], witnesses: ['u353e'] },
]

const byName = new Map(siForms.flatMap(form =>
  [form.id, form.text, ...form.aliases, ...form.witnesses].map(key => /** @type {const} */ ([key, form]))))

/** @param {string} idOrText */
export const resolveSiForm = idOrText => byName.get(idOrText)
