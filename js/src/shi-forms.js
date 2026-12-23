// @ts-check
/** Top-stroke constructions of 礻 (U+793B): slanted dot (`dot`, ⿱丶⿸㇇卜), small vertical stroke (`vertical`, ⿱丨⿸㇇卜), or horizontal bar (`bar`, ⿱一⿸㇇卜). */
export const shiTopForms = [
  { radical: '礻', id: 'dot', text: '&VR-793B-01;', component: '⿱丶⿸㇇卜', aliases: /** @type {readonly string[]} */ (['⿱丶⿸㇇卜']) },
  { radical: '礻', id: 'vertical', text: '&VR-793B-03;', component: '⿱丨⿸㇇卜', aliases: /** @type {readonly string[]} */ (['⿱丨⿸㇇卜']) },
  { radical: '礻', id: 'bar', text: '&VR-793B-02;', component: '⿱一⿸㇇卜', aliases: /** @type {readonly string[]} */ (['⿱一⿸㇇卜']) },
]

/** Top-stroke constructions of 衤 (U+8864): slanted dot (`dot`), small vertical stroke (`vertical`), or horizontal bar (`bar`). */
export const yiTopForms = [
  { radical: '衤', id: 'dot', text: '&VR-8864-01;', component: '衤', aliases: /** @type {readonly string[]} */ ([]) },
  { radical: '衤', id: 'vertical', text: '&VR-8864-03;', component: '衤', aliases: /** @type {readonly string[]} */ ([]) },
  { radical: '衤', id: 'bar', text: '&VR-8864-02;', component: '衤', aliases: /** @type {readonly string[]} */ ([]) },
]

const byName = new Map([
  ...shiTopForms.flatMap(form => [form.id, form.text, ...form.aliases].map(key => /** @type {const} */ ([key, form]))),
  ...yiTopForms.flatMap(form => [form.text, ...form.aliases].map(key => /** @type {const} */ ([key, form]))),
])

/** @param {string} idOrText */
export const resolveShiTopForm = idOrText => byName.get(idOrText)
