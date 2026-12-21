// @ts-check
import clipper from 'clipper-lib'
import constants from './constants.json' with { type: 'json' }
import decomposeCuts from './yao-decompose-cuts.json' with { type: 'json' }
import hostsIndex from './yao-hosts.json' with { type: 'json' }
import { ASCENT, derived, fill, fitted, makePart, partInk, pathRings, placed, pointsBox, rings, svgPath, union, windingOf, wound } from './geometry.js'
import { prepareWeight } from './mix-contours.js'
import { tokens } from './tokens.js'
import { arity, splitToneMarks } from './tree.js'
import { svgPart, yaoPart } from './u26201-part.js'
import { resolveYaoForm, u26201Forms } from './yao-forms.js'
import { yaoDecomposition, yaoOccurrences } from './yao-occurrences.js'
import { resolveSilkBottomForm, silkBottomForms } from './silk-forms.js'
import { silkBottomPart } from './silk-part.js'
import { silkOccurrences } from './silk-occurrences.js'
import silkYaoEnv from './silk-yao-env.json' with { type: 'json' }

/** @typedef {{ yCut: number, stemX0: number, stemX1: number }} StemCut */
/** @typedef {{ indices: number[], box: number[], score: number, rawScore: number, stemCut?: StemCut }} YaoGroup */
/** @typedef {{ index: number, path: number[], formId: string }} SiteEdit */
/** @typedef {{ host: string, paths: number[][], edits: SiteEdit[], bottomEdits: SiteEdit[] }} CollapsedYaoHost */

/** @type {Record<string, [string, string, number]>} */
const hostDescriptions = /** @type {any} */ (hostsIndex.descriptions)
const variantTokens = u26201Forms.flatMap(form => [form.text, ...form.aliases])
const silkBottomTokens = silkBottomForms.map(form => form.text)

/** Fast check before parsing whether a sequence contains any explicit 幺 variant token.
 * @param {string} text */
export function containsYaoVariant(text) {
  for (const token of variantTokens) if (text.includes(token)) return true
  return false
}

/** Fast check before parsing whether a sequence contains any explicit 糹/糸 lower-part variant token.
 * @param {string} text */
export function containsSilkBottomVariant(text) {
  for (const token of silkBottomTokens) if (text.includes(token)) return true
  return false
}

/** Lazily built reverse index from documented IDS expansion to its canonical single-character host.
 * @type {Map<string, string> | null} */
let reverseHosts = null
function hostByExpansion() {
  if (reverseHosts) return reverseHosts
  reverseHosts = new Map()
  for (const [ch, [ids]] of Object.entries(hostDescriptions)) {
    const single = [...ch].length === 1
    if (!single && !/^\{[0-9]+\}$/.test(ch)) continue
    const prev = reverseHosts.get(ids)
    // Prefer single BMP code points if two keys share one documented decomposition.
    if (!prev || (single && ([...prev].length !== 1 || /** @type {number} */ (ch.codePointAt(0)) < /** @type {number} */ (prev.codePointAt(0))))) {
      reverseHosts.set(ids, ch)
    }
  }
  return reverseHosts
}

const NUMBERED_ALIAS = /^&X-0*([0-9]{1,4});$/
const SILK_BOT = '\uE000'
const SILK_NODE = '\uE001'
/** Normalize a single token back to plain 幺 / {n} / SILK_BOT for reverse host lookup.
 * @param {string} token */
function normalizeLeaf(token) {
  if (resolveYaoForm(token)) return '幺'
  if (resolveSilkBottomForm(token)) return SILK_BOT
  const numbered = NUMBERED_ALIAS.exec(token)
  return numbered ? `{${numbered[1]}}` : token
}

/** Parse `text` into a lightweight tree and collapse every subtree bottom-up to its documented host.
 * @param {string} text @param {((seq: string) => string | null) | null} [lookupEncoded]
 * @returns {{ key: string, hosts: Set<string> } | null} */
function collapseTree(text, lookupEncoded = null) {
  const list = tokens(text)
  if (!list.length) return null
  const byIds = hostByExpansion()
  const hosts = new Set()
  let at = 0
  /** Expand each child's candidate set (at most 2 per SILK_NODE) into matched host candidates.
   * Plain 糹 (not edited by VR/7CF9) is never substituted, keeping VR/5E7A collapsing exact.
   * @param {string} op @param {string[][]} childOptions @returns {string[]} */
  const lookupSeq = (op, childOptions) => {
    /** @type {string[]} */
    const out = []
    const seen = new Set()
    const add = (/** @type {string} */ k) => { if (!seen.has(k)) { seen.add(k); out.push(k) } }
    /** @type {string[]} */
    const picked = []
    /** @param {number} idx */
    const walk = idx => {
      if (idx === childOptions.length) {
        const seq = op + picked.join('')
        const found = byIds.get(seq) ?? lookupEncoded?.(seq) ?? null
        if (found) {
          if ([...found].length === 1) hosts.add(found)
          add(found)
        }
        return
      }
      for (const opt of childOptions[idx]) {
        if (opt === SILK_NODE) {
          picked.push('糹')
          walk(idx + 1)
          picked.pop()
          picked.push('糸')
          walk(idx + 1)
          picked.pop()
        } else {
          picked.push(opt)
          walk(idx + 1)
          picked.pop()
        }
      }
    }
    walk(0)
    if (out.length) return out
    return [op + childOptions.map(opts => (opts[0] === SILK_NODE ? '糹' : opts[0])).join('')]
  }
  /** @returns {string[] | null} */
  function read() {
    if (at >= list.length) return null
    const tok = list[at++]
    const count = arity(tok.text)
    if (count > 0) {
      /** @type {string[][]} */
      const children = []
      for (let i = 0; i < count; i++) {
        const child = read()
        if (child === null) return null
        children.push(child)
      }
      if (tok.text === '⿱' && children.length === 2 && children[0].includes('幺') && children[1].includes(SILK_BOT)) {
        hosts.add('糹')
        hosts.add('糸')
        return [SILK_NODE]
      }
      return lookupSeq(tok.text, children)
    }
    const { rest, tones } = splitToneMarks(tok.text)
    if (tones) return null
    const norm = normalizeLeaf(rest)
    if (norm === '幺') hosts.add('幺')
    return [norm]
  }
  const keys = read()
  if (keys === null || at !== list.length) return null
  const resolved = keys.map(k => (k === SILK_NODE ? (text.includes('&VR-7CF9-03;') ? '糹' : '糸') : k))
  const single = resolved.find(k => [...k].length === 1) ?? resolved[0]
  return { key: single, hosts }
}

/** Collect every documented host character (including `幺`) that any subtree of `text` collapses to,
 * so the loader can prefetch their native glyph shards in the initial pass.
 * @param {string} text @returns {string[]} */
export function collectYaoHosts(text) {
  if (!containsYaoVariant(text) && !containsSilkBottomVariant(text)) return []
  const collapsed = collapseTree(text)
  return collapsed ? [...collapsed.hosts] : ['幺']
}

/** If `text` is an edited spelling of an encoded host character `H`, recover `H` and each edited 幺
 * and/or 糹/糸 lower-part site's occurrence index, path, and canonical form ID.
 * @param {string} text @param {((seq: string) => string | null) | null} [lookupEncoded]
 * @returns {CollapsedYaoHost | null} */
export function collapseYaoHost(text, lookupEncoded = null) {
  if (!containsYaoVariant(text) && !containsSilkBottomVariant(text)) return null
  const collapsed = collapseTree(text, lookupEncoded)
  if (!collapsed || [...collapsed.key].length !== 1) return null
  const host = collapsed.key
  const hostSites = yaoOccurrences(host)
  const textSites = yaoOccurrences(text)
  if (!hostSites.length || hostSites.length !== textSites.length) return null
  /** @type {SiteEdit[]} */
  const edits = []
  for (let i = 0; i < hostSites.length; i++) {
    const a = hostSites[i].path, b = textSites[i].path
    if (a.length !== b.length || !a.every((v, k) => v === b[k])) return null
    const formId = textSites[i].form
    if (formId) edits.push({ index: i, path: a, formId })
  }
  /** @type {SiteEdit[]} */
  const bottomEdits = []
  if (containsSilkBottomVariant(text)) {
    const silkSites = silkOccurrences(text)
    for (const site of silkSites) {
      if (!site.form || !site.path.length) continue
      const yaoPath = [...site.path.slice(0, -1), 0]
      const idx = hostSites.findIndex(s => s.path.length === yaoPath.length && s.path.every((v, k) => v === yaoPath[k]))
      if (idx < 0) return null
      bottomEdits.push({ index: idx, path: site.path, formId: site.form })
    }
  }
  if (!edits.length && !bottomEdits.length) return null
  return { host, paths: hostSites.map(s => s.path), edits, bottomEdits }
}

const GRID = 16
/** @param {number[]} b */
const boxWidth = b => b[2] - b[0]
/** @param {number[]} b */
const boxHeight = b => b[3] - b[1]

/** @param {any[]} contours @param {number[]} box */
function maskOfContours(contours, box) {
  return fill(rings(contours, contours.map(c => c.light), 4), GRID, box)
}
/** @param {Uint8Array} a @param {Uint8Array} b */
function iou(a, b) {
  let inter = 0, uni = 0
  for (let i = 0; i < a.length; i++) {
    if (a[i] && b[i]) inter++
    if (a[i] || b[i]) uni++
  }
  return uni ? inter / uni : 0
}
/** @param {Uint8Array} m */
function dilate(m) {
  const out = new Uint8Array(m.length)
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) {
    let v = 0
    for (let dy = -1; dy <= 1 && !v; dy++) for (let dx = -1; dx <= 1 && !v; dx++) {
      const nx = x + dx, ny = y + dy
      if (nx >= 0 && nx < GRID && ny >= 0 && ny < GRID && m[ny * GRID + nx]) v = 1
    }
    out[y * GRID + x] = v
  }
  return out
}
/** @param {Uint8Array} a @param {Uint8Array} b */
function softScore(a, b) {
  const da = dilate(a), db = dilate(b)
  let hitA = 0, cntA = 0, hitB = 0, cntB = 0
  for (let i = 0; i < a.length; i++) {
    if (a[i]) { cntA++; if (db[i]) hitA++ }
    if (b[i]) { cntB++; if (da[i]) hitB++ }
  }
  const p = cntA ? hitA / cntA : 0, r = cntB ? hitB / cntB : 0
  return (p + r ? 2 * p * r / (p + r) : 0) * 0.55 + iou(a, b) * 0.45
}

