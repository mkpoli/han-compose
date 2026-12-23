// @ts-check
import { siForms } from './si-forms.js'

const irgSource = 'IRG N2978 (2026-10-20)'

export const siFamily = {
  id: 'VR/5DF1',
  subjects: ['巳', '己', '已', '㔾'],
  reference: '巳',
  axes: [{
    id: 'shape',
    property: 'outline',
    locus: [{ path: [] }],
    values: siForms.map(form => form.id),
  }],
  related: [
    { name: 'UCV', id: '120', components: '己㔾', relation: 'component criterion',
      source: irgSource, url: 'https://hc.jsecs.org/irg/iwds/ucv?show=120' },
    { name: 'UCV', id: '121', components: '己巳', relation: 'component criterion',
      source: irgSource, url: 'https://hc.jsecs.org/irg/iwds/ucv?show=121' },
    { name: 'UCV', id: '122', components: '己已', relation: 'component criterion',
      source: irgSource, url: 'https://hc.jsecs.org/irg/iwds/ucv?show=122' },
    { name: 'UCV', id: '123', components: '巳㔾', relation: 'component criterion',
      source: irgSource, url: 'https://hc.jsecs.org/irg/iwds/ucv?show=123' },
  ],
  forms: siForms.map(({ id, text, aliases }) => ({
    id,
    text,
    ...(aliases.length ? { aliases } : {}),
    traits: { shape: id },
  })),
}
