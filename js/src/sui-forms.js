// @ts-check
/** The five 夂/夊/攵/文/攴 component forms linked by IRG UCV 92, 194, and 405. */
export const suiForms = [
  { id: 'zhi', text: '夂', aliases: ['⼡'], witnesses: ['u5902'] },
  { id: 'sui', text: '夊', aliases: ['⼢'], witnesses: ['u590a'] },
  { id: 'pu', text: '攵', aliases: ['⺙'], witnesses: ['u6535'] },
  { id: 'wen', text: '文', aliases: ['⽂'], witnesses: ['u6587'] },
  { id: 'pu-full', text: '攴', aliases: ['⽁'], witnesses: ['u6534'] },
]

const byName = new Map(suiForms.flatMap(form =>
  [form.id, form.text, ...form.aliases, ...form.witnesses].map(key => /** @type {const} */ ([key, form]))))

/** @param {string} idOrText */
export const resolveSuiForm = idOrText => byName.get(idOrText)