/** @type {Uint8Array[] | null} */
let yaoTemplates = null
function templates() {
  if (!yaoTemplates) {
    yaoTemplates = ['detached', 'folded', 'returning'].map(id => {
      const p = yaoPart(id)
      return maskOfContours(p.contours, p.box)
    })
  }
  return yaoTemplates
}
/** @type {WeakMap<object, Uint8Array>} */
const nativeYaoMasks = new WeakMap()
/** @param {{ contours: any[], box: number[] } | null | undefined} nativeYao */
function extraTemplatesFor(nativeYao) {
  if (!nativeYao?.contours?.length || !nativeYao.box) return []
  let mask = nativeYaoMasks.get(nativeYao)
  if (!mask) {
    mask = maskOfContours(nativeYao.contours, nativeYao.box)
    nativeYaoMasks.set(nativeYao, mask)
  }
  return [mask]
}
/** @param {any[]} contours @param {number[]} box @param {Uint8Array[]} [extra] */
function scoreYao(contours, box, extra = []) {
  const mask = maskOfContours(contours, box)
  let best = 0
  for (const t of templates()) { const s = softScore(mask, t); if (s > best) best = s }
  for (const t of extra) { const s = softScore(mask, t); if (s > best) best = s }
  return best
}

/** Signed polygon area of a flat `[x0, y0, ...]` ring (positive = CCW in y-up coordinates).
 * @param {number[]} flat */
function signedArea(flat) {
  let sum = 0
  for (let i = 0; i < flat.length; i += 2) {
    const j = (i + 2) % flat.length
    sum += flat[i] * flat[j + 1] - flat[j] * flat[i + 1]
  }
  return sum / 2
}

/** Detect a fused `幺 + 丨` contour (such as Japanese/brush `糸` or `系` where `幺`'s lower bar
 * merges into the vertical stem of `小`), returning the junction cut above the stem and the upper
 * `幺` bounding box when the upper slice strongly matches `幺`.
 * @param {any} contour @param {number[]} box @param {Uint8Array[]} extraTemplates @param {number} wholeScore
 * @returns {{ box: number[], score: number, stemCut: StemCut } | null} */
function detectStemCut(contour, box, extraTemplates, wholeScore) {
  const [x0, y0, x1, y1] = box
  const w = x1 - x0, h = y1 - y0
  if (w < 130 || h < 220) return null
  const H = 64
  const m = fill(rings([contour], [contour.light], 4), H, box)
  /** @type {{ span: number, minX: number, maxX: number }[]} */
  const spans = Array.from({ length: H })
  for (let r = 0; r < H; r++) {
    let minX = H, maxX = -1
    for (let x = 0; x < H; x++) if (m[r * H + x]) { if (x < minX) minX = x; if (x > maxX) maxX = x }
    spans[r] = maxX >= 0
      ? { span: (maxX - minX + 1) / H, minX: minX / H, maxX: (maxX + 1) / H }
      : { span: 0, minX: 1, maxX: 0 }
  }
  let stemRows = 0, cutR = -1
  for (let r = H - 2; r >= Math.floor(H * 0.40); r--) {
    const s = spans[r]
    const inBottomHook = r > H * 0.82
    if (s.span > 0 && s.span < 0.36 && s.minX > 0.14 && s.maxX < 0.86) {
      stemRows++
    } else if (stemRows >= 6 && s.span >= 0.45) {
      cutR = r + 1
      break
    } else if (!inBottomHook && s.span >= 0.45) {
      break
    }
  }
  if (cutR < 0) return null
  const yCut = y1 - (cutR / H) * h
  const stemFrac = (yCut - y0) / h
  if (stemFrac < 0.18 || stemFrac > 0.54) return null
  const upperBox = [x0, yCut, x1, y1]
  const upperH = y1 - yCut
  if (upperH < 120 || w / upperH < 0.24 || w / upperH > 2.4) return null
  const upperScore = scoreYao([contour], upperBox, extraTemplates)
  if (upperScore < 0.54 || upperScore <= wholeScore + 0.06) return null
  // Measure the clean vertical stem's horizontal bounds just below the junction.
  let sx0 = 1, sx1 = 0
  const sampleEnd = Math.min(Math.floor(H * 0.82), cutR + 14)
  for (let r = Math.min(H - 2, cutR + 2); r <= sampleEnd; r++) {
    const s = spans[r]
    if (s.span > 0 && s.span < 0.36) {
      if (s.minX < sx0) sx0 = s.minX
      if (s.maxX > sx1) sx1 = s.maxX
    }
  }
  if (sx0 >= sx1) { sx0 = 0.38; sx1 = 0.62 }
  return {
    box: upperBox,
    score: upperScore,
    stemCut: { yCut, stemX0: x0 + sx0 * w, stemX1: x0 + sx1 * w },
  }
}

/** Detect up to `expectedCount` 幺 contour groups in `part` (handles both stroke-separated and merged fonts).
 * @param {{ contours: any[], box: number[] }} part @param {number} expectedCount
 * @param {{ nativeYao?: { contours: any[], box: number[] } | null, sites?: { center: [number, number], hasBelow: boolean }[] }} [opts]
 * @returns {YaoGroup[]} */
export function findYaoGroups(part, expectedCount, opts = {}) {
  const extraTemplates = extraTemplatesFor(opts.nativeYao)
  const sites = opts.sites ?? []
  const boxes = part.contours.map(c => pointsBox(c.light))
  const cRings = part.contours.map(c => rings([c], [c.light], 4))
  // Identify inner counter/hole contours (odd polygon-nesting depth with opposite winding to their
  // immediate enclosing contour) so holes inside 口/白/日 are never mistaken for 幺, while keeping
  // islands inside enclosures like 囗 (even depth) and parts inside concave bays (辶/匚) eligible.
  const pointInRing = (/** @type {number} */ px, /** @type {number} */ py, /** @type {number[]} */ flat) => {
    let inside = false
    for (let i = 0, j = flat.length - 2; i < flat.length; j = i, i += 2) {
      const xi = flat[i], yi = flat[i + 1], xj = flat[j], yj = flat[j + 1]
      if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside
    }
    return inside
  }
  const areas = cRings.map(r => (r[0] ? signedArea(r[0]) : 0))
  const holeParent = boxes.map((b, i) => {
    const ring = cRings[i]?.[0]
    if (!ring || ring.length < 6 || !areas[i]) return -1
    const px = ring[0], py = ring[1], ai = Math.abs(areas[i])
    let depth = 0, parent = -1, parentAbs = Infinity
    for (let p = 0; p < boxes.length; p++) {
      if (p === i || Math.abs(areas[p]) <= ai) continue
      const bp = boxes[p]
      if (b[0] < bp[0] || b[2] > bp[2] || b[1] < bp[1] || b[3] > bp[3]) continue
      const pr = cRings[p]?.[0]
      if (!pr || pr.length < 6 || !pointInRing(px, py, pr)) continue
      depth++
      if (Math.abs(areas[p]) < parentAbs) { parentAbs = Math.abs(areas[p]); parent = p }
    }
    return depth % 2 === 1 && parent >= 0 && areas[parent] * areas[i] < 0 ? parent : -1
  })
  const isHole = holeParent.map(p => p >= 0)
  const M = 96
  const cMasks = cRings.map(r => fill(r, M, part.box))
  /** @param {number} i @param {number} j */
  const touches = (i, j) => {
    const a = boxes[i], b = boxes[j]
    if (a[2] < b[0] - 8 || b[2] < a[0] - 8 || a[3] < b[1] - 8 || b[3] < a[1] - 8) return false
    const ma = cMasks[i], mb = cMasks[j]
    for (let k = 0; k < ma.length; k++) if (ma[k] && mb[k]) return true
    return false
  }
  // A wide horizontal crossbar (such as 亠's 一 in 牽 or 玄) separates contours strictly above it from 幺 below.
  /** @param {number[]} bi @param {number[]} bj */
  const hasBarrierBetween = (bi, bj) => {
    const cx = (bj[0] + bj[2]) / 2
    for (let k = 0; k < boxes.length; k++) {
      const bk = boxes[k]
      if (boxWidth(bk) > 450 && boxWidth(bk) > boxHeight(bk) * 4 &&
          bk[0] < cx && bk[2] > cx && bk[1] >= bi[1] && bk[3] <= bj[3] &&
          bk[1] > (bi[1] + bj[3]) / 2 && bj[1] >= bk[1] - 10) return true
    }
    return false
  }
  /** Absorb any touching contour inside the 幺 envelope without pulling in tall stems (小's 丨) or wide bars (亠/冖).
   * @param {number[]} idxs */
  const absorbTouching = idxs => {
    const set = new Set(idxs)
    let changed = true
    while (changed && set.size < 6) {
      changed = false
      const curBox = union([...set].map(i => boxes[i]))
      const cw = boxWidth(curBox), ch = boxHeight(curBox)
      for (let k = 0; k < boxes.length; k++) {
        if (set.has(k) || isHole[k]) continue
        const bk = boxes[k]
        let hits = false
        for (const u of set) if (touches(u, k)) { hits = true; break }
        if (!hits) continue
        if (bk[1] < curBox[1] - Math.max(ch * 0.14, 30)) continue
        if (bk[3] > curBox[3] + Math.max(ch * 0.10, 25)) continue
        if (boxWidth(bk) > cw * 1.05 && boxHeight(bk) < ch * 0.35) continue
        const nextBox = union([curBox, bk])
        if (boxWidth(nextBox) > cw * 1.55 || boxHeight(nextBox) > ch * 1.15) continue
        const before = scoreYao([...set].map(i => part.contours[i]), curBox, extraTemplates)
        const after = scoreYao([...set, k].map(i => part.contours[i]), nextBox, extraTemplates)
        if (after >= before - 0.10 && after >= 0.54) { set.add(k); changed = true }
      }
    }
    return [...set].sort((a, b) => a - b)
  }

  const fw = boxWidth(part.box) || 1, fh = boxHeight(part.box) || 1
  /** When expected site geometry is known, keep candidates that match at least one expected site.
   * @param {number[]} box @param {boolean} isStemCut */
  const fitsAnySite = (box, isStemCut) => {
    if (!sites.length) return true
    const ax = ((box[0] + box[2]) / 2 - part.box[0]) / fw
    const ay = ((box[1] + box[3]) / 2 - part.box[1]) / fh
    return sites.some(s => (!isStemCut || s.hasBelow) && Math.hypot(ax - s.center[0], ay - s.center[1]) <= 0.45)
  }

  /** @type {YaoGroup[]} */
  const candidates = []
  const seen = new Set()
  /** @param {number[]} idxs @param {boolean} [doAbsorb] */
  const consider = (idxs, doAbsorb = true) => {
    const base = doAbsorb ? absorbTouching(idxs) : [...new Set(idxs)]
    const withHoles = new Set(base.filter(k => !isHole[k]))
    for (let k = 0; k < boxes.length; k++) if (isHole[k] && withHoles.has(holeParent[k])) withHoles.add(k)
    const finalIdxs = [...withHoles].sort((a, b) => a - b)
    if (!finalIdxs.length || finalIdxs.length > 6) return
    const key = finalIdxs.join(',')
    if (seen.has(key)) return
    seen.add(key)
    const box = union(finalIdxs.map(i => boxes[i]))
    const w = boxWidth(box), h = boxHeight(box)
    if (w < 60 || h < 100) return
    const aspect = w / h
    if (aspect < 0.20 || aspect > 3.8) return
    // Penalize leaving a touching inner stroke orphaned inside the candidate envelope.
    let orphaned = 0
    const set = new Set(finalIdxs)
    for (let k = 0; k < boxes.length; k++) {
      if (set.has(k) || isHole[k]) continue
      const bk = boxes[k]
      if (bk[0] >= box[0] - w * 0.2 && bk[2] <= box[2] + w * 0.2 &&
          bk[1] >= box[1] - Math.max(h * 0.14, 30) && bk[3] <= box[3] + Math.max(h * 0.10, 25) &&
          !(boxWidth(bk) > w * 1.05 && boxHeight(bk) < h * 0.35)) {
        for (const u of set) if (touches(u, k)) { orphaned++; break }
      }
    }
    const rawScore = scoreYao(finalIdxs.map(i => part.contours[i]), box, extraTemplates)
    const score = rawScore - orphaned * 0.06 + (finalIdxs.length === 5 ? 0.02 : 0)
    if (rawScore >= 0.54 && fitsAnySite(box, false)) {
      candidates.push({ indices: finalIdxs, box, score, rawScore })
    }
  }

  const allowStemCut = !sites.length || sites.some(s => s.hasBelow)
  for (let i = 0; i < boxes.length; i++) {
    if (isHole[i]) continue
    consider([i], false)
    if (allowStemCut) {
      const wholeScore = scoreYao([part.contours[i]], boxes[i], extraTemplates)
      const cut = detectStemCut(part.contours[i], boxes[i], extraTemplates, wholeScore)
      if (cut && fitsAnySite(cut.box, true)) {
        const idxs = [i]
        for (let k = 0; k < boxes.length; k++) if (isHole[k] && holeParent[k] === i) idxs.push(k)
        candidates.push({ indices: idxs.sort((a, b) => a - b), box: cut.box, score: cut.score, rawScore: cut.score, stemCut: cut.stemCut })
      }
    }
  }
  for (let i = 0; i < boxes.length; i++) {
    if (isHole[i]) continue
    const bi = boxes[i]
    if (boxWidth(bi) < 55) continue
    for (let j = 0; j < boxes.length; j++) {
      if (i === j || isHole[j]) continue
      const bj = boxes[j]
      if (bj[3] <= bi[3] + 25 || hasBarrierBetween(bi, bj)) continue
      const estW = Math.max(bi[2], bj[2]) - Math.min(bi[0], bj[0])
      const estH = bj[3] - bi[1]
      if (estW < 60 || estH < 100) continue
      if (estW / estH < 0.18 || estW / estH > 3.8) continue
      if (bj[0] < bi[0] - estW * 0.25 || bj[0] > bi[0] + estW * 0.65) continue
      if (bj[2] > bi[2] + estW * 0.35) continue
      const x0 = Math.min(bi[0], bj[0]) - estW * 0.16
      const x1 = Math.max(bi[2], bj[2]) + estW * 0.38
      const y0 = bi[1] - Math.max(estH * 0.14, 28)
      const y1 = bj[3] + estH * 0.08
      const inside = []
      for (let k = 0; k < boxes.length; k++) {
        const bk = boxes[k]
        if (bk[0] >= x0 && bk[2] <= x1 && bk[1] >= y0 && bk[3] <= y1) inside.push(k)
      }
      if (inside.length < 2 || inside.length > 8) continue
      consider(inside, true)
      let cur = inside.slice()
      let curScore = scoreYao(cur.map(k => part.contours[k]), union(cur.map(k => boxes[k])), extraTemplates)
      while (cur.length > 4) {
        let bestDrop = -1, bestDropScore = curScore
        for (let m = 0; m < cur.length; m++) {
          const next = cur.filter((_, k) => k !== m)
          const ns = scoreYao(next.map(k => part.contours[k]), union(next.map(k => boxes[k])), extraTemplates)
          if (ns > bestDropScore + 0.015) { bestDropScore = ns; bestDrop = m }
        }
        if (bestDrop < 0) break
        cur.splice(bestDrop, 1)
        curScore = bestDropScore
      }
      consider(cur, false)
    }
  }
  candidates.sort((a, b) => b.score - a.score)
  /** @type {YaoGroup[]} */
  const picked = []
  const used = new Set()
  for (const c of candidates) {
    if (c.indices.some(i => used.has(i))) continue
    picked.push(c)
    c.indices.forEach(i => used.add(i))
    if (picked.length >= expectedCount) break
  }
  return picked
}

