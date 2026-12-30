// @ts-check
/** The short and projecting lower crossbars of IRG UCV 303. */
export const twentyFamily = {
  id: 'VR/5EFF',
  subjects: ['廿', '龷'],
  reference: '廿',
  axes: [{
    id: 'shape', property: 'outline', locus: [{ path: [] }], values: ['short', 'long'],
  }],
  related: [{
    name: 'UCV', id: '303', components: '廿龷', relation: 'component criterion',
    source: 'IRG N2978 (2026-10-20)', url: 'https://hc.jsecs.org/irg/iwds/ucv?show=303',
  }],
  forms: [
    { id: 'short', text: '廿', traits: { shape: 'short' } },
    { id: 'long', text: '龷', traits: { shape: 'long' } },
  ],
}
