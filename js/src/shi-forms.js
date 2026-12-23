// @ts-check
/** One choice per top-stroke construction of 礻 (U+793B): dotted top (`dot`) or horizontal-bar top (`bar`, ⿱一⿸㇇卜). */
export const shiTopForms = [
  { id: 'dot', text: '&VR-793B-01;', component: '礻', aliases: /** @type {readonly string[]} */ ([]) },
  { id: 'bar', text: '&VR-793B-02;', component: '⿱一⿸㇇卜', aliases: /** @type {readonly string[]} */ (['⿱一⿸㇇卜']) },
]

const byName = new Map(shiTopForms.flatMap(form =>
  [form.id, form.text, ...form.aliases].map(key => /** @type {const} */ ([key, form]))))

/** @param {string} idOrText */
export const resolveShiTopForm = idOrText => byName.get(idOrText)