/** Subdivide normalized [x0, y0, x1, y1] (y up) for operand `index` of IDS operator `op`.
 * @param {string} op @param {number} index @param {number[]} box @returns {number[]} */
function childRegion(op, index, [x0, y0, x1, y1]) {
  const w = x1 - x0, h = y1 - y0
  if (op === '⿰') return index === 0 ? [x0, y0, x0 + w / 2, y1] : [x0 + w / 2, y0, x1, y1]
  if (op === '⿲') return [x0 + w * index / 3, y0, x0 + w * (index + 1) / 3, y1]
  if (op === '⿱') return index === 0 ? [x0, y0 + h / 2, x1, y1] : [x0, y0, x1, y0 + h / 2]
  if (op === '⿳') return [x0, y1 - h * (index + 1) / 3, x1, y1 - h * index / 3]
  if (op === '⿵' && index === 1) return [x0 + w * 0.15, y0, x1 - w * 0.15, y1 - h * 0.25]
  if (op === '⿶' && index === 1) return [x0 + w * 0.15, y0 + h * 0.25, x1 - w * 0.15, y1]
  if (op === '⿷' && index === 1) return [x0 + w * 0.25, y0 + h * 0.15, x1, y1 - h * 0.15]
  if (op === '⿸' && index === 1) return [x0 + w * 0.25, y0, x1, y1 - h * 0.25]
  if (op === '⿹' && index === 1) return [x0, y0, x1 - w * 0.25, y1 - h * 0.25]
  if (op === '⿺' && index === 1) return [x0 + w * 0.25, y0 + h * 0.25, x1, y1]
  if (op === '⿴' && index === 1) return [x0 + w * 0.15, y0 + h * 0.15, x1 - w * 0.15, y1 - h * 0.15]
  return [x0, y0, x1, y1]
}

/** Expected normalized [cx, cy] (0..1, y up) and whether other components sit above/below each 幺 site.
 * @param {string} host @returns {{ center: [number, number], hasBelow: boolean, hasAbove: boolean }[]} */
function expectedSites(host) {
  /** @type {{ center: [number, number], hasBelow: boolean, hasAbove: boolean }[]} */
  const sites = []
  /** @param {string} text @param {number[]} region @param {boolean} hasBelow @param {boolean} hasAbove */
  function walk(text, region, hasBelow, hasAbove) {
    const list = tokens(text)
    let at = 0
    /** @param {number[]} box @param {boolean} below @param {boolean} above */
    function read(box, below, above) {
      if (at >= list.length) return
      const tok = list[at++]
      const count = arity(tok.text)
      if (count > 0) {
        for (let i = 0; i < count; i++) {
          const childBelow = below || ((tok.text === '⿱' && i === 0) || (tok.text === '⿳' && i < 2))
          const childAbove = above || ((tok.text === '⿱' && i === 1) || (tok.text === '⿳' && i > 0) ||
            ((tok.text === '⿵' || tok.text === '⿸' || tok.text === '⿹' || tok.text === '⿴') && i === 1))
          read(childRegion(tok.text, i, box), childBelow, childAbove)
        }
        return
      }
      const { rest } = splitToneMarks(tok.text)
      if (rest === '幺' || resolveYaoForm(rest)) {
        sites.push({ center: [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2], hasBelow: below, hasAbove: above })
        return
      }
      const sub = yaoDecomposition(rest)
      if (sub) walk(sub.ids, box, below, above)
    }
    read(region, hasBelow, hasAbove)
  }
  walk(host, [0, 0, 1, 1], false, false)
  return sites
}

/** Map detected `groups` 1-to-1 onto `host`'s documented 幺 occurrences by minimum squared center distance.
 * @param {string} host @param {YaoGroup[]} groups @param {number[]} fullBox @returns {YaoGroup[]} */
function alignGroupsToSites(host, groups, fullBox) {
  const n = groups.length
  if (n <= 1) return groups
  const expected = expectedSites(host).map(s => s.center)
  if (expected.length !== n) return groups
  const fw = boxWidth(fullBox) || 1, fh = boxHeight(fullBox) || 1
  const actual = groups.map(g => [
    ((g.box[0] + g.box[2]) / 2 - fullBox[0]) / fw,
    ((g.box[1] + g.box[3]) / 2 - fullBox[1]) / fh,
  ])
  const cost = (/** @type {number} */ siteIdx, /** @type {number} */ grpIdx) => {
    const dx = expected[siteIdx][0] - actual[grpIdx][0]
    const dy = expected[siteIdx][1] - actual[grpIdx][1]
    return dx * dx + dy * dy
  }
  if (n <= 6) {
    let bestCost = Infinity
    /** @type {number[]} */
    let bestPerm = Array.from({ length: n }, (_, i) => i)
    const used = Array.from({ length: n }, () => false)
    const perm = Array.from({ length: n }, () => 0)
    /** @param {number} depth @param {number} sum */
    const search = (depth, sum) => {
      if (sum >= bestCost) return
      if (depth === n) { bestCost = sum; bestPerm = perm.slice(); return }
      for (let j = 0; j < n; j++) {
        if (used[j]) continue
        used[j] = true; perm[depth] = j
        search(depth + 1, sum + cost(depth, j))
        used[j] = false
      }
    }
    search(0, 0)
    return bestPerm.map(j => groups[j])
  }
  const taken = new Set()
  return expected.map((_, i) => {
    let bestJ = 0, bestD = Infinity
    for (let j = 0; j < n; j++) {
      if (taken.has(j)) continue
      const d = cost(i, j)
      if (d < bestD) { bestD = d; bestJ = j }
    }
    taken.add(bestJ)
    return groups[bestJ]
  })
}

