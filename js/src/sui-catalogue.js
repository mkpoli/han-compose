// @ts-check
import { suiForms } from './sui-forms.js'

const irgSource = 'IRG N2978 (2026-10-20)'

export const suiFamily = {
  id: 'VR/5902',
  subjects: ['夂', '夊', '攵', '文', '攴'],
  reference: '夂',
  axes: [{
    id: 'shape',
    property: 'outline',
    locus: [{ path: [] }],
    values: suiForms.map(form => form.id),
  }],
  related: [
    { name: 'UCV', id: '92', components: '夂夊', relation: 'component criterion',
      source: irgSource, url: 'https://hc.jsecs.org/irg/iwds/ucv?show=92' },
    { name: 'UCV', id: '194', components: '攵夂文', relation: 'component criterion',
      source: irgSource, url: 'https://hc.jsecs.org/irg/iwds/ucv?show=194' },
    { name: 'UCV', id: '405', components: '攵攴', relation: 'component criterion',
      source: irgSource, url: 'https://hc.jsecs.org/irg/iwds/ucv?show=405' },
  ],
  forms: suiForms.map(({ id, text, aliases }) => ({
    id,
    text,
    ...(aliases.length ? { aliases } : {}),
    traits: { shape: id },
  })),
}
