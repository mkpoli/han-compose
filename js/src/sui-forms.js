// @ts-check
/** The 夂/夊/攵/文/攴 component forms linked by IRG UCV 92, 194, and 405, including hooked 夊 (&VR-5902-02;) and hooked 文 (&VR-5902-06;). */
export const suiForms = [
  { id: 'zhi', text: '夂', aliases: ['⼡'], witnesses: ['u5902'] },
  { id: 'sui', text: '夊', aliases: ['⼢'], witnesses: ['u590a'] },
  { id: 'sui-hooked', text: '&VR-5902-02;', aliases: [], witnesses: ['u590a-j'] },
  { id: 'pu', text: '攵', aliases: ['⺙'], witnesses: ['u6535'] },
  { id: 'wen', text: '文', aliases: ['⽂'], witnesses: ['u6587'] },
  { id: 'wen-hooked', text: '&VR-5902-06;', aliases: [], witnesses: ['u6587-j'] },
  { id: 'pu-full', text: '攴', aliases: ['⽁'], witnesses: ['u6534'] },
]

const byName = new Map(suiForms.flatMap(form =>
  [form.id, form.text, ...form.aliases, ...form.witnesses].map(key => /** @type {const} */ ([key, form]))))

/** @param {string} idOrText */
export const resolveSuiForm = idOrText => byName.get(idOrText)