/** @param {number[][]} ringList @param {number[]} box */
function inkDensity(ringList, box) {
  const mask = fill(ringList, 96, box)
  return mask.reduce((s, v) => s + v, 0) / mask.length
}

/** @type {Map<string, ReturnType<typeof makePart>>} */
const matchedCache = new Map()

/** @type {Record<string, Record<string, Record<string, string>>>} */
const envYaoOutlines = /** @type {any} */ (silkYaoEnv)
/** @type {Map<string, ReturnType<typeof makePart>>} */
const envYaoPartCache = new Map()

/** Fit `yaoPart(formId, fontStyle)` (or an environment-specific face-native 幺 outline from
 * `silk-yao-env.json` when available) to `targetBox` and adjust its stroke weight isotropically in
 * target coordinates to match the ink density of `originalPart`.
 * @param {string} formId @param {{ contours: any[], box: number[] }} originalPart @param {number[]} targetBox
 * @param {string} [fontStyle] @param {string} [env] */
export function matchedYaoForTarget(formId, originalPart, targetBox, fontStyle = 'serif', env = '') {
  const targetInk = inkDensity(pathRings(svgPath([placed(originalPart, originalPart.box, targetBox, 0, '')]), 8), targetBox)
  const envD = env ? (envYaoOutlines[fontStyle]?.[env]?.[formId] ?? null) : null
  const faceKey = envD ? `${fontStyle}:${env}` : (fontStyle !== 'serif' ? fontStyle : '')
  const key = [faceKey, formId, ...targetBox.map(Math.round), Math.round(targetInk * 1000)].join(':')
  const cached = matchedCache.get(key)
  if (cached) return cached
  let base
  if (envD) {
    const envKey = `${fontStyle}:${env}:${formId}`
    base = envYaoPartCache.get(envKey)
    if (!base) { base = svgPart(envD); envYaoPartCache.set(envKey, base) }
  } else {
    base = yaoPart(formId, fontStyle)
  }
  const fittedSvg = svgPath([placed(base, base.box, targetBox, 0, '')])
  const fittedRings = pathRings(fittedSvg, 10)
  // pathRings returns font-Y-up points where positive windingOf is opposite to prepareWeight's
  // outward-normal convention; orient each ring with negative windingOf so weight > 1 grows ink.
  const ringPts = fittedRings.map(flat => {
    const pts = []
    for (let i = 0; i < flat.length; i += 2) pts.push([flat[i], flat[i + 1]])
    if (windingOf([flat]) > 0) pts.reverse()
    return [...pts, pts[0]]
  })
  const wfn = prepareWeight(ringPts)
  let lo = 0.45, hi = 2.0
  const grows = inkDensity(wfn(hi).map(r => r.flat()), targetBox) > inkDensity(wfn(lo).map(r => r.flat()), targetBox)
  let bestRings = wfn(1)
  for (let i = 0; i < 8; i++) {
    const mid = (lo + hi) / 2
    bestRings = wfn(mid)
    if ((inkDensity(bestRings.map(r => r.flat()), targetBox) < targetInk) === grows) lo = mid
    else hi = mid
  }
  const d = bestRings.map(r => r.slice(0, -1).map(([x, y], i) =>
    (i ? 'L' : 'M') + x.toFixed(2) + ' ' + (ASCENT - y).toFixed(2)).join('') + 'Z').join('')
  const part = svgPart(d)
  if (matchedCache.size > 512) matchedCache.clear()
  matchedCache.set(key, part)
  return part
}

/** @type {Record<string, [number, number[][]]>} */
const verifiedSerifCuts = /** @type {any} */ (decomposeCuts.cuts)

/** Look up `han-decompose`-verified contour indices for `host` on primary Source Han Serif glyphs,
 * returning site-aligned groups without running geometric search, or null when uncatalogued.
 * @param {{ contours: any[], box: number[] }} glyph @param {string} host @param {number} siteCount
 * @param {string} [fontStyle] @param {boolean} [isPrimary] @returns {YaoGroup[] | null} */
export function decomposedYaoGroups(glyph, host, siteCount, fontStyle = 'serif', isPrimary = true) {
  if (fontStyle !== 'serif' || !isPrimary) return null
  const entry = verifiedSerifCuts[host]
  if (!entry || entry[0] !== glyph.contours.length || entry[1].length !== siteCount) return null
  const groups = []
  for (const indices of entry[1]) {
    if (!indices.length || indices.some(i => i < 0 || i >= glyph.contours.length)) return null
    const box = union(indices.map(i => pointsBox(glyph.contours[i].light)))
    groups.push({ indices, box, score: 1, rawScore: 1 })
  }
  return alignGroupsToSites(host, groups, glyph.box)
}

/** @type {WeakMap<object, Map<string, YaoGroup[] | null>>} */
const detectedCache = new WeakMap()

/** @type {WeakMap<object, any>} */
const splitHosts = new WeakMap()

/** Separate Zhuque Fangsong 0.212's fused 幺–士 junction in 結 along its shared edge.
 * The complete coordinate signature gates this source-specific cut. Both pieces retain
 * every native Bezier segment, and together have exactly the original outline.
 * @param {any} glyph @param {string} host @param {string} fontStyle */
export function splitYaoHostContours(glyph, host, fontStyle) {
  if (!glyph || host !== '結' || fontStyle !== 'fangsong' || glyph.contours.length !== 6) return glyph
  const cached = splitHosts.get(glyph)
  if (cached) return cached
  const c = glyph.contours[0]
  if (c.ops.length !== 90 || c.light.length !== 276) return glyph
  let signature = 2166136261
  for (const n of c.light) signature = Math.imul(signature ^ (n * 4), 16777619) >>> 0
  if (signature !== 359842241) return glyph
  // SVG junction endpoints (421,372) and (410,382), in font coordinates here.
  const yao = {
    ...c,
    ops: [...c.ops.slice(0, 29), ['L', 1, false], ...c.ops.slice(73)],
    light: [...c.light.slice(0, 96), ...c.light.slice(226)],
    heavy: [...c.heavy.slice(0, 96), ...c.heavy.slice(226)],
  }
  const shi = {
    ...c,
    ops: [['M', 1, false], ...c.ops.slice(29, 73)],
    light: c.light.slice(94, 228),
    heavy: c.heavy.slice(94, 228),
  }
  const split = derived(glyph, [yao, ...glyph.contours.slice(1), shi], glyph.box)
  splitHosts.set(glyph, split)
  return split
}

/** Cached site-aligned 幺 groups for `glyph`: prefers `han-decompose`'s verified contour cuts on
 * primary Source Han Serif glyphs, falling back to geometric detection on uncatalogued hosts or
 * other faces (supporting both separate 幺 contours and stem-fused 糸/系 contours).
 * @param {{ contours: any[], box: number[] }} glyph @param {string} host @param {number} siteCount
 * @param {string} [fontStyle] @param {boolean} [isPrimary] @param {{ contours: any[], box: number[] } | null} [nativeYao]
 * @returns {YaoGroup[] | null} */
export function alignedYaoGroups(glyph, host, siteCount, fontStyle = 'serif', isPrimary = true, nativeYao = null) {
  let byHost = detectedCache.get(glyph)
  if (!byHost) { byHost = new Map(); detectedCache.set(glyph, byHost) }
  const cacheKey = `${host}:${siteCount}:${fontStyle}:${isPrimary ? 1 : 0}:${nativeYao ? 1 : 0}`
  if (byHost.has(cacheKey)) return byHost.get(cacheKey) ?? null
  const verified = decomposedYaoGroups(glyph, host, siteCount, fontStyle, isPrimary)
  if (verified) { byHost.set(cacheKey, verified); return verified }
  const meta = expectedSites(host)
  const found = findYaoGroups(glyph, siteCount, { nativeYao, sites: meta.length === siteCount ? meta : [] })
  let result = found.length === siteCount ? alignGroupsToSites(host, found, glyph.box) : null
  if (result) {
    if (meta.length === result.length) {
      const boxes = glyph.contours.map(c => pointsBox(c.light))
      const fw = boxWidth(glyph.box) || 1, fh = boxHeight(glyph.box) || 1
      const valid = result.every((group, idx) => {
        const [gx0, gy0, gx1, gy1] = group.box
        const ax = ((gx0 + gx1) / 2 - glyph.box[0]) / fw
        const ay = ((gy0 + gy1) / 2 - glyph.box[1]) / fh
        const [ex, ey] = meta[idx].center
        if (Math.hypot(ax - ex, ay - ey) > 0.45) return false
        const cut = new Set(group.indices)
        if (meta[idx].hasAbove) {
          const upperLimit = gy1 - (gy1 - gy0) * 0.20
          if (!boxes.some((b, k) => !cut.has(k) && b[2] > gx0 && b[0] < gx1 && b[3] > upperLimit)) return false
        }
        if (!meta[idx].hasBelow) return !group.stemCut
        if (group.stemCut) return true
        const limit = gy0 + (gy1 - gy0) * 0.20
        return boxes.some((b, k) => !cut.has(k) && b[2] > gx0 && b[0] < gx1 && b[1] < limit)
      })
      if (!valid) result = null
    }
  }
  byHost.set(cacheKey, result)
  return result
}

/** Extract [x, y] vertices of a contour's light path.
 * @param {{ light: ArrayLike<number> }} contour @returns {[number, number][]} */
function contourPoints(contour) {
  /** @type {[number, number][]} */
  const pts = []
  for (let i = 0; i < contour.light.length; i += 2) pts.push([contour.light[i], contour.light[i + 1]])
  return pts
}

/** Affine/smooth coordinate remap of a contour, preserving its exact native Bezier commands.
 * @param {{ ops: any[], light: ArrayLike<number> }} contour
 * @param {(x: number, y: number) => [number, number]} fn */
function mapContour(contour, fn) {
  const light = []
  for (let i = 0; i < contour.light.length; i += 2) {
    const [nx, ny] = fn(contour.light[i], contour.light[i + 1])
    light.push(nx, ny)
  }
  return { ops: contour.ops, light, heavy: light }
}

/** Centerline x of the middle diagonal stroke at height `y`.
 * @param {{ c: { light: ArrayLike<number> }, b: number[] }} midDiag @param {number} y */
function midXAtY(midDiag, y) {
  const span = scanlineXRange(rings([midDiag.c], [midDiag.c.light], 16), y, midDiag.b[0], midDiag.b[2])
  if (span) return (span[0] + span[1]) / 2
  const t = Math.max(0, Math.min(1, (y - midDiag.b[1]) / Math.max(1, midDiag.b[3] - midDiag.b[1])))
  return midDiag.b[0] + t * (midDiag.b[2] - midDiag.b[0])
}

