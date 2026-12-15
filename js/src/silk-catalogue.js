// @ts-check
import { silkBottomForms } from './silk-forms.js'
import { silkBottomOutline } from './silk-part.js'

const notoRelease = {
  name: 'RegionalDiff', face: 'Noto Serif CJK Regular', edition: '2.003',
  url: 'https://github.com/notofonts/noto-cjk/blob/Serif2.003/Serif/OTC/NotoSerifCJK-Regular.ttc',
  sha256: '5d9c31a059600193c9d7968a998bde886ccdc77e934006ad243b41794c496a7d',
}

/** @type {Record<string, { name: string, glyph: string, regions?: string[] }[]>} */
const formSources = {
  small: [{ ...notoRelease, name: 'RegionalDiff', glyph: 'u5c0f', regions: ['TC', 'HK', 'KR'] }],
  straight: [{ ...notoRelease, name: 'RegionalDiff', glyph: 'u21b54', regions: ['JP', 'SC'] }],
  dots: [{ ...notoRelease, name: 'RegionalDiff', glyph: 'u7cf9', regions: ['SC', 'TC', 'HK', 'VN'] }],
}

export const silkBottomFamily = {
  id: 'VR/7CF9',
  subjects: ['糹', '糸'],
  reference: '⿱幺小',
  axes: [{
    id: 'lowerPart',
    property: 'construction',
    locus: [{ path: [1] }],
    values: silkBottomForms.map(form => form.id),
  }],
  related: [
    { name: 'UCV', id: '46', components: '糸糹', relation: 'component criterion',
      source: 'IRG N2978 (2026-10-20)', url: 'https://hc.jsecs.org/irg/iwds/ucv?show=46' },
    { name: 'UCV', id: '28', components: '𡭔⺌', relation: 'component criterion',
      source: 'IRG N2978 (2026-10-20)', url: 'https://hc.jsecs.org/irg/iwds/ucv?show=28' },
  ],
  forms: silkBottomForms.map(({ id, text, component, witnesses }) => ({
    id,
    text: `⿱幺${text}`,
    component,
    witnesses,
    outline: silkBottomOutline(id),
    traits: { lowerPart: id },
    design: { id: `VR/7CF9/${id}`, styleReference: notoRelease.url },
    sources: formSources[id] ?? [],
  })),
}