/**
 * Identify the 5 separate Noto Serif strokes of a native detached 幺 (`bar`, `dot`, `midDiag`,
 * `topDiag`, `shortDot`). Returns null for merged/non-5-contour or non-detached faces so callers
 * fall back cleanly to whole-幺 replacement.
 * @param {{ contours: any[] }} glyph @param {number[]} indices @param {number[]} box
 */
export function classifyDetachedYao5(glyph, indices, box) {
  if (indices.length !== 5) return null
  const [x0, y0, x1, y1] = box
  const w = x1 - x0, h = y1 - y0
  if (w <= 0 || h <= 0) return null
  const items = indices.map(ci => {
    const c = glyph.contours[ci]
    const b = pointsBox(c.light)
    const nx0 = (b[0] - x0) / w, ny0 = (b[1] - y0) / h, nx1 = (b[2] - x0) / w, ny1 = (b[3] - y0) / h
    return { ci, c, b, nx0, ny0, nx1, ny1, nw: nx1 - nx0, nh: ny1 - ny0 }
  })
  const bar = items.find(it => it.nx0 < 0.15 && it.ny0 < 0.12 && it.nw > 0.65 && it.ny1 < 0.42)
  if (!bar) return null
  const rem1 = items.filter(it => it !== bar)
  const dot = rem1.find(it => it.nx1 > 0.80 && it.nx0 > 0.50 && it.ny0 < 0.12 && it.ny1 < 0.65)
  if (!dot) return null
  const rem2 = rem1.filter(it => it !== dot)
  rem2.sort((a, b) => (b.nx1 - b.ny0) - (a.nx1 - a.ny0))
  const midDiag = rem2[0]
  if (midDiag.nx1 < 0.65 || midDiag.ny0 > 0.30) return null
  const rem3 = rem2.slice(1)
  rem3.sort((a, b) => b.ny1 - a.ny1)
  const topDiag = rem3[0], shortDot = rem3[1]
  if (topDiag.ny1 < 0.88 || shortDot.nx0 > 0.25 || shortDot.nx1 > 0.72) return null
  // Confirm `shortDot` slopes downward-right (detached stroke, not an already-folded rising bar).
  const pts = contourPoints(shortDot.c)
  const midX = (shortDot.b[0] + shortDot.b[2]) / 2
  let leftSum = 0, leftN = 0, rightSum = 0, rightN = 0
  for (const [px, py] of pts) {
    if (px < midX) { leftSum += py; leftN++ } else { rightSum += py; rightN++ }
  }
  if (!leftN || !rightN || leftSum / leftN <= rightSum / rightN) return null
  return { bar, dot, midDiag, topDiag, shortDot, box }
}

/** Construct the folded (&VR-5E7A-02;) form directly from the host's native 5-contour 幺:
 * keeps bar, dot, and midDiag untouched, extends topDiag's lower tip to the fold corner, and
 * clones the native rising bar into the upper-left fold so all curves and stroke weights stay native.
 * @param {NonNullable<ReturnType<typeof classifyDetachedYao5>>} cls */
function foldedContoursFromNative(cls) {
  const { bar, dot, midDiag, topDiag, box } = cls
  const [x0, y0, x1, y1] = box
  const w = x1 - x0, h = y1 - y0
  const bh = Math.max(1, bar.b[3] - bar.b[1])
  const bw = Math.max(1, bar.b[2] - bar.b[0])
  const cornerX = x0 + w * 0.06
  const cornerY = y0 + h * 0.48
  const tdX0 = topDiag.b[0], tdY0 = topDiag.b[1], tdY1 = topDiag.b[3]
  const dxCorner = (cornerX + w * 0.01) - tdX0
  const dyCorner = cornerY - tdY0
  const newTopDiag = mapContour(topDiag.c, (x, y) => {
    const t = Math.max(0, Math.min(1, (tdY1 - y) / Math.max(1, tdY1 - tdY0)))
    const ease = t * t
    return [x + dxCorner * ease, y + dyCorner * ease]
  })
  const barLeft = cornerX - w * 0.025
  const barBottom = cornerY - bh * 0.30
  const barTop = cornerY + bh * 0.76
  const upperBar = mapContour(bar.c, (x, y) => {
    const ny = barBottom + (y - bar.b[1]) / bh * (barTop - barBottom)
    // Bury the entire end cap inside the diagonal, including its lower corner.
    // A vertical cap at one sampled height leaves a triangular spur below it.
    const right = midXAtY(midDiag, ny)
    return [barLeft + (x - bar.b[0]) / bw * (right - barLeft), ny]
  })
  return [bar.c, dot.c, midDiag.c, newTopDiag, upperBar]
}

/** Construct a flush Sans returning-hook contour attached to the top of `cls.midDiag` in native host
 * coordinates so non-hook strokes stay 100% verbatim and the hook matches the host's stroke weight
 * without protruding past the right edge of `midDiag` or colliding with `topDiag`.
 * @param {NonNullable<ReturnType<typeof classifyDetachedYao5>>} cls */
function returningHookContourFromNative(cls) {
  const { midDiag, topDiag } = cls
  const [mx0, my0, mx1, my1] = midDiag.b
  const mh = Math.max(1, my1 - my0)
  const flat = rings([midDiag.c], [midDiag.c.light], 8)[0]
  if (!flat || flat.length < 6) return null
  // Locate the top-right outer corner `R` and top-left bevel corner `L` of `midDiag` (Y-up coords).
  let rx = -Infinity, ry = -Infinity, lx = Infinity, ly = -Infinity
  let bestR = -Infinity, bestL = -Infinity
  for (let i = 0; i < flat.length; i += 2) {
    const x = flat[i], y = flat[i + 1]
    if (y < my1 - mh * 0.35) continue
    const rScore = x + y * 0.45
    if (rScore > bestR) { bestR = rScore; rx = x; ry = y }
    const lScore = y - x * 0.45
    if (lScore > bestL) { bestL = lScore; lx = x; ly = y }
  }
  if (!Number.isFinite(rx) || !Number.isFinite(lx)) return null
  // Bevel direction going up-left from R toward L; clamp slope to a clean Sans returning angle.
  let bx = lx - rx, by = ly - ry
  const bLen = Math.hypot(bx, by)
  if (bLen < 4) return null
  bx /= bLen; by /= bLen
  if (bx > -0.65 || by < 0.25) { bx = -0.84; by = 0.54 }
  // Direction down-left along midDiag's outer edge (from R toward bottom-left of midDiag).
  let dx = (mx0 + (mx1 - mx0) * 0.15) - rx, dy = my0 - ry
  const dLen = Math.hypot(dx, dy)
  if (dLen < 4) return null
  dx /= dLen; dy /= dLen
  // Measure thickness perpendicular to the hook; moving along the diagonal alone
  // underweights shallow turns. Cap width also gives a stable length across hosts.
  const thick = bLen * 0.85 / Math.max(0.5, Math.abs(bx * dy - by * dx))
  const desiredLen = bLen * 1.95
  const gap = bLen * 0.55
  const obstacle = rings([topDiag.c], [topDiag.c.light], 16).map(flat => {
    const path = []
    for (let i = 0; i < flat.length; i += 2) path.push({ X: flat[i], Y: flat[i + 1] })
    return path
  })
  const offset = new clipper.ClipperOffset()
  offset.AddPaths(obstacle, clipper.JoinType.jtRound, clipper.EndType.etClosedPolygon)
  /** @type {{ X: number, Y: number }[][]} */
  const expanded = []
  offset.Execute(expanded, gap)
  const clear = (/** @type {number} */ len) => {
    const engine = new clipper.Clipper()
    engine.AddPath([
      { X: rx, Y: ry }, { X: rx + bx * len, Y: ry + by * len },
      { X: rx + bx * len + dx * thick, Y: ry + by * len + dy * thick },
      { X: rx + dx * thick, Y: ry + dy * thick },
    ], clipper.PolyType.ptSubject, true)
    engine.AddPaths(expanded, clipper.PolyType.ptClip, true)
    /** @type {{ X: number, Y: number }[][]} */
    const overlap = []
    engine.Execute(clipper.ClipType.ctIntersection, overlap, clipper.PolyFillType.pftNonZero, clipper.PolyFillType.pftNonZero)
    return !overlap.length
  }
  let hookLen = desiredLen
  if (!clear(hookLen)) {
    let low = 0, high = hookLen
    for (let i = 0; i < 12; i++) {
      const mid = (low + high) / 2
      if (clear(mid)) low = mid
      else high = mid
    }
    hookLen = low
  }
  if (hookLen <= bLen) return null
  // 4 corners in font Y-up coordinates, flush with R and midDiag's outer-right edge.
  const p0 = [rx, ry]
  const p1 = [rx + bx * hookLen, ry + by * hookLen]
  const p2 = [p1[0] + dx * thick, p1[1] + dy * thick]
  const p3 = [rx + dx * thick, ry + dy * thick]
  const pts = [p0, p1, p2, p3]
  const origSign = Math.sign(signedArea(flat)) || 1
  const hookFlat = pts.flat()
  if (Math.sign(signedArea(hookFlat)) !== origSign) pts.reverse()
  const light = pts.flat()
  const ops = pts.map((_, idx) => [idx ? 'L' : 'M', 1, false])
  return { ops, light, heavy: light }
}

/** Replace the top serif-ear cap (`[1]..[neckIdx]`) of `cls.midDiag.c` with a smooth, G1-continuous
 * pure-CFF cubic Songti returning hook (zero Q curves added, zero double-ear bump), keeping every
 * other stroke of the host's native 5-contour 幺 100% verbatim. Returns the modified `midDiag`
 * contour, or null if the cap layout does not match the Noto Serif CJK `M L → L R → ear → N` shape.
 * @param {NonNullable<ReturnType<typeof classifyDetachedYao5>>} cls */
function withSerifReturningHookOnMidDiag(cls) {
  const { midDiag, topDiag } = cls
  const c = midDiag.c
  if (!c?.ops?.length || c.ops.length < 6) return null
  // Unpack segments of midDiag.c: { op, pts: [x,y][] }
  /** @type {{ op: string, pts: number[][] }[]} */
  const segs = []
  let k = 0
  for (const [op, n] of c.ops) {
    const pts = []
    for (let j = 0; j < n; j++) { pts.push([c.light[k], c.light[k + 1]]); k += 2 }
    segs.push({ op, pts })
  }
  if (segs[0].op !== 'M' || segs[1].op !== 'L') return null
  const L = segs[0].pts[0]
  const R = segs[1].pts[0]
  // Confirm [0]->[1] is the top bevel (R to the right of and slightly below L in Y-up coords).
  if (R[0] <= L[0] + 10 || R[1] >= L[1]) return null
  // Walk past the small serif-ear segments immediately after R until the outer-right edge starts
  // descending steadily down-left (dx < -12 && dy < -12).
  let neckIdx = 1
  for (let i = 2; i < Math.min(segs.length - 2, 6); i++) {
    const prev = segs[i - 1].pts.at(-1)
    const end = segs[i].pts.at(-1)
    if (!prev || !end) break
    if (end[0] - prev[0] < -12 && end[1] - prev[1] < -12) break
    neckIdx = i
  }
  if (neckIdx < 2 || neckIdx + 1 >= segs.length) return null
  const N = segs[neckIdx].pts.at(-1)
  const nextFirst = segs[neckIdx + 1].pts[0]
  if (!N || !nextFirst) return null
  // Unit tangent going UP-RIGHT out of N (exact G1 continuation of midDiag's outer-right edge).
  let ux = N[0] - nextFirst[0], uy = N[1] - nextFirst[1]
  const uLen = Math.hypot(ux, uy)
  if (uLen < 2) return null
  ux /= uLen; uy /= uLen
  // Cap width between L and N (true stroke thickness at the top of midDiag, excluding serif ear).
  const wCap = Math.hypot(N[0] - L[0], N[1] - L[1])
  if (wCap < 10) return null
  // Unit direction going UP-LEFT along the returning hook (matching standalone Serif 幺's graceful angle).
  let hx = L[0] - R[0], hy = L[1] - R[1]
  const hLen0 = Math.hypot(hx, hy)
  if (hLen0 < 4) return null
  hx /= hLen0; hy /= hLen0
  // Blend toward classic Songti returning-hook angle (-0.82, +0.57) so narrow hosts stay graceful.
  hx = hx * 0.45 + -0.82 * 0.55
  hy = hy * 0.45 + 0.57 * 0.55
  const hNorm = Math.hypot(hx, hy)
  hx /= hNorm; hy /= hNorm
  // Perpendicular pointing down-left from the hook top edge into the hook interior.
  const px = -hy, py = hx
  // Compute clearance against topDiag using clipper so the hook never crowds or collides with topDiag.
  const shoulderDist = wCap * 0.62
  const shoulder = [N[0] + ux * shoulderDist, N[1] + uy * shoulderDist]
  const tipThick = Math.max(4, wCap * 0.14)
  const desiredLen = wCap * 1.85
  const gap = wCap * 0.48
  const obstacle = rings([topDiag.c], [topDiag.c.light], 16).map(f => {
    const path = []
    for (let i = 0; i < f.length; i += 2) path.push({ X: f[i], Y: f[i + 1] })
    return path
  })
  const offset = new clipper.ClipperOffset()
  offset.AddPaths(obstacle, clipper.JoinType.jtRound, clipper.EndType.etClosedPolygon)
  /** @type {{ X: number, Y: number }[][]} */
  const expanded = []
  offset.Execute(expanded, gap)
  const tipTopAt = (/** @type {number} */ len) => {
    const tail = Math.max(wCap * 0.55, len - wCap * 0.72)
    return [L[0] + hx * tail - px * tipThick, L[1] + hy * tail - py * tipThick]
  }
  const tipBotAt = (/** @type {number} */ len) => {
    const tail = Math.max(wCap * 0.55, len - wCap * 0.72)
    return [L[0] + hx * tail, L[1] + hy * tail]
  }
  const clear = (/** @type {number} */ len) => {
    const tT = tipTopAt(len), tB = tipBotAt(len)
    const engine = new clipper.Clipper()
    engine.AddPath([
      { X: N[0], Y: N[1] }, { X: shoulder[0], Y: shoulder[1] },
      { X: tT[0], Y: tT[1] }, { X: tB[0], Y: tB[1] }, { X: L[0], Y: L[1] },
    ], clipper.PolyType.ptSubject, true)
    engine.AddPaths(expanded, clipper.PolyType.ptClip, true)
    /** @type {{ X: number, Y: number }[][]} */
    const overlap = []
    engine.Execute(clipper.ClipType.ctIntersection, overlap, clipper.PolyFillType.pftNonZero, clipper.PolyFillType.pftNonZero)
    return !overlap.length
  }
  let hookLen = desiredLen
  if (!clear(hookLen)) {
    let low = 0, high = hookLen
    for (let i = 0; i < 12; i++) {
      const mid = (low + high) / 2
      if (clear(mid)) low = mid
      else high = mid
    }
    hookLen = low
  }
  if (hookLen < wCap * 0.85) return null
  const tipTop = tipTopAt(hookLen)
  const tipBot = tipBotAt(hookLen)
  // Rounded Songti outer shoulder apex slightly past shoulder along uOut, then turning into hook top.
  const apex = [N[0] + ux * (shoulderDist * 1.12) + hx * (wCap * 0.08), N[1] + uy * (shoulderDist * 1.12) + hy * (wCap * 0.08)]
  const turnStart = [apex[0] + hx * (wCap * 0.24), apex[1] + hy * (wCap * 0.24)]
  // Pure CFF cubic hook segments replacing [1]..[neckIdx]: L -> tipBot -> tipTop -> turnStart -> N
  const innerC1 = [L[0] + hx * (hookLen * 0.24) + ux * (wCap * 0.08), L[1] + hy * (hookLen * 0.24) + uy * (wCap * 0.08)]
  const innerC2 = [tipBot[0] - hx * (hookLen * 0.32) + px * (wCap * 0.04), tipBot[1] - hy * (hookLen * 0.32) + py * (wCap * 0.04)]
  const topC1 = [tipTop[0] - hx * (hookLen * 0.30) - px * (wCap * 0.06), tipTop[1] - hy * (hookLen * 0.30) - py * (wCap * 0.06)]
  const topC2 = [turnStart[0] + hx * (hookLen * 0.26) - px * (wCap * 0.04), turnStart[1] + hy * (hookLen * 0.26) - py * (wCap * 0.04)]
  const shC1 = [apex[0] + hx * (wCap * 0.05) + ux * (wCap * 0.06), apex[1] + hy * (wCap * 0.05) + uy * (wCap * 0.06)]
  const shC2 = [N[0] + ux * (shoulderDist * 0.45), N[1] + uy * (shoulderDist * 0.45)]
  /** @type {{ op: string, pts: number[][] }[]} */
  const newSegs = [
    { op: 'M', pts: [L] },
    { op: 'C', pts: [innerC1, innerC2, tipBot] },
    { op: 'L', pts: [tipTop] },
    { op: 'C', pts: [topC1, topC2, turnStart] },
    { op: 'C', pts: [shC1, shC2, N] },
    ...segs.slice(neckIdx + 1),
  ]
  const ops = []
  const light = []
  for (const s of newSegs) {
    ops.push([s.op, s.pts.length, false])
    for (const [x, y] of s.pts) light.push(x, y)
  }
  return { ops, light, heavy: light }
}

const CLIP_SCALE = 64
/** Intersect `contours` against one or more rectangular clip boxes (in font coordinates), returning
 * polygonal contours matching the original winding sign. An optional `keepOuter(box)` predicate
 * filters each clipped outer polygon (and its holes) by bounding box.
 * @param {any[]} contours @param {number[][]} clipRects @param {((box: number[]) => boolean) | null} [keepOuter] */
function clipContoursToRects(contours, clipRects, keepOuter = null) {
  const subj = []
  let origSign = 0
  for (const c of contours) {
    for (const flat of rings([c], [c.light], 8)) {
      if (flat.length < 6) continue
      const area = signedArea(flat)
      if (!origSign && area) origSign = Math.sign(area)
      const pts = []
      for (let i = 0; i < flat.length; i += 2) pts.push({ X: Math.round(flat[i] * CLIP_SCALE), Y: Math.round(flat[i + 1] * CLIP_SCALE) })
      subj.push(pts)
    }
  }
  if (!subj.length) return []
  const clip = clipRects.map(([rx0, ry0, rx1, ry1]) => [
    { X: Math.round(rx0 * CLIP_SCALE), Y: Math.round(ry0 * CLIP_SCALE) },
    { X: Math.round(rx1 * CLIP_SCALE), Y: Math.round(ry0 * CLIP_SCALE) },
    { X: Math.round(rx1 * CLIP_SCALE), Y: Math.round(ry1 * CLIP_SCALE) },
    { X: Math.round(rx0 * CLIP_SCALE), Y: Math.round(ry1 * CLIP_SCALE) },
  ])
  const engine = new clipper.Clipper()
  engine.AddPaths(subj, clipper.PolyType.ptSubject, true)
  engine.AddPaths(clip, clipper.PolyType.ptClip, true)
  const tree = new clipper.PolyTree()
  engine.Execute(clipper.ClipType.ctIntersection, tree, clipper.PolyFillType.pftNonZero, clipper.PolyFillType.pftNonZero)
  const out = []
  const toContour = (/** @type {{ X: number, Y: number }[]} */ path, /** @type {number} */ wantSign) => {
    if (path.length < 3) return null
    /** @type {number[]} */
    const flat = []
    for (const pt of path) flat.push(pt.X / CLIP_SCALE, pt.Y / CLIP_SCALE)
    if (Math.abs(signedArea(flat)) < 2) return null
    if (wantSign && Math.sign(signedArea(flat)) !== wantSign) {
      for (let a = 0, b = flat.length - 2; a < b; a += 2, b -= 2) {
        const tx = flat[a], ty = flat[a + 1]
        flat[a] = flat[b]; flat[a + 1] = flat[b + 1]
        flat[b] = tx; flat[b + 1] = ty
      }
    }
    const ops = [['M', 1, false]]
    for (let i = 2; i < flat.length; i += 2) ops.push(['L', 1, false])
    return { ops, light: flat, heavy: flat }
  }
  for (const poly of clipper.JS.PolyTreeToExPolygons(tree)) {
    const outer = toContour(poly.outer, origSign || 1)
    if (!outer) continue
    if (keepOuter && !keepOuter(pointsBox(outer.light))) continue
    out.push(outer)
    for (const hole of poly.holes) {
      const h = toContour(hole, -(origSign || 1))
      if (h) out.push(h)
    }
  }
  return out
}

/** Find the vertical join height inside `targetBox` where the replacement 幺's lowest stroke
 * crosses the kept vertical stem column `[stemCut.stemX0, stemCut.stemX1]`.
 * @param {{ contours: any[], box: number[] }} rep @param {number[]} targetBox @param {StemCut} stemCut */
function stemJoinY(rep, targetBox, stemCut) {
  const [rx0, ry0, rx1, ry1] = rep.box
  const [tx0, ty0, tx1, ty1] = targetBox
  const sx = (tx1 - tx0) / Math.max(1, rx1 - rx0)
  const sy = (ty1 - ty0) / Math.max(1, ry1 - ry0)
  const lowLimit = ty0 + (ty1 - ty0) * 0.45
  let minY = Infinity, maxY = -Infinity, sumY = 0, count = 0
  for (const c of rep.contours) {
    for (const flat of rings([c], [c.light], 6)) {
      for (let i = 0; i < flat.length; i += 2) {
        const x = tx0 + (flat[i] - rx0) * sx
        const y = ty0 + (flat[i + 1] - ry0) * sy
        if (x >= stemCut.stemX0 - 15 && x <= stemCut.stemX1 + 15 && y <= lowLimit) {
          if (y < minY) minY = y
          if (y > maxY) maxY = y
          sumY += y
          count++
        }
      }
    }
  }
  const mid = count ? (minY + sumY / count) / 2 : stemCut.yCut + 30
  return Math.max(stemCut.yCut + 15, Math.min(stemCut.yCut + 85, mid))
}

/** Weight-match a face-native 糹/糸 lower-part (`small`, `straight`, or `dots`) into `targetBox`
 * using the host's native `refPart` stroke density so the swapped bottom matches surrounding strokes.
 * @param {string} formId @param {{ contours: any[], box: number[] }} refPart
 * @param {number[]} targetBox @param {string} [fontStyle] */
function matchedSilkBottom(formId, refPart, targetBox, fontStyle = 'serif') {
  const refBox = refPart.box
  const targetInk = inkDensity(rings(refPart.contours, refPart.contours.map(c => c.light), 6), refBox)
  const base = silkBottomPart(formId, fontStyle)
  const fittedSvg = svgPath([placed(base, base.box, targetBox, 0, '')])
  const fittedRings = pathRings(fittedSvg, 8)
  // pathRings returns font-Y-up points where positive windingOf is opposite to prepareWeight's
  // outward-normal convention; orient each ring with negative windingOf so weight > 1 grows ink.
  const ringPts = fittedRings.map(flat => {
    const pts = []
    for (let i = 0; i < flat.length; i += 2) pts.push([flat[i], flat[i + 1]])
    if (windingOf([flat]) > 0) pts.reverse()
    return [...pts, pts[0]]
  })
  if (!ringPts.length || !targetInk) return base
  // Slightly scale target ink for 3-dot vs stemmed forms so dots stay crisp and stems stay balanced.
  const goalInk = formId === 'dots' ? targetInk * 0.72 : targetInk * 0.88
  const wfn = prepareWeight(ringPts)
  let lo = 0.72, hi = 1.45
  const grows = inkDensity(wfn(hi).map(r => r.flat()), targetBox) > inkDensity(wfn(lo).map(r => r.flat()), targetBox)
  let bestRings = wfn(1)
  for (let i = 0; i < 6; i++) {
    const mid = (lo + hi) / 2
    bestRings = wfn(mid)
    if ((inkDensity(bestRings.map(r => r.flat()), targetBox) < goalInk) === grows) lo = mid
    else hi = mid
  }
  const d = bestRings.map(r => r.slice(0, -1).map(([x, y], i) =>
    (i ? 'L' : 'M') + x.toFixed(2) + ' ' + (ASCENT - y).toFixed(2)).join('') + 'Z').join('')
  return svgPart(d)
}

/** Find the vertical join height inside `upperBox` where `upperContours`'s lowest stroke crosses
 * the center column `[cx - halfW, cx + halfW]`.
 * @param {any[]} upperContours @param {number[]} upperBox @param {number} cx @param {number} halfW */
function upperBarJoinY(upperContours, upperBox, cx, halfW) {
  const [, ty0, , ty1] = upperBox
  const lowLimit = ty0 + (ty1 - ty0) * 0.45
  let minY = Infinity, sumY = 0, count = 0
  for (const c of upperContours) {
    for (const flat of rings([c], [c.light], 6)) {
      for (let i = 0; i < flat.length; i += 2) {
        const x = flat[i], y = flat[i + 1]
        if (x >= cx - halfW && x <= cx + halfW && y <= lowLimit) {
          if (y < minY) minY = y
          sumY += y
          count++
        }
      }
    }
  }
  const mid = count ? (minY + sumY / count) / 2 : ty0 + 32
  return Math.max(ty0 + 18, Math.min(ty0 + 80, mid))
}

/** Collect contour indices belonging to the lower part (`小` / `𡭔` / `{86}`) directly under `group`.
 * @param {{ contours: any[], box: number[] }} glyph @param {YaoGroup} group @param {number[][]} allBoxes
 * @param {Set<number>} [skip] */
function silkLowerIndices(glyph, group, allBoxes, skip) {
  const [gx0, gy0, gx1, gy1] = group.box
  const gw = gx1 - gx0, gh = gy1 - gy0
  const yaoIdxSet = new Set(group.indices)
  const srcContours = group.indices.map(i => glyph.contours[i])
  const origSrcBox = union(srcContours.map(c => pointsBox(c.light)))
  const maxGapBelow = Math.max(95, gh * 0.45)
  const minBotY = group.stemCut
    ? Math.min(origSrcBox[1] - 35, gy0 - Math.max(240, gh * 1.15))
    : gy0 - Math.max(240, gh * 1.15)
  /** @type {number[]} */
  const lowerIdxs = []
  for (let k = 0; k < allBoxes.length; k++) {
    if (yaoIdxSet.has(k) || skip?.has(k)) continue
    const b = allBoxes[k]
    if (b[1] < gy0 + gh * 0.25 && b[3] < gy0 + gh * 0.48 &&
        b[3] >= gy0 - maxGapBelow && b[1] >= minBotY &&
        b[0] >= gx0 - gw * 0.35 && b[2] <= gx1 + gw * 0.35 &&
        (b[2] - b[0]) <= gw * 1.15) {
      lowerIdxs.push(k)
    }
  }
  return { lowerIdxs, origSrcBox }
}

/** Horizontal span `[minX, maxX]` of `ringList` at scanline `y` within `[boundLo, boundHi]`.
 * @param {number[][]} ringList @param {number} y @param {number} boundLo @param {number} boundHi */
function scanlineXRange(ringList, y, boundLo, boundHi) {
  let lo = Infinity, hi = -Infinity
  for (const r of ringList) {
    const n = r.length
    for (let i = 0; i < n; i += 2) {
      const j = (i + 2) % n
      const x0 = r[i], y0 = r[i + 1], x1 = r[j], y1 = r[j + 1]
      if ((y0 <= y && y1 > y) || (y1 <= y && y0 > y)) {
        const x = x0 + ((y - y0) / (y1 - y0)) * (x1 - x0)
        if (x >= boundLo && x <= boundHi) {
          if (x < lo) lo = x
          if (x > hi) hi = x
        }
      }
    }
  }
  return lo <= hi ? [lo, hi] : null
}

/** Classify the native 糹/糸 lower-part form (`'small'`, `'straight'`, or `'dots'`) already drawn by
 * `glyph` under `group`, or `null` when ambiguous. Allows surgical replacement to preserve native
 * lower contours verbatim whenever the host already matches the requested VR/7CF9 form.
 * @param {{ contours: any[], box: number[] }} glyph @param {YaoGroup} group @param {number[][]} allBoxes
 * @returns {'small' | 'straight' | 'dots' | null} */
export function classifyNativeSilkBottom(glyph, group, allBoxes) {
  const [gx0, gy0, gx1, gy1] = group.box
  const gw = gx1 - gx0, gh = gy1 - gy0
  const { lowerIdxs, origSrcBox } = silkLowerIndices(glyph, group, allBoxes)
  const cx = (gx0 + gx1) / 2
  let stemRingList = null
  let sy0 = 0, sy1 = 0, boundLo = -Infinity, boundHi = Infinity
  if (group.stemCut) {
    const srcContours = group.indices.map(i => glyph.contours[i])
    stemRingList = rings(srcContours, srcContours.map(c => c.light), 8)
    sy0 = origSrcBox[1]
    sy1 = group.stemCut.yCut
    boundLo = group.stemCut.stemX0 - gw * 0.42
    boundHi = group.stemCut.stemX1 + gw * 0.18
  } else {
    const candidates = lowerIdxs.map(k => ({
      k, b: allBoxes[k], h: allBoxes[k][3] - allBoxes[k][1],
      mx: (allBoxes[k][0] + allBoxes[k][2]) / 2,
    }))
    candidates.sort((a, b) => b.h - a.h)
    const tallest = candidates[0]
    const others = candidates.slice(1)
    const avgOtherH = others.length ? others.reduce((s, o) => s + o.h, 0) / others.length : 0
    const isStem = tallest &&
      Math.abs(tallest.mx - cx) <= gw * 0.28 &&
      tallest.b[3] >= gy0 - Math.max(45, gh * 0.16) &&
      (others.length < 2 || tallest.h >= avgOtherH * 1.32)
    if (!isStem) return lowerIdxs.length >= 2 && lowerIdxs.length <= 4 ? 'dots' : null
    const c = glyph.contours[tallest.k]
    stemRingList = rings([c], [c.light], 8)
    sy0 = tallest.b[1]
    sy1 = tallest.b[3]
  }
  const sh = sy1 - sy0
  if (sh < 30) return null
  const mid = scanlineXRange(stemRingList, sy0 + sh * 0.55, boundLo, boundHi)
  if (!mid) return null
  const stemW = Math.max(15, mid[1] - mid[0])
  let minBotLeft = mid[0]
  for (const frac of [0.06, 0.12, 0.18, 0.24]) {
    const span = scanlineXRange(stemRingList, sy0 + sh * frac, boundLo, boundHi)
    if (span && span[0] < minBotLeft) minBotLeft = span[0]
  }
  return (mid[0] - minBotLeft) / stemW > 0.45 ? 'small' : 'straight'
}

/** Replace only the edited 幺 and/or 糹/糸 lower-part occurrence(s) inside `glyph`, keeping every
 * other stroke and layout proportion native to `host`.
 * @param {{ contours: any[], box: number[] }} glyph @param {string} host
 * @param {number[][]} paths @param {SiteEdit[]} edits
 * @param {number[]} region @param {boolean} atRoot
 * @param {{ fontStyle?: string, isPrimary?: boolean, nativeInk?: number | null, nativeYao?: { contours: any[], box: number[] } | null, bottomEdits?: SiteEdit[] }} [opts] */
export function replaceYaoInPart(glyph, host, paths, edits, region, atRoot, opts = {}) {
  const { fontStyle = 'serif', isPrimary = true, nativeInk = null, nativeYao = null, bottomEdits = [] } = opts
  const groups = alignedYaoGroups(glyph, host, paths.length, fontStyle, isPrimary, nativeYao)
  if (!groups) return null
  const allBoxes = glyph.contours.map(c => pointsBox(c.light))
  const cut = new Set()
  /** @type {any[]} */
  const nativeAdditions = []
  /** @type {{ group: YaoGroup, formId: string, skipStem?: boolean }[]} */
  const wholeSwaps = []
  /** @type {Map<number, any[]>} */
  const upperContoursBySite = new Map()
  // Skip bottom replacement at sites whose native host already draws the requested VR/7CF9 form.
  /** @type {SiteEdit[]} */
  const activeBottomEdits = []
  for (const botEdit of bottomEdits) {
    const group = groups[botEdit.index]
    if (!group) return null
    if (classifyNativeSilkBottom(glyph, group, allBoxes) === botEdit.formId) continue
    activeBottomEdits.push(botEdit)
  }
  const botByIdx = new Map(activeBottomEdits.map(e => [e.index, e]))

  for (const edit of edits) {
    const group = groups[edit.index]
    if (!group) return null
    const hasBottomEdit = botByIdx.has(edit.index)
    const native5 = !group.stemCut ? classifyDetachedYao5(glyph, group.indices, group.box) : null
    if (native5 && (edit.formId === 'detached' || edit.formId === 'folded' || fontStyle === 'sans' || fontStyle === 'serif')) {
      if (edit.formId === 'detached') continue // Native strokes are already detached; preserve verbatim.
      group.indices.forEach(i => cut.add(i))
      if (edit.formId === 'folded') {
        const added = foldedContoursFromNative(native5)
        nativeAdditions.push(...added)
        upperContoursBySite.set(edit.index, added)
      } else if (edit.formId === 'returning' || edit.formId === 'folded-returning') {
        if (fontStyle === 'serif') {
          const hookedMid = withSerifReturningHookOnMidDiag(native5)
          if (hookedMid) {
            const baseContours = edit.formId === 'folded-returning'
              ? foldedContoursFromNative(native5).map(ct => ct === native5.midDiag.c ? hookedMid : ct)
              : [native5.bar.c, native5.dot.c, hookedMid, native5.topDiag.c, native5.shortDot.c]
            nativeAdditions.push(...baseContours)
            upperContoursBySite.set(edit.index, baseContours)
          } else {
            wholeSwaps.push({ group, formId: edit.formId, skipStem: hasBottomEdit })
          }
        } else {
          const hook = returningHookContourFromNative(native5)
          if (hook) {
            const baseContours = edit.formId === 'folded-returning'
              ? foldedContoursFromNative(native5)
              : [native5.bar.c, native5.dot.c, native5.midDiag.c, native5.topDiag.c, native5.shortDot.c]
            const added = [...baseContours, hook]
            nativeAdditions.push(...added)
            upperContoursBySite.set(edit.index, added)
          } else {
            wholeSwaps.push({ group, formId: edit.formId, skipStem: hasBottomEdit })
          }
        }
      } else {
        wholeSwaps.push({ group, formId: edit.formId, skipStem: hasBottomEdit })
      }
    } else {
      group.indices.forEach(i => cut.add(i))
      wholeSwaps.push({ group, formId: edit.formId, skipStem: hasBottomEdit })
    }
  }

  // Locate and replace lower silk contours (`小` / `𡭔` / `{86}`) for each active bottom-edited site.
  /** @type {{ index: number, group: YaoGroup, formId: string, bottomBox: number[], refPart: { contours: any[], box: number[] } }[]} */
  const bottomSwaps = []
  for (const botEdit of activeBottomEdits) {
    const group = groups[botEdit.index]
    const [gx0, gy0, gx1] = group.box
    const gw = gx1 - gx0
    const srcContours = group.indices.map(i => glyph.contours[i])
    const { lowerIdxs, origSrcBox } = silkLowerIndices(glyph, group, allBoxes, cut)
    lowerIdxs.forEach(k => cut.add(k))

    let refUpperPart
    if (group.stemCut) {
      const stemCut = group.stemCut
      // Trim the narrow stem column slightly higher than yCut so sloped 幺 bottom bars leave no stub.
      const stemTrimY = stemCut.yCut + 50
      const upperClipped = clipContoursToRects(srcContours, [
        [origSrcBox[0] - 20, stemCut.yCut, stemCut.stemX0 - 4, origSrcBox[3] + 20],
        [stemCut.stemX1 + 4, stemCut.yCut, origSrcBox[2] + 20, origSrcBox[3] + 20],
        [origSrcBox[0] - 20, stemTrimY, origSrcBox[2] + 20, origSrcBox[3] + 20],
      ], polyBox => polyBox[3] > stemCut.yCut + 40)
      refUpperPart = upperClipped.length ? makePart(upperClipped) : makePart(srcContours)
      // If 幺 itself was NOT edited, keep the native upper 幺 verbatim while discarding the fused stem!
      if (!edits.some(e => e.index === botEdit.index)) {
        group.indices.forEach(i => cut.add(i))
        nativeAdditions.push(...upperClipped)
        upperContoursBySite.set(botEdit.index, upperClipped)
      }
    } else {
      refUpperPart = makePart(srcContours)
      if (!upperContoursBySite.has(botEdit.index)) upperContoursBySite.set(botEdit.index, srcContours)
    }

    const lowerBoxes = lowerIdxs.map(k => allBoxes[k])
    if (group.stemCut) lowerBoxes.push([group.stemCut.stemX0, origSrcBox[1], group.stemCut.stemX1, group.stemCut.yCut])
    const rawBot = lowerBoxes.length ? union(lowerBoxes) : [gx0, glyph.box[1], gx1, gy0]
    const bx0 = Math.min(rawBot[0], gx0 + gw * 0.04)
    const bx1 = Math.max(rawBot[2], gx1 - gw * 0.04)
    const by0 = rawBot[1]
    bottomSwaps.push({ index: botEdit.index, group, formId: botEdit.formId, bottomBox: [bx0, by0, bx1, gy0], refPart: refUpperPart })
  }

  const keep = glyph.contours.filter((_, i) => !cut.has(i))
  const target = atRoot ? fitted(glyph.box, region, constants.STRETCH) : region
  if (!wholeSwaps.length && !bottomSwaps.length) {
    if (!cut.size) {
      // Every edited site is already native detached: place identically to the unedited host glyph.
      const fit = fitted(glyph.box, region, constants.STRETCH)
      return [placed(glyph, glyph.box, fit, nativeInk ?? partInk(glyph), `glyph ${host}`)]
    }
    const outPart = derived(glyph, [...keep, ...nativeAdditions], glyph.box)
    return [{ ...placed(outPart, glyph.box, target, partInk(outPart), `${host} · 幺`), fixed: true }]
  }

  const pieces = []
  const kept = [...keep, ...nativeAdditions]
  const glyphW = Math.max(1, glyph.box[2] - glyph.box[0])
  for (const { group, formId, skipStem } of wholeSwaps) {
    const srcContours = group.indices.map(i => glyph.contours[i])
    const env = (group.box[2] - group.box[0]) < glyphW * 0.62 ? 'left-radical' : 'standalone'
    let orig
    if (group.stemCut) {
      const origBox = union(srcContours.map(c => pointsBox(c.light)))
      const upperContours = clipContoursToRects(srcContours, [[origBox[0] - 20, group.stemCut.yCut, origBox[2] + 20, origBox[3] + 20]])
      orig = upperContours.length ? makePart(upperContours) : makePart(srcContours)
      const rep = matchedYaoForTarget(formId, orig, group.box, fontStyle, env)
      if (!skipStem) {
        const joinY = stemJoinY(rep, group.box, group.stemCut)
        const stemCut = group.stemCut
        const stemContours = clipContoursToRects(srcContours, [
          [origBox[0] - 20, origBox[1] - 20, origBox[2] + 20, stemCut.yCut - 4],
          [stemCut.stemX0 - 6, stemCut.yCut - 30, stemCut.stemX1 + 6, joinY],
        ], polyBox =>
          polyBox[0] <= stemCut.stemX1 + 12 &&
          polyBox[2] >= stemCut.stemX0 - 12 &&
          polyBox[1] <= origBox[1] + (stemCut.yCut - origBox[1]) * 0.45
        )
        kept.push(...stemContours)
      }
      const idx = groups.indexOf(group)
      if (idx >= 0) upperContoursBySite.set(idx, rep.contours)
      pieces.push(placed(rep, rep.box, group.box, partInk(rep), `幺 · ${formId}`))
    } else {
      orig = makePart(srcContours)
      const rep = matchedYaoForTarget(formId, orig, group.box, fontStyle, env)
      const idx = groups.indexOf(group)
      if (idx >= 0) upperContoursBySite.set(idx, rep.contours)
      pieces.push(placed(rep, rep.box, group.box, partInk(rep), `幺 · ${formId}`))
    }
  }

  for (const { index, group, formId, bottomBox, refPart } of bottomSwaps) {
    const [bx0, by0, bx1] = bottomBox
    const [, gy0, , gy1] = group.box
    const bw = bx1 - bx0, gh = gy1 - gy0
    let targetBotBox
    if (formId === 'dots') {
      const gap = Math.max(26, gh * 0.08)
      const by1 = gy0 - gap
      const maxH = Math.max(265, bw * 0.78)
      const adjY0 = by1 - by0 > maxH ? by1 - maxH : by0
      targetBotBox = [bx0, adjY0, bx1, by1]
    } else {
      const upperContours = upperContoursBySite.get(index) ?? refPart.contours
      const cx = (bx0 + bx1) / 2
      const joinY = upperBarJoinY(upperContours, group.box, cx, bw * 0.18)
      targetBotBox = [bx0, by0, bx1, joinY]
    }
    const botPart = matchedSilkBottom(formId, refPart, targetBotBox, fontStyle)
    pieces.push(placed(botPart, botPart.box, targetBotBox, partInk(botPart), `糹 · ${formId}`))
  }

  // Normalize outer winding via `wound` so kept host/stem contours always share `WINDING` with `rep`
  // and overlapping stem-to-幺 junctions stay solidly filled under SVG nonzero fill-rule.
  const baseGlyph = /** @type {any} */ (glyph).reverse ? glyph : wound(glyph)
  if (kept.length) pieces.unshift(placed(derived(baseGlyph, kept, glyph.box), glyph.box, glyph.box, partInk(glyph), `glyph ${host}`))
  const merged = svgPart(svgPath(pieces))
  return [{ ...placed(merged, glyph.box, target, partInk(merged), `${host} · 幺`), fixed: true }]
}
