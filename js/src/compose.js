// @ts-nocheck: a port of han-compose's Python, kept line for line; its types are the arrays it reads.
import { FILLED_FRAMES, HELD_STROKE, heldBox, raisedInside } from './filled-frames.js'
import { besideBars, carve, groupedStrokes, inkStrokes, joined, likeContours, listing, lost, lostBox, namedStrokes, sameStroke, seated, shapedStrokes, strokesOf } from './subtract.js'
import fangsongComponents from './fangsong-components.json' with { type: 'json' }
import fangsongFoot from './fangsong-foot.json' with { type: 'json' }
import gowunBatang from './gowun-batang.json' with { type: 'json' }
import { resolveYaoForm } from './yao-forms.js'
import { resolveSilkBottomForm } from './silk-forms.js'
import { silkBottomPart } from './silk-part.js'
import { resolveShiTopForm } from './shi-forms.js'
import { shiTopPart } from './shi-part.js'
import { resolveGaoForm } from './gao-forms.js'
import { gaoStem } from './gao-part.js'
import { alignedYaoGroups, collapseYaoHost, containsSilkBottomVariant, containsYaoVariant, matchedYaoForTarget, replaceYaoInPart, splitYaoHostContours } from './yao-surgical.js'
import cuanForms from './cuan-forms.json' with { type: 'json' }
import { fangsongDottedHe, fitDottedHe, isDottedHe, markDottedHe } from './dotted-bopomofo.js'
import { columnClearance, settleColumns } from './column-spacing.js'
import { finishGrassTang, isGrassTang, markGrassTang } from './grass-tang.js'
import { containsU26201, u26201Choice } from './u26201-forms.js'
import { u26201Part, yaoPart } from './u26201-part.js'
import { ratePart, rateParts } from './rate-drawing.js'
import { containsRateForm, rateRenderChoice, rateFormsFor } from './rate-forms.js'
import { checkedHook, clearHookContacts, markHook } from './directional-enclosures.js'
import { hookFloor, liftHookStems } from './hook-floor.js'
import { balanceHookRows, balancePenCanopy, fitBareHookRow, fitCanopyHead } from './canopy-layout.js'
import { fitHookDonor, isHookCounter, lowerHookSeat, openHookCounters } from './hook-seat.js'
import { stackedHookPart } from './stacked-hook.js'
import fangsongZhi from './fangsong-zhi.json' with { type: 'json' }
import extensionJ from './extension-j-ids.json' with { type: 'json' }
import haNine from './ha-nine.json' with { type: 'json' }
import { isRouOverlay, rouOverlayParts } from './rou-overlay.js'
import { yiCrossDonor, yiCrossParts, yiLowerRightDonor, yiLowerRightFrame } from './yi-cross.js'
import { qiStack, qiOperands, qiFamilyDonors, qiFamilyParts } from './qi-family.js'
import { usesYuan, yuanParts, yuanReference } from './yuan-pyramid.js'
import { ghostParts, usesGhostForm } from './ghost-form.js'
import { mianTuBase, mianTuCanonical, mianTuParts } from './mian-tu-form.js'
import diamondSyllable from './diamond-syllable.json' with { type: 'json' }
import { aspectOf, drawingOf, kept as strokesHeld, PEERS as STROKE_PEERS } from './stroke-check.js'
import { compatibilityIdeograph, grassShape, DOTTED_PARTS, MIN_VARIANT_CONTOURS, partKey } from './variants.js'
import { isRuleDisabled, recordRuleFired } from './rule-registry.js'
import { consensusAspectPenalty, consensusLogAspect, logAspect, preferOwnOverStretchedHost, stretchPenalty } from './donor-scoring.js'
import { blendByUncertainty, shapeFeaturesFromParts } from './subtree-features.js'
import { applyStemPreservingStretch } from './stem-stretch.js'
import { yieldFacingProtrusions } from './contextual-yield.js'
import { archOver, balanceUnderArch, cutsWall, drawsInJoined, fitUnderArch, inkOverlap, isInterlockedVerticalPair, resolveInterlockCollision, trimFirstStroke } from './interlock-space.js'
import { alphabeticLines, alphabeticBlockParts, lettersOnly } from './alphabetic-row.js'
import { isPua } from './pua.js'
import { indexedEnclose, indexedEnclosureRooms, parseEnclosureIndex, isTrivialOverlayModifier, parameterizedOverlay, parseOverlayModifier, settleStemOverlays } from './parameterized.js'
import { relaxEnclosureProtrusion } from './enclosure-protrusion.js'
import { holds, passed, sweptFoot } from './swept-foot.js'
import { FALLING_TOP, fallingTop, seatFallingTop } from './falling-top.js'
import { seatLoneDot } from './lone-dot.js'
import { TICK, TICK_HOST, inkAcross, seatTick, tickedFrame } from './head-tick.js'
// A port of han-compose's composer (`compose.py`, `Composer.compose`) over its web export: a sequence
// drawn from parts other characters' designers drew. The export carries what the composer reads
// when it draws: the learned layout, each character's glyph, and every host of each operand in each
// place in the composer's index order, each with its cut; `ranked` weighs the whole list against
// the target as `Composer._ranked` does, so an entry with no clean cut still takes a place. What it
// does not carry (teachers, KanjiVG's groups for overlays, the standalone model) falls back the way
// the composer falls back without them: rows of three share their axis by `SHARES`.
//
// Beyond the composer, a stacked operand whose donor drew it into the component above it closes on
// to the operand above wherever the two cuts leave a seam (`space`, `closed`), not only under a cover, ⿾
// mirrors its operand, ⿿ turns it half round, 〾 draws it as it is, ㇯
// draws its second operand as a cut out of the first, and ⿼ ⿽ enclose from the right and the lower
// right, their inner part placed in the room the outer one leaves.
//
// Everything here is synchronous. `data.rec(key)` answers a key's record, `data.hosts(key, place)`
// every host entry of it there, cut or not, and `data.places(key)` the places it is held in; each
// answers empty for a key the export lacks or whose file is not loaded yet (which the caller loads
// before drawing again). A store that holds the export's identity table also answers
// `data.identity(key)`: the key's sequence and the character it describes, without its record; one
// over an export with a kin table answers `data.kin()` with it (`kin`, `kinOuter`).
import { EM_BOX, area, centre, contourSections, count, cutContours, derived, drawnBox, drawnContours, fill, fitted, grown, groupRings, joinedDrawing, makePart, mapped, partInk, partOf,
  placed, pointsBox, pyRound, raster, rings, scaleOf, segments, shrunk, square, stretchOf, targetFor, union, windingOf, within } from './geometry.js'
import { grassPairs, connectedGrass, contextualGrass } from './grass-forms.js'
import { headLean } from './head-forms.js'
import { TOP_ER_DONORS, cutTopErDonor, erCurved, erFoot } from './er-forms.js'
import { xiaoHook } from './xiao-forms.js'
import { YEN_STRETCH, drawsYen, jiongLid, onYen, danDot, dotShare, openedRoom, splitStack, wallBar, yenBar, yenCells, splitLowestBar, splitYen, yenFoot, yenSpread, yenStanding, yenFromQing, yenSources, yenTwin } from './yen-forms.js'
import { KANGXI_YU, isKangxiYu, isPlainYu, plainYuHostSet, sansSerifKangxiYuTop, swapYuInners, twinXiSlants, twinXiWings, yuDonors, yuGlyphDisagrees, yuSlantsFromTick } from './yu-forms.js'
import { doorFrame, raisedDoor, underDoor } from './door-frames.js'
import { flatDoorAgrees } from './flat-doors.js'
import { brushFace, ownFormsOnly, componentParts, tianPair, componentPosition, componentPositionBox, componentRecord, containsComponentForm, onlyTianForms, tianLength, tianCut, hasForcedForms, containsForcedForm, isComponentForm, isCutForm, isForcedCharacter, isAtomicForm, isGroupedForm, isNativeForm } from './component-forms.js'
import { features, forwardWithSpread } from './layout.js'
import { CONSTRUCTS, BODY_FORMS, IVD_FORMS, SURROUND_CONSTRUCTS, bodyForm, constructBody, constructHosts, constructParts, ivdParts } from './constructs.js'
import { pyramidCells, pyramidOnBaseLayout } from './pyramid.js'
import { pyramidRows, pyramidOnBase } from './pyramid-rows.js'
import { hangulClusterAt, jamoClass } from './hangul.js'
import { hangulLetters } from './hangul-ids.js'
import { toConjoiningJamo } from './hangul.js'
import { BIANG_INTERIOR_IDS, jyuCorners, specimenFor, specimenParts, containsSpecimen } from './specimen-parts.js'
import { referenceLayout, referenceBoxes, referenceSources } from './reference-layout.js'
import { fangsongJianBirang } from './fangsong-jian-birang.js'
import { tileHost } from './fangsong-tile.js'
import { brushSweepRoom, brushSweepParts } from './brush-sweep-rooms.js'
import { isShrineJade, shrineJadeSources, shrineJadeParts } from './shrine-jade.js'
import { baMiWuSources, geFrameDonors, geFrameParts, eulSources, nativeEulParts, riPieSources, woodblockGeParts, woodblockGeSources, componentFix, enclosedZeroTarget, growthDirection, INCOME_IDS, incomeBoxes, KU_ENCLOSURE_IDS, kuEnclosureDonors, kuEnclosureParts, kuRows, moOverlayBoxes, WATER_XING_DONORS, WEALTH_IDS, wealthBoxes } from './component-fixes.js'
import { isOutbound, markFace, markParts } from './marks.js'
import { fuVariant } from './fu-variant.js'
import { formToSwap, glyphForm, hasUcvForms, insideDonors, namedForms, partnerKey, spelledCharacter, swappedInside } from './ucv-glyph-forms.js'
import { SI_CHAIN, siChainForm, siBendDonor } from './si-chain.js'
import { isYouChain, youChainDonors, youChainParts, youHookPiece } from './you-chain.js'
import { chainHost, hostChainParts, standaloneHostParts, fitNestedHostChains } from './host-chain.js'
import { birdChainParts } from './bird-chain.js'
import { birdOutlineDonors, birdOutlineParts } from './bird-outline.js'
import { fitRecordedInk } from './chain-ink.js'
import { correctedChain, drawingChain } from './chain-corrections.js'
import { historicalNativeChar } from './historical-chains.js'
import { guideChainParts, guideChainDonor } from './guide-chain-cuts.js'
import { booklet, bookletParts } from './rcc-booklet.js'
import { rccParts, rccDonors, rccLeafBoxes, numberRccLeaves, editableRccParts } from './rcc-forms.js'
import { recordedNativeGlyph } from './recorded-native.js'
import { recordedArcParts, recordedArcDonors } from './recorded-arcs.js'
import { THREE, bentPart, bentRoom, bentSeat, bentStroke, bentStrokeParts, bentThreeParts, endsLow } from './bent-stroke.js'
import { recordedChainNative } from './recorded-chains.js'
import { excludedShiContext } from './shi-context.js'
import { BOAT_VERTICAL_KEY, needsBoatVertical } from './boat-vertical.js'
import { nativeStroke, reconstructStroke, strokeDonor } from './stroke-donors.js'
import { chainForm, chainRoom, isChain, parseChain, STROKE_ALIASES } from './stroke-chain.js'
import { ENCODED_CUSTOM_COMPONENTS, STROKE_CHAINS, customAt, isSpace, modifierAt, splitToneMarks, takesModifier, toneMarksAt, turnAngle } from './tree.js'
import { balanceUpright, boxOf, isWeighted, slotOf, turnInto, turnParts, turnedRoom, turnedSpacing } from './turned-parts.js'
import { fullFormOf } from './full-forms.js'
import { airedBox, insetBox, HALBERD_FRAMES, holdsInHalberd, isBox, isDense, isFlat, openedAcross, roomFor, GAINED, NARROWER } from './halberd-frame.js'
import { outlineDigest } from './sha256.js'
import componentConstants from './constants.json' with { type: 'json' }
import enclosureSeats from './enclosure-seats.json' with { type: 'json' }
import POSITIONAL_FORMS from './positional-forms.json' with { type: 'json' }
import numberedFiveContext from '../data/numbered-five-context.json' with { type: 'json' }
import fangsongZero from './fangsong-zero.json' with { type: 'json' }
import wheatFaceCuts from '../data/wheat-face-cuts.json' with { type: 'json' }
import alternateNe from './genzui-alternate-ne.json' with { type: 'json' }
import pyramidCatalog from './pyramid-glyphs.json' with { type: 'json' }
import { createRenderNormalizer, ENCLOSED_DEER, isStackedDeerSpelling, spellingTwins } from './normalization.js'

/** A form laid out as the character whose footprint it shares, where the layout has no usual box for
 *  the form in its place: 𤣩, 王 with its last stroke rising, stands under 㲄's 冖 as 王 does. */
const X_00103_KEYS = new Set(['\uECF9', '&X-00103;', '{104}'])
const LAYOUT_ALIASES = Object.freeze({
  '𤣩': '王',
  '\uECF9': '癶',
  '&X-00103;': '癶',
  '{104}': '癶',
  '\uF101': '癶',
  '&X-00021;': '癶',
  '{21}': '癶',
})
/** Each positional form, the bases it is written for and where (朩 → [[木, B]]), in the table's order. */
const FORM_PLACES = new Map()
for (const [where, base, form] of POSITIONAL_FORMS) {
  if (!FORM_PLACES.has(form)) FORM_PLACES.set(form, [])
  FORM_PLACES.get(form).push([base, where])
}
/** The parts whose bar meets the legs of the part above them in a stack, and the share of their width,
 *  about the middle, where a touch is the stem's and no narrowing clears it (`BARRED_FEET`, `LEGLESS`). */
const BARRED_FEET = new Set(['木', '朩'])
const LEGLESS = 0.4
/** The least cells of the form raster such a part keeps clear of those legs, and the cells asked for first
 *  in a variable face, whose strokes are still thin when they are laid out. */
const FORM_CLEAR = 3, FORM_CLEAR_THIN = 5
/** Whether `form` is the positional form in `place` of a base that `part` is written for only elsewhere:
 *  氺, 水 at the bottom, is not 氵 on the left. Exports built before the composer kept them apart list it.
 *  @param {string} part @param {string} form @param {string} place */
const siblingForm = (part, form, place) => {
  const own = FORM_PLACES.get(part)
  if (!own || own.some(([, where]) => where === place)) return false
  return (FORM_PLACES.get(form) ?? []).some(([base, where]) => where === place && own.some(([mine]) => mine === base))
}

/** The most cuts of a hook frame a face can export and still leave the drawing without one that fits:
 *  faces export 13 or more of 鬼, which beat a borrowed frame, and at most 3 of the others. */
const FEW_CUTS = 3
/** The least height of a lower-left frame cut from another character, in heights of its own glyph. */
const FRAME_HEIGHT = 0.7

/** The share of a component's own outline points under which a cut with fewer outlines is a scrap of it.
 *  Sound cuts of 77 common components keep 0.36 or more in all six faces; the scraps keep 0.32 or less. */
const FRAGMENT = 1 / 3

// Positions in each source font’s em. Match the outline of む before using its opening.
const muKoForms = {
  'serif': {
    mu: 'ce52bff81597375da08ca24a1c5b12d83253b05b2ad9438a7360d10fdb7364d5',
    outer: [49, -67, 959, 791], inner: [354, 8, 680, 444], innerWeight: 0,
  },
  'fangsong': {
    mu: '5ebc6170b62b2c34932e5a0ed3f05736b35425826809091bcfc2c48857d9251f',
    outer: [55, -101, 964, 765], inner: [468, -1, 866, 493], innerWeight: 0.75,
  },
  'regular': {
    mu: '464dd595da0e1fdeacc20297ae9c1edc286f594a1ca6b251d7f82bd8bd86300e',
    outer: [73, -52, 872, 772], inner: [293, 42, 609, 412], innerWeight: 0.75,
  },
  'pen-writing': {
    mu: '25e2fc2d9b3385beac2512660570b672129080d256bea55013748b7e96851415',
    outer: [71, -73, 938, 755], inner: [354, 116, 835, 619], innerWeight: -0.375,
  },
  'woodblock': {
    mu: '3733f9d3b2fae0cd4cc97650429bb25b488260830baded39aa9c5088405a84df',
    outer: [72, -62, 928, 796], inner: [395, 68, 765, 485], innerWeight: 0,
  },
}

// Right-hand 朿 in the two-operand glyph 棘, including exports without leaf metadata.
const thornRightCuts = {
  'fd6e6c17841cafdf0b0227e4d24097853d38b17ab3774c2bea70a933fc57b51c': [1, 5, 6, 7, 8, 11],
  '2aaa98abb3219fdeea85c7c373bc99f1a8c646d35ea39c6da374c431e2606b28': [5, 6, 7, 8, 9, 11],
  '4aebb3ca0d597fb89a59d2577b866e2eb776258af7fd89921c3dc87781faa877': [0],
  'b479982acb0f7fcff9ad1dde8cb935c563180f2abd640ad1648a081cf049c8eb': [1],
  '5cf80d1b2f9743ef294cf94a1f102c89c70a0265fe9ad8420143e81ec466180d': [0],
  'b0a29b30481c5047e8a723b6a705c7dc94830ebf6d4a66a1f9d1b3dceea4a77e': [0, 2],
}
const isThornRow = node => node[0] === '⿲' && node[1] === '朿' && node[2] === '企' && node[3] === '朿' && !node.note
const isMuKo = node => node[0] === '⿶' && node[1] === 'む' && node[2] === '子' && !node.note

const pyramidGlyphs = new Map(pyramidCatalog.entries.flatMap(({ char, part, sequence, pair }) =>
  [sequence, `⿱${part}${pair}`, `⿱${part}⿰${part}${part}`].map(ids => [ids, char])))
const yanGlyphs = new Map(['⿳亠㐅厂', '⿱文厂'].flatMap(outer =>
  [['彡', '彥'], ['生', '產']].map(([inner, char]) => [`⿸${outer}${inner}`, char])))
const yanSources = new Map([['⿳亠㐅厂', '產'], ['⿱文厂', '產'], ['⿳亠丷厂', '产']])
// The stacked 日 pair has about this much outline ink in both exports.
const YAN_STACK_INK = 14000

/** A precomposed syllable's letters as the conjoining jamo run a font shapes; a run stays as it is.
 *  @param {string} syllable @returns {string} */
const runOfSyllable = syllable => {
  const letters = hangulLetters(syllable)
  if (!letters) return syllable
  const initial = toConjoiningJamo(letters.initial, 'L') ?? ''
  const medial = toConjoiningJamo(letters.medial, 'V') ?? ''
  const final = letters.final ? toConjoiningJamo(letters.final, 'T') ?? '' : ''
  return initial + medial + final
}

/** The medial a jamo run opens with, or '' when the run has none. @param {string} run */
const jamoVowel = run => [...run].find(letter => jamoClass(letter) === 'V') ?? ''

const BELOW_VOWELS = new Set(['\u1169', '\u116d', '\u116e', '\u1172', '\u1173'])
const DOT_VOWELS = new Set(['\u119e', '\u119f'])
/** Whether `part` is one Hangul syllable, precomposed or a run of jamo, with any tone marks. @param {string | any[]} part */
const isHangulSyllable = part => {
  if (typeof part !== 'string') return false
  const { rest } = splitToneMarks(part)
  return Boolean(rest && (hangulLetters(rest) || isJamoRun(rest)))
}

/** Whether `part` is one Bopomofo letter. @param {string | any[]} part */
const isBopomofoLetter = part => typeof part === 'string' && /^[\u3105-\u312F\u31A0-\u31BF]$/u.test(part)

/** Whether `part` is one Hiragana or Katakana letter (excluding combining/prolonged/iteration marks).
 *  @param {string | any[]} part */
const isKanaLetter = part => typeof part === 'string' && /^[\u3041-\u3096\u30A1-\u30FA\u31F0-\u31FF]$/u.test(part)

/** Whether `node` is a vertical stack (`⿱` or `⿳`) of kana letters. @param {any} node */
const isKanaStack = node => Array.isArray(node) && (node[0] === '⿱' || node[0] === '⿳') && node.length >= 3 && node.slice(1).every(isKanaLetter)

/** Whether `node` or any subtree inside it is a stacked kana block (used by `sketch()` so cold
 *  sketches load the kana glyph records they need). @param {any} node @returns {boolean} */
export function hasKanaStack(node) {
  if (!Array.isArray(node)) return false
  if (isKanaStack(node)) return true
  return node.slice(1).some(hasKanaStack)
}

/** Whether `text` is one run of conjoining jamo that forms a syllable. @param {string} text */
const isJamoRun = text => {
  const chars = [...text]
  const cluster = hangulClusterAt(chars, 0)
  return Boolean(cluster && cluster.end === chars.length)
}

export class LookupError extends Error { name = 'LookupError' }
/** A part's source must be at least this long along an axis for its scale there to count (`EVEN_LEAST`). */
const EVEN_LEAST = 60
/** How evenly a drawing scales its parts: the least scale any part takes along x or y over the
 *  greatest, 1 where every part keeps the proportions and the relative size its source drew (`_evenness`). */
function evenness(parts) {
  const scales = []
  for (const p of parts) if (!p.cut) for (const k of [0, 1]) {
    const length = p.source[k + 2] - p.source[k]
    if (length >= EVEN_LEAST) scales.push((p.target[k + 2] - p.target[k]) / length)
  }
  const least = Math.min(...scales)
  return scales.length && least > 0 ? least / Math.max(...scales) : 0
}

/** The first `n` hosts of a list in the composer's index order, by each entry's position `r`. */
const upTo = (list, n) => list.filter(h => h.r < n)

const isSelector = ch => ch !== undefined && /^[︀-️\u{E0100}-\u{E01EF}]$/u.test(ch)
/** The character a variation sequence varies, or null for any other key. Asked of every key the
 *  composer looks up, so a key of any other length is told at once. */
const variantBase = key => {
  if (key.length < 2 || key.length > 4) return null
  const base = String.fromCodePoint(key.codePointAt(0)), selector = key.slice(base.length)
  return isSelector(selector) ? base : null
}

// Rendering decompositions: 内's overlaid 人 and 戌's bar become the upper inner band.
const FILLED_TOP_FRAMES = new Map([
  ['戌', ['戊', '一']], ['内', ['冂', '人']], ['冈', ['冂', '㐅']],
  ['夙', ['𠘨', '歹']], ['𦉪', ['冂', '儿']],
  ['風', ['𠘨', '䖝']], ['风', ['𠘨', '乂']],
])

// Covers whose bar below is drawn inside their width: 宀, 冖, 穴, 雨.
const COVERS = new Set(['宀', '冖', '穴', '雨'])
const ROOF_OUTERS = new Set(['入', '人', '𠆢', '八'])
const COVER_ROOTS = new Set(['冖', '宀', '穴', '雨', '&X-00004;', '{4}'])
// Roofs that head a body under a cover: the base below them spans the cell, as 又 does under 𠆢 in
// ⿳穴𠆢又 (叜), rather than standing as the narrow block 害 and 宴 put under 丰 and 日.
const ROOF_BODIES = new Set(['𠆢', '人', '入'])
// How much of a designed body a run of a flat stack needs before it is drawn as one (`bodySupport`).
// One cut is a single accident of one character; from two the font is drawing the pair as a body.
// Measured over 178 stacked characters scored against their own glyphs: at one witness the rule
// moves 39 up and 23 down, at two 18 up and 7 down, at three 11 up and 3 down.
const BODY_WITNESSES = 2
// How much wider than it is tall a single-contour operand is before it counts as a bar.
const BAR_ASPECT = 5
// How much wider than tall a whole glyph may be before a stacked middle band flattens it as a bar:
// the flattest full component (工, 1.23 in the export) and the flattest one drawn as a band
// (丷, 2.04) fall either side of it.
const MIDDLE_FLAT = 1.5
// How much of a cover's width a box head takes, and the part below it, so the two stay in balance.
const BOX_HEAD = 0.72
const BOX_BODY = 0.85
// Covers whose only ink below the bar is their side strokes. 穴 and 雨 hang a middle stroke too,
// where a child touching it is drawn as it is.
const SIDE_COVERS = new Set(['宀', '冖', '&X-00004;', '{4}'])
const ENCLOSURE_CROWNS = new Set(['⿱⺊{84}', '⿱⺊&CDP-88E2;', '⿱⺊&X-00083;', '⿱⺊#(-乛丿)'])
// Covers whose upper edge is their bar: below a stack they close on the part above, as 學 and 覺
// set the 冖 on the 𦥑. 宀 and 穴 carry a dot above the bar, which would meet the part first.
const CLOSING_COVERS = new Set(['冖', '雨'])
// Width of the bar under a cover, as a share of the cover's width (0.70 in 定, 0.72 in 甍).
const COVER_BAR = 0.72
/** How far a middle 冖's ink overlaps the parts above and below it, in font units. */
const COVER_GAP = -24
// How much of a middle 冖's width the part above it must span before the cover closes on it: a
// narrow part would have the bar close on a post (⿳卜冖人).
const COVER_CLOSE_SHARE = 0.5
// The KRM ⿱⺊冖 top. `bar` is where the underside of the roof's bar falls, as a share of the roof's ink
// height from its top; a brush roof's left tip stands well above its bar. `height` is the share of the
// whole the top takes, where the face's own band leaves ⺊ too short. `KRM_GAP` is how far 人's apex
// stands below the bar, as a share of the whole: the manuscript tucks it close under the roof.
// Kureedo's roof underside at the centred stem is about 448 in its 274–546 ink band.
const KRM_TOP = { sans: { bar: 0.24, height: 0.7 }, serif: { bar: 0.34, height: null }, regular: { bar: 0.36, height: null }, 'pen-writing': { bar: 0.36, height: null }, woodblock: { bar: 0.34, height: null } }
const KRM_GAP = 0.035
// Share of its own height a component's top band covers, and the share of the component's width
// the ink in that band must span for the component to count as flat-topped.
const COVER_HEAD = 0.15, COVER_SPAN = 0.9
// How far past a cover's own ink the child may reach beside its side strokes before it is brought in.
const COVER_REACH = 1.05
// The band of white a stack under a cover keeps between its operands, as a share of the stack's
// height, and the most of its own height an operand gives up to open one.
const COVER_CLEAR = 0.09, COVER_TRIM = 0.15
// How much of its own width an operand's top must span to be drawn back from the one above: the 皿
// of 𡩬 spans four fifths and is drawn back, the 八 of 㝙 tapers to a point and is not. Measured
// across the ⿱宀 / ⿱冖 corpus the two kinds fall either side of a gap between 0.58 and 0.66.
const COVER_BROAD = 0.65
// The tallest an operand may be, against the foot that closes on to it, to count as the bar that
// foot's own shape is missing: the 一 of ⿳罒一𧘇 stands at 0.29 of its 𧘇, a body of its own does not.
const COVER_BARRED = 0.5

/** A description with this many leaves and no character to follow is drawn in cells: the
 *  composer's host cuts fit a character's positions, and a dense invented description has none, so
 *  its parts overlap. */
const CELL_LEAVES = 8
/** The gap between cells and the margin inside one, as shares of the cell's box. */
const CELL_GAP = 0.01
const CELL_INSET = 0.018
/** A single top part takes this share of a stacked description's height; the reference design for
 *  the 108-stroke 「ぼんのう」 gives 苦 about a quarter above a much taller bottom. */
const CELL_TOP = 0.28
/** A cut form changes its proportions by at most this much in a cell: its strokes have no masters to
 *  keep their weight (`cutInCell`). */
const CUT_STRETCH = 1.1
/** A part may stretch this much to fill its cell, more than the composer allows a placed part. */
const CELL_STRETCH = 4
/** Leaves from which a column is dense; how much narrower than usual a single part stands beside one;
 *  and the most of the width such parts take together. */
const CELL_DENSE = 5, CELL_BESIDE = 0.85, CELL_SIDES = 0.5
/** The descriptions the font draws only as a variation sequence (`IVD_FORMS`): no host draws them. */
const IVD_KEYS = Object.keys(IVD_FORMS)
/** How far, as a share of the region's width, a stem's room may stop short of the stem and of the
 *  part's outer edge: a T's (丅) reaches both, 廾's stops at a leg and 山's at an outer stem. */
const STEM_REACH = 0.12
/** The widest a bare stem (丨) is against its height. */
const STEM_ASPECT = 0.3
/** The least height of a stem's room against the part's: 十 has 0.44 under its bar, 大 0.25 over its
 *  arms, too little to hold anything. */
const STEM_ROOM = 0.3
// The share of a narrow row's cell the parts of a character drawn from its description cover, under
// which the character's glyph fills the cell instead.
const CELL_FILLED = 0.85
/** An inner part of a side enclosure sits inside its outer: it takes less than the cell's height.
 *  The middle row of a three-row description is inset across, as in the reference. */
const CELL_INNER_INSET = 0.15
const CELL_MIDDLE_INSET = 0.08
/** The axis an enclosure's two parts take when they are drawn apart: down for the top and bottom
 *  enclosures, across for the rest. Parts keep the tree's reading order, not the side the
 *  enclosure would put them on, since they no longer surround each other. */
const CELL_AXIS = { '⿵': 1, '⿶': 1 }
/** The scale `fitInside` walks down to, and the share of a box a room is short of before it gives way. */
const FIT_FLOOR = 0.45
/** The raster a part held over a swept foot is refitted on once the drawing is weighted. It covers
 *  the part and the margin round it, so a cell is a few font units and the margin several cells. */
const SETTLE_SIZE = 96
/** The parts that hold another at their lower right, also as the right half of a pair (广 of 𫩕). */
const CORNER_FRAMES = new Set('厂广尸户戶戸疒麻厤厭产歹𠃜屵庚')
/** Spelled-out halves that have a named cut-bearing component even in faces without a standalone glyph (Regular 龹). */
const COMPOUND_HALVES = new Map([['⿻丷夫', '龹'], ['⿻火二', '龹']])
/** The least white between a swept foot and the part it holds, in shares of the smaller side of
 *  the glyph it belongs to. */
const SWEEP_CLEAR = 0.032
/** The ideographs that are one stroke, beside the CJK Strokes block (㇒, ㇇). */
const STROKE_IDEOGRAPHS = new Set('一丨丶丿乙亅乚𠃌𠃍𠃊𠄌乛𠃎」')
const VERTICAL_STROKES = new Set('丨亅丿㇑㇚㇒㇓')
const HORIZONTAL_STROKES = new Set('一㇐㇀')
const CORNER_STROKES = new Set('𠃊𠃎」㇄㇗')
const DOTS = new Set('丶㇔')
/** Where a dot cut from a host stands in its cell of a row or stack: as large in `region` as in its
 *  host's face, shrunk only where the cell is narrower, and as high in a row (as far across in a
 *  stack) as the host sets it. */
const dotBox = (source, face, region, cell, axis) => {
  const native = mapped(source, face, region), cross = 1 - axis
  const size = [source[2] - source[0], source[3] - source[1]]
  const scale = Math.min((region[cross + 2] - region[cross]) / (face[cross + 2] - face[cross]),
    ...[0, 1].map(k => (cell[k + 2] - cell[k]) / Math.max(size[k], 1)))
  const at = []
  at[axis] = (cell[axis] + cell[axis + 2]) / 2
  at[cross] = (native[cross] + native[cross + 2]) / 2
  const half = size.map(side => side * scale / 2)
  at[cross] = Math.max(cell[cross] + half[cross], Math.min(cell[cross + 2] - half[cross], at[cross]))
  return [at[0] - half[0], at[1] - half[1], at[0] + half[0], at[1] + half[1]]
}
const isStroke = node => typeof node === 'string' && (/^[\u31C0-\u31EF]/.test(node) || STROKE_IDEOGRAPHS.has(node))
const namesStroke = node => typeof node === 'string' ? /^[\u31C0-\u31EF]/.test(node) : Array.isArray(node) && node.slice(1).some(namesStroke)
const unwrapVariant = node => {
  while (Array.isArray(node) && node.length === 2 && node[0] === VARIANT) node = node[1]
  return node
}
/** Whether `node` may stretch to fill a narrow-row cell `box`: vertical strokes fill tall columns
 *  and horizontal strokes fill wide bands, while dots and corner/bent strokes keep their proportions.
 *  @param {any} node @param {number[]} box */
const canFillStroke = (node, box) => {
  node = unwrapVariant(node)
  if (!isStroke(node)) return true
  const bw = box[2] - box[0], bh = box[3] - box[1]
  if (VERTICAL_STROKES.has(node)) return bh >= bw
  if (HORIZONTAL_STROKES.has(node)) return bw >= bh
  return false
}
/** The falling strokes, which at the upper left of ⿸ are the first stroke of 久 and 夂. */
const FALLING_STROKES = new Set(['丿', '㇒', 'ノ'])
/** The characters whose own stroke is that stroke, with the stroke's number: 久's first, and the
 *  left stroke of 八 for a face that joins the strokes of 久. */
const FALL_DONORS = [['久', 0], ['八', 0]]
/** Such a stroke's share of the cell's width and height, and how far down it the part's corner
 *  lies: the stroke runs through the left end of the part's top edge, as the first stroke of 久
 *  runs through the start of its second, and falls on down the part's left side. */
const FALL_SIZE = [0.38, 0.5], FALL_JOINT = 0.42
/** How far inside the stroke the corner's tip lies, in upright strokes' widths: a serif's stem or
 *  a brush's first press stands over the bar, where the leaning stroke has moved on to the right,
 *  and would show beside it. */
const FALL_SUNK = 0.1
/** A part with no such corner (人, 厶, a part led by a stem): how far down the stroke its top
 *  lies, and how it keeps clear of the stroke's foot. It moves in from the left by a share of the
 *  cell's width at a time, a number of times at most, until its ink is this many upright strokes'
 *  widths from the stroke's. */
const FALL_OPEN = 0.7, FALL_STEP = [0.03, 8], FALL_CLEAR = 0.5
/** A bar a falling stroke can meet at its left end, in the drawing's stroke widths: how far
 *  below the part's top its edge may lie, how long the edge runs from its left end, how much of
 *  that run is the corner, and how far the rest may fall and rise to the right. A brush bar rises a little; a dot or a
 *  slanted stroke falls or climbs more, and a stem is too short. The band and the lengths along
 *  the edge are in upright strokes' widths, which a serif face keeps where its level strokes thin
 *  out; the fall and the rise are in level strokes'. */
const BAR_BAND = 1.75, BAR_RUN = 3, BAR_CORNER = 1.5, BAR_FALL = 0.15, BAR_RISE = 0.6
/** The share of the part's width at each end left out when its top is found: a serif at a bar's
 *  far end or a brush's first press at its corner may stand proud of the bar, where a stem that
 *  rises from the middle (木, 申) makes the bar no top edge at all. Between the ends, ink that
 *  stands this many upright strokes' widths over the bar, with the bar on both sides of it, is
 *  such a stem however short it is (中, 古). */
const BAR_ENDS = 0.15, BAR_PROUD = 0.75
/** How large a part that is one glyph may stand under such a stroke, against the share of the face
 *  its own glyph takes: a character may grow a little, and a bare stroke, whose glyph alone fills
 *  half the face, is set smaller, so a dot stays a dot at the lower right. */
const UNDER_STROKE_GROWTH = 1.3, UNDER_STROKE_STROKE = 0.6
/** Any other bare stroke at the upper left: the stroke's box and the box of the part to its
 *  lower right, as shares of the cell from its lower-left corner. The two keep to columns of
 *  their own, so the part never has to shrink away from the stroke. */
const SIDE_STROKE = [0, 0.2, 0.4, 1], SIDE_BODY = [0.44, 0, 1, 0.7]
/** Frames a font sets as a left half and a right half: the halves stand at the sides of the cell
 *  and the enclosed part sits between them (𦥑 in ⿴𦥑囟, read as ⿲). */
const SPLIT_FRAMES = new Set(['𦥑'])

/** The axis a host place runs along: 0 for a side, 1 for a band, null for an enclosure's inside. */
const PLACE_AXIS = { L: 0, C: 0, R: 0, T: 1, M: 1, B: 1 }

/** The most of its grown heavy master a static part takes: three quarters of the outline's 20-unit
 *  growth keeps thin counters open, where the full growth closes them into hairlines. */
const STATIC_WEIGHT = 0.75
// The power of its scale a pressed stem's width follows where the export states none, as `PART_STEMS`.
const PRESSED_STEM_POWER = 0.35
/** 山 has no counter to close. Its own glyph shrunk to about a third, over 糸 in a column of
 *  ⿲彳⿱山糸攵 or ⿲彳⿱山糸亍, may take its grown master this far to keep the stroke of the parts beside it. */
const SHAN_REACH = 1.5
/** A short stack in a tall column of a ⿲ keeps to the top of its column, leaving the rest empty:
 *  山 over 一 in ⿲彳⿱山一攵 stands as 微 and 徵 set it, with 攵 filling the lower right. A stack is
 *  short when each part stays under this share of the column's height at the column's width, and
 *  both together under `SHORT_STACK`; it is then drawn in the top `SHORT_STACK` of the column,
 *  twice the 0.28 that `CELL_TOP` gives one top part, and its lower part closes to
 *  `SHORT_STACK_GAP` under the upper. Measured on the parts' own glyphs, before any host cut:
 *  徵 sets 山's foot 66 units above the 王 below it, 7% of the column; the stack is placed at 7.6%
 *  so its own spacing settles there. */
const SHORT_STACK_PART = 0.45, SHORT_STACK = 0.56, SHORT_STACK_GAP = 0.076
/** Share of a donor's overlap a nested stack closes by: at the root the seam closes fully, inside
 *  another node that same overlap crowds what it sits under (⿱一𧘇 under 罒 in ⿱宀⿳罒一𧘇). */
export const CLOSED_NESTED = 0.45
/** How much of the gap between two stacked operands a donor's overlap has to cover before the pair
 *  is closed: an overlap the designer drew somewhere else (八 under 宀) is no seam to weld shut. */
const CLOSED_SHARE = 0.15
/** The widest top span a lower operand may have before `closed` treats it as bar-topped rather than
 *  peaked: a flaring left leg (月 in woodblock) narrows the top bar's share of the box below
 *  `COVER_SPAN`, while peaked feet (𧘇) stay narrower still. */
const CLOSED_SPAN = 0.6
/** The share of a part's ink an arch may cover before the stroke that part leads with is trimmed. */
const INTERLOCK_WELD = 0.007
/** Steps in which a part raised under another is let down again until their ink no longer meets. */
const CLOSED_STEPS = 8
/** The share of a part's ink a static face leaves within a raster cell of the arch over it. */
const STATIC_INTERLOCK_TOL = 0.004
/** The tops that hold what stands under them between two sweeps. Every face draws that part as clear of one
 *  sweep as of the other (拳, 奏, 豢, 春, 癸); under a roof (人, 大, 八) it follows the roof's peak instead. */
const HOLDING_ARCHES = new Set(['𡗗', '龹', '𠔉', '癶', '\uECF9', '&X-00103;', '{104}', '\uF101', '&X-00021;', '{21}', '⿻火丷', '⿻丷火'])
/** The arches the fonts draw shorter over a wide part, as Pen draws 𡗗 over 臼 in 舂, where under 龹 and 𠔉
 *  they tuck the part in with its top drawn in, as in 券, 豢 and 桊. */
const RAISED_ARCHES = new Set(['𡗗'])
/** The farthest what such an arch holds slides to stand between the sweeps, as a share of the arch's width. */
const ARCH_BALANCE_MOST = 0.12
/** A part ends in a bar for `closed` where its lowest ink runs across it this thin, and this close to
 *  one straight line, both as shares of its width: 一, 二, 亠, 立 and 土 do, 艹 and 宀 do not. */
const BAR_THICK = 0.2, BAR_STRAIGHT = 0.05
/** The steepest such a bar runs: the brush faces slant theirs. A straight last stroke steeper than
 *  that, up to `SLANT_SLOPE`, is a slanted one, as 彡 ends. */
const BAR_SLOPE = 0.12, SLANT_SLOPE = 0.6
/** A last bar shorter than the strokes above it: the steps its foot is followed in across the group,
 *  the jump in height that ends it, and the least share of the group's width it spans. */
const SHORT_BAR_STEPS = 40, SHORT_BAR_JUMP = 0.05, SHORT_BAR_SPAN = 0.4
/** How many places across a part its lowest ink is read at. */
const BAR_READS = 15
/** How deep from its top, and how wide there, a lower operand reads as led by a bar or a row of dots
 *  (工 and 王 in the slanted faces, 米) that must stay clear of a bar above it. */
const BAR_LED_HEAD = 0.2, BAR_LED_SPAN = 0.5
/** The least share of a three-band stack's height an enclosed middle band takes: a 口 or 日
 *  compressed to a sliver reads as a gap between two bars. */
const MIDDLE_BAND = 0.4
/** Middle operands drawn as a closed box: they need height to keep their counter open. */
const ENCLOSED_MIDDLE = new Set(['口', '日', '田', '目', '罒', '回', '囗', '曰'])
/** Single strokes outside the CJK Strokes block: none is a body for 乚 to pierce in a ⿻ overlay. */
const YIN_PIERCE_SKIP = new Set([
  '丶', '丿', '丨', '亅', '乚', '乙', '𠃊', '𠄌', '𠃋', '𠃌', '𠃍', '𠃑', '𠄎', '乀', '乁', '乛', '𡿨', '⺃',
])
/** Whether `ch` is a body 乚 can pierce: any component other than an empty slot or a single
 *  stroke. A level bar (一, ㇐) is crossed like a body, as in 七. */
/** The most a cut of 乚 through a body is stretched from its place in another character. */
const YIN_CUT_STRETCH = 1.2
/** The clear width 乚 keeps on each side of its stem in a gap, as a share of the cell: the strokes
 *  grow into it when the drawing takes a heavier weight. */
const YIN_CLEAR = 0.035
/** The most of its width a body gives to the gap: past this its halves would be slivers, and 乚
 *  keeps to a stem. */
const YIN_GAP_MOST = 0.35
const yinPierceLeaf = ch => {
  if (ch === '㇐') return true
  const code = ch.codePointAt(0) ?? 0
  return ch[0] !== EMPTY && !YIN_PIERCE_SKIP.has(ch) && !(code >= 0x31C0 && code <= 0x31EF)
}
/** Whether `node` holds 乚 or, with `body`, a leaf 乚 can pierce. */
const yinPierceHolds = (node, body) => typeof node === 'string'
  ? (body ? yinPierceLeaf(node) : node === '乚')
  : Array.isArray(node) && node.slice(1).some(kid => yinPierceHolds(kid, body))
/** Enclosure operators whose frame outer 乚 pierces down the vertical centerline. */
const YIN_PIERCE_ENCLOSURES = new Set(['⿴', '⿵', '⿶'])
/** The most of a three-band stack's height a single component over a cover takes: a hollow roof
 *  (𰀉 over 冖, the top of 橐) otherwise reads as one band too many, with the bottom squeezed. */
const TOP_BAND = 1 / 3
/** The share of the region's width a three-band stack's middle band takes: a 口 or 日 set as wide as
 *  the bars above and below it looks stretched, and the font draws it narrower and taller. */
const MIDDLE_ACROSS = 0.72
/** How much of a pair's height the learned layout may give its top before its ink has to agree:
 *  past `LEARNED_TOP`, a top holding under `LEARNED_INK` of the pair's ink fills too little of it. */
const LEARNED_TOP = 0.55, LEARNED_INK = 0.4
/** Per-style least gap at the closest facing strokes (`Style.facing_least` in `compose.py`),
 *  used when an export carries no `FACING_LEAST` of its own. */
const STYLE_FACING_LEAST = {
  sans: [8, 4],
  serif: [12, 8],
  woodblock: [24, 21],
  fangsong: [16, 16],
  regular: [24, 20],
  'pen-writing': [25, 24],
}
const DEFAULT_FACING_LEAST = [12, 12]
/** Characters whose middle horizontal the font runs out past its right vertical: the textbooks
 *  end 丑's third stroke inside that vertical. Their own glyph and any host cut of them are drawn
 *  with the bar cut back to the vertical. A glyph the cut cannot be made in (a brush outline
 *  without separate bars) is left as the font draws it. */
const CONTAINED_MIDDLE_BARS = new Set(['丑'])

/** `⿰亻⿱亠女` as ['⿰', '亻', ['⿱', '亠', '女']], each operator taking `arity(op)` operands.
 * An operator's zi.tools modifier is retained as the array's `note`. */
export function parseTree(sequence, arity, render = false) {
  const chars = [...sequence]
  let at = 0
  const node = () => {
    if (at >= chars.length) throw new LookupError(`${sequence} is missing a component.`)
    let ch = chars[at++]
    // A component no code point names ({53}, &CDP-8BD0;, #(-𠃌㇉)) is one component.
    // Components later encoded in Unicode ({35} / &X-00035; -> 𲋄) are normalized directly.
    const custom = customAt(chars, at - 1)
    if (custom) { at = custom.end; return ENCODED_CUSTOM_COMPONENTS.get(custom.text) ?? custom.text }
    if (ENCODED_CUSTOM_COMPONENTS.has(ch)) return ENCODED_CUSTOM_COMPONENTS.get(ch)
    const n = arity(ch)
    if (!n) {
      if (isSpace(ch)) return ch
      // A run of conjoining jamo that forms one syllable is one component, as the editor reads it.
      const cluster = hangulClusterAt(chars, at - 1)
      if (cluster) { at = cluster.end; ch = cluster.text }
      if (isSelector(chars[at])) ch += chars[at++]
      // A tone mark belongs to the syllable it follows, not to the whole description.
      const end = toneMarksAt(chars, at)
      const tones = chars.slice(at, end).join('')
      at = end
      // Drawn, a standardized variation sequence is its compatibility ideograph (勺 U+52FA U+FE01 is
      // 勺 U+2F828), which more fonts draw.
      return (render ? grassShape(ch) ?? compatibilityIdeograph(ch) ?? ch : ch) + tones
    }
    let note = ''
    if (takesModifier(ch)) {
      note = modifierAt(chars, at)
      if (note) at += [...note].length + 2
      // A written half turn is the plain ⿿.
      if (ch === ROTATE && turnAngle(note) === 180) note = ''
    }
    const tree = [ch, ...Array.from({ length: n }, node)]
    // R+07C5 and UCV 441 鬼 forms group 儿 with 厶 or 丶 under 田/由/甶/𦥓.
    // Both readings draw the same 鬼 frame and visit head, 儿, tail in the same order.
    if (render && ch === '⿱' && !note &&
        (tree[1] === '田' || tree[1] === '由' || tree[1] === '甶' || tree[1] === '𦥓') &&
        Array.isArray(tree[2]) && tree[2][0] === '⿺' &&
        tree[2][1] === '儿' && (tree[2][2] === '厶' || tree[2][2] === '丶') && !tree[2].note)
      return ['⿷', ['⿱', tree[1], '儿'], tree[2][2]]
    if (note) tree.note = note
    return tree
  }
  const tree = node()
  if (at !== chars.length) throw new LookupError(`${sequence} has more components than its operators take.`)
  return tree
}

/** A glyph's ink box: its strokes can reach past its placement box, and inside a cell that overflow
 *  runs into the next cell, so a cell fits the ink. @param {any} part */
const tightBox = part => {
  const box = part.contours.reduce((b, c) => union([b, pointsBox(c.light)]), [Infinity, Infinity, -Infinity, -Infinity])
  return Number.isFinite(box[0]) ? box : part.box
}

/** The text of each leaf of a tree in reading order, an empty slot as ⬚. @param {any} node @returns {string[]} */
export function leafTexts(node) {
  /** @type {string[]} */
  const out = []
  /** @param {any} part */
  const walk = part => {
    if (part === null) { out.push(EMPTY); return }
    if (typeof part === 'string') { out.push(part); return }
    for (const child of part.slice(1)) walk(child)
  }
  walk(node)
  return out
}

/** The crown `coverHolds` moved above a cover, carried on the held stack so its host ranking sees it. */
const CROWN = Symbol('crown')
/** A node written out again as a sequence, including crossing constraints. */
export const keyOf = node => typeof node === 'string' ? node : node[0] + (node.note ? `[${node.note}]` : '') + node.slice(1).map(keyOf).join('')
/** Rebuild operands without losing their operator's crossing constraint or cover crown. */
export const mapOperands = (node, visit) => {
  const copy = Object.assign([node[0], ...node.slice(1).map(visit)], node.note ? { note: node.note } : {})
  if (node[CROWN] !== undefined) Object.defineProperty(copy, CROWN, { value: node[CROWN] })
  return copy
}

/** An empty slot, as the editor writes it (EMPTY in ids-input's core). The composer lays a tree with empty
 *  slots out as it would a whole one, each empty slot an operand it knows nothing of (the layout
 *  reads its place's defaults, its ink is the unknown operand's), and draws no ink there: the slot
 *  becomes a placeholder in the box its node gave it. han-compose itself draws no empty slots. */
export const EMPTY = '⬚'
/** Whether a node is an empty slot, numbered in reading order (`⬚0`, `⬚1`, …) by `compose`. */
export const isEmpty = node => typeof node === 'string' && node[0] === EMPTY
/** Whether `node` holds an empty slot at all. */
const hasSlot = node => isEmpty(node) || Array.isArray(node) && node.slice(1).some(hasSlot)
/** How many empty slots `node` holds. */
const slotsIn = node => isEmpty(node) ? 1 : Array.isArray(node) ? node.slice(1).reduce((sum, kid) => sum + slotsIn(kid), 0) : 0
/** `node` with the numbers of its empty slots shifted by `by`, so each repeated cell keeps its own. */
const shiftedSlots = (node, by) => isEmpty(node) ? `${EMPTY}${Number(node.slice(1)) + by}`
  : Array.isArray(node) ? mapOperands(node, kid => shiftedSlots(kid, by)) : node
const isRepeatedRow = node => Array.isArray(node) && (node[0] === '⿰' || node[0] === '⿲') &&
  node.slice(1).every(child => keyOf(child) === keyOf(node[1]))
/** One cell per operand of a row that repeats one character: the same width and the same across
 *  extent, with `shares`' gap between the cells, so a whole glyph drawn from each is drawn alike. */
const evenCells = (boxes, axis) => {
  const frame = union(boxes), lo = frame[axis], span = frame[axis + 2] - lo
  const gap = span * 0.04, width = (span - gap * (boxes.length - 1)) / boxes.length
  return boxes.map((_, i) => {
    const box = frame.slice()
    box[axis] = lo + i * (width + gap)
    box[axis + 2] = box[axis] + width
    return box
  })
}

/** The operators this port draws beyond the composer's, with rooms and turns of its own choosing: a
 *  preview using them is approximate, and no stored drawing has them. */
export const APPROXIMATE = ['⿾', '⿿', '〾', '㇯', '⿼', '⿽']

/** The operators whose result no design can be checked against: a subtraction, an overlay, a
 *  mirrored or turned form, and the two enclosures that crush what they hold. A character built from
 *  one of these is only a guess, so a description carrying any of them is not composed at all.
 *  Repeated characters where the drawing is unreviewable; the rest the layout places predictably. */
export const UNPREDICTABLE = ['⿻', '㇯', '〾', '⿾', '⿼', '⿽', '⿴', '⿷']

/** Whether `description` may be composed. The description is flat text, so this covers every layer
 *  without walking the tree. @param {string} description */
export const composableDescription = description => ![...description].some(char => UNPREDICTABLE.includes(char))
/** How much of a part's ink may lie on the ⿸ frame round it before it is fitted into the opening. */
const OPEN_SEAT_TOUCH = 0.005
/** The share of a character that has to be gone for another part to stand in its place. */
const REMNANT_ROOM = 0.2
const MIRROR = '⿾', ROTATE = '⿿', VARIANT = '〾', SUBTRACT = '㇯'
/** Single-stroke ideographs whose `ls`/`lo` keys in pre-fix exports were aliased through CJKVI
 *  radical variants (`乀`→`丿`, `乚`/`𠃌`/`𠃍`/`𠃊`→`乙`), mapped to `[canonicalStroke, radicalAlias]`.
 *  @type {Record<string, [string, string]>} */
const STROKE_RECORD_KEY = { 乀: ['㇏', '丿'], 乚: ['㇟', '乙'], '𠃌': ['㇆', '乙'], '𠃍': ['㇕', '乙'], '𠃊': ['㇗', '乙'] }
/** Whether a description takes a part out somewhere. @param {any} node @returns {boolean} */
const subtracts = node => Array.isArray(node) && (node[0] === SUBTRACT || node.slice(1).some(subtracts))
/** The place of a part taken out of a description: an empty slot with no number, which is laid
 *  out and not drawn. */
const GONE = `${EMPTY}-`
/** How many descriptions deep a part taken out of a character is looked for: in the character's
 *  own, its operands', and theirs. */
const SUBTRACT_DEPTH = 3
/** Whether a description has a part taken out of it somewhere, in itself or in a character it
 *  holds (`Composer.without`). @param {any} node @returns {boolean} */
const lacks = node => node === null || (Array.isArray(node) && (node[0] === SUBTRACT || node.slice(1).some(lacks)))
/** Which of the parts written like its second operand ㇯ takes, from 0 in reading order: the index
 *  in brackets after it (㇯[1]王一 takes the middle 一), 0 where none is written, NaN for a note
 *  that is no index. @param {any[]} node @returns {number} */
const takenIndex = node => !node.note ? 0 : /^\d+$/.test(node.note) ? Number(node.note) : NaN
/** A glyph without strokes its record names: whole contours where all of them are, else cut out.
 *  @param {any} glyph @param {{ touches: number[], cut: any[] | null }[]} found @param {number} thin */
function withoutNamed(glyph, found, thin) {
  const whole = new Set(found.filter(at => !at.cut).flatMap(at => at.touches)), shared = found.filter(at => at.cut)
  if (shared.length === 1 && !whole.size) {
    const kept = [...glyph.contours.filter((_, k) => !shared[0].touches.includes(k)), ...shared[0].cut]
    return kept.length ? derived(glyph, kept, glyph.box) : null
  }
  const rest = glyph.contours.filter((_, k) => !whole.has(k))
  if (!rest.length) return null
  if (!shared.length) return derived(glyph, rest, glyph.box)
  // Only the contours a stroke is drawn in are cut: a stem crossing it apart from them stays whole.
  const hit = new Set(shared.flatMap(at => at.touches).map(k => glyph.contours[k]))
  const reached = rest.filter(contour => hit.has(contour)), apart = rest.filter(contour => !hit.has(contour))
  if (!reached.length) return derived(glyph, apart, glyph.box)
  const cut = carve(derived(glyph, reached, glyph.box), joined(shared.map(at => lost(at.touches.map(k => glyph.contours[k]), at.cut))), thin, true)
  const kept = cut && [...apart, ...cut.contours]
  return kept?.length ? derived(glyph, kept, glyph.box) : null
}
/** The contours of `part`, drawn in `from`, carried into `to`, wound as a glyph that is `reverse` or not. */
function carried(part, from, to, reverse) {
  const at = [0, 1].map(axis => (to[axis + 2] - to[axis]) / Math.max(from[axis + 2] - from[axis], 1))
  const move = points => points.map((v, i) => to[i % 2] + (v - from[i % 2]) * at[i % 2])
  const moved = part.contours.map(c => ({ ...c, light: move(c.light), heavy: move(c.heavy) }))
  return Boolean(part.reverse) === reverse ? moved : moved.map(turned)
}
/** A contour run the other way, drawn with lines. */
function turned(contour) {
  const [light] = rings([contour], [contour.light], 10), [heavy] = rings([contour], [contour.heavy], 10)
  if (!light || !heavy) return contour
  const back = ring => Float64Array.from({ length: ring.length }, (_, i) => ring[ring.length - 2 - (i - i % 2) + i % 2])
  return { ...contour, ops: Array.from({ length: light.length / 2 }, (_, i) => [i ? 'L' : 'M', 1]), light: back(light), heavy: back(heavy) }
}
/** Placed parts as one part, where they are drawn. */
const partIn = parts => makePart(parts.flatMap(p => carried(p.part, p.source, p.target, false)))
/** `[SUBTRACT, from, part]` taking the part at `index`. @param {any} from @param {any} part @param {number} index */
const subtraction = (from, part, index) => Object.assign([SUBTRACT, from, part], index ? { note: String(index) } : {})
// Walk the left branch from the frame outwards, preserving operand order.
const corners = new Set(['⿸', '⿹', '⿺', '⿽'])
const enclosures = new Set([...corners, '⿴', '⿵', '⿶', '⿷', '⿼'])
function enclosureRun(node) {
  if (!Array.isArray(node) || !enclosures.has(node[0]) || !Array.isArray(node[1])) return null
  const slots = []
  while (Array.isArray(node)) {
    if (!enclosures.has(node[0])) return null
    const index = parseEnclosureIndex(node.note)
    if (node.note && (index === null || corners.has(node[0]))) return null
    slots.push({ op: node[0], child: node[2], index })
    node = node[1]
  }
  return isChain(node) || isEmpty(node) ? null : { base: node, slots: slots.reverse() }
}

// In either nesting order, ⿸ supplies the foot and ⿺ supplies the body above it.
function hookedCorner(run) {
  return run.base === '㇇' && run.slots.length === 2 && run.slots.some(s => s.op === '⿺')
    && run.slots.find(s => s.op === '⿸' && s.child === '乚')
}

function yuLowerCorner(run) {
  return run.base === '㇉' && run.slots.length === 2 && run.slots.some(s => s.op === '⿺' && s.child === '一')
    && run.slots.find(s => s.op === '⿹')
}

// The top bar would grow too heavy if stretched as much as the falling stroke.
// Compress its band and distribute the extra height over the diagonal.
function cornerHead(head, fangsong) {
  const [left, bottom, right, top] = tightBox(head)
  const height = top - bottom
  const band = fangsong ? 0.35 : 0.22
  const compression = fangsong ? 0.43 : 0.24
  const bend = points => {
    const out = points.slice()
    for (let i = 0; i < points.length; i += 2) {
      const depth = (top - points[i + 1]) / height
      out[i + 1] += height * compression * Math.min(depth, band * (1 - depth) / (1 - band))
      // The short stroke cut from 今 needs a longer sweep away from the upright.
      if (fangsong) {
        const fall = Math.max(0, (depth - 0.30) / 0.70)
        out[i] -= (right - left) * 0.54 * fall ** 1.5
        out[i + 1] += height * 0.20 * Math.max(0, depth - 0.85)
      }
    }
    return out
  }
  return derived(head, head.contours.map(c => ({ ...c, light: bend(c.light), heavy: bend(c.heavy) })))
}

// Horizontal edges of a stroke at a given depth, as shares of its ink box.
function strokeProfile(part, box) {
  const size = 128
  const ink = fill(rings(part.contours, part.contours.map(c => c.light), 12), size, box)
  const edges = depth => {
    const start = Math.floor(depth * size) * size
    const row = ink.subarray(start, start + size)
    const left = row.indexOf(1)
    return left < 0 ? null : [left / size, (row.lastIndexOf(1) + 1) / size]
  }
  // The upright is on the left. Only the far end of the foot turns up.
  const tipHeight = () => {
    const tip = ink.findIndex((v, i) => v && i % size >= size * 0.75)
    return tip < 0 ? 0 : 1 - Math.floor(tip / size) / size
  }
  return { edges, tipHeight }
}

// Prefer openings in the same row (⿵, ⿶) or column (⿷, ⿼ and
// repeated corners). A short stroke can leave a stray gap at its tip.
function inferredOpenings(op, rooms, frame, count) {
  if (op === '⿴') return rooms
  if (corners.has(op)) {
    const east = op === '⿸' || op === '⿺'
    const north = op === '⿺' || op === '⿽'
    rooms = rooms.filter(b => (b[0] + b[2] > frame[0] + frame[2]) === east
      && (count > 1 || (b[1] + b[3] > frame[1] + frame[3]) === north))
  }
  if (count > 1 && rooms.length > count) {
    const axis = op === '⿵' || op === '⿶' ? 1 : 0
    for (const b of rooms) {
      const mid = (b[axis] + b[axis + 2]) / 2
      const aligned = rooms.filter(r => r[axis] <= mid && mid <= r[axis + 2])
      if (aligned.length >= count) return aligned
    }
  }
  return rooms
}

// Reserve numbered openings first, then seat the most constrained operands.
function assignOpenings(slots, openings) {
  const taken = []
  const available = room => !taken.some(b => room[0] < b[2] && room[2] > b[0] && room[1] < b[3] && room[3] > b[1])
  const priority = slot => slot.index !== null ? -1 : openings.get(slot.op).length
  for (const slot of slots.toSorted((a, b) => priority(a) - priority(b))) {
    const rooms = openings.get(slot.op)
    const room = slot.index === null ? rooms.find(available) : rooms[slot.index]
    if (!room || !available(room)) return false
    taken.push(room)
    slot.room = room
  }
  return true
}

/** Characters that are nothing but horizontal bars, by how many. */
const BAR_COUNTS = Object.freeze({ 一: 1, 二: 2, 𠄠: 2, 三: 3 })
/** Where bars cross a frame open below, from the top down, as shares of its height: 册 for one, 冄
 *  for two. A frame open above (凵) has its own bar at the foot, and is crossed higher. */
const BAR_HEIGHTS = Object.freeze({ 1: [0.54], 2: [0.68, 0.38], 3: [0.74, 0.52, 0.3] })
const BAR_HEIGHTS_OPEN_ABOVE = Object.freeze({ 1: [0.56], 2: [0.76, 0.44], 3: [0.82, 0.58, 0.34] })
/** Characters that are frames crossed by bars already: the frames, and how many bars. */
const BARRED_CHARACTERS = Object.freeze({ 册: [['⺆', '⺆'], 1], 冊: [['𦉫'], 1], 冄: [['冂'], 2], 𠕁: [['𦉫'], 1] })
/** The characters a falling stroke stands on as a short tick, besides those written ⿴囗. 罒
 *  has a crown of its own (衆). */
const TICKED_FRAMES = new Set(['冂', '⺆', '𦉫', '冊', '冄', '𠕁', '囗'])
/** Those whose own bar ends at the outer legs, above any bar laid across the frame (⿻𠕁一, 𠕋). */
const BAR_HELD = '𠕁'
/** The note that says the same of the first of two bars across 𦉫: it crosses the inner stems alone. */
const HELD_NOTE = '_xx_,'
/** Where the two inner stems of 𦉫 stand between the outer edges of its legs, their feet, as a share of the
 *  frame's height, and how high the legs are read: over the sweep of ⺆. */
const INNER_STEMS = Object.freeze({ at: [0.355, 0.655], foot: 0.04, legs: 0.75 })
/** How much of the space between the right inner stem and the leg beside it the leg's hook leaves clear. */
const HOOK_CLEAR = 0.2
/** How far two stems laid over 冄 (𨱸) rise above its frame, as a share of the height. */
const STEM_RISE = 0.13
/** Where four legs in a row stand (卌), as shares of the width, and how far the inner two stop short of
 *  the outer ones at the head and the foot in the brush-drawn faces, as shares of the height. */
const FOUR_LEGS = Object.freeze([0.2, 0.41, 0.62, 0.83])
/** How high the bar crosses them, as a share of the height. */
const FOUR_LEGS_BAR = 0.46
const INNER_SHORT = Object.freeze({ head: 0.05, foot: 0.09 })
/** How far a bar runs past the outer legs, as a share of the region's width. */
const BAR_REACH = 0.1
/** How far inside the frame a held bar starts and ends, as a share of a 丨's width. */
const HELD_INSET = 0.6
/** The same at the right, where a brush ends its bar in a raised knob. */
const HELD_INSET_RIGHT = 0.8
/** The space between two frames in a row, as a share of a frame's width. */
const FRAME_GAP = 0.24

/** The frames that `node` sets in a row, all open to one side, or null for any other node.
 *  @param {any} node @returns {string[] | null} */
function openFrames(node) {
  if (node === '冂' || node === '⺆' || node === '𦉫' || node === '凵') return [node]
  if (!Array.isArray(node) || node.note || (node[0] !== '⿰' && node[0] !== '⿲')) return null
  const rows = node.slice(1).map(openFrames)
  if (!rows.every(Boolean)) return null
  const row = rows.flat()
  return row.every(ch => (ch === '凵') === (row[0] === '凵')) ? row : null
}

/** The two operands of an overlay read as frames crossed by bars, or null. A character that is
 *  frames and bars already (册) counts its own bars among them: `whole` names it.
 *  @param {any[]} children */
function barredFrameParts(children) {
  if (children.length !== 2) return null
  for (const at of [0, 1]) {
    const bars = Object.hasOwn(BAR_COUNTS, children[at]) ? BAR_COUNTS[children[at]] : 0
    if (!bars) continue
    const other = children[1 - at]
    const known = typeof other === 'string' && Object.hasOwn(BARRED_CHARACTERS, other) ? BARRED_CHARACTERS[other] : null
    if (known && bars + known[1] <= 3) return { frames: known[0], bars: bars + known[1], barsFirst: at === 0, whole: other, held: other === BAR_HELD }
    const frames = openFrames(other)
    if (frames) return { frames, bars, barsFirst: at === 0, whole: null, held: false }
  }
  return null
}

/** Two stems laid over a part whose legs they stand between, or null: the part, and how the stems
 *  meet it. They hang in a frame that 卄 crosses (⿻⺆卄, the foot of 𠂨), rise through 冄 (𨱸), or
 *  stand between the legs of 廾 (𢦫) or 卄, which ⿻⿰〢〢一 (卌) says too. `first` says the part is written first.
 *  @param {any[]} children @returns {{ host: string, way: 'hung' | 'through' | 'legs', first: boolean } | null} */
function stemPair(children) {
  if (children.length !== 2) return null
  for (const at of [0, 1]) {
    const host = children[at], other = children[1 - at], first = at === 0
    if (other === '一' && keyOf(host) === '⿰〢〢') return { host: '卄', way: 'legs', first }
    if (typeof host !== 'string') continue
    if ((host === '冂' || host === '⺆') && other === '卄') return { host, way: 'hung', first }
    if (other !== '〢' && keyOf(other) !== '⿰丨丨') continue
    if (host === '冄') return { host, way: 'through', first }
    if (host === '廾' || host === '卄') return { host, way: 'legs', first }
  }
  return null
}

const isYouOverlay = node => Array.isArray(node) && !node.note && node[0] === '⿻' && node[1] === '尤' &&
  (node[2] === '吅' || keyOf(node[2]) === '⿰口口')
const youCorners = () => ['⿹', ['⿺', '尤', '口'], '口']

const EXTRA_ENCLOSE = { '⿼': 'RBT', '⿽': 'RB' }
const EXTRA_INSIDE = { '⿼': [0, 0.15, 0.8, 0.85], '⿽': [0, 0.25, 0.7, 1] }

// Contour partitions of the exact font-export glyphs. The digest ties each cut to its
// outlines: other fonts and later exports keep the usual geometric composition.
const ENCLOSURE_CUTS = {
  '⿽水丶': ['氷', {
    '8c9bd959a7368a02eb181ff9e4b847f5a4140bc4f98446ef8011166c4d791029': [[0,1,3,4,5],[2]],
    'b1ecea87764e705dfaca85435fd556b5f2f390b7697380e4ef1856f97aa0e604': [[0,1,2,3,4],[5]],
    'cacafdb1bf54d929553ae18599fd5d273aa7f8a49762f5dbcec14bb8ece19aed': [[0,2],[1]],
  }],
  '⿽十⺀': ['斗', {
    '82b116d7a11e6accdaee9e4a96621057b2d1d29450f57d6097c495e3354c725e': [[0,1],[2,3]],
    '9573f9b2642e0e1056e046b98b249edb518b352a10df6797f7061d60c6fa68a5': [[2,3],[0,1]],
    'a0a388f19db3e49e8833e82953383dfb82b5300cb3c8046a51a4e83426882b71': [[0],[1,2]],
  }],
  '⿽人⿰𠄌丶': ['以', {
    '6e9635f4ab8567b46e9de761653f0beefcad122f91fe2bcaf6c9a5aaf1b92207': [[2,3],[1,4],[0]],
    'b730e13061fa53d7bf1b6d897d6e294ea4cdb09aaac84e208876c9d33fb2bf44': [[2,4],[0,3],[1]],
    '79d381e839c43592fcc2f36cfbf93aa660d68571f71906459c374cde421eb1e2': [[0],[1],[2]],
  }],
  '⿽戈从': ['㦰', {
    '57cdb00c0ce47b23b1886522fc04a1c5b4529e503a7ac741c603fab54337d77f': [[4,5,6,7],[0,1,2,3]],
    'ed9d38275968590316d7b87dbc7465ca2862699f8a7d2e1318d4b1de35b7d8c2': [[0,1,2,3],[4,5,6,7]],
  }],
}

// Descriptions written with a variant of a component: ⿰查皮 names 皶, whose own sequence is ⿰査皮.
// The export has no cut for it because the left 一 and 皮's stroke overlap, so the font's designed
// glyph is partitioned here instead, one piece per leaf. The digest ties each partition to the
// outlines it was read from; another export keeps the geometric composition.
const VARIANT_CUTS = {
  '⿰查皮': ['皶', {
    'ce561a4d8b10d348d7cff577236097d6af1b4c25a35caf2037af4437d2f992fc': [[0,1,2,3,4,5,6,7],[8,9,10,11,12,13,14]],
    'eea99a25ae9ef54ad1e74f4a81cd509a3db60acbae1dbd682639382f8737123d': [[0,1,2,3,4,5,6,7,8],[9,10,11,12,13,14,15]],
  }],
}

// Descriptions whose designed glyph no split of the parts reproduces: 鬱's 冖 runs under the top
// row and between 鬯 and 彡, so a composed 鬱 leaves a seam or a doubled stroke and reads as another
// character. The export's glyph is partitioned here, one piece per operand in reading order. A face
// whose glyph the digest does not name (Fangsong merges the top row into one outline) draws the
// whole glyph instead of a broken composition.
const YU_CUTS = {
  'b4f8901d780d16ea21ae2f9811f9270fb1fb8d601dec75d22316eb338235f140': [[0,1,3,4],[6,7,9,17,25],[2,5,8,24],[18],[10,11,12,13,14,15,16,19,20],[21,22,23]],
  '08fa983a73623a16092b05d6a4b4714535a3312af15a76bebdf191563f0cc7ce': [[0,8,9,14],[2,4,5,18,28,29,30],[1,3,15,16],[17],[6,7,10,11,12,13,19,20,22,23,24,31],[21,25,26,27]],
  '8a9d3a4f2bc36f7ecca4f61e39ff170483b4086f88251a7babcbdd99fd6c283d': [[2],[1],[0],[3],[5,6,7,8,9,11,13],[4,10,12]],
}

const LEAF_CUTS = {
  '⿳⿲木缶木冖⿰鬯彡': ['鬱', YU_CUTS],
}

/** The character whose designed glyph `sequence` is partitioned from, for a caller that must load
 *  its record before sketching. @param {string} sequence */
export const leafCutChar = sequence => LEAF_CUTS[sequence]?.[0] ?? null

// 身 shortens its first stroke and lifts its foot for the left column. The cuts from 射, 躬 and
// 躭 have that form; a cut from a dense neighbour (𨊂, 軀, 軆) keeps the standalone width, which
// reads as a whole character beside the right operand.
const LEFT_BODY_HOSTS = new Set(['射', '躬', '躭'])

// Kureedo draws no ⿺电; its ⿺巴 form (巴 round 三 in 𠀧, Kureedo's SIL OFL 1.1 face) presses the
// box of such a glyph to this share of the width and draws its foot out to the right edge.
const ENCLOSURE_SHARE = 0.485
// How much steeper the Möbius map starts the foot's stretch than its mean.
const FOOT_RATIO = 1.5

// Enclosing forms a designer drew for a whole operand: 电 as ⿺'s enclosing part, cut from 𫌷
// (⿺电言) in Noto Sans CJK JP and Noto Serif CJK JP, whose swept foot han-compose will not take for
// a host cut. The digest names the glyph's outlines; a font without that glyph presses its own
// outline instead (`pressedEnclosure`).
// The tail of a pressed enclosure, where the face draws one: Kureedo's 巴 as drawn round 三 in 𠀧
// (its outline and two windows). 巴's sweep — the leg below its box, the floor and the rising tip —
// becomes 电's 乚. The digest names the glyph; an export without it keeps the pressed foot.
const ENCLOSURE_TAILS = {
  电: ['𠀧', { '97647776e6a744399c766db1da6c1eb408c37901e4607ff6f613de6a71a99646': [0, 1, 2] }],
}

const FANGSONG_ZHI_HASH = '879defb2b54b2ebbd90dcbe6e23ae266d663900d851e4d76a446b6b03d29b53a'
// Three-contour 网 glyphs whose two internal 乂 strokes compress cleanly into the upper half of 冂.
const COMPRESSED_WANG = {
  '4acb030c4fe324de2b5fbc756afad2c712ffb686f387e0ad34592d1d25a4c96e': { frame: 0, srcY: [50, 624], dstY: [395, 665], held: [255, 25, 735, 355] },
  '15add51a09a3387e9b14f0b53bba826742635acfb42970dc00a5c7cd5a184b7c': { frame: 0, srcY: [33, 642], dstY: [385, 650], held: [255, 20, 735, 345] },
  'd9f15025e429e4a4482a76e20012a41bc96b478e177a2eb57d877024f44e5307': { frame: 1, srcY: [90, 688], dstY: [440, 720], held: [255, -20, 765, 395] },
}
const GE_FRAME = ['戒', {
  '7f1df060c172397a96255bf9238c30df42920cd7d15c80cae819519ff1a07c10': [0, 1, 2, 3],
  '01f87397b742510504f62e0abe3305c74dcd0a8da39300b27d375edd635fccd6': [3, 4, 5, 6],
  'd99307dfc428ecd4c4d0ed21afaebf781f214471191aa756096b2c4f4c64bfe7': [1, 2, 3],
  '8150bfbeb7d8529f3593ed123b157b5b921e05927f65975d206f74e73f4afdb1': [0, 2],
  'a78c34704cb5f507f50f48495a90576daac3bb2bf16fb3f248ca939a3da5d37b': [1, 2],
  'ad304062b27ef77cb36058765c159ceadd2d92213dd88863af27011032818bee': [0, 1],
}]
// 戴 sets 戈's ㇂ and 丿 much further right than 戒 in Sans and Serif, leaving full width for 貝/木.
const DAI_GE_FRAME = ['戴', {
  'bfa5752103fc41cbafd208dab436b7e559ffb8c3029b82ac0e9ec62c44fc7484': [3, 4, 7, 15],
  '98dca721a220e4676c7dfbf01fd6c4aca9e7bea62766bc56b4241a60be6ecf6a': [10, 11, 12, 16],
}]
const YI_FRAME = ['貳', {
  '4e254e6fa8fa7a7caf9a9421f5ea6e098989a702750d3aadacc453e3213605d9': [0, 2, 10],
  'bbf803dd7586ef5095690c54c2d44b7a4f4e0d3e6dc4c8934986c47485c857cf': [0, 3, 4],
  '3c1a297a09b6ff00634d2b1bd453aaa70b5b584c1a0eaef08c05e4ef3a50626e': [3, 4],
  'd74e39811e35e4aa50c00757ab51033fe35b38c9259566902be71cc3a5d083f8': [0, 7],
  '1461e73f2ecd617dbbd82ed8ec2842ea0fe7be3edc41c2b5a5ca4ebfc6e102e0': [6, 8],
  'a1c63b9aaca2fffd129365b6bc2372b22da8a00e119513521d13b211b8aed9d9': [0, 1],
}]

const ENCLOSURE_FORMS = {
  '⿺': {
    // 𮇇 is ⿺米日. Keep both upper dots and the stroke below 日.
    米: ['𮇇', {
      'cceff6acb37c880c3e9c43b9d4ed7d70d750c0398e3ab8034693b5198b38e3b3': [0, 1, 2],
      '881dadafdf7069a4ce7b6f2b3a12d62db2c684a4e486cda81b7978dde0dee554': [0, 4, 5],
      '5e035a7fa67dcfbd42b3bc4c2ab8882a5b97c95b795223ca033f2ef620313332': [0, 1, 2],
    }],
    // 趄 is ⿺走且. The remaining contours describe the opening above 走.
    走: ['趄', {
      'e3c478765990d4a3bf4320548e4353d3ae1b387085d8f17acb27d1502e5122cd': [4, 5, 6, 7, 8, 9, 10],
      '00daac0bd168d1d3f3aefca73f0282d91ab958189ffd0a5c0a29b11ccd2546f5': [0, 1, 6, 7, 8, 9, 10],
      '4873396f503921a172b556068594a1213abaecca6c34f2659b963448138db565': [0],
      'ddcf7c5397e649c68e296d4991893a94a9063f2fba3d354af90e762a8f2f193f': [0],
      '39e7540e8fb758ef47097a3b1da417ece1ccb6bdeeeb364055ceadf407e04c8c': [0],
    }],
    // 尅 supplies the narrow 克 and the long hooked leg beneath 寸.
    克: ['尅', {
      'a43f8a43f9ef5465b4b3b1342ef17c37425499c16ad2aaa4d7fb5ca16cb4bbfb': [0, 2, 3, 4, 5, 8],
      'b2aa4087583499a49ca33b85ecd4a3a5e45f6e5cccb2927d4c19e20a8c3dd0c9': [1, 2, 3, 4],
      '406dd1e21d993b11de83ac146825f6ea58004136259fb29ad31979c10f19259f': [0, 3],
      'a8a489200caac3947353e37831d3b7b91d1d6b0e2621d3d699b49897ecf6d637': [0, 1],
    }],
    电: ['𫌷', {
      '238774320b171032b73c8f8470df86f1b23f886ced559d62e2de85d9450d96af': [0, 1, 2, 3, 4],
      '4bc4780102399adf97b97e56be8e2448ebc66190b149af02bca5d0dc8be2dd39': [0, 3, 4, 6, 7],
    }],
    // 尺 extends beneath 只 in 咫. Keep both contours of its hollow upper body.
    尺: ['咫', {
      [FANGSONG_ZHI_HASH]: [0, 1],
      '8063953bcaf786845dac6e33f3365b6f50fab6501398aefc9cdc71d23a24a5bc': [0, 1, 2],
      'a402602cd9f6ed4d0cc7175fcdacb0366d704579506834a7a79c666765c9fa5b': [0, 1, 2, 3, 4],
      '310a92511d8633cfcc24e562bba4ecf9fa094b98ba287561b2be55a318385532': [0, 2],
      '366460822cc14fdeb776504a2c84bd2c4393f41a10bc57b96a2983c4a998d768': [0, 2],
    }],
    // The enclosing strokes of 爬, separate from 巴 in Noto, Fangsong, Kureedo, and Woodblock.
    爪: ['爬', {
      'd6aa3a5d8b50c7e80e3b9be66a80c1e936758427a244f846ec428ad56a55b3db': [0, 1],
      'e3dbec5f8cab7959513543095f5cb18c6718927b730c37486ca9174fc1c59e62': [0, 2],
      '3c176e7b94fcf5c9493ea6fb0d2876c9bd102eda13d2adf14fd6862fc2f53bc7': [0, 1, 2, 3],
      'c12af4e83f848fda9372fdaa5527a5768e8a3e3ef61a201dc6e23e2594ff0169': [0, 1, 7, 8],
      '5ddeadee700aa6e8ce9efce20b829239409c094d5b9df228c501ca8004b6a49c': [2],
    }],
  },
  // Enclosing forms cut from canonical ⿵ hosts so their internal strokes leave a wide lower opening.
  '⿵': {
    // 夃 keeps 乃's full-height sweep and opens its lower hook around 又.
    乃: ['夃', {
      '42098c137ba880210ee7741d503d14009468b48ed93c480aee32c59050f9ed5a': [0, 1, 2, 5, 6],
      '1e73316517bacb956e89885423d3083d49c32e991366525b881a05f1bc2a4ecc': [3, 4, 5, 6, 7, 8],
      '3e3eba0acd828c7cb3523f75848d27065afdea0ff75e5c363adb265fe5902ed2': [0],
    }],
    // 𭰲 (⿰氵⿵冂并) is the only encoded character with this shape; its frame serves the ⿵冂 enclosure.
    冂: ['𭰲', {
      '500f4b5545915759a7c2ee1fb7ac57de5a7a27df76c921e72ad4faa87e6d4670': [3],
    }],
    // 齎 raises 齊's lower crossbars and keeps a clean opening above 貝 (Sans, Serif, Regular, Woodblock).
    齊: ['齎', {
      'b0c12e95caecd6da01916ace5ef487266c350f38049d56e2bb45a711b35b6007': [0, 1, 7, 8, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21],
      'a60c86f34843f3e8871c4e7351557fb2916c659a17c639b1f3e4dbd4988ed8ea': [0, 1, 2, 3, 4, 5, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22],
      'd0ceff0b0a6175fe5cdcfb72b8f7f33759cf9b47b0fb0d02b3848cd3a534d9da': [0, 1, 2, 3, 4, 5, 6],
      'bbc434a391560a2bddc4e4a45e130a52037b7ae977163fd232acb64df1a1cbad': [3, 4, 7, 8, 9],
    }],
    // 斎 opens the lower pocket of 齐 above 示 across all five faces.
    齐: ['斎', {
      'f05ed6739e5f9593751ce8b8f2f6f519c9a1caa36584390dbff2eff12b3f2392': [0, 3, 4, 6, 7, 9],
      '11503f79644d3053f666e554b1e289fa3dc385f60457abb5a49ccc1d6c22140d': [0, 1, 4, 5, 8, 10],
      '79254edd07d8795f7c3fc5672df8449db6fefa2336e4ab1c7aeb7f5743e37c7f': [0, 5],
      'f9fed9949bd0093cb5f80964cb2e717b1e2860a528c8485ae3d2bf24b6d0e074': [0, 1],
      'f5af9ef5301e6d273e4e6e21cbaf88edecbbad2113fe7418e38b0ef1801f7b5a': [0, 1, 5, 7],
    }],
    // 罔 compresses 网's internal strokes into the upper half (Sans, Serif).
    网: ['罔', {
      '334540bb469c9c35d94b1f2c5b02552392d8b0e446e1e526240c8b33ba1d8237': [0, 3, 4, 6, 7],
      'df7af32c8743ddb396089c58649cb9c36458949d5402e432b6114e0f72f3ccee': [0, 1, 2, 3, 7],
    }],
  },
  // 戒 and 貳 open the lower-left cavity of 戈 and 弋 for ⿹; 戋 and 㦮 add one or two bars to 戒's 戈.
  '⿹': {
    戈: GE_FRAME,
    戋: GE_FRAME,
    㦮: GE_FRAME,
    弋: YI_FRAME,
  },
}

// TW-Kai simplified 门 host cuts pair with traditional 門 inner boxes; use 闸's 门 frame with a centered inner room.
const REGULAR_MEN_HASH = '80c8b6a89a407820afe98be4412803de492cb9411f4e4e89c27e770109320bd3'
const REGULAR_MEN = ['闸', {
  [REGULAR_MEN_HASH]: [1, 2, 7],
}]
// FangSong lacks 齎; use 齋 for enclosing 齊.
const FANGSONG_QI = ['齋', {
  '9dba1b5ff7e49d8a575ed8c84a4146d420a6b24b2cb6bf3d1b38d6de26c4cf21': [0, 1, 5, 7, 8, 9],
}]
// FangSong lacks ⿸[0] host cuts for 戸/户; 扇 provides the native enclosing 户 frame and open room.
const FANGSONG_HU = ['扇', {
  'eca74f9acb2ce7907a6e292848a70388be468c4beca8f33d718038179cc89a81': [0, 5, 6],
}]
// FangSong and Woodblock 几/凡 have narrow openings; 风 provides a wide enclosing 几 frame.
const WOODBLOCK_JI_HASH = 'adadcc302d4e451e3ce93c530f0b2ee56b7235952908119f17060477de04ebdb'
const FANGSONG_JI = ['风', {
  '92e1e3da665491c873c7fec0a71652b8a8607fe8f64a5a2e84807732d61d3e3f': [0],
  [WOODBLOCK_JI_HASH]: [1],
}]
// FangSong, Regular, and Woodblock 网 have separate 乂 contours that compress cleanly into the upper half of 冂.
const WANG_COMPRESSED = ['网', Object.fromEntries(Object.keys(COMPRESSED_WANG).map(h => [h, [0, 1, 2]]))]
// In 兡 the font already seats a rectangular 百 above the hooked foot.
const SERIF_BAI_HASH = '4c1c820aee20f4659f87baa840010469792e808e999542bb3aa5903d15bfa301'
const KE_BAI = ['兡', {
  [SERIF_BAI_HASH]: [6, 7, 8, 9, 10, 11, 12],
  '748200f7c68880f699d5f2e5c4cc295cbbfdf67c9ae705db4a7333f188863504': [0, 1],
}]
// TW-Kai has a clean cut of 尺 in 𣥉 (⿺尺止).
const RULER_STOP = ['𣥉', {
  '6e35eaa3131c9a751689c44f078249b9df87f7457fc29898d2cf84eeca88d680': [0, 1],
}]
const RICE_DOTS = ['米', {
  // Left dot, right dot in Zhuque Fangsong, TW-Kai and Kureedo.
  '7c49add554e01a70e2eb5f3edb3c9d519235b7a5ec308c7dedfb2937c8bf15b8': [1, 2],
  '3b70531918a3af71d519d6c187dc39597a8ac593e926da4393e750b07d910d11': [1, 2],
  '7addc07a900685b5fb78396ab1d99a553624547c66c0d9ce2f22844571b2120f': [2, 1],
}]
const WOODBLOCK_RICE_DOTS = ['丷', {
  // Left dot, right flick in Nôm Na Tống (Woodblock); 米 joins its right flick to the stem.
  'fad7a67fdeb3ab1232cd1adc867e266d0b918d24c0c8edfb0404ebdd7dab3ddb': [1, 0],
}]
const SERIF_RICE_SWEEP = ['米', {
  // Noto Serif CJK 米 keeps crossbar, stem, left sweep, and upper dots; 咫 contour 4 supplies the unscaled sweeping foot.
  '3675a25bbb61dd9d057ee228856270329ad4883acb8cdd038971a7348178f42c': [0, 1, 2, 4, 5],
}]
const SERIF_ZHI_SWEEP = {
  'a402602cd9f6ed4d0cc7175fcdacb0366d704579506834a7a79c666765c9fa5b': 4,
}
// The four brush 米 strokes use single outlines without a weight master.
// Offset each stroke about its own centreline, including its Bézier controls.
function strengthenRiceStroke(contour, radius) {
  const points = contour.light, n = points.length
  const winding = windingOf([points])
  const outline = points.slice()
  for (let i = 0; i < n; i += 2) {
    let before = (i + n - 2) % n, after = (i + 2) % n
    // A closed stroke can repeat its initial point at the end.
    while (before !== i && points[before] === points[i] && points[before + 1] === points[i + 1]) before = (before + n - 2) % n
    while (after !== i && points[after] === points[i] && points[after + 1] === points[i + 1]) after = (after + 2) % n
    const ax = points[i] - points[before], ay = points[i + 1] - points[before + 1]
    const bx = points[after] - points[i], by = points[after + 1] - points[i + 1]
    const a = Math.hypot(ax, ay) || 1, b = Math.hypot(bx, by) || 1
    const nx = ay / a + by / b, ny = -ax / a - bx / b
    const length = Math.hypot(nx, ny) || 1
    // A short segment at a brush tip can fold if moved past its neighbour.
    const distance = winding * Math.min(radius, a / 2, b / 2)
    outline[i] += distance * nx / length
    outline[i + 1] += distance * ny / length
  }
  return { ...contour, light: outline, heavy: outline }
}

const KOREAN_ENCLOSURE_HOSTS = ['國', '圖', '圍', '園', '圓', '團', '国', '圃', '固', '因', '囝', '囡', '囜', '困']
const KOREAN_ENCLOSURE_LATE = new Set(['回', '四'])
const KOREAN_DO_PAIR = {
  sans: { native: true, padX: 0.12, padY: 0.12, stretch: 1.08, weight: [0.28, 0.28] },
  serif: { native: true, padX: 0.06, padY: 0.07, stretch: 1.26, weight: [0.24, 0.12] },
  fangsong: { native: false, padX: 0.065, padY: 0.045, stretch: 1.16, offset: [13, 7], slant: 0.033, matchFrameSlope: true },
  regular: { native: false, padX: 0.075, padY: 0.05, stretch: 1.14, offset: [14, 6.5], slant: 0.030, matchFrameSlope: true },
  'pen-writing': { native: false, padX: 0.085, padY: 0.075, stretch: 1.12, offset: [8, 9], slant: 0.04 },
  woodblock: { native: false, padX: 0.07, padY: 0.05, stretch: 1.15, offset: [12, 7], slant: 0.03, matchFrameSlope: true },
}

/** Weighted median slope (dy / dx) of horizontal edges (|dx| >= 4 |dy|) in placed coordinates. */
function horizontalBarSlope(contours, source = null, target = null) {
  const sx = source && target ? (target[2] - target[0]) / Math.max(source[2] - source[0], 1e-6) : 1
  const sy = source && target ? (target[3] - target[1]) / Math.max(source[3] - source[1], 1e-6) : 1
  const edges = []
  let totalW = 0
  for (const contour of contours) {
    const pts = contour.light ?? contour
    const n = pts.length
    for (let i = 0; i < n; i += 2) {
      const dx = (pts[(i + 2) % n] - pts[i]) * sx
      const dy = (pts[(i + 3) % n] - pts[i + 1]) * sy
      if (Math.hypot(dx, dy) < 2 || Math.abs(dx) < Math.abs(dy) * 4) continue
      const w = Math.abs(dx)
      edges.push([dy / dx, w])
      totalW += w
    }
  }
  if (!totalW) return 0
  edges.sort((a, b) => a[0] - b[0])
  let acc = 0
  for (const [slope, w] of edges) {
    acc += w
    if (acc >= totalW / 2) return slope
  }
  return edges[edges.length - 1][0]
}

const koreanDoCache = new Map()
/** Gowun Batang 도 adjusted in stroke weight and upward-right horizontal slant to match enclosing 囗 strokes. */
function koreanDoPart(offset = [0, 0], slant = 0) {
  const [rx, ry] = offset
  const key = `${rx},${ry},${slant}`
  if (koreanDoCache.has(key)) return koreanDoCache.get(key)
  const base = partOf(gowunBatang['도'])
  const cx = (base.box[0] + base.box[2]) / 2
  const part = !rx && !ry && !slant ? base : derived(base, base.contours.map(contour => {
    const points = contour.light, n = points.length
    const winding = windingOf([points])
    const outline = points.slice()
    if (rx || ry) {
      for (let i = 0; i < n; i += 2) {
        let before = (i + n - 2) % n, after = (i + 2) % n
        while (before !== i && points[before] === points[i] && points[before + 1] === points[i + 1]) before = (before + n - 2) % n
        while (after !== i && points[after] === points[i] && points[after + 1] === points[i + 1]) after = (after + 2) % n
        const ax = points[i] - points[before], ay = points[i + 1] - points[before + 1]
        const bx = points[after] - points[i], by = points[after + 1] - points[i + 1]
        const a = Math.hypot(ax, ay) || 1, b = Math.hypot(bx, by) || 1
        const n1x = ay / a, n1y = -ax / a, n2x = by / b, n2y = -bx / b
        const nx = n1x + n2x, ny = n1y + n2y, len = Math.hypot(nx, ny)
        let ux = n1x, uy = n1y, miter = 1
        if (len >= 1e-6) {
          ux = nx / len; uy = ny / len
          const dot = ux * n1x + uy * n1y
          miter = dot > 0.5 ? Math.min(1.5, 1 / dot) : 1
        }
        const cap = Math.min(a * 0.45, b * 0.45)
        outline[i] += winding * Math.min(rx * miter, cap) * ux
        outline[i + 1] += winding * Math.min(ry * miter, cap) * uy
      }
    }
    if (slant) {
      for (let i = 0; i < n; i += 2) outline[i + 1] += slant * (outline[i] - cx)
    }
    return { ...contour, light: outline, heavy: outline }
  }))
  koreanDoCache.set(key, part)
  return part
}

/** Largest empty rectangle enclosed on all four sides inside a placed 囗 frame. */
function enclosureCavity(frame, size = 128) {
  const box = frame.target
  const mask = fill(groupRings([frame], 8), size, box)
  const pre = new Int32Array((size + 1) * (size + 1))
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++)
    pre[(r + 1) * (size + 1) + c + 1] = mask[r * size + c] + pre[r * (size + 1) + c + 1] + pre[(r + 1) * (size + 1) + c] - pre[r * (size + 1) + c]
  const sum = (r0, r1, c0, c1) => r1 <= r0 || c1 <= c0 ? 0
    : pre[r1 * (size + 1) + c1] - pre[r0 * (size + 1) + c1] - pre[r1 * (size + 1) + c0] + pre[r0 * (size + 1) + c0]
  let best = null
  const heights = new Int32Array(size)
  for (let row = 0; row < size; row++) {
    for (let c = 0; c < size; c++) heights[c] = mask[row * size + c] ? 0 : heights[c] + 1
    const stack = []
    for (let col = 0; col <= size; col++) {
      const h = col < size ? heights[col] : 0
      while (stack.length && heights[stack.at(-1)] >= h) {
        const top = stack.pop()
        const height = heights[top], left = stack.length ? stack.at(-1) + 1 : 0, width = col - left
        if (!height || !width) continue
        const r0 = row - height + 1, r1 = row + 1, c0 = left, c1 = col
        if (sum(r0, r1, 0, c0) > 0 && sum(r0, r1, c1, size) > 0 && sum(0, r0, c0, c1) > 0 && sum(r1, size, c0, c1) > 0) {
          if (!best || height * width > best[0]) best = [height * width, r0, r1, c0, c1]
        }
      }
      stack.push(col)
    }
  }
  if (!best) return null
  const [, r0, r1, c0, c1] = best
  const w = (box[2] - box[0]) / size, ht = (box[3] - box[1]) / size
  return [box[0] + c0 * w, box[3] - r1 * ht, box[0] + c1 * w, box[3] - r0 * ht]
}
// In TW-Kai the last stroke of 爪 joins 巴 in 爬. 爮 keeps it separate from 包.
const KAI_CLAW = ['爮', {
  'e2d9665d32f70e85bf33d6486feec4b3f5d6b501c8a10c978ca0a36afdb1c45d': [3, 4, 5],
}]
/** Bring the claw's uprights closer together for a rectangular lower-left
 * corner. The sweep still reaches the donor's original endpoint. */
function clawAroundCounter(frame, style) {
  const [left, , right] = frame.source, width = right - left
  const squeeze = style === 'regular' ? 0.25 : style === 'pen-writing' ? 0.13 : 0.19
  const narrow = points => points.map((v, i) => {
    if (i % 2) return v
    const x = (v - left) / width
    return v - width * squeeze * Math.max(0, Math.min(x, (1 - x) * 1.65))
  })
  return derived(frame.part, frame.part.contours.map(c => {
    const [l, , r] = pointsBox(c.light)
    if (r - l < width * 0.22) {
      // Move a separate upright as a unit, preserving its stroke weight.
      const shift = Math.min(l - left, ((l + r) / 2 - left) * squeeze)
      const move = points => points.map((v, i) => i % 2 ? v : v - shift)
      return { ...c, light: move(c.light), heavy: move(c.heavy) }
    }
    return { ...c, light: narrow(c.light), heavy: narrow(c.heavy) }
  }), frame.source)
}

// Metric unit spellings in 工業標準與度量衡, 1935, vol. 1 no. 7 (source 393).
const metricKeInners = new Set([...'兆朱累黍甾𢼸屯石成勿𡵂少鹿矣眇莫意基亥卡息生密', '⿱从韭'])
const metricKeSeats = {
  sans: [0.575, 0.244, 0.945, 1.005], serif: [0.50, 0.215, 0.99, 1.01],
  fangsong: [0.625, 0.226, 0.923, 1.005], regular: [0.505, 0.235, 0.922, 1.01],
  'pen-writing': [0.55, 0.22, 0.962, 1.01], woodblock: [0.535, 0.22, 0.965, 1.005],
}

// Horizontal moves toward the body of 克, in steps of 1.6% of its width.
// Grouped by the clearance between facing strokes in both layout modes.
const metricKeLeftMoves = {
  'sans': ['成𡵂基生', '朱累石勿少鹿卡', '⿱从韭息'],
  'serif': ['黍甾𡵂矣卡', '⿱从韭鹿', '兆朱累石成勿少莫意基息生'],
  'fangsong': ['兆累𢼸息密', '⿱从韭黍成𡵂', '朱石勿少鹿矣莫基亥卡生'],
  'regular': ['少亥密', '兆朱黍𢼸屯𡵂矣基生', '累石成勿鹿莫意卡息'],
  'pen-writing': ['兆𢼸亥', '⿱从韭累黍', '朱屯石成勿少鹿矣莫意基卡息生'],
  'woodblock': ['', '', ''],
}

function metricKeSeat(tree, style, frame) {
  if (!Array.isArray(tree) || tree[0] !== '⿺' || tree[1] !== '克' || !metricKeInners.has(keyOf(tree[2]))) return null
  if (!frame?.part.held || !metricKeSeats[style]) return null
  const seat = metricKeSeats[style].slice()
  // These shapes leave more room beside the rising tip.
  if (['黍', '勿', '少', '卡'].includes(tree[2])) seat[2] = Math.min(0.99, seat[2] + 0.035)
  // The long lower stroke of Kureedo 黍 comes closer to the hook.
  if (style === 'pen-writing' && tree[2] === '黍') seat[2] = 0.973
  const key = keyOf(tree[2])
  const move = 0.016 * (1 + metricKeLeftMoves[style].findIndex(group => group.includes(key)))
  seat[0] -= move
  seat[2] -= move
  return mapped(seat, [0, 0, 1, 1], drawnBox(frame))
}

// Fit only the inner after balancing. Earlier changes to the learned layout
// also change the weight and width of Noto's claw.
function fitClawInterior(parts, tree, style, cells = false) {
  if (!Array.isArray(tree)) return
  const noto = style === 'sans' || style === 'serif'
  if (noto && tree[0] === '⿺' && tree[1] === '爪' && parts.length === 2) {
    const [frame, inner] = parts
    if (!cells && (tree[2] === '口' || tree[2] === '日')) {
      const seat = tree[2] === '口' ? [0.575, 0.29, 1.005, 0.835] : [0.58, 0.28, 1.015, 0.925]
      inner.target = mapped(seat, [0, 0, 1, 1], frame.target)
    } else if (tree[2] === '呂') {
      const [l, b, r, t] = inner.target, w = r - l, h = t - b
      const shift = cells && style === 'serif' ? w * 0.04 : 0
      const drop = style === 'serif' ? h * (cells ? 0.025 : 0.055) : 0
      inner.target = [l + w * 0.052 + shift, b + h * 0.066 - drop, r + w * 0.073 + shift, t + h * 0.14 - drop]
      if (style === 'sans') inner.weight = inner.weight.map(value => value - 0.25)
    }
  } else if (tree[0] === '⿰' && tree[1] === '氵' && keyOf(tree[2]) === '⿺爪日' && parts.length === 3) {
    const inner = parts[2], [l, b, r, t] = inner.target
    const height = t - b
    if (!noto) {
      if (!(brushFace(style) || style === 'woodblock') || !parts[1].part.held) return
      const fraction = style === 'regular' ? (cells ? 0.014 : 0.047)
        : (style === 'fangsong' || style === 'woodblock') ? 0.048 : 0.095
      inner.target = [l, b - height * fraction, r, t - height * fraction]
      return
    }
    const pad = height * (style === 'sans' ? 0.04 : 0.025)
    const shift = (r - l) * (style === 'sans' ? 0.046 : 0.032)
    // In composed text the bottom of 日 already approaches the sweep.
    const bottomShift = height * (cells ? -0.09 : style === 'sans' ? -0.008 : 0.005)
    const topShift = cells ? bottomShift : -height * 0.065
    inner.target = [l + shift, b - pad + bottomShift, r + shift, t + pad + topShift]
  }
}

// Donors used only when composing a rectangular inner component.
const counterFrames = {
  尢: ['尪', {
    '3125c87c6323a41c27786113711d14c539be521ece733d1fa4a47585b4169843': [0, 1, 2],
    '12f3ead2cf9093ac30c422ab808df2b7679aa546f78f4e5b1c25d93f483ca13d': [0, 1, 2],
    '0961caa734dd2a1df428f39b47a78bbdf9252208ce310e71d795b2286da4422e': [0, 1],
    'e325af40ac12edb752fa3a3409e9930bc9174769d2dd0c44ffdc122477960465': [1, 2],
    '2f609895be74a7adf1ed6b29585ff0f2359e1a65ade490d1a494afed9941add4': [1, 2],
    '59d573b7af333b963e85ae9e7b30948798400b8c02a232c88924bba375e67b87': [0],
  }],
  毛: ['毡', {
    'd9596bd4ad4612c61e309653bf499fdcc65f42493401b3e5366beece18f46094': [2, 3, 4, 5],
    'a0995107bd6ed30041ffbddfab716e44bedfe41f0128aef42f11d9d92a29561e': [5, 6, 7, 8],
    '388ddedd67e7b7666f36ebaf5e2c0b080f3da41d23a8f96cab93fe7ff8592081': [0],
    '195a07f55d7bf642edb6b2e0f57d58faaaf81875f3d9203e0817d3a4d9afa248': [0],
    '91e8db522f14fad6968b9729b30f9834e077d68c77fe48515eaabd2fa8beba48': [1],
    '5c3c722fbfe01fb8d799dc4377e9c06caad44497f2b25a3579c3a70cbecffc20': [1],
  }],
}
const lowerLeftFrames = new Set(['克', '米', '走', '尺'])
const rightTopFrames = new Set(['戈', '戋', '㦮', '弋'])
// Frames round the upper right whose sweep runs down past the part they hold, so that part's last
// horizontal stroke rises as it does on the left (工 in 式, ⿱口䒑 in 鐡): a positional form.
const HALBERD_ENCLOSURES = new Set(['戈', '弋', '𢦏', '𢦒', '戉', '戊', '戌', '戋', '㦮', '㦰', '或'])
/** Whether host `h` holds its part at `place` inside one of `HALBERD_ENCLOSURES`. */
const underHalberd = (place, h) => place === '⿹1' && !!h.ok?.some(other => HALBERD_ENCLOSURES.has(other))
const brushClaw = (outer, style) => outer === '爪' && brushFace(style)
/** Rectangular counters in the openings of 𮇇 and 趄, in frame-relative
 * coordinates. The brush 米 has a higher diagonal foot than the Noto cut. */
function counterBox(outer, inner, nested, style) {
  const brush = brushFace(style)
  if (outer === '米') {
    const riceBrush = brush || style === 'woodblock'
    if (inner === '罒' && style === 'serif') return [0.475, 0.37, 0.965, 0.82]
    if (inner === '罒') return riceBrush ? [0.43, 0.455, 0.985, 0.795] : [0.43, 0.375, 0.99, 0.715]
    if (inner === '口' && !riceBrush) return [0.57, 0.30, 0.99, 0.84]
    if (inner === '口' && (style === 'fangsong' || style === 'regular' || style === 'woodblock')) return [0.535, 0.42, 0.985, 0.905]
    if (inner === '日' && style === 'fangsong') return [0.58, 0.365, 0.95, 0.950]
    if (inner === '日' && riceBrush) return [0.515, 0.43, 0.985, 0.975]
  }
  if (outer === '毛') {
    if (inner === '口') return [0.50, 0.23, 0.94, 0.77]
    if (inner === '罒') return [0.50, 0.31, 0.955, 0.76]
    if (inner === '日' || inner === '呂') {
      // A narrow column brings the bottom of 日 close to 毛's upturned tip.
      return nested ? [0.535, 0.29, 0.915, 0.965] : [0.51, 0.21, 0.94, 0.93]
    }
  }
  if (outer === '尢') {
    const left = brush ? 0.55 : 0.575
    if (inner === '口') return [left, 0.28, 0.955, 0.82]
    if (inner === '罒') return [left, 0.31, 0.965, 0.76]
    if (inner === '日' || inner === '呂') return [left + (nested ? 0.025 : 0), nested ? 0.31 : 0.25, 0.95, 0.94]
  }
  if (outer === '尺') {
    // The lower left corner of the counter follows the diagonal in 咫.
    const drop = brush ? (nested ? 0 : 0.025) : 0.065
    if (inner === '口') return [0.535, 0.34 - drop, 0.985, 0.87 - drop]
    if (inner === '日' || inner === '呂') {
      const inset = nested && style === 'regular' ? 0.036 : 0
      return [0.55 + inset, 0.32 - drop, 0.985 + inset, 0.975 - drop]
    }
    if (inner === '罒') return [0.53, 0.415 - drop, 0.985, 0.865 - drop]
  }
  if (brushClaw(outer, style)) {
    // Sized against 巴 in 爬 and 包 in TW-Kai 爮. Keep the proportions
    // of a tall 日 or 呂 and the wider aspect of 罒.
    if (style === 'regular') {
      // 包 in 爮 occupies a wider and taller opening than 巴 in 爬.
      const inset = nested ? 0.045 : 0
      if (inner === '口') return [0.52 + inset, 0.25, 0.995, 0.87]
      if (inner === '日') return nested ? [0.615, 0.35, 1.105, 1.06] : [0.53, 0.245, 0.995, 0.935]
      if (inner === '罒') return [0.50 + inset, 0.305, 0.995, 0.83]
      if (inner === '呂') return [0.535 + inset, 0.245, 1.015, 1.02]
    }
    if (inner === '口') return [0.54, 0.265, 0.992, 0.82]
    if (inner === '日') return nested ? [0.577, 0.34, 1.04, 1.045] : [0.54, 0.255, 0.995, 0.90]
    if (inner === '罒' && style === 'pen-writing' && !nested) return [0.515, 0.255, 0.995, 0.735]
    if (inner === '罒') return [0.515, 0.315, 0.995, 0.795]
    if (inner === '呂' && style === 'pen-writing') return [0.56, 0.28, 0.995, 0.98]
    if (inner === '呂') return [0.54, 0.24, 1.015, 1.02]
  }
  if (outer === '走') {
    if (inner === '呂' && style === 'serif') return [nested ? 0.53 : 0.515, 0.17, 1.005, 0.95]
    if (inner === '呂') return [style === 'fangsong' ? 0.55 : 0.49, 0.20, 0.985, 0.94]
    if (inner === '口' && nested && brush) return [0.55, 0.31, 0.985, 0.79]
  }
  return null
}

const enclosureEntry = (op, outer, style) => {
  if (op === '⿵' && outer === '齊' && style === 'fangsong') return FANGSONG_QI
  if (op === '⿸' && (outer === '戸' || outer === '户') && style === 'fangsong') return FANGSONG_HU
  if (op === '⿵' && outer === '几' && (style === 'fangsong' || style === 'woodblock')) return FANGSONG_JI
  if (op === '⿵' && outer === '门' && style === 'regular') return REGULAR_MEN
  if (op === '⿵' && outer === '网' && (style === 'fangsong' || style === 'regular' || style === 'woodblock')) return WANG_COMPRESSED
  if (op === '⿺' && outer === '克' && (style === 'serif' || style === 'regular')) return KE_BAI
  if (op === '⿺' && outer === '尺' && style === 'regular') return RULER_STOP
  if (op === '⿺' && outer === '爪' && style === 'regular') return KAI_CLAW
  if (op === '⿺' && outer === '米' && brushFace(style)) return RICE_DOTS
  if (op === '⿺' && outer === '米' && style === 'woodblock') return WOODBLOCK_RICE_DOTS
  if (op === '⿺' && outer === '米' && style === 'serif') return SERIF_RICE_SWEEP
  if (op === '⿹' && (outer === '戈' || outer === '戋' || outer === '㦮') && (style === 'sans' || style === 'serif')) return DAI_GE_FRAME
  return ENCLOSURE_FORMS[op]?.[outer]
}

function unflippedOperand(node) {
  while (Array.isArray(node) && (node[0] === MIRROR || node[0] === ROTATE && !node.note)) node = node[1]
  return node
}

const WHEAT_FACE = '⿺⿱𡗗夂面'
const wheatHosts = [...new Set(Object.values(wheatFaceCuts).flat().map(cut => cut.host))]
/** Donor records needed by both the drawing and its leaf boxes, including a nested enclosure. */
export const wheatFaceHosts = sequence => sequence.includes(WHEAT_FACE) ? wheatHosts : []

// Native 徽 carries the horizontal bar 一 between 山 and 糸 (⿲彳⿳山一糸攵) across all six faces.
const HUI_NO_BAR_KEYS = new Set(['⿲彳⿱山糸攵', '⿰彳⿰⿱山糸攵'])
const HUI_BAR_KEYS = new Set(['⿲彳⿳山一糸攵', '⿰彳⿰⿳山一糸攵'])
const huiNativeKey = key => HUI_BAR_KEYS.has(key)
/** The side columns of a row that holds barless 徽's 山 and 糸 between them, as [left, right]:
 *  each is null where it is 徽's own 彳 or 攵 (𪦩 as ⿲女⿱山糸攵 gives [女, null]). Null when the
 *  row is not one, or is barless 徽 itself. */
const huiSides = node => {
  if (!Array.isArray(node) || node.length !== 4 || node[0] !== '⿲' || keyOf(node[2]) !== '⿱山糸') return null
  const left = node[1] === '彳' ? null : node[1], right = node[3] === '攵' ? null : node[3]
  // 彳 with 亍 is the frame of 行, not of 徽; with neither 彳 nor 攵 nothing of 徽's frame is left.
  if (right === '亍' || (left && right)) return null
  return left || right ? [left, right] : null
}

// Characters that draw 山 alone at the top of the middle column of 彳 and 攵, as 徽 does.
const HUI_KIN = ['徴', '徵', '微', '幑', '㣲']
export const huiKin = key => /^⿲彳[⿱⿳]山/.test(key) ? HUI_KIN : []

// Faces whose 徽 fuses 一 with its neighbours, by outline digest: the contour sections of
// 彳, 山, 糸 and 攵. A bare number is a whole contour; a list of sections closes into one.
const HUI_CUTS = {
  // fangsong
  '35f16b4fe1dbf022c4e8c432516b88806b089bde3d5709ee154554b2f25403dd': [
    [1, [[4, 0, 28], [4, 93, 95]]], [2], [0, [[4, 37, 91]], [[3, 4, 14]]], [[[3, 14, 74], [3, 0, 4]]],
  ],
  // regular
  'ea913a11ceb73fa6438c8d2500d4ba32a5c4a073fd1a4de2de34432a09302c65': [
    [5, 6], [4], [1, 3, [[2, 33, 127], [2, 0, 14]]], [0],
  ],
  // pen-writing
  'a5511f12865cf8f88834756b7b35a2afd6b65dfd709994c4590cb274259b1c67': [
    [1, 3], [2], [6, 7, [[5, 37, 51], [5, 0, 24]]], [0, 4],
  ],
  // woodblock
  '1c42a74d886a09cd0573095f1222be0d4b0b31804688f131788e4f85ca3c84f8': [
    [1, 4], [[[2, 20, 41]]], [5, [[2, 45, 64], [2, 0, 18]]], [0, 3],
  ],
}

/** The median thickness of a part's level strokes as drawn, in font units: its vertical runs of ink
 *  shorter than `reach` that the same run continues at the same height twice its own length along.
 *  An upright's run is longer, and a slant's moves up or down. */
const levelStroke = (part, reach, size = 256) => {
  const box = drawnBox(part), unit = (box[3] - box[1]) / size
  if (!(unit > 0)) return 0
  const mask = fill(groupRings([part]), size, box), columns = []
  for (let c = 0; c < size; c++) {
    const runs = []
    let run = 0
    for (let r = 0; r <= size; r++) {
      if (r < size && mask[r * size + c] === 1) run++
      else if (run) { runs.push([r - run, run]); run = 0 }
    }
    columns.push(runs)
  }
  const level = []
  for (const [c, runs] of columns.entries()) {
    for (const [top, run] of runs) {
      if (run * unit >= reach) continue
      const along = columns[c + 2 * run], slack = Math.max(1, run * 0.25)
      if (along?.some(([t, n]) => Math.abs(t - top) <= slack && Math.abs(n - run) <= slack)) level.push(run * unit)
    }
  }
  level.sort((a, b) => a - b)
  return level.length ? level[level.length >> 1] : 0
}

/** Whether the ink of `parts` comes within `gap` font units of the ink of `others` along a row. */
const clashes = (parts, others, box, gap, size = 256) => {
  const a = fill(groupRings(parts), size, box), b = fill(groupRings(others), size, box)
  const reach = Math.ceil(gap / ((box[2] - box[0]) / size))
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (a[r * size + c] !== 1) continue
      for (let d = -reach; d <= reach; d++) if (c + d >= 0 && c + d < size && b[r * size + c + d] === 1) return true
    }
  }
  return false
}

/** The contours of 彳, 山, 糸 and 攵 in a drawn 徽, or null where its 一 cannot be told from them. */
const huiParts = (hui, record) => {
  const cuts = record && HUI_CUTS[outlineDigest(record.p)]
  if (cuts) return cuts.map(part => part.map(c => Array.isArray(c) ? contourSections(hui.contours, ...c) : hui.contours[c]))
  const [x0, y0, x1, y1] = hui.box, w = x1 - x0, h = y1 - y0
  if (!(w > 0 && h > 0)) return null
  const chi = [], shan = [], bar = [], si = [], pu = []
  for (const c of hui.contours) {
    const b = pointsBox(c.light), cx = (b[0] + b[2]) / 2
    if (cx < x0 + 0.25 * w && b[2] < x0 + 0.42 * w) chi.push(c)
    else if (cx > x0 + 0.68 * w && b[0] > x0 + 0.48 * w) pu.push(c)
    else if (b[0] < x0 + 0.15 * w) return null
    else if (b[1] > y0 + 0.64 * h && b[3] > y0 + 0.76 * h) shan.push(c)
    else if (b[2] - b[0] > 0.30 * w && b[3] - b[1] < 0.12 * h && b[1] > y0 + 0.50 * h && b[3] < y0 + 0.76 * h) bar.push(c)
    else if (b[3] < y0 + 0.70 * h) si.push(c)
    else return null
  }
  return [chi, shan, bar, si, pu].every(part => part.length) ? [chi, shan, si, pu] : null
}

// Use only exact attested spellings for whole-character references. User-written
// operators and variant annotations remain part of the key.
function recordedDonor(key) {
  if (!key.includes('#(')) return null
  const normalized = key.replace(/#\([^()]*\)/gu, drawingChain)
  return recordedChainNative(normalized)?.char ?? historicalNativeChar(key) ??
    (isChain(normalized) ? STROKE_CHAINS[normalized.slice(2, -1)] : null)
}

/** Sibling variant groups that share native host frames and slot boxes:
 *  - VR/5DF1 (UCV 120–123): 巳/己/已/㔾
 *  - VR/5902 (UCV 92, 194, 405): 夂/夊/&VR-5902-02;/攵/文/&VR-5902-06;/攴 */
const SIBLING_VARIANT_GROUPS = /** @type {const} */ ([
  ['巳', '己', '已', '㔾'],
  ['夂', '夊', '&VR-5902-02;', '攵', '文', '&VR-5902-06;', '攴'],
])

/** The encoded character each hooked form is drawn from. */
const HOOKED_BASES = Object.freeze(/** @type {Record<string, string>} */ ({ '&VR-5902-02;': '夊', '&VR-5902-06;': '文' }))

/** Radical-form twins between ids-corpus and han-ids.tsv (e.g. 紋 = ⿰糹文 vs ⿰糸文). */
const SIBLING_RADICAL_TWINS = /** @type {Record<string, string>} */ ({
  '糹': '糸', '糸': '糹', '訁': '言', '釒': '金', '飠': '食', '⺮': '竹', '⺼': '月', '⺾': '艹', '⻌': '辶', '⻖': '阝',
})

/** @param {any} c @param {number[]} box */
function isSuiHookContour(c, box) {
  const [gx0, gy0, gx1, gy1] = box
  const gw = Math.max(gx1 - gx0, 1), gh = Math.max(gy1 - gy0, 1)
  const [x0, y0, x1, y1] = pointsBox(c.light)
  return x1 < gx0 + 0.35 * gw && y0 > gy0 + 0.50 * gh && (x1 - x0) < 0.30 * gw && (y1 - y0) < 0.35 * gh
}

/** @param {any} c @param {number[]} box */
function isLinHookContour(c, box) {
  const [gx0, gy0, gx1, gy1] = box
  const gw = Math.max(gx1 - gx0, 1), gh = Math.max(gy1 - gy0, 1)
  const [x0, y0, x1, y1] = pointsBox(c.light)
  return x1 < gx0 + 0.42 * gw && y0 > gy0 + 0.50 * gh && y1 < gy0 + 0.88 * gh && (x1 - x0) < 0.25 * gw && (y1 - y0) < 0.25 * gh
}

/** Strip Noto Serif JP's hooked-文 contour from 吝 when explicit hookless ⿱文口 is requested. @param {any} part */
function linUnhooked(part) {
  if (!part || part.contours.length !== 8) return part
  const kept = part.contours.filter((/** @type {any} */ c) => !isLinHookContour(c, part.box))
  return kept.length === 7 ? derived(part, kept) : part
}

/** Extract Noto Serif JP's native hooked-文 contour from 吝. @param {any} part */
function linHookContour(part) {
  if (!part || part.contours.length !== 8) return null
  const hooks = part.contours.filter((/** @type {any} */ c) => isLinHookContour(c, part.box))
  return hooks.length === 1 ? hooks[0] : null
}

/** A Sans ㇏ whose head turns down-left into a tick `reach` long. The tick continues the stroke's
 *  own end cap, so it takes the stroke's weight and winding in each master.
 *  @param {any} na @param {number} reach @returns {any[]} */
function sansHookedNa(na, reach) {
  const count = na.light.length / 2
  let first = 0, best = -Infinity
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count
    const lean = na.light[2 * i + 1] + na.light[2 * j + 1] - na.light[2 * i] - na.light[2 * j]
    if (lean > best) { best = lean; first = i }
  }
  let right = first, left = (first + 1) % count
  if (na.light[2 * right] < na.light[2 * left]) [right, left] = [left, right]
  const beside = Math.abs(left - right) === 1 ? (2 * left - right + count) % count : (left ? left - 1 : 1)
  const sx = -0.77, sy = -0.64, ax = 0.64, ay = -0.77
  const turn = (/** @type {Float64Array} */ pts) => {
    const hx = pts[2 * right], hy = pts[2 * right + 1]
    const gx = pts[2 * left] - hx, gy = pts[2 * left + 1] - hy
    const ex = pts[2 * beside] - pts[2 * left], ey = pts[2 * beside + 1] - pts[2 * left + 1]
    const det = sy * ex - sx * ey
    const stroke = new Float64Array(pts)
    let along = 0
    if (Math.abs(det) > 1e-6) {
      along = (gy * ex - gx * ey) / det
      const down = (sx * gy - sy * gx) / det
      if (along > 0 && down >= 0 && down <= 1) {
        stroke[2 * left] = hx + sx * along
        stroke[2 * left + 1] = hy + sy * along
      }
    }
    const weight = 0.9 * Math.hypot(gx, gy)
    const length = Math.max(along, weight) + reach
    const tx = hx + sx * length, ty = hy + sy * length
    const tick = [
      [hx, hy],
      [stroke[2 * left] + ax * weight, stroke[2 * left + 1] + ay * weight],
      [tx + ax * weight, ty + ay * weight],
      [tx, ty],
    ]
    return { stroke, tick }
  }
  const area = (/** @type {ArrayLike<number>} */ pts) => {
    let sum = 0
    for (let i = 0; i < pts.length; i += 2) {
      const j = (i + 2) % pts.length
      sum += pts[i] * pts[j + 1] - pts[i + 1] * pts[j]
    }
    return sum
  }
  const light = turn(na.light), heavy = turn(na.heavy)
  if (area(light.stroke) * area(light.tick.flat()) < 0) { light.tick.reverse(); heavy.tick.reverse() }
  return [
    { ...na, light: light.stroke, heavy: heavy.stroke },
    {
      ops: [['M', 1], ['L', 1], ['L', 1], ['L', 1]],
      light: new Float64Array(light.tick.flat()),
      heavy: new Float64Array(heavy.tick.flat()),
    },
  ]
}

/** 夊 with the head of its ㇏ turned into a tick, for &VR-5902-02; in Sans. @param {any} part */
function suiHookedSans(part) {
  if (!part || part.contours.length < 4) return part
  const contours = part.contours.slice()
  let naI = 0, reachX = -Infinity
  for (let i = 0; i < contours.length; i++) {
    const x1 = pointsBox(contours[i].light)[2]
    if (x1 > reachX) { reachX = x1; naI = i }
  }
  contours.splice(naI, 1, ...sansHookedNa(contours[naI], 0.09 * (part.box[2] - part.box[0])))
  return derived(part, contours)
}

/** Strip Noto Serif JP's upper-left calligraphic hook contour from 夊 (5 contours -> 4)
 *  so plain 夊 draws hookless while &VR-5902-02; preserves the hooked form.
 *  @param {any} part */
function suiUnhooked(part) {
  if (!part || part.contours.length !== 5) return part
  const kept = part.contours.filter((/** @type {any} */ c) => !isSuiHookContour(c, part.box))
  return kept.length === 4 ? derived(part, kept) : part
}

/** Extract Noto Serif JP's upper-left calligraphic hook contour from 夊. @param {any} part */
function suiHookContour(part) {
  if (!part || part.contours.length !== 5) return null
  const hooks = part.contours.filter((/** @type {any} */ c) => isSuiHookContour(c, part.box))
  return hooks.length === 1 ? hooks[0] : null
}

/** Map a contour's light and heavy points linearly into `target`. @param {any} c @param {number[]} target */
function mapContourToBox(c, target) {
  const [sx0, sy0, sx1, sy1] = pointsBox(c.light)
  const [tx0, ty0, tx1, ty1] = target
  const sw = Math.max(sx1 - sx0, 1), sh = Math.max(sy1 - sy0, 1)
  const tw = tx1 - tx0, th = ty1 - ty0
  const xf = (/** @type {Float64Array} */ pts) => {
    const out = new Float64Array(pts.length)
    for (let i = 0; i < pts.length; i += 2) {
      out[i] = tx0 + (pts[i] - sx0) * tw / sw
      out[i + 1] = ty0 + (pts[i + 1] - sy0) * th / sh
    }
    return out
  }
  return { ...c, light: xf(c.light), heavy: xf(c.heavy) }
}

/** The lowest ink of one master of `part` between `x0` and `x1`; Infinity where it has none.
 *  @param {any} part @param {'light' | 'heavy'} master @param {number} x0 @param {number} x1 */
function undersideOf(part, master, x0, x1) {
  let low = Infinity
  for (const { [master]: pts } of part?.contours ?? []) {
    for (let i = 0; i < pts.length; i += 2) {
      const j = (i + 2) % pts.length
      const ax = pts[i], ay = pts[i + 1], bx = pts[j], by = pts[j + 1]
      const from = Math.max(x0, Math.min(ax, bx)), to = Math.min(x1, Math.max(ax, bx))
      if (from > to) continue
      const at = (/** @type {number} */ x) => ay + (by - ay) * (x - ax) / (bx - ax)
      low = ax === bx ? Math.min(low, ay, by) : Math.min(low, at(from), at(to))
    }
  }
  return low
}

/** Redraw 夊 (hookless or Serif-hooked) directly from a host's native 夂 cut by extending
 *  its right-falling ㇏ stroke smoothly up-left across the ㇇ horizontal bar while preserving
 *  native width, foot position, and horizontal stroke thickness. The head stops short of `above`, the
 *  host's own cut over the slot.
 *  @param {any} zhiPart @param {boolean} hooked @param {any} serifSuiDonor @param {string} style @param {any} [above] */
function zhiToSui(zhiPart, hooked, serifSuiDonor, style, above) {
  if (!zhiPart || zhiPart.contours.length < 3) return null
  const [gx0, gy0, gx1, gy1] = zhiPart.box
  const gw = Math.max(gx1 - gx0, 1), gh = Math.max(gy1 - gy0, 1)
  const boxes = zhiPart.contours.map((/** @type {any} */ c) => pointsBox(c.light))
  let barI = -1, barH = Infinity
  for (let i = 0; i < boxes.length; i++) {
    const [x0, y0, x1, y1] = boxes[i]
    if ((x1 - x0) > 0.25 * gw && (y1 - y0) < 0.35 * gh && y0 > gy0 + 0.45 * gh && (y1 - y0) < barH) {
      barI = i; barH = y1 - y0
    }
  }
  if (barI < 0) return null
  let naI = -1, bestX1 = -Infinity
  for (let i = 0; i < boxes.length; i++) {
    if (i === barI) continue
    const [, y0, x1] = boxes[i]
    if (y0 < gy0 + 0.35 * gh && x1 > bestX1) { naI = i; bestX1 = x1 }
  }
  if (naI < 0) return null
  const [nx0, ny0, nx1, ny1] = boxes[naI]
  const barY1 = boxes[barI][3]
  const rise = hooked && style === 'sans' ? 0.08 : 0.14
  const dy = Math.min(gy1 - 0.02 * gh, Math.max(ny1, barY1 + rise * gh)) - ny1
  if (dy <= 1) return null
  let dx = -dy * (nx1 - nx0) / Math.max(ny1 - ny0, 1) * 0.75
  // The tick needs room between the head of ㇏ and the slot's left edge.
  if (hooked && style === 'sans') dx = Math.min(0, Math.max(dx, gx0 + 0.17 * gw - nx0))
  // Under a low foot the head keeps its reach to the left, where it crosses ㇒, and gives up height,
  // each master as much as its own weight needs.
  const crested = hooked && style === 'serif'
  const from = nx0 + dx - (crested ? 0.13 * gw : 0), to = nx0 + dx + 0.08 * gw
  const na = zhiPart.contours[naI]
  const riseOf = (/** @type {'light' | 'heavy'} */ master) => Math.min(dy, Math.max(-0.35 * dy,
    undersideOf(above, master, from, to) - pointsBox(na[master])[3] - (crested ? 0.09 : 0.02) * gh))
  const up = { light: riseOf('light'), heavy: riseOf('heavy') }
  const extend = (/** @type {Float64Array} */ pts, /** @type {number} */ lift) => {
    const out = new Float64Array(pts.length)
    const span = Math.max(ny1 - ny0, 1)
    for (let i = 0; i < pts.length; i += 2) {
      const t = Math.max(0, Math.min(1, (pts[i + 1] - ny0) / span))
      out[i] = pts[i] + t * dx
      out[i + 1] = pts[i + 1] + t * lift
    }
    return out
  }
  const next = zhiPart.contours.slice()
  next[naI] = { ...na, light: extend(na.light, up.light), heavy: extend(na.heavy, up.heavy) }
  if (hooked) {
    const newNx0 = nx0 + dx
    if (style === 'serif') {
      const hook = suiHookContour(serifSuiDonor)
      if (!hook) return null
      const hookW = 0.20 * gw, hookH = 0.24 * gh
      const tx0 = Math.max(gx0, newNx0 - 0.13 * gw)
      const seated = (/** @type {number} */ lift) => {
        const ty1 = Math.min(gy1, ny1 + lift + 0.07 * gh)
        return mapContourToBox(hook, [tx0, ty1 - hookH, tx0 + hookW, ty1])
      }
      next.push({ ...seated(up.light), heavy: seated(up.heavy).heavy })
    } else if (style === 'sans') {
      next.splice(naI, 1, ...sansHookedNa(next[naI], 0.09 * gw))
    }
  }
  return derived(zhiPart, next)
}

/** 文 with a hooked ㇏ for &VR-5902-06;, seated as Noto Serif JP's 吝 seats it: ㇏ starts just
 *  under 一 and the hook never rises past the bar. Null when no permitted character lends the hook.
 *  @param {any} wenPart @param {any} serifLinDonor @param {any} serifSuiDonor @param {string} style */
function wenHooked(wenPart, serifLinDonor, serifSuiDonor, style) {
  if (!wenPart || (style !== 'sans' && style !== 'serif') || wenPart.contours.length < 4) return wenPart
  const [gx0, gy0, gx1, gy1] = wenPart.box
  const gw = Math.max(gx1 - gx0, 1), gh = Math.max(gy1 - gy0, 1)
  const contours = wenPart.contours.slice()
  const boxes = contours.map((/** @type {any} */ c) => pointsBox(c.light))
  let naI = 0, barI = -1
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i], na = boxes[naI], bar = boxes[barI]
    if (b[2] > na[2] || (b[2] === na[2] && b[1] < na[1])) naI = i
    if (b[1] > gy0 + 0.50 * gh && (!bar || b[2] - b[0] > bar[2] - bar[0])) barI = i
  }
  if (barI < 0) return wenPart
  const gap = (style === 'serif' ? 0.045 : 0.035) * gh
  const lowered = (/** @type {Float64Array} */ pts, /** @type {Float64Array} */ barPts) => {
    const [, foot, , head] = pointsBox(pts)
    const scale = Math.min((pointsBox(barPts)[1] - gap - foot) / Math.max(head - foot, 1), 1)
    const out = new Float64Array(pts)
    for (let i = 1; i < out.length; i += 2) out[i] = foot + (out[i] - foot) * scale
    return out
  }
  const bar = contours[barI], old = contours[naI]
  const na = { ...old, light: lowered(old.light, bar.light), heavy: lowered(old.heavy, bar.heavy) }
  if (style === 'sans') {
    contours.splice(naI, 1, ...sansHookedNa(na, 0.09 * gw))
    return derived(wenPart, contours)
  }
  const hook = linHookContour(serifLinDonor) ?? suiHookContour(serifSuiDonor)
  if (!hook) return null
  contours[naI] = na
  const naBox = pointsBox(na.light)
  const tx0 = naBox[0] - 0.146 * gw, ty1 = naBox[3] + 0.057 * gh
  contours.push(mapContourToBox(hook, [tx0, ty1 - 0.22 * gh, tx0 + 0.208 * gw, ty1]))
  return derived(wenPart, contours)
}

/** Copy `node` with the leaf at `path` replaced by `value`, preserving any `.note` modifier.
 * @param {any} node @param {readonly number[]} path @param {string} value */
function replaceSiPath(node, path, value) {
  if (!path.length) return value
  const copy = [node[0], ...node.slice(1)]
  copy[1 + path[0]] = replaceSiPath(copy[1 + path[0]], path.slice(1), value)
  if (node.note) copy.note = node.note
  return copy
}

/** Collect depth 1–2 leaf sites in `node` belonging to `group`, or null when outside 1–2 sites.
 * @param {any} node @param {readonly string[]} group @returns {{ path: number[], leaf: string }[] | null} */
function siblingGroupSites(node, group) {
  if (!Array.isArray(node)) return null
  const set = new Set(group)
  /** @type {{ path: number[], leaf: string }[]} */
  const sites = []
  for (let i = 0; i < node.length - 1; i++) {
    const child = node[1 + i]
    if (typeof child === 'string' && set.has(child)) {
      sites.push({ path: [i], leaf: child })
    } else if (Array.isArray(child) && child.length >= 3) {
      for (let j = 0; j < child.length - 1; j++) {
        const grand = child[1 + j]
        if (typeof grand === 'string' && set.has(grand)) {
          sites.push({ path: [i, j], leaf: grand })
        }
      }
    }
  }
  return sites.length >= 1 && sites.length <= 2 ? sites : null
}

/** Each sibling table's hosts by the sequence they are cut along. */
const SIBLING_INDEX = new WeakMap()

/** Candidate sibling trees for `node` by substituting its group sites (uniform first).
 * @param {any} node @param {{ path: number[], leaf: string }[]} sites @param {readonly string[]} group */
function siblingGroupCandidates(node, sites, group) {
  /** @type {string[][]} */
  const combos = group.map(f => Array(sites.length).fill(f))
  if (sites.length === 2) {
    for (const a of group) for (const b of group) if (a !== b) combos.push([a, b])
  }
  const orig = sites.map(s => s.leaf)
  return combos
    .filter(repl => repl.some((ch, k) => ch !== orig[k]))
    .map(repl => {
      let sibTree = node
      for (let k = 0; k < sites.length; k++) sibTree = replaceSiPath(sibTree, sites[k].path, repl[k])
      return { sibTree, repl }
    })
}

/** Characters whose glyphs the tree's designed cuts are read from; the loader preloads them. */
export const designedSources = (tree, style = 'sans') => {
  const out = new Set()
  const visit = node => {
    if (typeof node === 'string') for (const ch of yuDonors(node, style)) out.add(ch)
    for (const ch of yenSources(node)) out.add(ch)
    if (style !== 'sans' && style !== 'serif') {
      if (node === '負\u{E0101}') { out.add('負'); out.add('召') }
      if (node === '負\u{E0102}') for (const ch of '負勹貝') out.add(ch)
    }
    if (node === SI_CHAIN) {
      out.add('巳')
      const bend = siBendDonor(style)
      if (bend) out.add(bend)
    }
    if (typeof node === 'string' && Object.hasOwn(LAYOUT_ALIASES, node)) out.add(LAYOUT_ALIASES[node])
    if (typeof node === 'string' && X_00103_KEYS.has(node) && style !== 'sans') { out.add('桀'); out.add('癸') }
    if (node === '&X-00070;' || node === '&CDP-8CAC;') out.add('印')
    if (node === '𫜹') out.add('彐')
    if (node === '𠁊') { for (const ch of ['𠁊', '夫', '奕', '夾', '从', '大', '一']) out.add(ch) }
    if (Array.isArray(node) && !node.note && node[0] === '⿻' && node.length === 3) {
      const hasFrame = node.slice(1).some(c => c === '人' || c === '大' || c === '夫')
      const hasGrid = node.slice(1).some(c => c === '𠈌' || (Array.isArray(c) && !c.note && c[0] === '⿱' && c.length === 3 && c[1] === '从' && (c[2] === '丛' || c[2] === '从')))
      if (hasFrame && hasGrid) { for (const ch of ['𠁊', '夫', '奕', '夾', '从', '大', '一']) out.add(ch) }
      if ((node[1] === '火' && node[2] === '丷') || (node[1] === '丷' && node[2] === '火')) {
        for (const ch of ['人', '丷', '癶']) out.add(ch)
      }
    }
    if (style !== 'sans' && /^[\u31C0-\u31EF]$/.test(node)) {
      const own = STROKE_ALIASES[node]
      if (own) out.add(own)
      for (const stroke of own === '𠄎' ? [node, own, '一', '㇉'] : [node, own]) {
        const host = stroke && strokeDonor(stroke, style)
        if (host) out.add(host)
      }
    }
    const key = keyOf(node)
    if (holdsInHalberd(node) && HALBERD_FRAMES[style]) out.add(HALBERD_FRAMES[style].char)
    if (node === '&VR-5902-02;') out.add('夊')
    if (node === '&VR-5902-06;') { out.add('文'); out.add('吝'); out.add('夊') }
    for (const group of SIBLING_VARIANT_GROUPS) {
      const groupSites = siblingGroupSites(node, group)
      if (groupSites) {
        for (const { sibTree } of siblingGroupCandidates(node, groupSites, group)) out.add(keyOf(sibTree))
      }
    }
    if (huiNativeKey(key) || HUI_NO_BAR_KEYS.has(key) || huiSides(node)) out.add('徽')
    for (const ch of huiKin(key)) out.add(ch)
    for (const ch of geFrameDonors(key, style)) out.add(ch)
    if (key === '⿰舟苗' && style === 'regular') out.add('舳')
    if (key === '⿰車ト' && style === 'regular') { out.add('軋'); out.add('卜') }
    for (const char of baMiWuSources(key, style)) out.add(char)
    if (key === '⿲子子子' && style === 'woodblock') out.add('𪦸')
    const waterXing = WATER_XING_DONORS[style]
    if (key === '⿰水行' && waterXing) out.add(waterXing.char)
    for (const char of riPieSources(key, style)) out.add(char)
    if (key === '⿱艹堀' && style === 'pen-writing') { out.add('䕋'); out.add('䓛') }
    for (const char of eulSources(key, style)) out.add(char)
    for (const char of woodblockGeSources(key, style)) out.add(char)
    for (const char of kuEnclosureDonors(key, style)) out.add(char)
    for (const char of rccDonors(key, style)) out.add(char)
    if (key.includes('#(')) {
      const reference = recordedDonor(key)
      if (reference) out.add(reference)
      if (isChain(node)) {
        const chain = drawingChain(node)
        for (const donor of [guideChainDonor(chain), chainHost(chain, style), ...youChainDonors(chain, style), ...recordedArcDonors(chain, style)]) {
          if (donor) out.add(donor)
        }
      }
    }
    if (style === 'pen-writing' && isGrassTang(key)) { out.add('䕋'); out.add('蓎') }
    const bird = birdOutlineDonors(key, style)
    if (bird.length) {
      bird.forEach(char => out.add(char))
      return
    }
    if (usesYuan(keyOf(node), style)) {
      if (style === 'sans' || style === 'regular') {
        out.add('𤿁')
        if (keyOf(node).startsWith('⿸厂')) out.add(yuanReference)
      } else {
        out.add('原')
        if (keyOf(node).endsWith('𤿁')) out.add('𤿁')
      }
    }
    const mianTu = mianTuBase(node)
    if (mianTu) { out.add(mianTu); out.add(mianTu === '免' ? '𭀠' : '𭀣'); out.add('𠂉'); out.add('矢') }
    if (node === '小' || node === '𡭔') {
      out.add('小')
      out.add('𡭔')
    }
    if (!Array.isArray(node)) return
    if ((node[0] === '⿱' || node[0] === '⿳') && node[1] === '儿') {
      out.add('八')
      for (const donor of TOP_ER_DONORS) out.add(donor.char)
    }
    if (Object.hasOwn(cuanForms, style) && keyOf(node) === '⿱⿱⿴𦥑同冖𤍾') out.add('爨')
    if (node[0] === '⿴' && node[1] === '𦥑') {
      for (const donor of ['興', '輿', '舉', '譽']) out.add(donor)
    }
    const [op, ...children] = node
    for (const cell of specimenFor(node, style, keyOf) ?? []) for (const [ch, , donor] of cell) {
      out.add(ch)
      if (donor) out.add(donor.host)
    }
    if (op === '⿺' && keyOf(node) === '⿺辶⿳穴⿰月⿰⿲⿱幺長⿱言馬⿱幺長刂心' && style === 'pen-writing') out.add('𰻞')
    if (BIANG_INTERIOR_IDS.has(keyOf(node))) {
      if (style === 'pen-writing') out.add('𰻞')
      if (style === 'fangsong' || style === 'regular' || style === 'pen-writing') {
        for (const ch of '穴月幺長言馬刂心') out.add(ch)
      }
    }
    if (isShrineJade(node)) shrineJadeSources(style).forEach(ch => out.add(ch))
    if (op === '⿳' && keyOf(node) === '⿳士⿲女口意祥') {
      for (const char of '士女口意祥吉如') out.add(char)
    }
    const entry = referenceLayout(node, style)
    if (entry) {
      if (entry.encoded) out.add(entry.encoded)
      for (const [char] of entry.cells) {
        out.add(char)
        for (const [source] of referenceSources(char, style) ?? []) out.add(source)
      }
      for (const donor of Object.values(entry.donors ?? {})) {
        if (donor.parts) for (const piece of donor.parts) out.add(piece.char)
        else {
          out.add(donor.char)
          if (donor.dots) out.add(donor.dots.char)
        }
      }
    }
    if ((op === '⿱' && keyOf(node) === '⿱五⿻足⿰矢隹') || (op === '⿻' && keyOf(node) === '⿻足⿰矢隹')) {
      for (const char of '五足矢隹知') out.add(char)
    }
    if (op === '⿳' && keyOf(node) === '⿳五⿲矢口隹龰') {
      for (const char of '五矢口隹龰足知') out.add(char)
    }
    if (brushSweepRoom(node, style)) {
      children.forEach(ch => out.add(ch))
      if (style === 'fangsong') out.add(node[1] === '瓦' ? tileHost(node[2]) : '尅')
    }
    if (op === '⿺' && children[1] === '首') out.add('馗')
    if (op === '⿺' && children[0] === '𡕚') { out.add('夂'); out.add('見') }
    if (isThornRow(node)) {
      out.add('棘')
      out.add('企')
    }
    const run = enclosureRun(node)
    if (run) {
      out.add(run.base)
      if (hookedCorner(run)) out.add('乚')
      const lower = yuLowerCorner(run)
      if (lower) {
        if (style !== 'pen-writing') out.add('与')
        if (lower.child === '卄' && style !== 'regular') out.add('艹')
      }
    }
    if (isRouOverlay(node)) { out.add('禺'); out.add('禸') }
    if (isYouOverlay(node)) { out.add('尤'); out.add('口') }
    if (op === '⿻' && (children[1] === '土' || children[1] === '士')) {
      out.add(children[1])
      out.add('坐')
      if (children[0] === '丷') out.add('半')
      if (typeof children[0] === 'string') out.add(children[0])
    }
    if (op === '⿻' && children.length === 2 && (children[0] === '乚' || children[1] === '乚')) {
      out.add('乚')
    }
    const yiHost = yiCrossDonor(node, style) ?? yiLowerRightDonor(node, style)
    if (yiHost) {
      out.add(yiHost)
      if (yiHost === '戴') out.add('𢦏')
    }
    if (usesGhostForm(node, style)) out.add('鬼')
    for (const ch of qiFamilyDonors(node, keyOf)) out.add(ch)
    if (key === '⿵𦉪丅' || key === '⿵𦉪十') {
      if (style === 'regular') out.add('裔')
    }
    if (key === '⿱羔⿱口⿵𦉪十' || key === '⿳羔口⿵𦉪十') {
      for (const [, [char]] of Object.entries(GAO_MOUTH_CUTS)) out.add(char)
      if (style === 'fangsong') { out.add('冂'); out.add('儿') }
    }
    if (muKoForms[style] && isMuKo(node)) {
      out.add('む')
      if (style !== 'serif') out.add('子')
    }
    if (op === '⿴' && (children[0] === '口' || children[0] === '囗') && children[1] === '도' && KOREAN_DO_PAIR[style]) {
      for (const ch of ['囗', '國', '圖', '園']) out.add(ch)
    }
    const frame = enclosureEntry(op, children[0], style)
    if (frame) out.add(frame[0])
    if (frame === SERIF_RICE_SWEEP) { out.add('咫'); out.add('𮇇') }
    if (op === '⿹' && (children[0] === '戈' || children[0] === '戋' || children[0] === '㦮')) out.add('戒')
    if (op === '⿹' && (children[0] === '戋' || children[0] === '㦮')) { out.add('一'); out.add(children[0]) }
    const inner = unflippedOperand(children[1])
    if (op === '⿺' && counterBox(children[0], inner, true, style)) {
      if (counterFrames[children[0]]) out.add(counterFrames[children[0]][0])
      out.add(inner)
      if (style === 'fangsong' && inner === '罒') out.add('罡')
    }
    if (frame === KE_BAI && style === 'regular' && unflippedOperand(children[1]) === '口') out.add('加')
    for (const [key, [char]] of Object.entries(DESIGNED_CUTS)) if (children.includes(key)) out.add(char)
    children.forEach(visit)
  }
  visit(tree)
  return [...out]
}

// Some published brush-face exports omit the records of these ideographs altogether.
// Use their descriptions from data/vocab/han-ids.tsv when the export carries neither
// an outline nor a description, including when one occurs inside another missing glyph.
const MISSING_DESCRIPTIONS = new Map([
  ['𠮚', '⿴口丶'], ['𡥦', '⿲子子子'], ['𢀛', '⿱工口'],
  ['𤍾', '⿱林𤆍'], ['𤆍', '⿱大火'], ['𤣥', '㇯玄丶'], ['𥾴', '⿰糹⿻口乚'], ['𦉪', '⿵冂儿'], ['𬺣', '⿱口一'], ['𭰏', '⿰氵杂'],
])

// The left side of 龍 comprises the contours of 立 and 月. Its remaining contours draw 𳑳.
// The six digests identify the verified cuts in Sans, Serif, FangSong, Regular, Pen, and Woodblock.
const DRAGON_LEFT = {
  '594543a7b56cd1d907bbfe2fc283409c632c41f3a417e7b36e413e4659b40e39': [0, 1, 2, 3, 4, 5, 6, 7, 8],
  'ea03874d591dd2210553d4e6b010a1de0aae0cc4d6a6c0f782287aeabac00abc': [0, 1, 5, 6, 7, 8, 15, 16, 17],
  '2e488703504ff6e3b94e9efe71926a199a755848f088b5839d82521b3f0162db': [0, 1, 2, 3, 5],
  '23bcf20c4499dfd8669ba6b86086410d91cc7ac7f4419a5b744c90687d92f8bb': [1, 2, 3, 4],
  'df12b0269fd3b23406715bbd84a9bc5caf33097deb4035f4dd1c995f48740808': [1, 2, 3, 4],
  '7b78d25a2082f3c9e96d84bfdcfe0cd2bc853390517fe13ec3db333e6c46ee13': [1, 2, 3, 4, 5, 6],
}

// Left components the export carries no host cuts for, taken from a designed character's glyph.
/** Extension J ideographs drawn from a character every face draws, without its bottom stroke: 𲎰
 *  is 五 above its lower 一. 𲐬 is 巫 above its, with a second 人 under each 人 beside the stem
 *  (`doubled`), as the code chart draws its 𠈌. No sequence says so; the cut is made in the face's
 *  own glyph. */
/** The most a stroke running along a row or a stack may be thick, as a share of its length. */
const ACROSS_THICK = 0.3
/** The styles whose bundled stand-ins are sans outlines. */
const BRUSH_STYLES = new Set(['woodblock', 'regular', 'pen-writing'])
/** How many of a character's cuts for a place are tried for a foot to cut away. */
const FOOTLESS_HOSTS = 6
const FOOTLESS = { '𲎰': { host: '五' }, '𲐬': { host: '巫', doubled: true } }
/** The sequences of the CJK Extension J ideographs whose parts a face can cut from its own
 *  characters (`scripts/build_extension_j_ids.py`). */
const EXTENSION_J = /** @type {Record<string, string>} */ (extensionJ.sequences)
/** Fallback decompositions for rare Ext-B components absent from brush exports. */
const FALLBACK_IDS = { '𢀛': '⿱工口' }
// As many frames are taken from what hosts leave (`leftFrames`), and no more than `FRAMES_READ` hosts
// are read for them, as each loads its record.
const FRAMES_ENOUGH = 3, FRAMES_READ = 8
// A frame left by a host opens far enough where this share of the held part's box lies in its opening.
const FRAME_OPEN = 0.6
const DESIGNED_CUTS = {
  氵: ['𭰲', {
    '500f4b5545915759a7c2ee1fb7ac57de5a7a27df76c921e72ad4faa87e6d4670': [0, 1, 2],
  }],
  // Zhuque Fangsong draws no 䒑; 前 holds the face's own, its bar and two dots as contour 0 and 3.
  䒑: ['前', {
    '944784fcc3c2f59cbd51c006369b17afc69a488c0d17071f0d61d9afbecae8dc': [0, 3],
  }],
  // Zhuque draws 鬲's lower frame as one outline; its own 𦉪 is not in the face.
  𦉪: ['鬲', {
    '7b1f46cb5acd8f84cc63e192b10864b960b0904d7f2dcd6ddde8d0ee17fc35ce': [0],
  }],
  // Zhuque draws no 臱 of its own; its 邊 holds one, whose 方 runs into 辶.
  臱: ['邊', {
    b51c27e52cb5f1ddf5f8c54b4e8a7eb427ab7dc048eae32f0f701f94aad6c642: { without: '辶' },
  }],
}

// 天 whose last stroke yields to a frame as a dot (避讓): Woodblock's own 𨳨, 関 of the Regular face, which
// sets it inside 門 itself, and 癸 of Zhuque Fangsong, which draws no 迗.
const YIELDING_TIAN = [
  ['関', {
    '2963733484e30c25725ffe1e1dc15fcad1e24a6d36dd72c22ab47da9bae6945d': [5, 6],
  }],
  ['𨳨', {
    '2f903807154b007c62149952a6cace69339d301d9e00f89f8f439724bc992679': [5],
  }],
  ['癸', {
    'b5bbe98e1801cf81f2d929beadf60f64c11b17968b3e406f21dcda24efa0a237': [0, 1],
  }],
]

// Cuts used in 羔口's middle and lower bands, indexed against each donor's outlines.
const GAO_MOUTH_CUTS = {
  𦉪: ['裔', {
    '55f1dded8efc7d090d53907d25b477896ff80a088b5b2de0d70327deb812836a': [1],
    '3ed6d7938e2785b08c3760ba42f666fca91e264281e6f69e9fabe9a9820db5cb': [2],
  }],
  儿: ['兜', {
    'e187b532e4c05c184db52d91f5a6e215c893cf5cd00e9ce881d1406da9b25bd9': [0, 2],
  }],
  口: ['品', {
    '15987350b5b9f23770f900073a7a2a95f1c312b4bfe55b9bb02c1a5b4431616f': [0, 5],
  }],
}

// Native 耂-family partitions, guarded by the exact donor outline. Each side owns its
// contours, including opposite seam edges where the native strokes touch.
const LAO_CUTS = {
  regular: {
    孝: { hash: 'd83365007739edfeb7e5fa282facc2ce502f67af0ea8fdfcaf5c9821adc29b46', upper: [[[0, 154, 195], [0, 0, 67]]], lower: [[[0, 67, 154]]] },
    者: { hash: '81a0e43e05ca49ed4806e295d638bee0ed57a044b09b185dbe454c619bda49be', upper: [[[0, 0, 115]]], lower: [[[0, 115, 152], [0, 0, 0]], 1, 2] },
    老: { hash: '51736909f372cf2589231472bcf0604e8e3077016b35abddd36aa01d713d8395', upper: [[[0, 134, 164], [0, 0, 81]]], lower: [[[0, 81, 134]]] },
    考: { hash: '085ef91208460a29d15d78688fff54ff15732497b23233d80732fc7ef3c271ac', upper: [[[0, 165, 198], [0, 0, 85]]], lower: [[[0, 85, 165]]] },
  },
  sans: {
    孝: { hash: 'a9bec160645ed9930b580f20469b3c31cfb7410fbbf01bc961d74931308025aa', upper: [0, 3, 4, 5], lower: [1, 2, 6, 7] },
    者: { hash: '8adc6c4981b9ab67edac246bfeebdacf189c46169fc465282a8b6a1495199ade', upper: [0, 1, 4, 5], lower: [2, 3, 6] },
    老: { hash: '03a371c25007bf0a8783190e59df38f351b34d398a555f1802bddd21bb635945', upper: [0, 1, 2, 4], lower: [3, 5] },
    考: { hash: '24b1e33acd51f1e6804584f3852fbb87b15e13d3ee0f586bdec4a112e6e7ed9b', upper: [0, 1, 2, 4], lower: [3, 5, 6, 7] },
  },
  serif: {
    孝: { hash: 'a955a5f0749f94030ed2cb0297a9eb0ab95811ea39e0a0953f198ba95d40229c', upper: [0, 1, 2, 3], lower: [4, 5, 6, 7] },
    者: { hash: '816f0649db4a0db87c4e5c578cb152e8931d77107533b0f12f426ccd23b59c2f', upper: [0, 1, 2, 3], lower: [4, 5, 6, 7] },
    老: { hash: 'a99cbe91e136c83f8bc1088ba42882d3a70a4e0c9c0bd7b12e750dbc639c2940', upper: [0, 1, 2, 5], lower: [3, 4] },
    考: { hash: 'fb9070fa2a9bb67db0af0c2cc844e728db7c17be74467ad0bc71732ca9f8d834', upper: [0, 1, 2, 4], lower: [3, 5, 6, 7] },
  },
  woodblock: {
    孝: { hash: 'ab9e4dcebb80a7c1bb393fe073627794dd962bf57cce8d25c6392d20a108f91b', upper: [[[1, 12, 46]], 0], lower: [[[1, 46, 64], [1, 0, 12]]] },
    者: { hash: 'd1b33e1cf749aee7799473d892c6c03db47e4b017afca44d8c05926eec18567b', upper: [[[0, 4, 37]], 3], lower: [[[0, 37, 43], [0, 0, 4]], 1, 2] },
    老: { hash: '846a47e854373ccb32b51c78fbdc472b01789636468a22b77c22b41799a3a5c4', upper: [[[1, 22, 58]], 0], lower: [[[1, 58, 62], [1, 0, 22]]] },
    考: { hash: '3abc3b218a39d1c12ad93cee4bde92fb858da5e3b210506f5bcf155a301d1aea', upper: [[[1, 8, 38]], 0], lower: [[[1, 38, 49], [1, 0, 8]]] },
  },
  fangsong: {
    孝: { hash: '4f20611dcca5d24cf85695c9af19e7c1654a8251d4e53099394ea80098c5d515', upper: [[[0, 12, 15], [0, 23, 79], [1, 7, 9]], 2], lower: [[[0, 79, 114], [0, 0, 12], [1, 9, 10], [1, 0, 7], [0, 15, 23]]] },
    者: { hash: 'bfecfd4a25846729bf123023f01bda4981725e5d0e3d1f099cf044d4001062a7', upper: [[[0, 11, 78]]], lower: [[[0, 78, 93], [0, 0, 11]], 1] },
    老: { hash: '6339a3e4ff4c1b29ca2bb7e6b425d51bc67dd8f9c0ac1ecddd82bf71f428cb47', upper: [[[0, 5, 79]]], lower: [[[0, 79, 118], [0, 0, 5]]] },
    考: { hash: '157fb9f4813aff441224bd1abce9f5dd1ac187230243a3ce33517bba0fd2ad93', upper: [[[0, 23, 88]]], lower: [[[0, 88, 122], [0, 0, 23]]] },
  },
  'pen-writing': {
    孝: { hash: 'fdfdb9840f7c512ffbcc8e36f4c3bf08fb29629d86fc3b40f05c6f78a81597db', upper: [[[0, 13, 62]]], lower: [[[0, 62, 89], [0, 0, 13]]] },
    者: { hash: '44c60d29495ad906bacad5b80da897147ea660a697a0b5766f862f40ff10130e', upper: [[[0, 8, 59]]], lower: [[[0, 59, 66], [0, 0, 8]], 1, 2] },
    老: { hash: '0550740a933b26ecb2fc4d87a6630791a2e9c00c52c27ddac3577502d9c18d52', upper: [[[0, 16, 71]]], lower: [[[0, 71, 77], [0, 0, 16]]] },
    考: { hash: 'b559c7b17b505f7fcfd126eb3bd41ef6cd77eb6ff398199caa0de958573fa284', upper: [[[0, 18, 74]]], lower: [[[0, 74, 81], [0, 0, 18]]] },
  },
}

/** The contours of a host's glyph that a cut of a dotted part leaves out though they belong to it,
 *  at most `missing` of them: outlines no larger than a dot, centred inside the cut's box or just
 *  past its edge, where the lower dots of a brushed 雨 hang, that fill a place left open in a row or a
 *  column of the dots the cut does hold. The counters of 田 are small outlines too, wound the other
 *  way, and are no dots. */
function strayDots(glyph, h, { missing, row, column }) {
  const [x0, y0, x1, y1] = h.b, width = x1 - x0, height = y1 - y0
  const mx = STRAY_DOT_REACH * width, my = STRAY_DOT_REACH * height
  const boxes = glyph.contours.map(contour => pointsBox(contour.light))
  const small = ([l, b, r, t]) => r - l <= STRAY_DOT_SIZE * width && t - b <= STRAY_DOT_SIZE * height
  const shared = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0) >= 0.5 * Math.min(a1 - a0, b1 - b0)
  const ink = windingOf(h.k.map(i => glyph.contours[i]?.light ?? []))
  const dot = i => boxes[i] && small(boxes[i]) && windingOf([glyph.contours[i].light]) === ink
  const held = h.k.filter(dot).map(i => boxes[i])
  const out = []
  boxes.forEach((box, i) => {
    if (h.k.includes(i) || !dot(i)) return
    const [l, b, r, t] = box, x = (l + r) / 2, y = (b + t) / 2
    if (x <= x0 - mx || x >= x1 + mx || y <= y0 - my || y >= y1 + my) return
    const across = held.filter(other => shared(b, t, other[1], other[3])).length
    const along = column ? held.filter(other => shared(l, r, other[0], other[2])).length : 0
    if (across < row && along < Math.max(column, 1) && across + along > 0) out.push(i)
  })
  return out.length <= missing ? out : []
}
const STRAY_DOT_SIZE = 0.35, STRAY_DOT_REACH = 0.08

/** The dotted part a host entry's cut lies below or right of, and that part's place; else null. */
function dottedBeside(h) {
  if (!h.k || h.i !== 1 || h.ok?.length !== 1) return null
  const place = DOTTED_PARTS.get(h.ok[0])?.place
  return place && place === TWO_PART.get(h.op) ? { part: h.ok[0], place } : null
}
/** Lift an upper-right enclosed part (such as 朮/术's 丶 over 朩) clear of the outer bar and stem
 *  inside `region` using native dot clearance, nudging up (and slightly right if near the stem)
 *  before shrinking proportionally around its top edge (`_clear_upward`). */
export function clearUpward(outer, inner, region, stem, size = 96) {
  if (!outer.length || !inner.length) return 1
  const rw = Math.max(region[2] - region[0], 1)
  const rh = Math.max(region[3] - region[1], 1)
  const reachX = Math.max(stem * 0.55, 34) * Math.min(1, rw / 800)
  const reachY = Math.max(stem * 0.16, 10)
  const a = fill(groupRings(outer), size, region)
  const across = Math.max(1, Math.ceil(reachX * size / rw))
  const down = Math.max(1, Math.ceil(reachY * size / rh))
  let blocked = new Uint8Array(a)
  for (let s = 0; s < down; s++) {
    const g = new Uint8Array(blocked)
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (blocked[r * size + c]) {
          if (r > 0) g[(r - 1) * size + c] = 1
          if (r + 1 < size) g[(r + 1) * size + c] = 1
        }
      }
    }
    blocked = g
  }
  for (let s = 0; s < across; s++) {
    const g = new Uint8Array(blocked)
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (blocked[r * size + c]) {
          if (c > 0) g[r * size + c - 1] = 1
          if (c + 1 < size) g[r * size + c + 1] = 1
        }
      }
    }
    blocked = g
  }
  const overlap = () => {
    const b = fill(groupRings(inner), size, region)
    let n = 0
    for (let i = 0; i < b.length; i++) if (b[i] && blocked[i]) n++
    return n
  }
  let bestOv = overlap()
  if (bestOv === 0) return 1
  const orig = inner.map(p => p.target.slice())
  const x0 = Math.min(...orig.map(t => t[0]))
  const x1 = Math.max(...orig.map(t => t[2]))
  const y1 = Math.max(...orig.map(t => t[3]))
  let bestTargets = orig, bestScale = 1
  const stepY = Math.max(rh * 0.012, 5)
  const stepX = Math.max(rw * 0.015, 6)
  for (let dxIdx = 0; dxIdx <= 10; dxIdx++) {
    const dx = dxIdx * stepX
    if (x1 + dx > region[2] + 2) break
    for (let dy = 0; y1 + dy <= region[3] + 2; dy += stepY) {
      if (dx === 0 && dy === 0) continue
      inner.forEach((p, idx) => { const t = orig[idx]; p.target = [t[0] + dx, t[1] + dy, t[2] + dx, t[3] + dy] })
      const ov = overlap()
      if (ov === 0) return 1
      if (ov < bestOv) { bestOv = ov; bestTargets = inner.map(p => p.target.slice()); bestScale = 1 }
    }
  }
  const cx = (x0 + x1) / 2
  for (let k = 1; k < 7; k++) {
    const s = 1 - 0.04 * k
    inner.forEach((p, idx) => {
      const t = orig[idx]
      p.target = [cx + (t[0] - cx) * s, region[3] - (y1 - t[1]) * s, cx + (t[2] - cx) * s, region[3] - (y1 - t[3]) * s]
    })
    const ov = overlap()
    if (ov === 0) return s
    if (ov < bestOv) { bestOv = ov; bestTargets = inner.map(p => p.target.slice()); bestScale = s }
  }
  inner.forEach((p, idx) => { p.target = bestTargets[idx] })
  return bestScale
}

/** The box of `base` narrowed along `across` about its centre, a `narrow` share at a time, until
 *  `form` drawn in it crosses the ink of `others` no more than `base` does: 朩's bar, which spans
 *  its box, stays between 其's legs as 木's shorter bar does in 棊 (`_no_more_crossing`). Never past
 *  `stretch`; the least crossing found where no width crosses as little. With `clear` it stands
 *  that many cells clear of `others` instead, and there is no box where no width does. `source` is the
 *  box of `form` carried into the one found. */
export function noMoreCrossing(form, base, others, across, narrow, size, stretch, clear = 0, source = form.box) {
  const ink = clear ? grown(raster(others, size), size, clear) : raster(others, size)
  const crossing = mask => { let n = 0; for (let i = 0; i < mask.length; i++) if (mask[i] && ink[i]) n++; return n }
  const allowed = clear ? 0 : crossing(raster([base], size))
  const box = base.target, middle = (box[across] + box[across + 2]) / 2, half = (box[across + 2] - box[across]) / 2
  let best = box.slice(), least = null
  for (let step = 0; step < Math.round(1 / narrow); step++) {
    const share = 1 - step * narrow, target = box.slice()
    target[across] = middle - half * share
    target[across + 2] = middle + half * share
    if (stretchOf(source, target) > stretch) {
      // Too wide yet for the form's proportions, or already too narrow for them.
      const along = 1 - across, ratio = b => (b[across + 2] - b[across]) / Math.max(b[along + 2] - b[along], 1)
      if (clear && ratio(target) > ratio(source)) continue
      break
    }
    const crossed = crossing(raster([placed(form, source, target, 0, '')], size))
    if (crossed <= allowed) return target
    if (least === null || crossed < least) { best = target; least = crossed }
  }
  return clear ? null : best
}

/** The place of the first part under each operator of two parts set apart. */
const TWO_PART = new Map([['⿱', 'T'], ['⿰', 'L']])

/** A number for each object asked about, the same for as long as it lives. */
const TAGS = new WeakMap()
let tags = 0
const tagOf = (object) => {
  let tag = TAGS.get(object)
  if (tag === undefined) TAGS.set(object, (tag = ++tags))
  return tag
}

/** The room between a lying bent stroke and the part under it, in stems, how far that part grows, the
 *  share of it the stroke spans, how far its last leg reaches into the bar, in stems, and how far ink may
 *  stand over that bar, in the width of a level stroke. */
const WAVE_GAP = 0.8, WAVE_GROWTH = 1.7, WAVE_WIDTH = 0.88, WAVE_REACH = 0.08, WAVE_LEVEL = 0.4

/** The first bar of `group` from the top that runs across most of it: its ends, its top edge, and
 *  the top of the ink at its right end, for a bar may slant. Null where that is no stroke of its own:
 *  the heads of two parts side by side (福), or the lid of a box (是). Last, how far ink stands over
 *  the bar (the dot of 康). @returns {number[] | null} */
function topBar(group) {
  const size = 256, box = inkBounds(group), mask = fill(groupRings(group), size, box)
  const x = i => box[0] + (box[2] - box[0]) * i / size, y = k => box[3] - (box[3] - box[1]) * k / size
  const deep = Math.round(size * 0.11)
  const across = k => {
    let first = size, last = -1, count = 0, gap = 0
    for (let i = 0; i < size; i++) {
      let ink = false
      for (let d = 0; d < deep && k + d < size && !ink; d++) ink = Boolean(mask[(k + d) * size + i])
      if (ink) { if (count) gap = Math.max(gap, i - last - 1); count++; first = Math.min(first, i); last = i }
    }
    return count >= size * 0.45 && count >= (last - first) * 0.9 ? { k, first, last, gap } : null
  }
  for (let k = 0; k < size; k++) {
    if (!across(k)) continue
    let bar = across(k)
    for (let d = 1; d <= size * 0.12 && k + d < size; d++) {
      const next = across(k + d)
      if (next && next.last - next.first > bar.last - bar.first) bar = next
    }
    const edge = Math.max(bar.first, Math.round(bar.last - size * 0.03))
    let right = k
    while (right < size && !mask[right * size + edge]) right++
    const top = (/** @type {number} */ i) => { let r = 0; while (r < size && !mask[r * size + i]) r++; return r }
    // The side of a box, at either end, can stand a little in from the corner of its lid.
    let longest = 0
    for (let i = bar.first; i <= edge; i++) {
      if (i > bar.first + size * 0.1 && i < Math.round(bar.last - size * 0.1)) continue
      const from = i === edge ? right : top(i)
      let foot = from
      while (foot < size && mask[foot * size + i]) foot++
      longest = Math.max(longest, foot - from)
    }
    if (bar.gap > size * 0.02 || longest > size * 0.2) return null
    // The top edge along the bar against the line between its ends, which passes over a slant and over
    // the triangle at its right end: what rises above it stands on the bar.
    const at = (/** @type {number} */ t) => Math.floor(bar.first + (bar.last - bar.first) * t)
    const level = (/** @type {number} */ from, /** @type {number} */ to) => {
      const tops = []
      for (let i = at(from); i <= at(to); i++) tops.push(top(i))
      return tops.sort((a, b) => a - b)[tops.length >> 1]
    }
    const start = at(0.05), end = at(0.84), left = level(0.05, 0.18), last = level(0.74, 0.84)
    let rise = 0
    for (let i = start; i <= bar.last; i++) {
      const first = top(i), over = left + (last - left) * (i - start) / Math.max(1, end - start) - first
      // Over the right end only what stands free of the bar counts: the triangle there is the bar's own.
      if (i > end) {
        let foot = first
        while (foot < size && mask[foot * size + i]) foot++
        if (foot - first >= over) continue
      }
      rise = Math.max(rise, over)
    }
    return [x(bar.first), y(bar.k + deep), x(bar.last + 1), y(bar.k), y(right), (box[3] - box[1]) * rise / size]
  }
  return null
}

export class Composer {
  /**
   * `data`: `{ manifest, layout, rec(key), hosts(key, place), places(key), identity?(key), kin?(), siblings?() }`; `exclude`: characters nothing is taken from (a
   * character redrawn to test, with its twins); `face`: the box a whole character fills, when those
   * characters change it (the manifest's is the median of `FULL` with none excluded); `separate`:
   * draw operands as individual pieces where possible, including cuts from a matching whole glyph,
   * so a view that changes one part can address its leaf; `plain`: draw every part at its own
   * weight, with no correction of its stroke.
   */
  constructor(data, { exclude = [], face = null, separate = false, fontStyle = 'sans', keepBars = false, carSlots = [], disableRules = null, traceRules = false, plain = false, fillLetters = false } = {}) {
    /** Whether stacked Bopomofo letters share their cell as other parts do, not as a block of their own size. */
    this.fillLetters = fillLetters
    this.data = data
    const m = data.manifest, c = m.constants
    this.C = c
    this.exclude = new Set(exclude)
    this.disabledRules = disableRules?.length ? new Set(disableRules) : null
    this.ruleTrace = traceRules ? new Set() : null
    this.footlessCuts = new Map()
    this.footlessPieces = new WeakMap()
    this.tianCuts = new WeakMap()
    this.doorCuts = new Map()
    this.ownTian = new Map()
    this._forced = new Map()
    /** @type {boolean | undefined} Whether this face's own 艹 splits its head (`splitGrass`). */
    this._splitGrass = undefined
    /** @type {WeakMap<object, Map<string, boolean>>} Whether a host's cut has the grass heads a node names (`hostGrassAgrees`). */
    this._hostGrass = new WeakMap()
    /** @type {WeakMap<object, Map<string, boolean>>} Whether a host's cut gives its topmost 儿 a foot (`hostErAgrees`). */
    this._hostEr = new WeakMap()
    /** @type {WeakMap<object, Map<string, boolean>>} Whether a host's cut matches 小 (hooked) vs 𡭔 (hookless) (`hostXiaoAgrees`). */
    this._hostXiao = new WeakMap()
    /** @type {WeakMap<object, boolean>} Whether a host's cut for 円 is one (`hostYenAgrees`). */
    this._hostYen = new WeakMap()
    /** @type {any} 円 opened out from this face's 靑 (`yenGlyph`). */
    this._yen = undefined
    /** @type {{ mid: number, margin: number } | null | undefined} The lean between 兹's head and 茲's in this face (`headScale`). */
    this._headScale = undefined
    /** @type {{ mid: number } | null | undefined} The foot width between 儿 and 八 in this face (`erScale`). */
    this._erScale = undefined
    /** @type {{ mid: number } | null | undefined} The hook threshold between 小 and 𡭔 in this face (`xiaoScale`). */
    this._xiaoScale = undefined
    /** @type {Map<string, string | null>} The head each character drawn as a leaf names (`headOf`). */
    this._heads = new Map()
    this.spelled = new Set(m.spelled)
    // Operator TAB enclosing part → the room its own characters give what they enclose (`rooms`).
    this.rooms = m.rooms ?? {}
    this.AXIS = c.AXIS
    this.ENCLOSE = { ...c.ENCLOSE, ...EXTRA_ENCLOSE }
    this.INSIDE = { ...c.INSIDE, ...EXTRA_INSIDE }
    this.SLOTS = c.SLOTS
    this.face = face ?? c.face
    this.separate = separate
    this.carSlots = carSlots
    this.fontStyle = fontStyle
    this.keepBars = keepBars
    // `hosted` as han-compose's: with no host list there is nothing to cut, and the learned boxes —
    // where cut parts go — would stretch whole glyphs into component shapes (a squat 木, its bar
    // merged with its neighbour's). The export's own manifest says how many bytes of host lists it
    // carries.
    this.hosted = m.files?.hosts?.bytes !== 0
    // A static face keeps its own stroke weights; a variable export weights its parts. Its export
    // grows a heavy master on every side (`STATIC_GROW`), which can lift a thin part to the weight
    // of the parts drawn at their own size.
    this.plain = plain
    this.measuringBends = false
    this.weighted = !plain && (m.weighted ?? m.heavy !== 400)
    // An export older than the flag that draws at one weight (Pen's, heavy 400) is a static face too.
    this.staticFace = !plain && (m.weighted === false || (m.weighted == null && m.heavy === 400))
    this.stem0 = c.stem
    this.arities = new Map([...c.BINARY.map(op => [op, 2]), ...c.TERNARY.map(op => [op, 3]), ...c.UNARY.map(op => [op, 1])])
    this.crossingCache = new Map()
    this.subtreeFeatures = new Map()
    /** Boxes `predict` read from the cuts of a part rather than from the network. @type {WeakSet<number[]>} */
    this.fromCuts = new WeakSet()
    /** Each cut's verdict from `strokesKept`, by operand, place and the cuts weighed with it. */
    this.strokeVerdicts = new Map()
    this._probingSubtrees = new Set()
    this.expanding = new Set()
    // The pairs written as operands of a row along their own axis, by their node and by their
    // operand list (`narrowRow`).
    this.beside = new WeakSet()
    this.approximate = new Set()
    /** The sequence being drawn, as `keyOf` writes it. */
    this.writtenKey = ''
    /** What each subtraction took out where its record does not name the part once (`tookOut`). @type {Map<string, { sequence: string, how: 'exact' | 'similar' | 'cut' | 'none', took: string }>} */
    this.subtractions = new Map()
    this.coverCache = new Map()
    // Characters whose glyph the export lacks and whose sequence stands in for it.
    this.missingGlyphs = new Set()
    this.pyramids = new WeakMap()
    this.bases = new WeakMap()
    this.nativeEnclosures = new Set()
    this.normalizer = createRenderNormalizer({ record: key => this.identity(key), parse: text => this.parse(text), keyOf, excluded: key => this.excluded(key) })
    this.resolutions = new Map()
    // Each stroke chain's drawing.
    this.chains = new Map()
    // Stacked operand pairs, settled against their ink once the drawing is weighted.
    this.columns = []
    this.spaced = []
    this.interlocked = []
    this.joints = []
    /** The stacks headed by ㇒ that `node` is already drawing. @type {WeakSet<object>} */
    this.fallen = new WeakSet()
    // Swept glyphs with the part each holds over its foot, refitted once the drawing is weighted.
    this.sweeps = []
    /** How much smaller than it was laid out the character is drawn, beside marks that take a margin. */
    this.carried = 1
  }

  /** Whether a registered special-case rule is enabled; records it when tracing is active. */
  ruleOn(...ids) {
    if (isRuleDisabled(this.disabledRules, ...ids)) return false
    recordRuleFired(this.ruleTrace, ...ids)
    return true
  }

  arity = ch => this.arities.get(ch) ?? 0
  // Each reviewed spelling owns one glyph, even when its portable IDS has several operands.
  reviewedLeaves(node) {
    if (!Array.isArray(node)) return node
    const text = keyOf(node)
    if (this.reviewedMetric(text)) return text
    return mapOperands(node, child => this.reviewedLeaves(child))
  }
  standaloneYao(text) {
    const form = resolveYaoForm(text)
    if (!form || this.excluded(text) || this.excluded('幺')) return null
    return text === '幺󠄀' && this.data.rec(text)?.G ? null : form
  }
  standaloneSilkBottom(text) {
    const form = resolveSilkBottomForm(text)
    if (!form || this.excluded(text)) return null
    return form
  }
  standaloneShiTop(text) {
    const form = resolveShiTopForm(text)
    if (!form || this.excluded(text)) return null
    return form
  }
  surgicalYao(text) {
    if ((!containsYaoVariant(text) && !containsSilkBottomVariant(text)) || this.yaoChoice(text) || rateRenderChoice(text)) return null
    const collapsed = collapseYaoHost(text, k => this.bySequence(k))
    if (!collapsed || collapsed.host === '幺' || this.excluded(collapsed.host)) return null
    const glyph = splitYaoHostContours(this.drawnGlyph(collapsed.host), collapsed.host, this.fontStyle)
    const isPrimary = this.glyphRecord(collapsed.host)?.v === 1
    if (!glyph || !alignedYaoGroups(glyph, collapsed.host, collapsed.paths.length, this.fontStyle, isPrimary, this.drawnGlyph('幺'))) return null
    return { ...collapsed, glyph }
  }
  reviewedMetric(text) {
    const form = this.standaloneYao(text)
    if (form) return this.drawnGlyph('幺') ?? yaoPart('folded')
    const silkBot = this.standaloneSilkBottom(text)
    if (silkBot) return silkBottomPart(silkBot.id, this.fontStyle)
    const shiTop = this.standaloneShiTop(text)
    if (shiTop) return shiTopPart(shiTop.id, this.fontStyle, shiTop.radical)
    const pair = this.yaoChoice(text)
    if (pair) return u26201Part({})
    const choice = rateRenderChoice(text)
    if (choice && !this.excluded(choice.host)) return ratePart(rateFormsFor(choice.host)[0].text, this.fontStyle)
    const surgical = this.surgicalYao(text)
    return surgical ? surgical.glyph : null
  }
  // An export may supply a native 𦈁 in its own face. An explicit component choice
  // draws the selected design even when that export also has the base character.
  yaoChoice(text) {
    const pair = u26201Choice(text)
    if (!pair || this.excluded('𦈁') || this.excluded(text)) return null
    return text === '𦈁' && this.data.rec(text)?.G ? null : pair
  }
  hasYaoChoice(node) {
    return this.yaoChoice(keyOf(node)) || (Array.isArray(node) && node.slice(1).some(child => this.hasYaoChoice(child)))
  }
  reviewedParts(text, region, atRoot) {
    const pair = this.yaoChoice(text)
    const form = this.standaloneYao(text)
    if (pair || form) {
      const nativeFormByFace = { woodblock: 'folded', regular: 'folded', fangsong: 'folded', 'pen-writing': 'detached' }
      const useNativeYao = form && atRoot && nativeFormByFace[/** @type {keyof typeof nativeFormByFace} */ (this.fontStyle)] === form.id ? this.drawnGlyph('幺') : null
      let part = useNativeYao ?? (form ? yaoPart(form.id, this.fontStyle) : u26201Part(pair))
      if (form && !atRoot) {
        const nativeYao = this.drawnGlyph('幺')
        if (nativeYao) part = matchedYaoForTarget(form.id, nativeYao, region, this.fontStyle)
      }
      const target = atRoot ? mapped(part.box, componentConstants.face, region) : region
      const faceNames = { 'pen-writing': 'Kureedo', sans: 'Noto Sans CJK', fangsong: '朱雀仿宋', regular: 'TW-Kai', woodblock: 'Nôm Na Tống' }
      const faceCustom = form && (
        useNativeYao
        || (this.fontStyle === 'sans' && (form.id === 'folded' || form.id === 'detached'))
        || ((form.id === 'returning' || form.id === 'folded-returning') && this.fontStyle in faceNames)
      )
      const origin = form
        ? (faceCustom && this.fontStyle in faceNames ? `${faceNames[/** @type {keyof typeof faceNames} */ (this.fontStyle)]} · 幺${useNativeYao ? '' : '（重繪）'}` : 'Noto Serif CJK · 幺（重繪）')
        : '文津宋體 · 𦈁'
      return [{ ...placed(part, part.box, target, partInk(part), origin), fixed: true }]
    }
    const silkBot = this.standaloneSilkBottom(text)
    if (silkBot) {
      const part = silkBottomPart(silkBot.id, this.fontStyle)
      const frame = silkBot.id === 'dots' ? [120, 180, 880, 620] : [140, 20, 860, 820]
      const target = atRoot ? fitted(part.box, mapped(frame, componentConstants.face, region), 0.2) : region
      return [{ ...placed(part, part.box, target, partInk(part), `${this.fontStyle} · 糹（${silkBot.component}）`), fixed: true }]
    }
    const shiTop = this.standaloneShiTop(text)
    if (shiTop) {
      const part = shiTopPart(shiTop.id, this.fontStyle, shiTop.radical)
      const target = atRoot ? fitted(part.box, region, 1.0) : region
      return [{ ...placed(part, part.box, target, partInk(part), `${this.fontStyle} · ${shiTop.radical}（${shiTop.id}）`), fixed: true }]
    }
    const rate = rateRenderChoice(text)
    if (rate && !this.excluded(rate.host)) return rateParts(text, this.fontStyle, region, atRoot)
    const surgical = this.surgicalYao(text)
    if (surgical) {
      const glyph = atRoot ? surgical.glyph : splitYaoHostContours(this.drawnGlyph(surgical.host, true) ?? surgical.glyph, surgical.host, this.fontStyle)
      const isPrimary = this.glyphRecord(surgical.host)?.v === 1
      return replaceYaoInPart(glyph, surgical.host, surgical.paths, surgical.edits, region, atRoot, {
        fontStyle: this.fontStyle,
        isPrimary,
        nativeInk: this.ink(surgical.host),
        nativeYao: this.drawnGlyph('幺'),
        bottomEdits: surgical.bottomEdits,
      })
    }
    return null
  }
  parse = sequence => {
    const tree = parseTree(sequence, this.arity, true)
    return containsRateForm(sequence) || containsU26201(sequence) || containsYaoVariant(sequence) || containsSilkBottomVariant(sequence) ? this.reviewedLeaves(tree) : tree
  }
  yaoHostRecord(key) {
    const host = this.standaloneYao(key) ? '幺' : this.surgicalYao(key)?.host
    if (!host) return null
    const rec = this.data.rec(host, false)
    if (!rec) return null
    const { G: _g, ...meta } = rec
    return meta
  }
  // BabelStone numbered components whose native Unicode counterpart is drawn across faces.
  static NUMBERED_EQUIVALENTS = new Map([
    ['{88}', '亼'], ['&X-00087;', '亼'],
    ['{42}', '彐'], ['&X-00042;', '彐'],
    ['{43}', '⺕'], ['&X-00043;', '⺕'],
    ['{20}', '丸'], ['&X-00020;', '丸'],
  ])
  /** Cut a numbered component directly from a native donor glyph in the active face, keeping both
   *  weight masters and preserving variant stroke shapes that standalone Unicode glyphs alter:
   *  - {88} (&X-00087;): top of 合 (wide 𠆢 + short tucked 一, vs standalone 亼's full-width bar)
   *  - {20} (&X-00020;): right of 執 (hookless downward sweep ⺄, vs standalone 丸's upward hook 乚)
   *  - {43} (&X-00043;): bottom of 雪 when the face lacks U+2E95 ⺕ (Woodblock), keeping middle-bar protrusion. */
  nativeCutRecord(key, donor, metaChar, keepContour, needGlyph = true, reframe = false) {
    const base = this.data.rec(metaChar, false)
    if (!needGlyph || this.excluded(donor)) return null
    const host = this.glyph(donor)
    if (!host?.contours?.length) return null
    const kept = host.contours.filter(c => keepContour(pointsBox(c.light), host.box))
    if (!kept.length || kept.length === host.contours.length) return null
    let part = derived(host, kept)
    if (reframe && base?.G?.b) {
      const [sx0, sy0, sx1, sy1] = part.box, [tx0, ty0, tx1, ty1] = base.G.b
      const sx = (tx1 - tx0) / Math.max(sx1 - sx0, 1), sy = (ty1 - ty0) / Math.max(sy1 - sy0, 1)
      const mapPts = pts => pts.map((v, i) => (i % 2 ? ty0 + (v - sy0) * sy : tx0 + (v - sx0) * sx))
      part = derived(host, kept.map(c => ({ ...c, light: mapPts(c.light), heavy: mapPts(c.heavy) })))
    }
    const G = { b: part.box, p: [], v: this.data.rec(donor, false)?.G?.v ?? 1, _part: part }
    return { ...(base ?? {}), G, ink: partInk(part), o: kept.length }
  }
  nativeNumberedRecord(key, needGlyph = true) {
    if (key === '{88}' || key === '&X-00087;') {
      return this.nativeCutRecord(key, '合', '亼', (b, [, y0, , y1]) => b[3] > y0 + 0.48 * (y1 - y0), needGlyph)
    }
    if (key === '{20}' || key === '&X-00020;') {
      return this.nativeCutRecord(key, '執', '丸', (b, [x0, , x1]) => (b[0] + b[2]) / 2 > x0 + 0.50 * (x1 - x0), needGlyph)
    }
    return null
  }
  // A key holding an empty slot has no record and no hosts: nothing is asked for it.
  // Metadata-only lookups and excluded characters never request fallback glyph outlines.
  rec = (key, needGlyph = true) => {
    if (key.includes(EMPTY)) return null
    const nativeCut = this.nativeNumberedRecord(key, needGlyph && !this.excluded(key))
    if (nativeCut) return nativeCut
    const mapped = Composer.NUMBERED_EQUIVALENTS.get(key) ?? key
    const glyph = needGlyph && !this.excluded(key) && !this.excluded(mapped)
    const found = this.ucvRecord(mapped, glyph) ?? this.formRecord(mapped) ?? this.yuFormRecord(mapped, glyph) ?? this.gaoFormRecord(mapped, glyph) ?? this.variantRecord(mapped, glyph) ?? this.fullRecord(mapped, glyph) ?? this.yaoHostRecord(mapped, glyph) ?? this.data.rec(mapped, glyph) ?? componentRecord(mapped, this.fontStyle)
    if (found) return found
    // Faces without U+2E95 ⺕ (Woodblock) cut {43}'s middle-protruding ⺕ from native 雪's bottom,
    // reframed into 彐's em-box so overlay (⿻{43}亅) and stack placement match standalone ⺕.
    if (mapped === '⺕' && key !== '⺕') {
      return this.nativeCutRecord(key, '雪', '彐', (b, [, y0, , y1]) => b[3] < y0 + 0.48 * (y1 - y0), needGlyph && !this.excluded(key), true)
    }
    return null
  }
  /** The record of a component written in full (`&HC-u91d1-full;`): its character's outline and
   *  layout, without the sequence, the forms and the places that would draw it as a positional form. */
  fullRecord(key, needGlyph = true) {
    const base = fullFormOf(key)
    if (!base || !needGlyph) return null
    const { s: _sequence, e: _described, a: _forms, P: _places, ...record } = this.rec(base, needGlyph) ?? {}
    return record.G ? record : null
  }
  /** Native record differentiating plain 羽 (冫 ticks) and Kangxi 羽 (羽󠄀/羽︀/羽, ノノ slants)
   *  on brush faces that only carry one of the two standalone glyphs. */
  yuFormRecord(key, needGlyph = true) {
    if (!isPlainYu(key) && !isKangxiYu(key)) return null
    const faceStyle = this.data.manifest?.style ?? this.fontStyle
    if (faceStyle === 'sans' || faceStyle === 'serif') return null
    if (this.excluded('羽')) return null
    const baseMeta = this.data.rec('羽', false)
    if (!baseMeta) return null
    const stripGlyph = ({ G: _glyph, s: _sequence, e: _described, a: _forms, ...meta }) => meta
    const wrap = part => {
      if (!part) return null
      return { ...stripGlyph(baseMeta), G: { b: part.box, p: [], v: 1, _part: part }, ink: partInk(part), o: part.contours.length }
    }
    const rawGlyph = ch => {
      if (this.excluded(ch)) return null
      const rec = this.data.rec(ch, true)
      return rec?.G?.v === 1 ? partOf(rec.G) : null
    }
    if (isPlainYu(key)) {
      if (faceStyle !== 'woodblock') return null
      if (!needGlyph) {
        const meta = stripGlyph(baseMeta)
        return Object.keys(meta).length ? meta : null
      }
      return wrap(twinXiWings(rawGlyph('习'), false))
    }
    // Kangxi 羽 (羽󠄀, 羽︀, 羽) on brush faces: woodblock's own 羽 already draws ノノ;
    // fangsong/regular/pen-writing synthesize native ノノ rather than falling back to foreign Jigmo.
    if (!needGlyph) {
      const meta = stripGlyph(baseMeta)
      return Object.keys(meta).length ? meta : null
    }
    if (faceStyle === 'woodblock') {
      const own = this.data.rec('羽', true)
      if (!own?.G) return null
      const { s: _sequence, e: _described, a: _forms, ...meta } = baseMeta
      return { ...meta, o: own.G.p.length, G: own.G }
    }
    if (faceStyle === 'fangsong') return wrap(twinXiSlants(rawGlyph('习'), rawGlyph('彡')))
    if (faceStyle === 'regular') return wrap(swapYuInners(rawGlyph('羽'), rawGlyph('彡'), 'slants'))
    if (faceStyle === 'pen-writing') return wrap(yuSlantsFromTick(rawGlyph('羽')))
    return null
  }

  /** The record of a 告 whose stem a form names (`gao-forms.js`): 告's own outline with that stem,
   *  laid out as 告 is. */
  gaoFormRecord(key, needGlyph = true) {
    const form = resolveGaoForm(key)
    if (!form || this.excluded('告')) return null
    const { s: _sequence, e: _described, a: _forms, G: glyph, ...record } = this.data.rec('告', needGlyph) ?? {}
    if (!needGlyph) return Object.keys(record).length ? record : null
    if (!glyph) return null
    const part = gaoStem(partOf(glyph), form.id, this.fontStyle)
    return part ? { ...record, G: { b: part.box, p: [], v: glyph.v, _part: part } } : null
  }

  /**
   * The record of a character under a variation selector: its own outline, laid out as its base is.
   * The export records a variation sequence's outline alone, so what the layout reads of it (its
   * features, its usual boxes, its places) is the base's. An absent 負󠄁 or 負󠄂 takes a single outline
   * cut from this face before the layout sees it.
   */
  variantRecord(key, needGlyph = true) {
    const base = variantBase(key)
    if (!base) return null
    if (!needGlyph) {
      if (key === '羽\u{E0100}' && !this.excluded(base) && !this.data.rec(key, false)) {
        const { s: _sequence, e: _described, a: _forms, ...record } = this.data.rec(base, false) ?? {}
        return Object.keys(record).length ? record : null
      }
      return null
    }
    let own = this.data.rec(key, true)
    const hooked = key === '負\u{E0102}'
    if (!own?.G && (hooked || key === '負\u{E0101}')) {
      this.fuGlyphs ??= {}
      const G = this.fuGlyphs[key] ??= fuVariant(this, hooked)
      if (G) own = { G }
    }
    if (!own?.G && key === '羽\u{E0100}' && !this.excluded(base)) {
      const G = this.data.rec(base, true)?.G
      if (G) own = { G }
    }
    if (!own?.G || own.f) return null
    const { s: _sequence, e: _described, a: _forms, ...record } = this.data.rec(base, false) ?? {}
    return { ...record, o: own.G.p.length, ...own }
  }
  /**
   * A description naming one UCV form (`ucv-glyph-forms.js`) whose character's glyph draws the other:
   * the character it names stands for that glyph with its box's inside redrawn. ⿰口⿱黒土 is 嚜,
   * whose Japanese glyph holds 黑; ⿱⿰&X-00067;犬灬, which names no character, is 黙 ⿱⿰里犬灬
   * with 黑's dots in its 里. The redrawn glyph is keyed by a noncharacter of this drawing's own, its
   * identity naming nothing further, so the description never folds on to the glyph it replaces.
   */
  ucvSwap(key) {
    const made = this.ucvMade?.get(key)
    if (made) return {}
    if (!hasUcvForms(this.fontStyle) || [...key].length < 2) return null
    const spelled = spelledCharacter(key)
    const named = namedForms(key)
    // A spelling the identity table never holds (UCV 188's ⿳亼田日) names its character.
    if (!named.size) return spelled ? { e: spelled } : null
    const partner = partnerKey(key)
    const host = spelled ?? [key, ...(partner === key ? [] : [partner])].map(k => this.ucvFolded(k)).find(Boolean)
    if (!host || this.excluded(host)) return null
    const swap = formToSwap(this.fontStyle, host, named)
    // A {68} spelling the identity table never holds names its character as it is when that
    // character's glyph already draws the form.
    if (!swap) return spelled && glyphForm(this.fontStyle, spelled, '184') ? { e: spelled } : null
    const donors = insideDonors(this.fontStyle, swap.entry, swap.side, host).filter(d => !this.excluded(d))
    if (!donors.length) return null
    this.ucvMade ??= new Map()
    this.ucvKeys ??= new Map()
    const id = `${host}\t${swap.entry}\t${swap.side}`
    let madeKey = this.ucvKeys.get(id)
    if (!madeKey) {
      if (this.ucvKeys.size >= 32) return null
      madeKey = String.fromCodePoint(0xFDD0 + this.ucvKeys.size)
      this.ucvKeys.set(id, madeKey)
      this.ucvMade.set(madeKey, { host, donors, ...swap })
    }
    return { e: madeKey }
  }
  /** The character a description names once each part that names one is read as it: ⿰口⿱黒土 is
   *  ⿰口墨, which is 嚜. Each part is looked up as written before as read, as the identity table may
   *  hold either. Null where the whole names none. */
  ucvFolded(key) {
    const named = text => {
      const e = this.lookupIdentity(text)?.e
      return typeof e === 'string' && [...e].length === 1 ? e : null
    }
    const fold = node => {
      if (typeof node === 'string') return node
      // An operator's index ([1]) stays, or ⿵[1]門黒 would fold as ⿵門黒 and swap a glyph it does not name.
      const folded = keyOf(mapOperands(node, fold))
      return named(keyOf(node)) ?? named(folded) ?? folded
    }
    let tree
    try { tree = this.parse(key) } catch { return null }
    const found = fold(tree)
    return typeof found === 'string' && [...found].length === 1 ? found : null
  }
  /** A part drawn from a glyph `ucvSwap` redraws names its character and the form drawn into it:
   *  `glyph 嚜 黒`. */
  nameUcvOrigins(parts) {
    if (!this.ucvMade?.size) return
    for (const part of parts) {
      if (typeof part.origin !== 'string') continue
      part.origin = part.origin.replace(/[\uFDD0-\uFDEF]/gu, key => {
        const made = this.ucvMade.get(key)
        if (!made) return key
        // The donor is named only where its inside was drawn; an unswapped fallback is the host alone.
        return made.G ? `${made.host} ${made.donor}` : made.host
      })
    }
  }
  /** The record of a glyph `ucvSwap` redraws: its character's, with the outline redrawn once both
   *  glyphs are loaded, and the character's own outline where either cannot be swapped. */
  ucvRecord(key, needGlyph = true) {
    const made = this.ucvMade?.get(key)
    if (!made) return null
    const base = this.data.rec(made.host, needGlyph)
    if (!base) return null
    const { s: _sequence, e: _described, a: _forms, P: _places, G: _glyph, sg: _groups, ...record } = base
    if (!needGlyph) return record
    const hostForm = glyphForm(this.fontStyle, made.host, made.entry)
    if (made.G === undefined && base.G && (!base.G.p || !hostForm)) made.G = null
    if (made.G === undefined && base.G) {
      // Every donor is asked for at once, so one loader pass fetches them all; the best-fitting
      // one that swaps is taken, waiting on any better one still loading.
      const glyphs = made.donors.map(donor => this.data.rec(donor, true)?.G)
      for (const [i, donor] of made.donors.entries()) {
        const donorG = glyphs[i], donorForm = glyphForm(this.fontStyle, donor, made.entry)
        if (donorG === undefined && this.data.pending?.(donor)) break
        if (!donorG?.p || !donorForm) continue
        const part = swappedInside(partOf(base.G), hostForm.inside, partOf(donorG), donorForm.inside)
        if (!part) continue
        // ls, lo and sg index the host's own contours, which the swap renumbers.
        const { ls: _taken, lo: _overlaps, sg: _strokes, ...glyph } = base.G
        made.G = { ...glyph, b: part.box, p: part.contours, _part: part }
        made.donor = donor
        break
      }
      if (made.G === undefined && !made.donors.some(donor => this.data.pending?.(donor))) made.G = null
    }
    return { ...record, G: made.G ?? base.G }
  }
  /** A component form's record, which stands in for the export's; a native form's does only where
   *  the export records nothing. */
  formRecord = key => {
    if (key === SI_CHAIN) {
      this.siForm ??= siChainForm(this) ?? false
      if (this.siForm) return this.siForm
    }
    if (isNativeForm(key, this.fontStyle)) return null
    const form = componentRecord(key, this.fontStyle)
    if (!form || !tianLength(key)) return form
    // Either 天 is laid out as the face lays out its own; the outline and the description stay the form's.
    const { G: _glyph, P: _places, s: _sequence, e: _described, ...layout } = this.data.rec('天', false) ?? {}
    return { ...form, ...layout }
  }
  /** What a description's identity is found by: a key's sequence (`s`) and the character it
   *  describes (`e`). A store with an identity table answers from it; without one, and for a
   *  component form, the key's record does. */
  identity = key => {
    if (key.includes(EMPTY)) return null
    const swapped = this.ucvSwap(key)
    if (swapped) return swapped
    if (key === BOAT_VERTICAL_KEY && needsBoatVertical(this, key)) return null
    if (!this.excluded('徽') && huiNativeKey(key) && this.lookupIdentity('徽')) return { e: '徽' }
    const form = this.formRecord(key)
    if (form) return form
    const found = this.lookupIdentity(key)
    if (found?.e !== undefined) {
      if (isStackedDeerSpelling(key, found.e)) {
        const { e: _dropped, ...rest } = found
        return Object.keys(rest).length ? rest : null
      }
      return found
    }
    // An export keeps one sequence per character; where J/K spells an enclosing ⿸鹿 character as
    // stacked ⿱鹿 (麋 as ⿱鹿米, 臕 as ⿰月⿱鹿灬), re-key it to its enclosing ⿸鹿 spelling.
    for (const twin of spellingTwins(key)) {
      const described = this.lookupIdentity(twin)?.e
      if (typeof described === 'string' && ENCLOSED_DEER.has(described)) return { ...found, e: described }
    }
    return found
  }
  /** @param {string} key */
  lookupIdentity(key) {
    const known = this.data.identity?.(key)
    return known === undefined ? this.data.rec(key, false) : known
  }
  /** The learned layout. A store reads it when a node first asks, so a lone character is drawn without it. */
  get layout() { return this.data.layout }
  excluded = ch => this.exclude.has(ch)
  /** Whether a node holds a component whose form must replace its encoded outline, at any depth. */
  forced = (node, seen = new Set()) => {
    if (!hasForcedForms(this.fontStyle)) return false
    if (typeof node === 'string' && isForcedCharacter(node, this.fontStyle)) return true
    const cacheable = seen.size === 0, key = keyOf(node)
    if (cacheable && this._forced.has(key)) return this._forced.get(key)
    let result = containsForcedForm(key, this.fontStyle)
    if (!result) {
      if (typeof node === 'string') {
        if (!seen.has(node)) {
          const sequence = this.identity(node)?.s
          if (sequence) {
            try { result = this.forced(this.parse(sequence), new Set([...seen, node])) } catch { result = false }
          }
        }
      } else result = node.slice(1).some(child => this.forced(child, seen))
    }
    if (cacheable) this._forced.set(key, result)
    return result
  }
  slot = (op, i) => this.SLOTS[op] ? this.SLOTS[op][i] : `${op}${i}`
  /**
   * The pyramid a node draws as, remembered for this drawing. A two-layer pyramid of one part keeps
   * the composer's designed forms for it (品, 森); a description or a slot has no designed form, so
   * its equal cells are the drawing, and every deeper pyramid draws in its cells.
   */
  pyramid(node) {
    if (typeof node === 'string' || !node || typeof node !== 'object') return pyramidRows(node)
    if (this.pyramids.has(node)) return this.pyramids.get(node)
    const found = pyramidRows(node, { minLayers: 2 })
    const designed = found && found.layers === 2 && typeof found.cell === 'string' && !isEmpty(found.cell)
    const answer = found && !designed ? found : null
    this.pyramids.set(node, answer)
    return answer
  }

  /**
   * The pyramid standing on a base that a node draws as, remembered for this drawing: rows of 1, 2,
   * … cells with one part under them, however the stack groups the rows. The rows are the drawing,
   * so a 品-shaped top spreads over the width in flat cells rather than stacking square ones.
   */
  pyramidWithBase(node) {
    if (typeof node === 'string' || !node || typeof node !== 'object') return pyramidOnBase(node)
    if (this.bases.has(node)) return this.bases.get(node)
    const answer = pyramidOnBase(node)
    this.bases.set(node, answer)
    return answer
  }

  /**
   * The parts of a pyramid standing on a base: its cells in the top `layers` of `layers + 1` rows,
   * the base across the rest. The cells spread over the full width, so each is wider than it is
   * tall; the base is drawn as a cell too, so a 木 under a 品 spans the width instead of standing
   * thin in the middle of it. A pyramid of empty slots numbers its cells in reading order, as one
   * drawn alone does.
   */
  baseParts({ cell, layers, base }, region) {
    const { cells, base: baseBox } = pyramidOnBaseLayout(region, layers)
    const drawn = hasSlot(cell)
      ? cells.flatMap((box, i) => this.node(i ? shiftedSlots(cell, i * slotsIn(cell)) : cell, box))
      : cells.flatMap(box => this.node(cell, box))
    return [...drawn, ...this.basePart(base, baseBox)]
  }

  /**
   * The base of a pyramid, drawn as a cell: a plain component fits its box with the wider stretch
   * a cell allows, so a wide, short base row fills its width. Anything else is drawn as usual.
   * @param {any} base @param {number[]} region */
  basePart(base, region) {
    if (typeof base === 'string' && base && !splitToneMarks(base).tones) {
      const glyph = this.glyph(base)
      if (glyph) {
        const ink = tightBox(glyph)
        return [placed(glyph, ink, fitted(ink, region, Math.max(this.C.STRETCH, CELL_STRETCH)), this.ink(base), `glyph ${base}`)]
      }
    }
    return this.node(base, region)
  }

  /** The character whose glyph draws `ch` in this face. Only the Sans and Serif fonts cover the CJK
   *  Strokes block; the other faces draw a stroke with their own glyph of its unified ideograph
   *  (㇐ with 一), where the bundled outline would be a Sans one. */
  faceStroke(ch) {
    if (this.fontStyle === 'sans' || typeof ch !== 'string' || !Object.hasOwn(STROKE_ALIASES, ch)) return ch
    const own = STROKE_ALIASES[ch]
    return this.rec(ch)?.G?.v !== 1 && !this.excluded(ch) && !this.excluded(own) && this.drawnGlyph(own) ? own : ch
  }

  /** A stroke of the CJK Strokes block that a face without its glyph draws from a character that
   *  holds it (㇉ from 马), or null where the unified ideograph's own outline serves. Strokes joined
   *  end to end stand in only where the face has neither. */
  joinedStroke(ch, record) {
    if (record?.v === 1 || this.fontStyle === 'sans' || typeof ch !== 'string' || !/^[\u31C0-\u31EF]$/.test(ch) || this.excluded(ch)) return null
    const own = STROKE_ALIASES[ch] ?? ch
    if (this.excluded(own)) return null
    return this.cutStroke(own) ?? (this.faceStroke(ch) === ch ? this.chainStroke(own) : null)
  }
  /** A stroke the face's own data or one of its characters supplies whole. */
  cutStroke(ch) {
    const host = strokeDonor(ch, this.fontStyle)
    return !host || !this.excluded(host) ? nativeStroke(ch, this.fontStyle, key => this.glyphRecord(key)) : null
  }

  glyphRecord(ch) {
    ch = this.faceStroke(ch)
    const record = this.rec(ch), glyph = record?.G
    if ((ch === '𦚏' || ch === '𳑳') && glyph?.v !== 1 && !this.excluded(ch)) {
      const cut = this.dragonCuts()?.[ch]
      if (cut) return cut
    }
    // Exports that selected Unicode letters omit U+3007 (Letter Number). Use Zhuque's own 〇
    // when the source has no native record, including sources with a bundled fallback.
    if (ch === '〇' && this.fontStyle === 'fangsong' && !glyph?.v) return fangsongZero
    // 盾 supplies the joined cliff, cross and eye of 貭; 貝 supplies its two feet.
    if (ch === '貭' && this.fontStyle === 'fangsong' && glyph?.v !== 1 &&
        !['貭', '盾', '貝'].some(donor => this.excluded(donor))) return fangsongZhi
    if (ch === '𛂦' && !this.excluded(ch) && glyph?.v !== 1 && Object.hasOwn(haNine, this.fontStyle))
      return haNine[this.fontStyle]
    if (this.fontStyle === 'fangsong' && (!glyph || glyph.v === 0)) {
      const cut = Object.hasOwn(fangsongComponents, ch) && fangsongComponents[ch]
      if (cut && !this.excluded(ch) && !this.excluded(cut.host)) return cut.glyph
    }
    // A Fangsong drawing takes no outline another face drew where its own font can draw the
    // character from a sequence, a host or a designed cut: the record its font lacks (v 0) stays
    // missing rather than standing in as a Mincho. A character nothing else draws keeps it (an
    // Extension J character only Jigmo draws).
    if (glyph && this.fontStyle === 'fangsong' && glyph.v === 0 &&
        (record.s || record.P?.length || Object.hasOwn(DESIGNED_CUTS, ch))) return null
    // Nor does a drawing in the other written styles take the package's bundled outline, a sans, for
    // a character a sequence describes. The style's own fallback fonts keep theirs.
    if (glyph?.bundled && record.s && BRUSH_STYLES.has(this.fontStyle)) return null
    // An Extension J ideograph only a fallback font draws (Jigmo's Mincho, in every face) is
    // likewise drawn from its bundled sequence, its parts cut from the face's own characters.
    if (glyph && glyph.v === 0 && !record.s && (Object.hasOwn(EXTENSION_J, ch) || Object.hasOwn(FOOTLESS, ch))) return null
    if (glyph && record.sg && !glyph.sg) glyph.sg = record.sg
    // The offline Unicode shard carries the connected radical at U+2EBE.
    return glyph ?? (ch === '艹' && !this.excluded('⺾') ? this.glyphRecord('⺾') : null)
  }

  /**
   * The character whose glyph draws `node`, given `encoded`, the one its sequence names, where the
   * grass heads agree: each head `node` writes as an operand is drawn the same way in the glyph,
   * split in two (⺿, 艹󠄂) or joined (艹 as this face draws it alone, 艹󠄀). A glyph whose head
   * differs is no drawing of `node`, which is then composed from its parts; a split head that names
   * no character takes the glyph of the sequence written with 艹, where that glyph splits its head.
   * A glyphless character and a description with no grass head keep `encoded`. Only the Sans face
   * reads its heads so: a serif's strokes can pass for two halves where the head is joined. The head
   * over 幺幺 is read the same way in every face that tells its own 兹 from its 茲 (`headIn`): a
   * description writing 兹 takes no glyph drawing 茲 there, and one writing 茲 takes the glyph of
   * the same description written with 兹 where that glyph draws 茲.
   * @param {any[]} node @param {string | null} encoded
   */
  grassGlyph(node, encoded) {
    const grass = this.fontStyle === 'sans' ? grassHeads(node) : []
    const twins = this.twinHeads(node)
    if (!grass.length && !twins.length) return encoded
    if (encoded) return this.excluded(encoded) || !this.glyph(encoded) || this.grassAgrees(encoded, node) ? encoded : null
    const agrees = name => name && !this.excluded(name) && this.glyph(name) && this.grassAgrees(name, node) ? name : null
    if (grass.some(head => grassShape(head) === '⺿')) {
      const plain = agrees(this.bySequence(keyOf(mapLeaves(node, leaf => grassShape(leaf) === '⺿' ? '艹' : leaf))))
      if (plain) return plain
    }
    // ⿰女⿱茲心 names no character, but 嬨, spelled with 兹, draws 茲 in Noto Sans CJK JP.
    if (twins.some(leaf => HEAD_TWINS.has(leaf))) {
      const other = mapLeaves(node, leaf => HEAD_TWINS.get(leaf) ?? leaf)
      return agrees(this.bySequence(keyOf(other))) ?? agrees(this.bySequence(keyOf(this.joined(other))))
    }
    return null
  }
  /** Whether each grass head `node` writes is split or joined in `char`'s glyph as `node` writes it.
   *  A head is split where the glyph's outlines hold two halves of one (`grassPairs`) in the box the
   *  operand takes; an inward head (⻀) agrees with no glyph. @param {string} char @param {any[]} node */
  grassAgrees(char, node) {
    const glyph = this.glyph(char)
    return !glyph || this.grassAgreesIn(glyph, this.glyphRecord(char)?.ls?.['艹'], node)
  }
  /**
   * Whether `glyph`, drawn for `node`, has each grass head of `node` in the shape it names: a head
   * is split where two halves of one are centred in the box its operand takes in the glyph (the
   * boxes `replaceGlyph` reads) and reach its top, where a grass head stands. A pair lower down
   * belongs to another part (strokes of 彗 in 蔧).
   * @param {any} glyph @param {number[] | undefined} owned @param {any} node
   */
  grassAgreesIn(glyph, owned, node) {
    const groups = this.fontStyle === 'sans' ? grassPairs(glyph, owned) : []
    const plainSplit = this.fontStyle === 'sans' && this.splitGrass()
    const whole = tightBox(glyph)
    let agrees = true
    const visit = (part, box) => {
      if (!agrees) return
      if (typeof part === 'string') {
        const shape = grassShape(part)
        if (!shape) {
          const want = this.headOf(part), drawn = want && this.headIn(glyph, box)
          if (drawn && drawn !== want) agrees = false
          return
        }
        if (this.fontStyle !== 'sans') return
        if (shape === '⻀') { agrees = false; return }
        const wanted = shape === '⺿' || part === '艹' && plainSplit
        const split = groups.some(({ box: g }) => {
          const x = (g[0] + g[2]) / 2, y = (g[1] + g[3]) / 2
          return x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3] && g[3] >= box[3] - GRASS_TOP * (box[3] - box[1])
        })
        if (wanted !== split) agrees = false
        return
      }
      if (!Array.isArray(part)) return
      const axis = this.AXIS[part[0]], count = part.length - 1
      for (let i = 0; i < count; i++) {
        const child = box.slice()
        if (axis !== undefined) {
          const span = (box[axis + 2] - box[axis]) / count
          const step = axis === 1 ? count - i - 1 : i
          child[axis] = box[axis] + span * step
          child[axis + 2] = child[axis] + span
        }
        visit(part[i + 1], child)
      }
    }
    visit(node, whole)
    return agrees
  }
  /**
   * Whether a host's cut, drawn for `node`, has the grass heads `node` names (`grassAgreesIn`): a cut
   * of 楧 keeps the split head its glyph draws, which ⿱艹央 does not write. Sans only, as `grassGlyph`.
   * @param {any} h @param {any} node
   */
  hostGrassAgrees(h, node) {
    if (!(this.fontStyle === 'sans' && grassHeads(node).length) && !this.twinHeads(node).length) return true
    let known = this._hostGrass.get(h)
    if (!known) this._hostGrass.set(h, known = new Map())
    const key = keyOf(node)
    if (!known.has(key)) {
      let piece = null
      try { piece = this.pieceOf(h) } catch { piece = null }
      known.set(key, !piece?.contours?.length || this.grassAgreesIn(piece, undefined, node))
    }
    return known.get(key)
  }
  /** The foot width between this face's 儿 and 八, or null where it does not tell them apart. */
  erScale() {
    if (this._erScale !== undefined) return this._erScale
    const er = this.glyph('儿'), ba = this.glyph('八')
    if (!er || !ba) return this._erScale = null
    const erBox = tightBox(er)
    const a = erFoot(er, erBox), b = erFoot(ba, tightBox(ba))
    this._erScale = a !== null && b !== null && a - b >= ER_GAP
      ? { mid: (a + b) / 2, curved: erCurved(er, erBox) === true }
      : null
    return this._erScale
  }
  /** Whether `node` has a 儿 at a reliably split top or left path: its own topmost (leftmost) path,
   *  or the topmost path of a compound operand beside or below it. @param {any} node */
  hasTopEr(node) {
    if (typeof node === 'string') return node === '儿'
    return Array.isArray(node) && this.AXIS[node[0]] !== undefined && node.length > 1
      && (this.hasTopEr(node[1]) || node.slice(2).some(child => Array.isArray(child) && this.hasTopEr(child)))
  }
  /** Whether `encoded`'s glyph draws 朮 (𣎳+丶) rather than 术 (木+丶) when `node` explicitly
   *  writes 朮 on the right of ⿰ (`_shu_agrees`). */
  shuGlyph(node, encoded) {
    if (!encoded || !Array.isArray(node) || node.length !== 3 || node[0] !== '⿰' || this.excluded(encoded)) return encoded
    const rhs = node[2]
    const asksZhu = rhs === '朮' || (Array.isArray(rhs) && rhs[0] === '⿺' && rhs[1] === '𣎳' && rhs[2] === '丶')
    if (!asksZhu) return encoded
    const glyph = this.glyph(encoded), gZhu = this.glyph('朮'), gShu = this.glyph('术')
    if (!glyph || !gZhu || !gShu || gZhu.contours.length <= gShu.contours.length) return encoded
    const [x0, , x1] = glyph.box, cutX = x0 + 0.35 * (x1 - x0)
    let right = 0
    for (const ct of glyph.contours) {
      let a = Infinity, b = -Infinity
      for (let i = 0; i < ct.light.length; i += 2) {
        if (ct.light[i] < a) a = ct.light[i]
        if (ct.light[i] > b) b = ct.light[i]
      }
      if ((a + b) / 2 > cutX) right++
    }
    return right > gShu.contours.length ? encoded : null
  }

  /** Whether `glyph`, drawn for `node`, gives its topmost 儿 the foot this face draws 儿 with: a
   *  谷-top 八 or a 穴-top 八 in some faces has no foot and is no drawing of 儿. @param {any} glyph @param {any} node */
  erAgreesIn(glyph, node) {
    const scale = this.erScale()
    if (!scale || !this.hasTopEr(node)) return true
    const check = (part, box) => {
      if (typeof part === 'string') {
        if (part !== '儿') return true
        const foot = erFoot(glyph, box)
        if (foot === null || foot < scale.mid) return false
        if (scale.curved && erCurved(glyph, box) === false) return false
        return true
      }
      if (!Array.isArray(part)) return true
      const axis = this.AXIS[part[0]], count = part.length - 1
      if (axis === undefined || count < 1) return true
      const span = (box[axis + 2] - box[axis]) / count
      for (let i = 1; i < part.length; i++) {
        const operand = part[i]
        if (i > 1 && !Array.isArray(operand)) continue
        const child = box.slice()
        if (axis === 1) {
          child[axis] = box[axis + 2] - span * i
          child[axis + 2] = box[axis + 2] - span * (i - 1)
        } else {
          child[axis] = box[axis] + span * (i - 1)
          child[axis + 2] = box[axis] + span * i
        }
        if (!check(operand, child)) return false
      }
      return true
    }
    return check(node, tightBox(glyph))
  }
  /** `encoded` when its glyph gives the topmost 儿 `node` names the face's foot, else null.
   *  @param {any} node @param {string | null} encoded */
  erGlyph(node, encoded) {
    if (!encoded || !this.hasTopEr(node) || this.excluded(encoded)) return encoded
    const glyph = this.glyph(encoded)
    return !glyph || this.erAgreesIn(glyph, node) ? encoded : null
  }
  /** Whether a host's cut, drawn for `node`, gives its topmost 儿 the face's foot (`erAgreesIn`).
   *  @param {any} h @param {any} node */
  hostErAgrees(h, node) {
    if (!this.hasTopEr(node)) return true
    let known = this._hostEr.get(h)
    if (!known) this._hostEr.set(h, known = new Map())
    const key = keyOf(node)
    if (!known.has(key)) {
      let piece = null
      try { piece = this.pieceOf(h) } catch { piece = null }
      known.set(key, !piece?.contours?.length || this.erAgreesIn(piece, node))
    }
    return known.get(key)
  }
  /** The hook threshold between this face's 小 (hooked) and 𡭔 (hookless), or null where 小 has no hook. */
  xiaoScale() {
    if (this._xiaoScale !== undefined) return this._xiaoScale
    const xiao = this.glyph('小')
    if (!xiao) return this._xiaoScale = null
    const a = xiaoHook(xiao, tightBox(xiao))
    if (a === null || a < XIAO_GAP) return this._xiaoScale = null
    const straight = this.glyph('𡭔')
    const b = straight ? xiaoHook(straight, tightBox(straight)) : null
    if (b !== null && a - b >= XIAO_GAP) return this._xiaoScale = { mid: (a + b) / 2 }
    if (b === null) return this._xiaoScale = { mid: a / 2 }
    return this._xiaoScale = null
  }
  /** Whether `node` contains a 小 or 𡭔 anywhere in its tree. @param {any} node */
  hasXiao(node) {
    if (typeof node === 'string') return node === '小' || node === '𡭔'
    return Array.isArray(node) && node.length > 1 && node.slice(1).some(child => this.hasXiao(child))
  }
  /** Approximate inner sub-box of an enclosure operator for whole-glyph 小/𡭔 checking.
   *  @param {string} op @param {number[]} box @returns {number[] | null} */
  enclosureInnerBox(op, [x0, y0, x1, y1]) {
    const w = x1 - x0, h = y1 - y0
    switch (op) {
      case '⿴': return [x0 + 0.15 * w, y0 + 0.15 * h, x1 - 0.15 * w, y1 - 0.15 * h]
      case '⿵': return [x0 + 0.15 * w, y0, x1 - 0.15 * w, y1 - 0.15 * h]
      case '⿶': return [x0 + 0.15 * w, y0 + 0.15 * h, x1 - 0.15 * w, y1]
      case '⿷': return [x0 + 0.15 * w, y0 + 0.15 * h, x1, y1 - 0.15 * h]
      case '⿸': return [x0 + 0.18 * w, y0, x1, y1 - 0.18 * h]
      case '⿹': return [x0, y0, x1 - 0.18 * w, y1 - 0.18 * h]
      case '⿺': return [x0 + 0.18 * w, y0 + 0.18 * h, x1, y1]
      case '⿼': return [x0, y0 + 0.15 * h, x1 - 0.15 * w, y1 - 0.15 * h]
      case '⿽': return [x0, y0 + 0.18 * h, x1 - 0.18 * w, y1]
      default: return null
    }
  }
  /** Whether `glyph`, drawn for `node`, gives every 小 a leftward hook and every 𡭔 none.
   *  @param {any} glyph @param {any} node */
  xiaoAgreesIn(glyph, node) {
    const scale = this.xiaoScale()
    if (!scale || !this.hasXiao(node)) return true
    const check = (part, box) => {
      if (typeof part === 'string') {
        if (part !== '小' && part !== '𡭔') return true
        const hook = xiaoHook(glyph, box)
        if (hook === null) return false
        return part === '小' ? hook >= scale.mid : hook < scale.mid
      }
      if (!Array.isArray(part) || part.length < 2) return true
      const op = part[0], axis = this.AXIS[op], count = part.length - 1
      if (axis !== undefined) {
        const span = (box[axis + 2] - box[axis]) / count
        for (let i = 1; i < part.length; i++) {
          const operand = part[i]
          if (!this.hasXiao(operand)) continue
          const child = box.slice()
          if (axis === 1) {
            child[axis] = box[axis + 2] - span * i
            child[axis + 2] = box[axis + 2] - span * (i - 1)
          } else {
            child[axis] = box[axis] + span * (i - 1)
            child[axis + 2] = box[axis] + span * i
          }
          if (!check(operand, child)) return false
        }
        return true
      }
      if (part.length === 3) {
        const inner = this.enclosureInnerBox(op, box)
        if (inner && this.hasXiao(part[2])) return check(part[2], inner)
      }
      if (op === '⿻') {
        return part.slice(1).every(operand => !this.hasXiao(operand) || check(operand, box))
      }
      return true
    }
    return check(node, tightBox(glyph))
  }
  /** `encoded` when its glyph matches every 小 (hooked) / 𡭔 (hookless) that `node` names, else null.
   *  @param {any} node @param {string | null} encoded */
  xiaoGlyph(node, encoded) {
    if (!encoded || !this.hasXiao(node) || this.excluded(encoded)) return encoded
    const glyph = this.glyph(encoded)
    return !glyph || this.xiaoAgreesIn(glyph, node) ? encoded : null
  }
  /** Whether a host's cut, drawn for `node`, matches 小 (hooked) vs 𡭔 (hookless) (`xiaoAgreesIn`).
   *  @param {any} h @param {any} node */
  hostXiaoAgrees(h, node) {
    if (!this.hasXiao(node)) return true
    let known = this._hostXiao.get(h)
    if (!known) this._hostXiao.set(h, known = new Map())
    const key = keyOf(node)
    if (!known.has(key)) {
      let piece = null
      try { piece = this.pieceOf(h) } catch { piece = null }
      known.set(key, !piece?.contours?.length || this.xiaoAgreesIn(piece, node))
    }
    return known.get(key)
  }
  /** Whether a host's cut, drawn for a 円, is one: a face writing 青 with 月 has none to give.
   *  @param {any} h @param {any} node */
  hostYenAgrees(h, node) {
    if (node !== '円') return true
    if (!this._hostYen.has(h)) {
      let piece = null
      try { piece = this.pieceOf(h) } catch { piece = null }
      this._hostYen.set(h, !piece?.contours?.length || drawsYen(piece, tightBox(piece)))
    }
    return this._hostYen.get(h)
  }
  /** Whether a host's cut, drawn for `node`, keeps the flat door the node asks for (`flatDoorAgrees`).
   *  @param {any} h @param {any} node */
  hostDoorAgrees(h, node) { return this.doorAgrees(keyOf(node), h.h) }
  /** `flatDoorAgrees` in the face the records were drawn from, whatever style the caller names.
   *  @param {string} key @param {string} char */
  doorAgrees(key, char) { return flatDoorAgrees(this.data.manifest?.style ?? this.fontStyle, key, char) }
  /** Whether `box` is near enough the shape of the 円 opened out from 靑 to take it whole; a flat cell
   *  takes the foot of 靑 as cut. @param {number[]} box */
  yenFits(box) {
    if (this.glyphRecord('円')?.v === 1) return false
    const own = this.yenGlyph()
    return Boolean(own) && stretchOf(own.box, box) <= YEN_STRETCH
  }
  /** 円 of a face without one, opened out from the foot of its own 靑 to the size of its 冂. */
  yenGlyph() {
    if (['円', '靑', '冂'].some(ch => this.excluded(ch))) return null
    const qing = this.glyphRecord('靑'), frame = this.glyphRecord('冂')
    if (qing?.v !== 1 || frame?.v !== 1) return null
    if (this._yen === undefined) {
      const glyph = partOf(qing), contours = yenFromQing(glyph, tightBox(partOf(frame)))
      this._yen = contours && derived(glyph, contours)
    }
    return this._yen
  }
  /**
   * This face's own 兹 and 茲 read by `headLean`: the lean between their heads and how far from it a
   * head is read as either, or null where the two do not stand apart (a face whose bars slope or whose
   * head is one brush stroke). Null until both glyphs are loaded.
   */
  headScale() {
    if (this._headScale !== undefined) return this._headScale
    const dots = this.glyph('兹'), grass = this.glyph('茲')
    if (!dots || !grass) return null
    const a = headLean(dots, tightBox(dots)), b = headLean(grass, tightBox(grass))
    this._headScale = a !== null && b !== null && a - b >= HEAD_GAP ? { mid: (a + b) / 2, margin: (a - b) / 4 } : null
    return this._headScale
  }
  /** The head over 幺幺 `glyph` draws in `region`: 兹 (dots), 茲 (grass), or null where it cannot be
   *  read. @param {any} glyph @param {number[]} region */
  headIn(glyph, region) {
    const scale = this.headScale()
    if (!scale) return null
    const lean = headLean(glyph, region)
    if (lean === null || Math.abs(lean - scale.mid) < scale.margin) return null
    return lean > scale.mid ? '兹' : '茲'
  }
  /** The head a leaf names: 兹 and 茲 their own, a character holding either (慈, 滋) the one its
   *  glyph draws here, else null. @param {string} leaf */
  headOf(leaf) {
    if (HEAD_TWINS.has(leaf)) return this.headScale() ? leaf : null
    const heads = this._heads ??= new Map()
    if (heads.has(leaf)) return heads.get(leaf) ?? null
    if (!this.holdsHead(leaf)) { heads.set(leaf, null); return null }
    const glyph = this.glyph(leaf), head = glyph ? this.headIn(glyph, tightBox(glyph)) : null
    if (glyph && this.headScale()) heads.set(leaf, head)
    return head
  }
  /** Whether `ch` is written with 兹 or 茲, at most two characters down, as the identity table
   *  spells it: reading it loads no record. @param {string} ch */
  holdsHead(ch, depth = 0) {
    const identity = this.data?.identity
    const sequence = identity ? identity(ch)?.s ?? null : this.sequenceOf(ch)
    if (!sequence || sequence === ch) return false
    return [...sequence].some(part => HEAD_TWINS.has(part) || depth < 1 && part !== ch && /\p{Script=Han}/u.test(part) && this.holdsHead(part, depth + 1))
  }
  /** The leaves of `node` that name a head over 幺幺 (`headOf`). @param {any} node @returns {string[]} */
  twinHeads(node) {
    if (typeof node === 'string') return this.headOf(node) ? [node] : []
    return Array.isArray(node) ? node.slice(1).flatMap(part => this.twinHeads(part)) : []
  }
  /** Whether this face's own 艹 splits its head in two. */
  splitGrass() {
    if (this._splitGrass === undefined) {
      const glyph = this.glyph('艹')
      this._splitGrass = Boolean(glyph && grassPairs(glyph, this.glyphRecord('艹')?.ls?.['艹']).length)
    }
    return this._splitGrass
  }
  /** A forced component replaced in the native glyph: the glyph without the component's outlines,
   *  and the form placed where they were. The rest of the glyph keeps its own design and weight. */
  replaceGlyph(native, char, tree = null) {
    const glyph = native.part
    const groups = grassPairs(glyph, this.glyphRecord(char).ls?.['艹'])
    if (!groups.length) return [native]
    const checked = contextualGrass(char, groups)
    const matches = checked ?? []
    const visit = (node, box, seen) => {
      if (node === '艹' || isForcedCharacter(node, this.fontStyle)) {
        // Compare only outlines in this operand's region. In 菙 the two crosses in
        // 垂 resemble 艹 more closely than the actual grass head does.
        const match = groups.find(group => {
          const x = (group.box[0] + group.box[2]) / 2, y = (group.box[1] + group.box[3]) / 2
          return !matches.includes(group) && x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3]
        })
        if (match) matches.push(match)
        return
      }
      if (Array.isArray(node)) {
        const axis = this.AXIS[node[0]], count = node.length - 1
        for (let i = 0; i < count; i++) {
          const child = box.slice()
          if (axis !== undefined) {
            const span = (box[axis + 2] - box[axis]) / count
            const step = axis === 1 ? count - i - 1 : i
            child[axis] = box[axis] + span * step
            child[axis + 2] = child[axis] + span
          }
          visit(node[i + 1], child, seen)
        }
      } else if (typeof node === 'string' && !seen.has(node) && this.forced(node)) {
        const sequence = this.identity(node)?.s
        if (sequence) visit(this.parse(sequence), box, new Set([...seen, node]))
      }
    }
    if (!checked) visit(isForcedCharacter(char, this.fontStyle) ? char : tree ?? char, tightBox(glyph), new Set())
    if (!matches.length) return [native]
    const cut = new Set(matches.flatMap(group => group.indices))
    const keep = glyph.contours.filter((_, i) => !cut.has(i))
    const forms = matches.map(group => connectedGrass(group.box, native.source, native.target, checked ? char : undefined))
    if (!keep.length) return forms
    return [{ ...native, part: derived(glyph, keep, glyph.box), fixed: true, origin: `glyph ${char} kept` }, ...forms]
  }
  glyph(ch) {
    if (ch === SI_CHAIN) {
      const part = this.formRecord(ch)?.part
      if (part) return part
    }
    const g = this.glyphRecord(ch)
    if (ch === '円' && g?.v !== 1) {
      const yen = this.yenGlyph()
      if (yen) return yen
    }
    return this.joinedStroke(ch, g) ?? (g ? partOf(g) : this.footless(ch) ?? this.fangsongLao(ch))
  }
  /** Fangsong lacks a native standalone 耂 glyph; cut 耂 cleanly from its native 考 outline. */
  fangsongLao(ch) {
    if (this.fontStyle !== 'fangsong' || partKey(ch) !== '耂' || this.excluded(ch) || this.excluded('考')) return null
    return this.laoDonor('考')?.upper ?? null
  }

  /** Both editable components of a native 耂 compound, with its joined strokes partitioned. */
  laoDonor(char) {
    if (this.excluded(char) || this.excluded('耂')) return null
    const plan = LAO_CUTS[this.fontStyle]?.[char]
    if (!plan) return null
    const record = this.glyphRecord(char)
    if (record?.v !== 1 || outlineDigest(record.p) !== plan.hash) return null
    const glyph = partOf(record)
    const piece = sections => derived(glyph, sections.map(section => typeof section === 'number'
      ? glyph.contours[section] : contourSections(glyph.contours, ...section)))
    return { glyph, upper: piece(plan.upper), lower: piece(plan.lower), char }
  }

  /** The reusable cover, without the small joined lower-stroke cap in Pen-writing 考. */
  laoCover() {
    const donor = this.laoDonor('考')
    if (!donor || this.fontStyle !== 'pen-writing') return donor
    return { ...donor, upper: derived(donor.glyph, [contourSections(donor.glyph.contours, [0, 18, 65], [0, 69, 74])]) }
  }

  /** Preserve native contacts and proportions when both written leaves belong to one donor. */
  laoComposition(op, children, region) {
    if (op !== '⿱' || children.length !== 2 || typeof children[0] !== 'string' || partKey(children[0]) !== '耂'
      || this.excluded(children[0]) || this.forced(children[0])) return null
    const lower = children[1]
    const char = typeof lower === 'string' ? ({ 子: '孝', 日: '者', 匕: '老', 丂: '考' })[lower] : null
    // Read the generic cover before layout's partial pass; the loader follows this dependency.
    const donor = this.laoDonor(char ?? '考')
    if (!char) this.laoDonor('者')
    if (!char || !donor || this.excluded(lower) || this.forced(lower)) return null
    const native = this.place(donor.glyph, region, this.ink(char), `host ${char}`)
    if (!this.partial && this.weighted) this.balance([native])
    else if (!this.partial && this.staticFace) this.staticBalance([native])
    return this.flatten([donor.upper, donor.lower].map(piece => [{
      ...placed(piece, piece.box, mapped(piece.box, native.source, native.target), native.native, native.origin, native.weight),
      hostPlacement: { source: native.source, target: native.target },
      fixed: true,
    }]))
  }
  /** An ideograph of `FOOTLESS` cut from the face's own character, or null where the face draws
   *  the ideograph itself, lacks the character, or the character's foot cannot be found. */
  footless(ch) {
    const form = Object.hasOwn(FOOTLESS, ch) ? FOOTLESS[ch] : null
    if (!form || this.excluded(form.host) || this.glyphRecord(ch)) return null
    const record = this.glyphRecord(form.host)
    if (record?.v !== 1) return null
    if (!this.footlessCuts.has(ch)) {
      const cut = withoutFoot(partOf(record))
      this.footlessCuts.set(ch, cut && form.doubled ? doubledFlanks(cut) : cut)
    }
    return this.footlessCuts.get(ch)
  }
  /** Bridge the two middle horizontal bars of a 辰 glyph or host cut with an unscaled-width 丨. */
  bridgeChenTo2e77e(chen, gun) {
    const [x0, , x1] = chen.box
    const cx = x0 + 0.54 * (x1 - x0)
    const ys = []
    for (const c of chen.contours) {
      const pts = c.light, n = pts.length / 2
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n
        const ax = pts[i * 2], ay = pts[i * 2 + 1], bx = pts[j * 2], by = pts[j * 2 + 1]
        if ((ax <= cx && cx < bx) || (bx <= cx && cx < ax)) ys.push(ay + (cx - ax) / (bx - ax) * (by - ay))
      }
    }
    ys.sort((a, b) => a - b)
    const bars = []
    for (let i = 0; i + 1 < ys.length; i += 2) {
      if (ys[i + 1] - ys[i] > 10) bars.push([ys[i], ys[i + 1]])
    }
    bars.sort((a, b) => b[0] - a[0])
    if (bars.length < 3) return null
    const yHi = (bars[1][0] + bars[1][1]) / 2, yLo = (bars[2][0] + bars[2][1]) / 2
    if (yHi <= yLo) return null
    const [gx0, gy0, gx1, gy1] = gun.box
    const gcx = (gx0 + gx1) / 2, gh = Math.max(1e-6, gy1 - gy0)
    const xf = pts => pts.map((v, i) => (i % 2 === 0 ? cx + (v - gcx) : yLo + (v - gy0) * ((yHi - yLo) / gh)))
    const stem = gun.contours.map(c => ({ ...c, light: xf(c.light), heavy: xf(c.heavy) }))
    return makePart([...chen.contours, ...stem])
  }
  /** Synthesize 𮝾 (⿸厂⿱工{25}) from the face's own 辰 plus an undistorted vertical stem 丨
   *  bridging 辰's two middle horizontal bars when the face lacks a native 𮝾 glyph. */
  native2e77e() {
    if (this.glyphRecord('𮝾') || ['𮝾', '辰', '丨'].some(ch => this.excluded(ch))) return null
    const chen = this.glyph('辰'), gun = this.glyph('丨')
    return chen && gun ? this.bridgeChenTo2e77e(chen, gun) : null
  }
  /** The glyph a whole character is drawn with: a body the font drew as another shape is replaced
   *  by `BODY_FORMS` where the export carries the glyph that cut was made for. A cut of the glyph
   *  (`pieceOf`) keeps the font's own contours. */
  drawnGlyph(ch, contain = false) {
    if (ch === SI_CHAIN) {
      const glyph = this.formRecord(ch)?.part
      if (glyph) return glyph
    }
    if (Object.hasOwn(HOOKED_BASES, ch)) return this.hookedForm(ch, contain)
    const stroke = ch
    ch = this.faceStroke(stroke)
    const record = this.glyphRecord(ch)
    const joined = this.joinedStroke(stroke, record)
    if (joined) return joined
    if (ch === '円' && record?.v !== 1) {
      const yen = this.yenGlyph()
      if (yen) return yen
    }
    if (!record) {
      if (ch === '𮝾') {
        const native = this.native2e77e()
        if (native) return native
      }
      const cut = this.footless(ch) ?? this.fangsongLao(ch)
      if (cut) return cut
      if ((ch === '&X-00070;' || ch === '&CDP-8CAC;') && !this.excluded(ch) && !this.excluded('印')) {
        const yin = this.glyph('印')
        if (yin && yin.contours.length >= 2) {
          const midX = (yin.box[0] + yin.box[2]) / 2
          const left = yin.contours
            .map((c, i) => [i, pointsBox(c.light)])
            .filter(([, b]) => (b[0] + b[2]) / 2 < midX)
            .map(([i]) => i)
          if (left.length > 0 && left.length < yin.contours.length) return cutContours(yin, left)
        }
      }
      if (ch === '𫜹' && !this.excluded('𫜹') && !this.excluded('彐')) {
        const fallback = this.drawnGlyph('彐', contain)
        if (fallback) return fallback
      }
      // A stroke the export has no record of may be bundled under its own name (Sans ㇍), with no
      // other character to exclude.
      const donor = strokeDonor(ch, this.fontStyle)
      if (this.excluded(ch) || (donor && this.excluded(donor))) return null
      return nativeStroke(ch, this.fontStyle, key => this.glyphRecord(key))
    }
    const form = BODY_FORMS[ch]
    const piece = (form ? bodyForm(record, this.glyphRecord(form.host), form) : null) ?? partOf(record)
    return contain ? this.pieceFor(ch, piece) : piece
  }
  /** The outline a hook is taken from, unless the character is excluded. @param {string} key */
  hookDonor(key) { return this.excluded(key) ? null : this.drawnGlyph(key, true) ?? this.borrowedGlyph(key, true) }
  /** 夊 or 文 with a hooked ㇏ (`HOOKED_BASES`). @param {string} ch @param {boolean} contain */
  hookedForm(ch, contain) {
    const base = HOOKED_BASES[ch]
    if (this.excluded(ch) || this.excluded(base)) return null
    const glyph = this.drawnGlyph(base, contain) ?? this.borrowedGlyph(base, contain)
    if (!glyph) return null
    if (base === '文') return wenHooked(glyph, this.hookDonor('吝'), this.hookDonor('夊'), this.fontStyle)
    return this.fontStyle === 'sans' ? suiHookedSans(glyph) : glyph
  }
  /** The outline another face's font drew for a character this face lacks, which `glyphRecord`
   *  withholds: what draws the character when its sequence, hosts and designed cut all fail. */
  borrowedGlyph(ch, contain = false) {
    const record = this.rec(ch)?.G
    if (!record || record.v !== 0 || this.excluded(ch) || this.glyphRecord(ch)) return null
    const piece = partOf(record)
    return contain ? this.pieceFor(ch, piece) : piece
  }
  /** A piece drawn for `key`, a glyph or a host cut, with the bar rule of `CONTAINED_MIDDLE_BARS`
   *  applied. */
  pieceFor(key, piece) {
    if (this.keepBars || typeof key !== 'string' || !CONTAINED_MIDDLE_BARS.has(key)) return piece
    return containedMiddleBar(piece)
  }
  /** Whether the variable font draws `ch`: its strokes can be weighted. */
  own(ch) { return this.glyphRecord(ch)?.v === 1 }
  /** A source occurrence's rendering identity. A composer is recreated after each loading pass. */
  resolution(node) {
    const key = keyOf(node)
    const known = this.resolutions.get(key)
    if (known) return known
    const plan = this.normalizer.resolve(node)
    // A plan the budget cut short may miss evidence the next call finds, so it is not kept.
    if (!plan.capped) this.resolutions.set(key, plan)
    return plan
  }
  /** Shared lookup key and metrics for descriptions that name the same form. */
  renderKey(node) { return this.resolution(node).key }
  /** The encoded glyph supported by the description's normalization evidence. */
  /** `node` with each operand that spells a drawn character replaced by that character, from the
   *  innermost out: ⿱艹⿰口南 as ⿱艹喃 (`_joined`). */
  joined(node) {
    if (!Array.isArray(node)) return node
    return mapOperands(node, child => {
      const operand = this.joined(child)
      if (!Array.isArray(operand) || this.spelled.has(keyOf(operand))) return operand
      const named = this.bySequence(keyOf(operand))
      const name = this.grassGlyph(operand, named)
      return name && !this.excluded(name) ? name : operand
    })
  }
  bySequence(key) {
    try { return this.resolution(this.parse(key)).encoded } catch { return null }
  }
  /** A character's sequence: the export's, else the bundled one of an Extension J ideograph, which
   *  the exports' source table does not reach. */
  sequenceOf(ch) { return this.rec(ch, false)?.s ?? (Object.hasOwn(EXTENSION_J, ch) ? EXTENSION_J[ch] : Object.hasOwn(FALLBACK_IDS, ch) ? FALLBACK_IDS[ch] : null) }

  missingDescription(ch) {
    const sequence = MISSING_DESCRIPTIONS.get(ch)
    return sequence && !this.excluded(ch) && ![...sequence].some(key => this.excluded(key)) ? sequence : null
  }
  /** The cells of the sequence of a character this style has only as a bundled outline of another
   *  design, or null where the style draws it or its sequence cannot be drawn whole. */
  describedCells(ch, region) {
    const record = this.rec(ch)
    if (!record?.G?.bundled || !record.s || this.expanding.has(ch) || this.excluded(ch) || this.glyph(ch)) return null
    const missing = [...this.missingGlyphs]
    this.expanding.add(ch)
    this.missingGlyphs.add(ch)
    try {
      const parts = this.cellLayout(this.parse(record.s), region, { leafIndices: false })
      if (!parts.some(part => part.pua || part.origin === `cells ${ch}`)) return parts
    } catch (error) {
      if (!(error instanceof LookupError)) throw error
    } finally { this.expanding.delete(ch) }
    this.restoreMissing(missing)
    return null
  }
  /** Sets the characters reported as missing back to `before`, after an expansion that is not drawn.
   *  @param {string[]} before */
  restoreMissing(before) {
    this.missingGlyphs.clear()
    for (const ch of before) this.missingGlyphs.add(ch)
  }
  atomic(ch) { return this.rec(ch, false)?.at === 1 }

  /** Outline length: a glyph's, or for an excluded or glyphless character its sequence's operands'. */
  ink(node, seen = new Set()) {
    const reviewed = this.reviewedMetric(keyOf(node))
    if (reviewed) return partInk(reviewed)
    const form = this.formRecord(keyOf(node))
    if (form) return form.ink
    if (Array.isArray(node) && node[0] === '⿸' && this.yanStackedDays(node[1], node[2]))
      return this.ink(node[1], seen) + this.ink('儿', seen) + YAN_STACK_INK
    if (typeof node !== 'string') {
      const key = this.renderKey(node), record = this.rec(key)
      if (!this.excluded(key) && record?.G) return record.ink
      if ((BIANG_INTERIOR_IDS.has(key) || BIANG_INTERIOR_IDS.has(keyOf(node))) && !this.excluded('𰻞')) {
        return 11000
      }
      return node.slice(1).reduce((s, n) => s + this.ink(n, seen), 0)
    }
    if (Object.hasOwn(HOOKED_BASES, node)) return this.ink(HOOKED_BASES[node], seen)
    const key = this.faceStroke(this.renderKey(node)), r = this.rec(key)
    if (!this.excluded(key) && r?.G) return r.ink
    if (key === '𮝾' && !this.excluded(key)) {
      const native = this.native2e77e()
      if (native) return partInk(native)
    }
    if ((key === '&X-00070;' || key === '&CDP-8CAC;') && !this.excluded(key)) {
      const cut = this.drawnGlyph(key)
      if (cut) return partInk(cut)
    }
    if (key === '𫜹' && !this.excluded('𫜹') && !this.excluded('彐') && !seen.has('彐')) {
      return this.ink('彐', new Set([...seen, key]))
    }
    if (r?.s && !seen.has(key)) {
      try { return this.ink(this.parse(r.s), new Set([...seen, key])) } catch { /* unreadable: as unknown */ }
    }
    return !this.excluded('永') ? this.rec('永')?.ink ?? 1000 : 1000
  }

  /** Permitted outline count; zero when an operand is unknown. */
  outlines(node, seen = new Set()) {
    const reviewed = this.reviewedMetric(keyOf(node))
    if (reviewed) return reviewed.contours.length
    const form = this.formRecord(keyOf(node))
    if (form) return form.o
    if (typeof node === 'string') {
      const key = this.renderKey(node), r = this.rec(key)
      if (!this.excluded(key)) {
        if (r?._part) return r._part.contours.length
        if (r?.G) return r.G.p.length
        if (key === '𮝾') {
          const native = this.native2e77e()
          if (native) return native.contours.length
        }
        return 0
      }
      if (r?.s && !seen.has(key)) {
        try { return this.outlines(this.parse(r.s), new Set([...seen, key])) } catch { /* unreadable */ }
      }
      return 0
    }
    const key = this.renderKey(node), record = this.rec(key)
    if (!this.excluded(key)) {
      if (record?._part) return record._part.contours.length
      if (record?.G) return record.G.p.length
    }
    const counts = node.slice(1).map(n => this.outlines(n, seen))
    return counts.every(Boolean) ? counts.reduce((a, b) => a + b, 0) : 0
  }

  /** Whether a compound operand has no permitted glyph encoding. */
  unknown(node) {
    if (!Array.isArray(node)) return false
    // A prepared form is readable even where no encoded character names it.
    if (this.reviewedMetric(keyOf(node)) || this.formRecord(keyOf(node))) return false
    const encoded = this.bySequence(keyOf(node))
    return !encoded || this.excluded(encoded) || !this.glyph(encoded)
  }

  /** An unreadable linear compound, optionally expanding along a particular axis. */
  unknownAligned(node, axis = null) {
    return Array.isArray(node) && Object.hasOwn(this.AXIS, node[0])
      && (axis === null || this.AXIS[node[0]] === axis) && this.unknown(node)
  }

  /** The most strokes a line along `axis` crosses in an operand: down a column for a stack, along a
   *  row for a row, counted on its glyph at 64 px. A sequence with no glyph to read adds its
   *  operands' along that axis, and takes the most of operands side by side across it; an enclosed
   *  or overlaid part adds to its enclosing one. Unknown analyses count as 永. */
  crossings(node, axis, seen = new Set()) {
    const text = keyOf(node), reviewed = this.reviewedMetric(text)
    if (reviewed) {
      const key = (resolveYaoForm(text) ? '&VR-5E7A-02;' : resolveSilkBottomForm(text) ? text : resolveShiTopForm(text)?.radical ?? (u26201Choice(text) ? '𦈁' : rateRenderChoice(text)?.host ?? collapseYaoHost(text, k => this.bySequence(k))?.host ?? text)) + '|' + axis
      if (!this.crossingCache.has(key)) this.crossingCache.set(key, strokeCrossings(reviewed, axis))
      return this.crossingCache.get(key)
    }
    if (isComponentForm(text, this.fontStyle) && !this.excluded(text)) {
      const key = `form:${text}|${axis}`
      if (!this.crossingCache.has(key)) {
        const parts = componentParts(text, undefined, this.fontStyle, false, this.exclude)
        if (parts?.length) {
          const merged = parts.length === 1 ? parts[0].part : makePart(parts.flatMap(p => p.part.contours))
          this.crossingCache.set(key, strokeCrossings(merged, axis))
        }
      }
      if (this.crossingCache.has(key)) return this.crossingCache.get(key)
    }
    if (Array.isArray(node)) {
      const encoded = this.bySequence(keyOf(node))
      if (encoded && !this.excluded(encoded) && this.glyph(encoded)) return this.crossings(encoded, axis, seen)
      const counts = node.slice(1).map(child => this.crossings(child, axis, seen))
      const splitHorizontal = node[0] === '⿴' && typeof node[1] === 'string' && SPLIT_FRAMES.has(node[1])
      const along = splitHorizontal ? axis === 0 : Object.hasOwn(this.AXIS, node[0]) ? this.AXIS[node[0]] === axis : true
      return along ? counts.reduce((a, b) => a + b, 0) : Math.max(...counts)
    }
    if (!this.excluded(node)) {
      const key = `${this.renderKey(node)}|${axis}`
      if (!this.crossingCache.has(key)) {
        const glyph = this.glyph(node)
        if (glyph) this.crossingCache.set(key, strokeCrossings(glyph, axis))
      }
      if (this.crossingCache.has(key)) return this.crossingCache.get(key)
    }
    const sequence = this.sequenceOf(node)
    if (sequence && !seen.has(node)) {
      try { return this.crossings(this.parse(sequence), axis, new Set([...seen, node])) } catch { /* unreadable: as unknown */ }
    }
    const always = this.excluded('永') ? null : this.glyph('永')
    return always ? strokeCrossings(always, axis) : 1
  }

  /** The shares of a row or stack: crossed shares of `SHARES` for ternary rows/stacks (`⿲`/`⿳`)
   *  and nested unreadable linear compounds; `SHARES_OLD` otherwise. An export from before the
   *  crossed shares keeps the old pair in `SHARES`. */
  sharesOf(op, children, axis, atRoot) {
    const C = this.C, count = children.length
    const pair = C.SHARES?.[`${op},${count}`]
    const crossed = !this.partial && pair?.length >= 4
      && (count === 3 || (!atRoot && children.some(child => this.unknownAligned(child))))
    if (crossed) {
      const [power, crossedPower, middle, gap] = pair
      return { power, crossed: crossedPower, middle, gap }
    }
    const old = C.SHARES_OLD?.[`${op},${count}`] ?? (pair?.length === 2 ? pair : null) ?? [0.5, 1.0]
    return { power: old[0], crossed: 0, middle: old[1], gap: 0.04 }
  }

  /** Whether a sequence names a bare stroke among its operands. */
  stroked(node) {
    if (typeof node === 'string') { const p = node.codePointAt(0); return (p >= 0x31C0 && p <= 0x31EF) || this.outlines(node) === 1 }
    return node.slice(1).some(n => this.stroked(n))
  }

  place(part, target, native, origin) {
    const p = placed(part, part.box, fitted(part.box, target, this.C.STRETCH), native, origin)
    if (part.fixed) p.fixed = true
    return p
  }

  // ---------------------------------------------------------------- the composer's entry
  /** A stroke chain (`#(-𠃌㇉)`) joined from the face's own strokes, or null for anything else. */
  chainStroke(ch) {
    if (this.excluded(ch)) return null
    const record = this.glyphRecord(ch)
    if (record?.v === 1) return partOf(record)
    return this.cutStroke(ch) ?? reconstructStroke(ch, this.fontStyle, key => this.chainStroke(key)) ?? (record ? partOf(record) : null)
  }

  recordedParts(node, region, key, atRoot) {
    const char = recordedDonor(key)
    if (!char || this.excluded(char) || (this.separate && Array.isArray(node))) return null
    if (this.exclude.size && (this.excluded(key) || (char === '氏' && excludedShiContext(this, key)) || leafTexts(node).some(leaf =>
      this.excluded(leaf) || (isChain(leaf) && parseChain(leaf)?.strokes.some(s => this.excluded(s.char)))))) return null
    // A component can close a counter that its freestanding character leaves open, as in Kai 官.
    if (this.fontStyle === 'regular' && char === '㠯' && isChain(node)) {
      const cut = hostChainParts(this, drawingChain(node), region, atRoot, node)
      if (cut) return cut
    }
    const record = this.glyphRecord(char)
    const piece = record?.v === 1 ? partOf(record) : recordedNativeGlyph(this.fontStyle, char) ??
      (isChain(node) && STROKE_CHAINS[drawingChain(node).slice(2, -1)] === char ? this.chainStroke(char) : null)
    if (!piece) return null
    return [this.place(piece, region, partInk(piece), `chain ${key}, glyph ${char}`)]
  }

  chain(node) {
    if (!isChain(node) || isComponentForm(node, this.fontStyle) || (node === SI_CHAIN && this.formRecord(node)?.part)) return null
    if (!this.chains.has(node)) {
      const missed = this.data.missing?.size ?? 0
      const form = chainForm(node, ch => this.chainStroke(ch))
      // A pass that met a stroke not loaded yet settles nothing.
      if ((this.data.missing?.size ?? 0) !== missed) return form
      this.chains.set(node, form)
    }
    return this.chains.get(node)
  }
  /** A registered native cut takes precedence over the bundled form at every placement. */
  declaredParts(key, region, atRoot = false, allowBundled = true) {
    const formKey = !atRoot && !isComponentForm(key, this.fontStyle) ? partKey(key) : key
    if (!isComponentForm(formKey, this.fontStyle)) return null
    if (isChain(formKey)) {
      const canonical = drawingChain(formKey)
      if (this.excluded(formKey) || this.excluded(canonical) ||
          (this.exclude.size && parseChain(canonical)?.strokes.some(stroke => this.excluded(stroke.char)))) return null
      const own = hostChainParts(this, canonical, region, atRoot, formKey)
      if (own) return own
    }
    const weighted = !atRoot && allowBundled ? this.weightedTian(formKey, region) : null
    if (weighted) return weighted
    return allowBundled ? componentParts(formKey, region, this.fontStyle, atRoot, this.exclude) : null
  }
  /** A cut form drawn in the cell `box` of a row or stack, at `at` of `count`. A cut is a static
   *  outline, its strokes widened as far as the cell stretches it (リ of ⿰リ巾 cut from 𲃀): it keeps
   *  its proportions within `CUT_STRETCH`. Stretched along the row or stack, it gives up the room on
   *  the side away from its neighbour; stretched across it while the row keeps its size, it stands
   *  where its hosts write it. */
  cutInCell(key, parts, box, op, at, count) {
    if (!isCutForm(key, this.fontStyle) && !isCutForm(partKey(key), this.fontStyle)) return parts
    const source = union(parts.map(p => p.source)), target = union(parts.map(p => p.target))
    if (stretchOf(source, target) <= CUT_STRETCH) return parts
    const sx = (target[2] - target[0]) / Math.max(source[2] - source[0], 1)
    const sy = (target[3] - target[1]) / Math.max(source[3] - source[1], 1)
    const d = sx > sy ? 0 : 1
    const axis = this.AXIS[op], cell = box.slice()
    if (axis === d && count >= 2) {
      const size = (box[d + 2] - box[d]) * (d === 0 ? sy / sx : sx / sy) * CUT_STRETCH
      // The first operand's neighbour is on its right, or below it, where y runs up.
      const high = d === 0 ? at === 0 : at === count - 1
      const low = d === 0 ? at === count - 1 : at === 0
      if (high) cell[d] = box[d + 2] - size
      else if (low) cell[d + 2] = box[d] + size
      else { const middle = (box[d] + box[d + 2]) / 2; cell[d] = middle - size / 2; cell[d + 2] = middle + size / 2 }
    } else {
      // Across the row or stack it keeps its proportions while the cell does not squeeze it along
      // the row or stack, and takes the place its hosts give it.
      const scale = axis === 0 ? sx : sy
      if ((axis !== 0 && axis !== 1) || scale < 1) return parts
      const size = (box[d + 2] - box[d]) * (scale / (d === 0 ? sx : sy)) * CUT_STRETCH
      const record = componentRecord(key, this.fontStyle) ?? componentRecord(partKey(key), this.fontStyle)
      const written = record?.u?.[this.slot(op, at)]?.[0]
      const em = d === 0 ? (EM_BOX[0] + EM_BOX[2]) / 2 : (EM_BOX[1] + EM_BOX[3]) / 2
      const emSpan = d === 0 ? EM_BOX[2] - EM_BOX[0] : EM_BOX[3] - EM_BOX[1]
      const middle = (box[d] + box[d + 2]) / 2 + (written ? ((written[d] + written[d + 2]) / 2 - em) / emSpan * (box[d + 2] - box[d]) : 0)
      cell[d] = Math.max(box[d], Math.min(middle - size / 2, box[d + 2] - size))
      cell[d + 2] = cell[d] + size
    }
    return this.declaredParts(key, cell) ?? parts
  }
  /** The face's own 天 set into `region` as a component, its first stroke the length `key` asks for. Its
   *  two masters let the strokes keep their weight when the region is small. */
  weightedTian(key, region) {
    if (!tianLength(key) || this.excluded(key) || this.excluded('天')) return null
    const glyph = this.data.rec('天')?.G
    if (!glyph) return null
    if (!this.ownTian.has(key)) this.ownTian.set(key, tianCut(partOf(glyph), key, this.fontStyle))
    const piece = this.ownTian.get(key)
    return piece && [placed(piece, piece.box, region, this.ink('天'), `glyph ${key}`)]
  }
  chainParts(node, region, atRoot = false) {
    if (!isChain(node) || this.excluded(node)) return null
    const key = drawingChain(node)
    const cut = guideChainParts(this, key, region, atRoot) ?? hostChainParts(this, key, region, atRoot, node) ?? youChainParts(this, key, region, atRoot) ?? (this.measuringBends ? null : bentThreeParts(this, key, region, node)) ?? recordedArcParts(this, key, region, atRoot, node) ?? (this.measuringBends ? null : bentStrokeParts(this, key, region, node))
    if (cut) return cut
    const form = this.chain(node)
    if (!form) return null
    // Alone, a chain keeps its own size, within the face.
    const [x0, y0, x1, y1] = mapped(form.frame, this.C.face, region)
    const target = atRoot ? [Math.max(x0, region[0]), Math.max(y0, region[1]), Math.min(x1, region[2]), Math.min(y1, region[3])] : region
    return form.parts.map(part => placed(part, part.box, mapped(part.box, form.frame, target), form.ink, correctedChain(node) ? `chain ${node}, reference ${correctedChain(node)}` : `chain ${node}`))
  }
  /** A chain holding a part, or such an enclosure holding another (岛 as ⿹⿴#(-𠃌㇉)丶山): each inner
   *  part goes into the cell of the chain its operator names. Null for any other enclosure. */
  chainEnclosure(node, region) {
    if (!Array.isArray(node) || !(node[0] in this.ENCLOSE) || node.length !== 3) return null
    const [op, outer, inner] = node
    if (!this.measuringBends && op === '⿹' && outer === THREE) {
      const three = this.chainParts(outer, region)
      return three && { form: null, parts: [...three, ...this.node(inner, bentSeat(region))], taken: [] }
    }
    const form = this.chain(outer)
    const held = form ? { form, parts: this.chainParts(outer, region), taken: [] } : this.chainEnclosure(outer, region)
    if (!held?.form) return null
    const frame = held.form.frame
    const cell = chainRoom(held.form.solved, this.ENCLOSE[op], held.taken)
    let room
    const origin = held.parts[0]?.origin ?? ''
    const cutRoom = typeof outer === 'string' && (origin.includes('cut from') || origin.includes('GlyphWiki')) &&
      this.room(op, held.parts, region)
    if (cutRoom) room = cutRoom
    else if (cell) {
      const box = mapped(cell, frame, region)
      const reach = this.stem0[0][0]
      // The cell's lines run down the middle of the bars: the ink says what is left between them.
      room = this.room(op, held.parts, [box[0] - reach, box[1] - reach, box[2] + reach, box[3] + reach]) ?? box
    } else {
      const [x0, y0, x1, y1] = this.INSIDE[op]
      const w = region[2] - region[0], h = region[3] - region[1]
      room = [region[0] + x0 * w, region[1] + y0 * h, region[0] + x1 * w, region[1] + y1 * h]
    }
    const inside = this.node(inner, room)
    if (this.separate && form && !this.expanding.size) {
      const scalar = typeof inner === 'string' && !isEmpty(inner)
      const first = inside[0]
      const partitioned = Array.isArray(inner) && inside.length === 1 && first?.leafParts &&
        first.rccGroup?.key === keyOf(inner) && first.rccLeaf === 0 && first.rccLeafCount === leafTexts(inner).length
      if (scalar || partitioned) {
        const group = { key: keyOf(node) }
        for (const part of held.parts) Object.assign(part, { rccGroup: group, rccLeaf: 0 })
        for (const part of inside) {
          // A scalar owns its complete rebuilt glyph. An explicit IDS keeps its final-weight
          // partition, starting at the leaf after the outer frame.
          if (scalar) {
            delete part.leafParts
            delete part.rccLeafCount
          }
          Object.assign(part, { rccGroup: group, rccLeaf: 1 })
        }
      }
    }
    return { form: held.form, taken: cell ? [...held.taken, cell] : held.taken, parts: [...held.parts, ...inside] }
  }

  /** The parts drawing `sequence`, weighted, and the loose `marks` its text carries after it. */
  /** `node` with each Extension J ideograph the face does not draw written out as its bundled
   *  sequence, so its parts are laid out as the same sequence written by hand is. */
  writtenOut(node, seen = new Set()) {
    if (Array.isArray(node)) return mapOperands(node, operand => this.writtenOut(operand, seen))
    const seq = typeof node === 'string' && !seen.has(node)
      ? (Object.hasOwn(EXTENSION_J, node) ? EXTENSION_J[node] : Object.hasOwn(FALLBACK_IDS, node) ? FALLBACK_IDS[node] : null) : null
    if (!seq) return node
    if (this.rec(node)?.s || this.glyphRecord(node)) return node
    return this.writtenOut(this.parse(seq), new Set([...seen, node]))
  }

  /** What one drawing gathers as it goes, emptied before it starts. */
  resetDrawing() {
    this.framesLeft = new Map()
    this.approximate.clear()
    this.subtractions.clear()
    this.nativeEnclosures.clear()
    this.columns.length = 0
    this.spaced.length = 0
    this.interlocked.length = 0
    this.joints.length = 0
    this.sweeps.length = 0
    this.carried = 1
  }

  compose(sequence, marks = '') {
    this.resetDrawing()
    this.writtenKey = keyOf(this.parse(sequence))
    let slots = 0
    const number = node => node === EMPTY ? `${EMPTY}${slots++}` : Array.isArray(node) ? mapOperands(node, number) : node
    const tree = this.normalizeMianTu(this.normalizeYan(number(this.cancelTransforms(this.parse(sequence)))))
    // `coverHolds` may regroup the tree; remember what the written description names so the glyph
    // that names it still draws when the face has one (㲄's ⿰⿱⿱士冖𤣩殳).
    this.rootDescription = Array.isArray(tree) && !this.spelled.has(keyOf(tree)) ? this.bySequence(keyOf(tree)) : null
    const rendered = this.coverHolds(this.variationLeaves(this.normalizeFormRuns(this.normalizeRequestedEnclosures(tree))))
    // A mark that sits beside the drawing takes a margin: the character shrinks toward the opposite
    // corner, so the mark stands outside its strokes instead of over them.
    const frame = this.face.slice()
    const face = this.faceBeside(marks)
    const previous = this.face
    try {
      const draw = drawn => this.node(this.standaloneExpandedOverlay(drawn) ?? this.standalonePyramid(drawn) ?? this.standaloneRepeatedGrid(drawn) ?? this.normalizeRepeatedGrids(drawn), this.face.slice(), true)
      // An Extension J ideograph is drawn written out. Where that cannot be drawn, or leaves an
      // enclosing part as its bare glyph around a small inside (⿺乙母), the sequence is drawn as
      // written, and each such ideograph settles for itself.
      const written = this.writtenOut(rendered)
      let out = null
      if (written !== rendered && keyOf(written) !== keyOf(rendered)) {
        const missing = new Set(this.missingGlyphs)
        try { out = draw(written) } catch (error) { if (!(error instanceof LookupError)) throw error }
        if (out?.some(part => part.origin?.startsWith('enclosing '))) out = null
        if (!out) {
          this.resetDrawing()
          this.missingGlyphs.clear()
          for (const key of missing) this.missingGlyphs.add(key)
        }
      }
      out ??= draw(rendered)
      this.standOnYen(rendered, out)
      // The character is laid out in the whole face and carried into what its marks leave: whatever
      // placed its parts (a glyph, hosts, the learned layout's em-unit boxes), it shrinks as one.
      if (face.some((edge, at) => edge !== frame[at])) {
        for (const part of out) {
          part.target = mapped(part.target, frame, face)
          // A mirrored or turned part is drawn about a point of the face, which moves with it.
          if (part.flips) part.flips = part.flips.map(flip => ({ ...flip, about: mapped([...flip.about, ...flip.about], frame, face).slice(0, 2) }))
        }
        this.face = face
        this.carried = (face[2] - face[0]) / (frame[2] - frame[0])
      }
      // Separated drawings retain the written leaf order, including empty placeholders.
      const ownership = this.separate ? this.leafOwners(tree) : null
      // A toned syllable draws more parts than leaves, so its drawing needs the owners even where
      // the tree was not split.
      // What ㇯ leaves is drawn in fewer parts than the description has leaves, or as a cut: neither
      // has one part for each leaf.
      if (ownership && (ownership.split || out.some(p => p.sameLeaf || p.origin?.startsWith('mark '))) && !out.some(p => p.cut) && !subtracts(tree)) {
        // A toned syllable draws its marks beside it; they belong to the leaf they mark.
        const before = out.map(part => part.leaf)
        let owner = 0, current = null
        for (const part of out) {
          if (part.sameLeaf || part.origin?.startsWith('mark ')) part.leaf = current
          else {
            part.leaf = ownership.owners[owner]
            // A native host may still hold several leaves while the whole glyph is weighted.
            owner += part.rccLeafCount ?? 1
            current = ownership.owners[owner - 1]
          }
        }
        // Keep existing assignments if the drawing covers a different number of leaves.
        if (owner !== ownership.owners.length) out.forEach((part, i) => {
          if (before[i] === undefined) delete part.leaf
          else part.leaf = before[i]
        })
      }
      if (this.separate) numberRccLeaves(tree, out, keyOf, leafTexts)
      if (ownership && !ownership.split) numberSpans(out, leafTexts(tree).length)
      fitNestedHostChains(out)
      if (!this.partial) {
        for (const part of out) {
          if (!part.stemStretched && (part.origin ?? '').startsWith('glyph ') && applyStemPreservingStretch(part, this.fontStyle)) {
            part.stemStretched = true
          }
        }
      }
      if (!this.partial && this.weighted) {
        this.balance(out)
        for (const part of out) keepOpen(part)
        this.clear(out)
        // A part made smaller over a swept foot is weighted again at the size it now stands.
        if (this.settleSweeps()) {
          this.balance(out)
          for (const part of out) keepOpen(part)
          this.settleSweeps()
        }
      }
      if (!this.partial && this.staticFace) {
        this.staticBalance(out)
        this.settleSweeps()
      }
      if (!this.partial && (this.weighted || this.staticFace)) this.clearInterlocks(out)
      this.settleJoints()
      const construct = CONSTRUCTS[sequence]
      // The bundled body is Noto's: a face with its own forms keeps the drawing it made. A nested
      // construct is drawn where its description is a component (`node`), not here.
      if (construct && !construct.nested && !ownFormsOnly(this.fontStyle) && this.ruleOn('constructs')) {
        const hosts = constructHosts(construct)
        if (![...hosts].some(host => this.excluded(host)))
          out = constructParts(construct, out, Object.fromEntries([...hosts].map(host => [host, this.glyphRecord(host)])), this.face)
      }
      // Layout can squeeze an operand after it was placed. Restore native proportions within its
      // final allocation so a contextual cut keeps the donor font's stroke widths.
      for (const part of out) if (part.nativeAspect) {
        const [x0, y0, x1, y1] = part.target
        const [sx0, sy0, sx1, sy1] = part.source
        const scale = Math.min((x1 - x0) / (sx1 - sx0), (y1 - y0) / (sy1 - sy0))
        const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2
        const w = (sx1 - sx0) * scale, h = (sy1 - sy0) * scale
        part.target = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2]
      }
      this.fitMetricKeInterior(out, tree)
      for (const part of out) if (part.finishOutline) Object.assign(part, part.finishOutline(part, out))
      fitClawInterior(out, tree, this.fontStyle)
      // Loose marks annotate the whole drawing; they take no part in its layout or weight.
      if (!subtracts(tree)) settleColumns(this.columns, out, this.fontStyle, this.facingLeast(0))
      if (!marks) fitRecordedInk(this, sequence, out)
      balanceHookRows(this, out)
      balancePenCanopy(this, out)
      this.preserveEnclosureInk(tree, rendered, out)
      const beside = marks ? markParts(this, marks, frame, face) : []
      out.push(...beside)
      clearHookContacts(this, out)
      if (!this.partial) this.clearGate(out)
      if (this.fontStyle === 'pen-writing') this.finishPenParts(out)
      if (out.some(p => p.dottedHe)) fitDottedHe(out, this.fontStyle)
      if (!this.partial) settleStemOverlays(out)
      if (!this.measuringBends && !this.partial && !marks && out.some(p => p.origin?.endsWith(', pen'))) {
        this.keepBentExtent(sequence, out)
      }
      if (!this.partial) keepInside(out.filter(part => !beside.includes(part)), mapped(union([EM_BOX, frame]), frame, face))
      this.nameUcvOrigins(out)
      return this.separate ? editableRccParts(out) : out
    } finally { this.face = previous }
  }

  /** Measure the chain in its ordinary layout, then fit the joined stroke and
   *  its neighbours together so the contact survives the change of scale. */
  keepBentExtent(sequence, parts) {
    if (parts.some(p => p.flips || p.cut || p.empty !== undefined)) return
    const ordinary = new Composer(this.data, {
      face: this.face, fontStyle: this.fontStyle, separate: this.separate, keepBars: this.keepBars, exclude: this.exclude,
      plain: this.plain, carSlots: this.carSlots, disableRules: this.disabledRules && [...this.disabledRules],
    })
    ordinary.measuringBends = true
    let before
    try {
      before = ordinary.compose(sequence)
    } catch (error) {
      if (!(error instanceof LookupError)) throw error
      return
    }
    const ink = group => union(groupRings(group, 32).map(pointsBox))
    const to = ink(before)
    if (sequence === THREE && parts.length === 1 && area(to) > 0) {
      // Draw the bowl with the face's pen at the final width. Squeezing the
      // wide draft into a narrow cell would thin only its upright stroke.
      const part = bentPart(bentStroke(THREE), this.fontStyle, to, this.stem0[0])
      Object.assign(parts[0], { part, source: part.box, target: part.box, native: partInk(part) })
    }
    const from = ink(parts)
    if (area(from) > 0 && area(to) > 0) for (const p of parts) p.target = mapped(p.target, from, to)
  }

  /** Whether `tree` is drawn in cells (`compose`'s `layout: 'auto'`): no character spells it as a
   *  whole, it has at least `CELL_LEAVES` leaves, every leaf is a glyph or an empty slot, and every
   *  node is an axis or an enclosure this layout splits without approximation. A description this
   *  dense has no designed host forms; drawn in place, its parts overlap each other. */
  cellsFor(tree, marks = '') {
    if (marks || this.exclude.size) return false
    // Cell scaffolds already have a complete layout; searching every repeated subtree adds no evidence.
    if (this.pyramid(tree) || this.pyramidWithBase(tree)) return false
    const key = keyOf(tree)
    if (containsSpecimen(key, this.fontStyle)) return false
    for (const interior of BIANG_INTERIOR_IDS) if (key.includes(interior)) return false
    if (key.includes('⿱五⿻足⿰矢隹') || key.includes('⿻足⿰矢隹') || key.includes('⿳五⿲矢口隹龰')) return false
    if (key.includes(WEALTH_IDS)) return false
    if (key.includes(INCOME_IDS) || key.includes('⿳士⿲女口意祥')) return false
    if (containsRateForm(key) || (containsU26201(key) && this.hasYaoChoice(tree)) || this.bySequence(key) || this.spelled.has(key)) return false
    if (isGroupedForm(key, this.fontStyle) || isComponentForm(key, this.fontStyle)) return false
    if (alphabeticLines(tree)) return false
    let leaves = 0, supported = true
    const walk = node => {
      if (!Array.isArray(node)) {
        leaves++
        const { rest } = typeof node === 'string' ? splitToneMarks(node) : { rest: node }
        const mapped = partKey(rest)
        if (!isEmpty(node) && !isSpace(node) && !(mapped === '⺿' || mapped === '⻀' || mapped === '艹' && isComponentForm(mapped, this.fontStyle)) && !this.glyph(rest)) supported = false
        return
      }
      node = this.youOverlay(node) ?? node
      const op = node[0]
      if (APPROXIMATE.includes(op) || (!(op in this.AXIS) && !(op in this.ENCLOSE))) { supported = false; return }
      node.slice(1).forEach(walk)
    }
    walk(tree)
    return supported && leaves >= CELL_LEAVES
  }

  /** The shares of a row's width where single parts stand beside a dense one (月 beside 戊 round ten
   *  parts): each takes a little less than the width the font usually gives it on that side, and no
   *  more than an equal share; the rest goes to the dense parts. Null for any other row. */
  sideShares(kids) {
    const leaves = (/** @type {any} */ node) => Array.isArray(node) ? node.slice(1).reduce((n, kid) => n + leaves(kid), 0) : 1
    const dense = kids.map(kid => leaves(kid) >= CELL_DENSE), count = dense.filter(Boolean).length
    if (!count || !kids.every((kid, i) => dense[i] || leaves(kid) === 1)) return null
    const equal = 1 / kids.length
    const widths = kids.map((kid, i) => {
      if (dense[i]) return 0
      const side = i === kids.length - 1 ? 1 : 0, usual = this.rec(this.layoutKey('⿰', side, kid), false)?.u?.[this.slot('⿰', side)]?.[0]
      return usual && usual[2] > usual[0] ? Math.min(equal, CELL_BESIDE * (usual[2] - usual[0]) / (this.face[2] - this.face[0])) : equal
    })
    const taken = widths.reduce((a, b) => a + b, 0)
    if (!(taken > 0)) return null
    const scale = Math.min(1, CELL_SIDES / taken)
    return widths.map((w, i) => dense[i] ? (1 - taken * scale) / count : w * scale)
  }

  /** The parts of `tree` drawn in cells: one glyph (or empty slot) per leaf, in a cell its operator
   *  gives it. An alignment axis below the top shares its cells by the ink of its parts, or by leaf
   *  count when it holds an empty slot; an enclosure always shares by leaf count. Parts keep the
   *  tree's reading order on an axis chosen for the cell's shape, so no cell overlaps another.
   *  `region` is the box the grid fills (the frame's opening for an inner grid); a grid drawn as
   *  part of a larger drawing passes `leafIndices: false`, since its leaves are not its own. */
  cellLayout(tree, region = this.face, { leafIndices = true } = {}) {
    tree = this.normalizeMianTu(tree)
    // Size the parent cells with the same operands as composed layout.
    // The editor still numbers the leaves of the source spelling.
    let slots = 0, expanded = false
    const number = node => {
      if (!Array.isArray(node)) return node === EMPTY ? `${EMPTY}${slots++}` : node
      const overlay = this.youOverlay(node)
      if (!overlay) return mapOperands(node, number)
      expanded = true
      return overlay
    }
    const key = keyOf(tree)
    const numbered = number(containsRateForm(key) || containsU26201(key) || containsYaoVariant(key) || containsSilkBottomVariant(key) ? this.reviewedLeaves(tree) : tree)
    const out = []
    let leaf = 0
    const f = region, width = f[2] - f[0], height = f[3] - f[1]
    const target = box => [f[0] + box[0] * width, f[1] + (1 - box[3]) * height, f[0] + box[2] * width, f[1] + (1 - box[1]) * height]
    const inset = box => {
      const w = box[2] - box[0], h = box[3] - box[1]
      return [box[0] + w * CELL_INSET, box[1] + h * CELL_INSET, box[2] - w * CELL_INSET, box[3] - h * CELL_INSET]
    }
    const leaves = node => typeof node === 'string' ? 1 : node.slice(1).reduce((sum, kid) => sum + leaves(kid), 0)
    // The ink of a toned syllable is the ink of its syllable: the mark is no part of the weight.
    const baseOf = node => typeof node === 'string' ? splitToneMarks(node).rest : node
    // Fit the ink, not the glyph's placement box: a designed glyph's strokes can reach past it,
    // and inside a cell that overflow runs into the next cell.
    const hasEmpty = node => isEmpty(node) || isSpace(node) || (Array.isArray(node) && node.slice(1).some(hasEmpty))
    const split = (kids, axis, box, equal, override = null, dense = false) => {
      // An axis takes its shares from the ink of its parts: a column of six dense parts needs more
      // width than one tall 身. A placeholder has no ink, so an axis holding one keeps leaf shares.
      const fallback = !dense || kids.some(hasEmpty)
      const weights = override ?? kids.map(kid => equal ? 1 : fallback ? Math.sqrt(leaves(kid)) : Math.max(this.ink(baseOf(kid)), 1) ** 0.8)
      const sum = weights.reduce((a, b) => a + b, 0)
      const lo = box[axis], span = box[axis + 2] - lo
      let at = lo
      return kids.map((kid, i) => {
        const size = span * weights[i] / sum
        const b = box.slice()
        b[axis] = at + (i ? CELL_GAP / 2 : 0)
        b[axis + 2] = at + size - (i < kids.length - 1 ? CELL_GAP / 2 : 0)
        at += size
        return b
      })
    }
    const emitCell = (part, key) => {
      const parts = this.forced(key) ? this.replaceGlyph(part, key) :
        (this.fontStyle === 'pen-writing' && key === '䕋' ? markGrassTang([part], key) : [part])
      if (leafIndices) {
        for (const drawn of parts) drawn.leaf = leaf
        leaf++
      }
      out.push(...parts)
    }
    const walk = (node, box, depth) => {
      const start = out.length
      const dotted = isDottedHe(node)
      const pair = dotted && fangsongDottedHe(this, target(box), depth === 0)
      if (pair) {
        for (const p of pair) {
          if (leafIndices) p.leaf = leaf++
          out.push(p)
        }
      } else place(node, box, depth)
      if (dotted) markDottedHe(out.slice(start), this)
      if (checkedHook(node)) markHook(this, node, out.slice(start))
    }
    const place = (node, box, depth) => {
      const reviewed = this.reviewedParts(keyOf(node), target(box), depth === 0)
      if (reviewed) {
        if (leafIndices) reviewed[0].leaf = leaf++
        out.push(reviewed[0])
        return
      }
      const yuan = this.yuanParts(node, target(box))
      if (yuan) {
        for (const part of yuan) {
          if (leafIndices) part.leaf = leaf++
          out.push(part)
        }
        return
      }
      if (isEmpty(node)) {
        const part = this.placeholder(node, inset(target(box)))
        if (leafIndices) part.leaf = leaf++
        out.push(part)
        return
      }
      if (isSpace(node)) {
        const part = this.spacePlaceholder(node, inset(target(box)))
        if (leafIndices) part.leaf = leaf++
        out.push(part)
        return
      }
      if (typeof node === 'string') {
        const { rest, tones } = splitToneMarks(node)
        // A tone mark annotates the syllable before it. With nothing before it there is no syllable
        // to tone, and it is a loose mark like U+0300: it draws as the glyph it is.
        if (tones && rest) {
          const parts = this.toneLeaf(rest, tones, inset(target(box)), true)
          for (const part of parts) part.leaf = leaf
          leaf++
          out.push(...parts)
          return
        }
        if (isChain(node)) {
          const single = leafIndices && depth === 0 ? standaloneHostParts(this, node, target(box)) : null
          const group = single ?? this.node(node, inset(target(box)))
          for (const part of group) {
            part.origin = `cells ${node} (${part.origin})`
            if (leafIndices) part.leaf = leaf
          }
          if (leafIndices) leaf++
          out.push(...group)
          return
        }
        const formKey = depth > 0 ? partKey(node) : node
        if (formKey === '艹' || formKey === '⺿' || formKey === '⻀' || isAtomicForm(node, this.fontStyle)) {
          const form = componentParts(formKey, undefined, this.fontStyle)?.[0]
          if (form) {
            form.target = fitted(form.source, inset(target(box)), Math.max(this.C.STRETCH, CELL_STRETCH))
            if (leafIndices) form.leaf = leaf++
            out.push(form)
            return
          }
        }
        const described = this.describedCells(node, inset(target(box)))
        if (described) {
          if (leafIndices) {
            for (const part of described) part.leaf = leaf
            leaf++
          }
          out.push(...described)
          return
        }
        const glyph = this.glyph(node) ?? this.borrowedGlyph(node)
        if (!glyph) {
          const sequence = this.missingDescription(node)
          if (!sequence) {
            if (isPua(node)) {
              const part = this.puaPlaceholder(node, inset(target(box)))
              if (leafIndices) part.leaf = leaf++
              out.push(part)
              return
            }
            throw new LookupError(`No glyph draws ${node}.`)
          }
          const parts = this.cellLayout(this.parse(sequence), inset(target(box)), { leafIndices: false })
          if (leafIndices) {
            for (const part of parts) part.leaf = leaf
            leaf++
          }
          out.push(...parts)
          return
        }
        // A cell allows a little more stretch than a composed part, so the glyph fills it; a
        // narrow cell still keeps the glyph's proportions instead of turning it into a sliver.
        const cell = inset(target(box)), inkBox = tightBox(glyph)
        const part = placed(glyph, inkBox, fitted(inkBox, cell, Math.max(this.C.STRETCH, CELL_STRETCH)), this.ink(node), `cells ${node}`)
        emitCell(part, node)
        return
      }
      const cell = target(box)
      const run = this.sharedRooms(node, cell)
      if (run) {
        emitCell(run.frame, run.base)
        for (const { child, part, room: [x0, y0, x1, y1] } of run.slots) {
          if (part) { emitCell(part, child); continue }
          walk(child, [(x0 - f[0]) / width, 1 - (y1 - f[1]) / height,
            (x1 - f[0]) / width, 1 - (y0 - f[1]) / height], depth + 1)
        }
        return
      }
      const water = ((node[0] === '⿺' && node[1] === '水' && node[2] === '巜') ||
        (node[0] === '⿲' && node[1] === '㇇' && node[2] === '丨' && node[3] === '𰛅')) && !node.note
        ? componentParts(keyOf(node), cell, this.fontStyle, depth === 0, this.exclude) : null
      const recorded = keyOf(node) === booklet ? bookletParts(this, cell) : null
      const stack = qiStack(node)
      if (stack !== node) {
        const vessel = this.qiParts(stack, cell)
        if (vessel) {
          // Both 吅 rows belong to the single written frame 㗊.
          if (leafIndices) {
            vessel[0].leaf = vessel.at(-1).leaf = leaf++
            for (const part of vessel.slice(1, -1)) part.leaf = leaf++
          }
          out.push(...vessel)
          return
        }
      }
      const parts = water ?? recorded ?? shrineJadeParts(this, node, cell) ?? this.koreanPair(node, cell, depth === 0) ?? this.doubleTurnParts(node, cell) ?? brushSweepParts(this, node, cell, depth > 0) ?? this.thornRowParts(node, cell) ?? rouOverlayParts(this, node, cell) ?? yiCrossParts(this, node, cell) ?? ghostParts(this, node, cell, depth === 0) ?? mianTuParts(this, node, cell, depth === 0) ?? this.qiParts(node, cell)
      if (parts) {
        for (const part of parts) {
          if (leafIndices) part.leaf = leaf++
          out.push(part)
        }
        return
      }
      const hooked = this.hookFrame(node, cell, depth === 0)
      if (hooked) {
        for (const part of hooked.parts) {
          if (leafIndices) part.leaf = leaf++
          out.push(part)
        }
        if (hooked.counterFit) {
          const { part, source, ink } = hooked.counterFit, box = inset(hooked.room)
          // Carry the fitted baseline shift into the cell with the original bottom inset.
          const baseline = inset(hooked.previous)[1] + (hooked.room[1] - hooked.previous[1])
          box[3] += baseline - box[1]
          box[1] = baseline
          const innerPart = { ...placed(part, source, box, ink ?? this.ink(node[2]), hooked.counterFit.origin ?? `cells ${node[2]}`), fixed: true, balanceWeight: hooked.openStem || (hooked.weighs && (hooked.counterFit.weighed || !hooked.counterFit.origin)) }
          if (hooked.openStem && hooked.parts.length === 1) {
            const pair = Symbol()
            hooked.parts[0].hookPair = innerPart.hookPair = pair
          }
          emitCell(innerPart, node[2])
          return
        }
        const [x0, y0, x1, y1] = hooked.room
        const firstInner = out.length
        walk(node[2], [(x0 - f[0]) / width, 1 - (y1 - f[1]) / height,
          (x1 - f[0]) / width, 1 - (y0 - f[1]) / height], depth + 1)
        for (let i = firstInner; i < out.length; i++) {
          out[i].fixed = true
          out[i].balanceWeight = hooked.openStem || hooked.weighs
        }
        if (hooked.openStem && hooked.parts.length === 1 && out.length - firstInner === 1) {
          const pair = Symbol()
          hooked.parts[0].hookPair = out[firstInner].hookPair = pair
        }
        return
      }
      const op = node[0], kids = node.slice(1)
      if (op in this.AXIS) {
        // The top of a stacked description is one part over many; the reference design gives it
        // less than a third of the height.
        const topShare = depth === 0 && this.AXIS[op] === 1 && kids.length === 2 && leaves(kids[0]) === 1 ? [CELL_TOP, 1 - CELL_TOP] : null
        const sides = depth === 0 && this.AXIS[op] === 0 ? this.sideShares(kids) : null
        const boxes = split(kids, this.AXIS[op], box, depth === 0, topShare ?? sides, true)
        // The middle row of a three-row description is inset across, as in the reference.
        if (op === '⿳' && kids.length === 3) {
          const b = boxes[1], w = b[2] - b[0]
          b[0] += w * CELL_MIDDLE_INSET
          b[2] -= w * CELL_MIDDLE_INSET
        }
        const first = out.length
        kids.forEach((kid, i) => walk(kid, boxes[i], depth + 1))
        if (this.fontStyle === 'pen-writing' && isGrassTang(keyOf(node))) {
          markGrassTang(out.slice(first), keyOf(node))
        }
        return
      }
      if (op in this.ENCLOSE) {
        // An enclosure whose outer operand is one part holds that part around the rest: cells that
        // split the two apart stand the frame away from what it holds (𠕲's 冂 above its rows).
        if (typeof kids[0] === 'string' && !isEmpty(kids[0])) {
          const region = target(box)
          const counters = this.counterInFrame(node, region, depth > 0)
          if (counters) {
            counters.forEach((p, i) => emitCell(p, kids[i]))
            return
          }
          const enclosure = this.halberdFrame(node, region, Math.max(this.C.STRETCH, CELL_STRETCH)) ?? this.woodFrame(node, region) ?? this.lowerLeftFrame(node, region) ?? this.rightTopFrame(node, region)
          let outer = enclosure?.frame, room = enclosure?.room
          if (room && enclosureEntry(op, kids[0], this.fontStyle) === KE_BAI) room = this.baiSeat(kids[1], room) ?? room
          if (!outer) {
            const glyph = this.glyph(kids[0])
            if (glyph) {
              const ink = tightBox(glyph)
              outer = placed(glyph, ink, fitted(ink, region, Math.max(this.C.STRETCH, CELL_STRETCH)), this.ink(kids[0]), `cells ${kids[0]}`)
              room = this.room(op, [outer], region)
            }
          }
          if (room) {
            if (enclosure) outer.origin = `cells ${kids[0]}`
            const mouth = enclosure && kids[0] === '克' && kids[1] === '口' && this.baiMouth(kids[1], inset(room))
            if (mouth) outer.weightLimit = [0, 0]
            emitCell(outer, kids[0])
            if (mouth) {
              emitCell(mouth, kids[1])
              return
            }
            const held = out.length
            walk(kids[1], [(room[0] - f[0]) / width, 1 - (room[3] - f[1]) / height,
              (room[2] - f[0]) / width, 1 - (room[1] - f[1]) / height], depth + 1)
            if (holdsInHalberd(node) && enclosure) {
              if (enclosure.tall && out.length === held + 1) out[held] = { ...enclosure.tall[0], leaf: out[held].leaf }
              this.fitHalberd({ frame: outer, room }, kids[1], out.slice(held), region)
            }
            if (op === '⿴' && kids[0] === '囗' && kids[1] === '〇') {
              const zero = out.at(-1)
              zero.target = enclosedZeroTarget(zero, room)
            }
            return
          }
        }
        const namedAxis = CELL_AXIS[op] ?? 0
        // A cell narrower than it is tall reads better with its parts stacked, and a much wider one
        // side by side, whatever the enclosure's own direction.
        const across = box[2] - box[0], down = box[3] - box[1]
        const axis = namedAxis === 0 && across < down * 0.9 ? 1 : namedAxis === 1 && down < across * 0.8 ? 0 : namedAxis
        const boxes = split(kids, axis, box, false)
        // A side-split enclosure's inner part sits inside its outer, so it takes less of the cell's
        // height; the reference puts 意 to the right of 平/惡, not from top to bottom.
        if (axis === 0) {
          const b = boxes[1], h = b[3] - b[1]
          b[1] += h * CELL_INNER_INSET
          b[3] -= h * CELL_INNER_INSET
        }
        walk(kids[0], boxes[0], depth + 1)
        walk(kids[1], boxes[1], depth + 1)
        return
      }
      throw new LookupError(`${op} is not laid out.`)
    }
    walk(numbered, [0, 0, 1, 1], 0)
    if (expanded && leafIndices) {
      const { owners } = this.leafOwners(tree, true)
      for (const part of out) part.leaf = owners[part.leaf]
    }
    // Internal cell groups use leafIndices: false. Their outer layout fits the final slot.
    if (leafIndices) fitNestedHostChains(out)
    if (!this.partial && this.weighted) this.balance(out)
    else if (!this.partial && this.staticFace) this.staticBalance(out)
    this.fitMetricKeInterior(out, tree)
    fitClawInterior(out, tree, this.fontStyle, true)
    clearHookContacts(this, out)
    if (!this.partial) this.clearGate(out)
    if (this.fontStyle === 'pen-writing') this.finishPenParts(out)
    if (out.some(p => p.dottedHe)) fitDottedHe(out, this.fontStyle)
    if (leafIndices && out.some(p => ['hooked-stroke-frame', 'yu-stroke-frame', 'bare-hook-layout', 'middle-canopy'].includes(p.sharedFrame)))
      this.preserveEnclosureInk(tree, tree, out, region)
    if (out.some(p => p.sharedFrame === 'bare-hook-layout')) clearHookContacts(this, out)
    return out
  }

  /**
   * Where each leaf of `sequence` goes before anything of it is drawn, from the layout alone: the
   * learned boxes where the composer would ask the network (reading whatever records are loaded, a
   * place's defaults for the rest), even shares of the axis elsewhere, and for an enclosure the
   * region and its `INSIDE`. Answers `{ index, box, empty }` per leaf in reading order, boxes in
   * font units, y up.
   */
  sketch(sequence, marks = '') {
    // As `compose` draws it: laid out in the whole face, then carried into what the marks leave.
    const frame = this.face.slice(), face = this.faceBeside(marks)
    const yuLeaves = new Set()
    const leaves = this.sketched(sequence, yuLeaves)
    if (face.some((edge, at) => edge !== frame[at])) for (const leaf of leaves) leaf.box = mapped(leaf.box, frame, face)
    if (yuLeaves.size || /⿹勹[白百首]|⿻(?:口禸|禸口)/u.test(sequence)) {
      const editable = Object.create(this)
      editable.separate = true
      try {
        const drawn = editable.compose(sequence, marks).filter(p => !p.origin?.startsWith('mark '))
        if (drawn.length === leaves.length && drawn.every((p, i) => !p.cut && (p.leaf === undefined || p.leaf === i))) {
          // Restoring the extent of a shared 与 moves its contents along with the frame.
          for (const [i, p] of drawn.entries()) if (yuLeaves.has(i) || p.clearedHook || p.sharedFrame === 'rou-overlay') leaves[i].box = drawnBox(p)
        }
      } catch (error) {
        if (!(error instanceof LookupError)) throw error
      }
    }
    return leaves
  }

  /** The face a character takes beside its outbound marks: the whole face where none needs room. @param {string} marks */
  faceBeside(marks) {
    const frame = this.face.slice()
    const outbound = [...marks].filter(isOutbound).join('')
    if (!outbound) return frame
    const probe = markParts(this, outbound, frame, frame)
    if (!probe.length) return frame
    const fitted = markFace(frame, union(probe.map(part => part.target)))
    return fitted.scale < 1 ? fitted.face : frame
  }

  /** The leaves of `sequence` laid out in the current face. */
  sketched(sequence, yuLeaves = null) {
    const editable = Object.create(this)
    editable.separate = true
    const partitioned = this.leafCutSketch(sequence)
    if (partitioned) return partitioned
    const out = []
    const walk = (node, region, atRoot) => {
      if (Array.isArray(node) && node[0] === '⿸' && keyOf(node) === KU_ENCLOSURE_IDS &&
          kuEnclosureDonors(KU_ENCLOSURE_IDS, this.fontStyle).length) {
        const [cover, car, foot] = kuRows(region, this.fontStyle)
        out.push({ index: out.length, box: union([cover, car]), empty: false })
        out.push({ index: out.length, box: foot, empty: false })
        return
      }
      if (Array.isArray(node) && (node[0] === '⿺' || node[0] === '⿱' || node[0] === '⿻')) {
        const boxes = wealthBoxes(keyOf(node), this.fontStyle, region, this.face)
          ?? incomeBoxes(keyOf(node), this.fontStyle, region, this.face)
          ?? moOverlayBoxes(keyOf(node), region, this.face)
        if (boxes) {
          for (const box of boxes) out.push({ index: out.length, box, empty: false })
          return
        }
      }
      const yuan = this.yuanParts(node, region)
      if (yuan) {
        for (const part of yuan) out.push({ index: out.length, box: part.target, empty: false })
        return
      }
      const pyramid = this.pyramid(node)
      if (pyramid) {
        // One box per leaf of the repeated cell, in the cell the pyramid gives it.
        for (const box of pyramidCells(region, pyramid.layers, { direction: pyramid.direction })) walk(pyramid.cell, box, false)
        return
      }
      const stacked = this.pyramidWithBase(node)
      if (stacked) {
        const { cells, base } = pyramidOnBaseLayout(region, stacked.layers)
        for (const box of cells) walk(stacked.cell, box, false)
        walk(stacked.base, base, false)
        return
      }
      const yen = editable.yenLeafParts(node, region, atRoot)
      if (yen && !yen.at(-1).rccGroup) {
        // A stack on a plain 円 is one part to an operand.
        for (const part of yen) out.push({ index: out.length, box: part.target, empty: false })
        return
      }
      if (yen) {
        // Under another part, which may hold a lid of its own, that part keeps the box its stack on 円 gives it.
        const held = yen.filter(p => p.rccGroup && p.rccGroup === yen.at(-1).rccGroup), stack = held.length < yen.length && (yenTwin(node) ?? yenStanding(node))
        const count = new Set(held.flatMap(p => Array.from({ length: p.rccLeafCount ?? 1 }, (_, i) => p.rccLeaf + i))).size, start = out.length
        if (stack) { walk(stack.twin, region, atRoot); out.length = start + leafTexts(node).length - count }
        const boxes = rccLeafBoxes(held, stack ? count : leafTexts(node).length)
        for (const box of boxes) out.push({ index: out.length, box, empty: false })
        return
      }
      const repeated = isGroupedForm(keyOf(node), this.fontStyle) ? componentParts(keyOf(node), region, this.fontStyle, atRoot, this.exclude) : null
      const designed = repeated ?? rccParts(editable, keyOf(node), region) ?? birdOutlineParts(this, keyOf(node), region) ?? shrineJadeParts(this, node, region) ?? this.koreanPair(node, region, atRoot) ?? this.doubleTurnParts(node, region) ?? brushSweepParts(this, node, region, !atRoot) ?? this.thornRowParts(node, region) ?? rouOverlayParts(this, node, region) ?? yiCrossParts(this, node, region) ?? this.qiParts(node, region) ?? ghostParts(this, node, region, atRoot) ?? mianTuParts(this, node, region, atRoot) ?? specimenParts(editable, node, region, keyOf) ?? this.auspiciousInscription(node, region) ?? this.sharedMouthInscription(node, region) ?? this.cuanParts(node, region, atRoot) ?? this.referenceParts(node, region) ?? this.muKoParts(node, region) ?? this.wheatFaceParts(node, region)
      if (designed) {
        const boxes = designed[0]?.rccGroup && rccLeafBoxes(designed, leafTexts(node).length)
        if (boxes) {
          for (const box of boxes) out.push({ index: out.length, box, empty: false })
        } else {
          for (const part of designed) out.push({ index: out.length, box: part.target, empty: part.empty !== undefined })
        }
        return
      }
      if (!Array.isArray(node)) { out.push({ index: out.length, box: region, empty: isEmpty(node) }); return }
      const counters = this.counterInFrame(node, region, !atRoot)
      if (counters) {
        for (const p of counters) out.push({ index: out.length, box: p.target, empty: false })
        return
      }
      const frame = this.woodFrame(node, region) ?? this.lowerLeftFrame(node, region) ?? this.rightTopFrame(node, region)
      if (frame) {
        out.push({ index: out.length, box: frame.frame.target, empty: false })
        walk(node[2], (atRoot && metricKeSeat(node, this.fontStyle, frame.frame)) || frame.room, false)
        return
      }
      const hooked = editable.hookFrame(node, region, atRoot)
      if (hooked) {
        for (const part of hooked.parts) out.push({ index: out.length, box: part.target, empty: false })
        walk(node[2], hooked.room, false)
        return
      }
      const grid = this.repeatedGrid(node)
      if (grid) {
        const start = out.length
        walk(grid.tree, region, atRoot)
        const leaves = out.splice(start)
        for (const i of grid.order) out.push({ ...leaves[i], index: out.length })
        return
      }
      const enclosure = this.splitEnclosure(node)
      if (enclosure) {
        const start = out.length
        walk(enclosure.tree, region, atRoot)
        const leaves = out.splice(start)
        const leafCount = n => Array.isArray(n) ? n.slice(1).reduce((sum, kid) => sum + leafCount(kid), 0) : 1
        const inner = leaves.splice(enclosure.innerIndex, leafCount(node[2]))
        if (leafCount(node[1]) === 1) out.push({ index: out.length, box: union(leaves.map(leaf => leaf.box)), empty: false })
        else {
          const order = this.repeatedGrid(node[1])?.order ?? leaves.map((_, i) => i)
          for (const i of order) out.push({ ...leaves[i], index: out.length })
        }
        for (const leaf of inner) out.push({ ...leaf, index: out.length })
        return
      }
      const op = node[0], kids = node.slice(1)
      const alphaLines = alphabeticLines(node)
      if (alphaLines) {
        const parts = alphabeticBlockParts(this, alphaLines, region, atRoot)
        if (parts) {
          for (const part of parts) out.push({ index: out.length, box: part.target, empty: false })
          return
        }
      }
      if (isKanaStack(node)) {
        const parts = this.kanaBlock(kids, region)
        if (parts) {
          for (const part of parts) out.push({ index: out.length, box: part.target, empty: false })
          return
        }
      }
      const overlay = this.youOverlay(node)
      const run = this.sharedRooms(overlay ?? node, region)
      if (run) {
        const start = out.length
        walk(run.base, run.frame.target, false)
        if (overlay && node[2] === '吅') walk('吅', union(run.slots.map(slot => slot.room)), false)
        else for (const { child, room } of overlay ? run.slots.reverse() : run.slots) walk(child, room, false)
        if (yuLeaves && run.frame.sharedFrame === 'yu-stroke-frame')
          for (let i = start; i < out.length; i++) yuLeaves.add(i)
        return
      }
      const earthPair = op === '⿻' && this.earthRow(...kids)
      const earth = earthPair && this.earthRooms(kids[1], region)
      if (earth) {
        if (Array.isArray(kids[0])) earthPair.slice(1).forEach((child, i) => walk(child, earth.rooms[i], false))
        else walk(kids[0], union(earth.rooms), false)
        walk(kids[1], earth.frame.target, false)
        return
      }
      const yinBoxes = op === '⿻' && !(node.note && !isTrivialOverlayModifier(parseOverlayModifier(node.note))) && (this.yinPierceBoxes(kids, region) ?? this.shangPierceBoxes(kids, region) ?? this.jiuJiongPierceBoxes(kids, region))
      if (yinBoxes) {
        kids.forEach((kid, i) => walk(kid, yinBoxes[i], false))
        return
      }
      const shangJiong = op === '⿵' && !node.note ? this.shangJiongPenetrateBoxes(kids, region) : null
      if (shangJiong) {
        walk(kids[0], shangJiong[0], false)
        walk(kids[1][1], shangJiong[1][0], false)
        walk(kids[1][2], shangJiong[1][1], false)
        return
      }
      const min = this.minFrameBoxes(node, region)
      if (min) {
        min.forEach(([child, box]) => walk(child, box, false))
        return
      }
      const renGun = this.renGunBoxes(node, region)
      if (renGun) {
        kids.forEach((kid, i) => walk(kid, renGun.boxes[i], false))
        return
      }
      if (op === '⿴' && kids.length === 2 && kids[0] === '囗' && isKanaStack(kids[1])) {
        const useLearned = this.hosted && this.layout && this.hasHosts(op, kids) && atRoot && this.layout.ops.includes(op)
        const boxes = useLearned ? this.learnedBoxes(op, kids, null) : null
        const outerBox = boxes ? boxes[0] : region
        const frameOf = useLearned ? this.face : region
        const host = useLearned ? this.host(op, 0, kids[0], [kids[1]], outerBox, true) : null
        const glyph = host ? null : this.glyph(kids[0])
        const outer = host ? [placed(host.piece, host.piece.box, outerBox, this.ink(host.record.h), `learned ${host.record.h}`)]
          : glyph ? [this.place(glyph, outerBox, this.ink(kids[0]), `glyph ${kids[0]}`)] : null
        const cavity = outer ? this.singleClosedCavity(outer, frameOf) : null
        if (cavity) {
          walk(kids[0], outerBox, false)
          walk(kids[1], shrunk(cavity, 0.90), false)
          return
        }
      }
      if (kids.length === 2 && this.hosted && this.layout && this.hasHosts(op, kids) && (atRoot ? this.layout.ops.includes(op) : op === '⿰' || op === '⿱')) {
        let boxes = this.predict(op, kids.map(kid => this.normalizeRepeatedGrids(this.normalizeRequestedEnclosures(kid))))
        if (!atRoot) { const frame = union(boxes); boxes = boxes.map(b => mapped(b, frame, region)) }
        if (boxes.every(b => b[2] > b[0] && b[3] > b[1])) { kids.forEach((kid, i) => walk(kid, boxes[i], false)); return }
      }
      if (op in this.AXIS) {
        const axis = this.AXIS[op], lo = region[axis], span = (region[axis + 2] - lo) / kids.length
        kids.forEach((kid, i) => {
          const box = region.slice(), k = axis ? kids.length - 1 - i : i
          box[axis] = lo + k * span
          box[axis + 2] = lo + (k + 1) * span
          // A short stack in a tall column of a ⿲ takes the top of its column, as `shares` draws it.
          walk(kid, (op === '⿲' && axis === 0 ? this.shortStackBox(kid, box) : null) ?? box, false)
        })
      } else if (this.splitsFrame(op, kids)) {
        // The room between the halves, as `splitFrame` draws it.
        walk(kids[0], region, false)
        walk(kids[1], this.frameHalves(this.splitFrameGlyph(kids[0]), kids[0], region).room, false)
      } else if (this.INSIDE[op]) {
        walk(kids[0], region, false)
        const [x0, y0, x1, y1] = this.INSIDE[op], w = region[2] - region[0], h = region[3] - region[1]
        walk(kids[1], [region[0] + x0 * w, region[1] + y0 * h, region[0] + x1 * w, region[1] + y1 * h], false)
      } else if (op === ROTATE && node.note) {
        const angle = turnAngle(node.note), from = out.length
        walk(kids[0], turnedRoom(region, angle), atRoot)
        const turn = turnInto(region, angle, out.slice(from).map(leaf => leaf.box))
        for (const leaf of out.slice(from)) leaf.box = leaf.empty ? slotOf(turn, leaf.box) : boxOf(turn, leaf.box)
      } else if (op === MIRROR || op === ROTATE) {
        // About the region's centre, as `flipped` draws it: ⿾ mirrors each box, ⿿ turns it half round.
        const from = out.length
        walk(kids[0], region, atRoot)
        for (const leaf of out.slice(from)) {
          const [x0, y0, x1, y1] = leaf.box, turned = op === ROTATE
          leaf.box = [region[0] + region[2] - x1, turned ? region[1] + region[3] - y1 : y0, region[0] + region[2] - x0, turned ? region[1] + region[3] - y0 : y1]
        }
      } else kids.forEach(kid => walk(kid, region, false))
    }
    let index = 0
    const numberSlots = node => node === EMPTY ? `${EMPTY}${index++}` : Array.isArray(node) ? mapOperands(node, numberSlots) : node
    const tree = this.normalizeMianTu(this.parse(sequence))
    walk(this.normalizeYan(this.cancelTransforms(this.carSlots.length ? numberSlots(tree) : tree)), this.face.slice(), true)
    return out
  }

  /** An empty slot's placeholder: no ink, in the box its node gives it, with the slot's number. */
  placeholder(node, region) {
    return { ...placed(makePart([], region.slice()), region.slice(), region.slice(), 0, 'empty'), empty: Number(node.slice(1)) }
  }

  /** An unhandled PUA character's placeholder: no ink, in the box its node gives it. */
  puaPlaceholder(node, region) {
    return { ...placed(makePart([], region.slice()), region.slice(), region.slice(), 0, `pua ${node}`), pua: node, fixed: true }
  }

  /** A blank space operand: no ink, in the box its node gives it. */
  spacePlaceholder(node, region) {
    return { ...placed(makePart([], region.slice()), region.slice(), region.slice(), 0, 'space'), space: node, fixed: true }
  }

  /** The forms the export lists for `part` in `place`, without its base's form there (`siblingForm`).
   *  @param {string} part @param {string} place @returns {string[]} */
  formsIn(part, place) {
    return (this.rec(part, false)?.a?.[place] ?? []).filter((/** @type {string} */ form) => !siblingForm(part, form, place))
  }

  /** Preferred host keys: try a spelled-out sequence's literal key before its contracted
   *  character (matching Python's `alternatives`: 𬞑 indexes ⿰口南 under ⿰口南). */
  alternatives(node, place) {
    const key = this.renderKey(node), raw = Array.isArray(node) ? keyOf(node) : key
    const out = raw !== key ? [raw, key] : [key]
    const pk = partKey(key)
    if (pk !== key && !out.includes(pk)) out.push(pk)
    for (const part of pk === key ? [key] : [key, pk]) {
      for (const form of this.formsIn(part, place)) if (!out.includes(form)) out.push(form)
    }
    return out
  }

  /** The host pieces of `written` in `place`; with `uncut`, also the entries the export lists without
   *  a piece, which the composer weighs before finding it cannot cut them; with `borrowed` false, no
   *  other place's cuts. */
  hostsOf(written, place, uncut = false, borrowed = true) {
    if (written.includes(EMPTY)) return []
    written = Composer.NUMBERED_EQUIVALENTS.get(written) ?? written
    // A cut names the part, not which of its shapes the host draws, so a variation sequence takes none.
    if (this.variantRecord(written)) return []
    // A host whose glyph draws the other UCV form of a part (𥢾 drawing 熏 for 𤋱, 黙 drawing 黑 for 里) lends none.
    const named = hasUcvForms(this.fontStyle) ? namedForms(written, true) : new Map()
    const ownForm = (/** @type {any[]} */ hosts) => named.size ? hosts.filter(h => !formToSwap(this.fontStyle, h.h, named)) : hosts
    let list = ownForm(this.data.hosts(written, place))
    // A face that cannot draw the component itself takes one of its other places' cuts before any
    // fallback glyph: Zhuque Fangsong's 善 holds 䒑 in its middle but the export cannot cut it clean,
    // while its 立 holds one at the bottom that it can.
    if (borrowed && ownFormsOnly(this.fontStyle) && !this.own(written) && !list.some(h => this.cutOf(h))) {
      const axis = PLACE_AXIS[place]
      for (const other of this.data.places(written)) {
        if (other !== place && PLACE_AXIS[other] === axis) list = list.concat(ownForm(this.data.hosts(written, other)))
      }
    }
    // Woodblock 齋 fuses 示's stem into 齊's lower frame contour; fall through to 齎.
    if (written === '齊' && (this.data.manifest?.style ?? this.fontStyle) === 'woodblock') {
      list = list.filter(h => h.h !== '齋')
    }
    // 𥩚 (U+25A5A) draws 玄 (with final dot 丶) in every face, never the Kangxi taboo form 𤣥.
    if (written.includes('𤣥')) {
      list = list.filter(h => h.h !== '𥩚')
    }
    // 䏕 holds 王 in its J form only; Sans and Serif draw 壬, as in its G, K and T forms.
    if (written === '王' && (this.fontStyle === 'sans' || this.fontStyle === 'serif')) {
      list = list.filter(h => h.h !== '䏕')
    }
    // TW-Kai simplified 门 host cuts pair with traditional 門 inner boxes; use REGULAR_MEN (闸) instead.
    if (written === '门' && place === '⿵0' && (this.fontStyle === 'regular' || this.data.manifest?.style === 'kaisho')) {
      return []
    }
    // Older or mixed exports can hold host lists keyed by a J/K stacked-deer sequence
    // (e.g. R\t⿱鹿米 → 攗, 𢥐) whose cuts are enclosing ⿸鹿 glyphs. Check both the key and
    // its enclosing ⿸鹿 twin so rebuilt exports (without the obsolete stacked e entry) filter too.
    if (written.includes('⿱鹿')) {
      const target = this.lookupIdentity(written)?.e ?? this.lookupIdentity(written.replaceAll('⿱鹿', '⿸鹿'))?.e
      if (target && ENCLOSED_DEER.has(target)) return []
    }
    // ENCLOSED_DEER characters draw enclosing ⿸鹿 frames even when older exports index their
    // parts under T (鹿) and B (米, 几, …). Exclude them from stacked T/B host lists so stacked
    // compositions like ⿱鹿金 and ⿱鹿米 use genuine stacked cuts (麤, 麓, 粟, …).
    if (place === 'T' || place === 'B') {
      list = list.filter(h => !ENCLOSED_DEER.has(h.h))
    }
    // Regional fonts such as TW-Kai draw enclosing 鹿 frames even when indexed under T,
    // so their cut overlaps the lower slot by ~38–48% of its height. Reject enclosing-depth 鹿 T
    // cuts so stacked ⿱鹿… falls back to a compact stacked cut instead of crushing 鹿's body.
    if (written === '鹿' && place === 'T') {
      list = list.filter(h => {
        const cut = this.cutOf(h)
        if (!cut || typeof h.g !== 'number') return true
        const cutH = cut.box[3] - cut.box[1]
        return !(cutH > 0 && h.g < -0.3 * cutH)
      })
    }
    // Variant witness guard: reject host cuts whose contour count cannot match a split/inward part
    // (e.g. a 1-contour connected 艹 cut from 𬵴 or 𦆇 indexed under 卝).
    const minContours = MIN_VARIANT_CONTOURS.get(written)
    if (minContours !== undefined) {
      list = list.filter(h => {
        const cut = this.cutOf(h)
        return !cut || cut.count >= minContours
      })
    }
    // Its dots are looked for when a piece is read: a cut with fewer outlines than the fullest of
    // the part's cuts may have left some to its neighbour.
    const dotted = DOTTED_PARTS.get(written)
    if (dotted?.place === place) {
      const full = Math.max(0, ...list.map(h => h.k?.length ?? 0))
      for (const h of list) {
        if (!h.k || h._dots !== undefined) continue
        // Only in a host of two parts, where the one neighbour gives the dot up (`dottedBeside`).
        const missing = TWO_PART.has(h.op) && h.ok?.length === 1 ? full - h.k.length : 0
        Object.defineProperty(h, '_dots', { value: missing > 0 ? { ...dotted, missing } : null, enumerable: false })
      }
    }
    // Where a face lacks enough footed top-slot 儿 hosts (Noto Serif's 冏 is alone in T and needs
    // flat-儿 peers from 穴 = ⿱宀儿; TW-Kai's 冏, 詹 and 穴 draw 八), borrow flat footed 儿 cuts
    // from 穴 first, then compact own-face donors (鎫, 沿, 船, 鉛).
    if (written === '儿' && place === 'T') {
      const footedOwn = list.filter(h => h.v === 1 && !this.excluded(h.h) && this.cutOf(h) && this.hostErAgrees(h, '儿'))
      if (footedOwn.length < (this.C.TYPICAL_FEW ?? 3)) {
        const have = new Set(list.map(h => h.h))
        const cave = this.data.hosts('儿', 'B').filter(h =>
          h.v === 1 && !have.has(h.h) && !this.excluded(h.h) && h.op === '⿱'
          && (Array.isArray(h.ok) ? h.ok[0] : h.ok) === '宀'
          && this.cutOf(h) && this.hostErAgrees(h, '儿'))
        if (cave.length) list = list.concat(cave)
        if (!footedOwn.length && !cave.length) {
          const extra = []
          for (const donor of TOP_ER_DONORS) {
            if (this.excluded(donor.char) || !this.own(donor.char)) continue
            const glyph = this.glyph(donor.char)
            const cut = cutTopErDonor(glyph, donor.mode)
            if (!cut) continue
            const piece = cutContours(glyph, cut.indices, cut.box)
            if (!this.erAgreesIn(piece, '儿')) continue
            extra.push({
              c: true, d: 1, h: donor.char, i: 0, j: donor.j, ok: donor.ok, op: donor.op,
              r: 0, si: donor.ok.reduce((sum, s) => sum + this.ink(s), 0),
              v: 1, b: cut.box, k: cut.indices, wh: 0,
            })
          }
          if (extra.length) list = list.concat(extra)
        }
      }
    }
    return uncut ? list : list.filter(h => this.cutOf(h))
  }

  /** For a frame none of whose cuts is sound, its uncut hosts with what stays of their glyph when the
   *  strokes of the part they hold are taken out: Zhuque Fangsong joins 木 to 𢦏 in 栽 and 火 to 屵 in
   *  炭, which leaves these frames no cut of their own. Only the first few are read. */
  leftFrames(written, place) {
    const op = place.slice(0, -1), out = []
    if (!place.endsWith('0') || !(op in this.ENCLOSE)) return out
    const listed = this.hostsOf(written, place, true)
      .filter(h => h.v === 1 && !h.d && h.op === op && h.i === 0 && h.ok?.length === 1 && !this.cutOf(h))
    const stacked = this.stackedFrames(written, op)
    // The face's own glyph of such a stack is the frame itself, and is drawn as before.
    if (stacked.length && this.own(written) && !this.excluded(written)) return out
    for (const hosts of [stacked, listed]) {
      let read = 0
      for (const h of hosts) {
        if (this.excluded(h.h)) continue
        if (read++ === FRAMES_READ) break
        const key = `${place}\t${h.h}`
        if (!this.framesLeft.has(key)) this.framesLeft.set(key, this.frameLeft(h))
        const entry = this.framesLeft.get(key)
        if (entry && out.push(entry) === FRAMES_ENOUGH) break
      }
      if (out.length) break
    }
    return out
  }

  /** Of the frames hosts leave (`leftFrames`), the closest that opens as far as the box the part it holds
   *  is given: Fangsong 虎 leaves 虍 low over its 几, and 膚 leaves it open for a tall part like 言. */
  openFrame(op, children, box, held, region, isPlaced) {
    let best = null, most = 0
    for (const [, found] of this.ranked(op, 0, children[0], children.slice(1), box, isPlaced)) {
      if (!found.record.left || stretchOf(found.piece.box, box) > this.C.STRETCH) continue
      const room = this.room(op, [placed(found.piece, found.piece.box, box, this.ink(found.record.h), `learned ${found.record.h}`)], region)
      const share = room ? within(held, room) : 0
      if (share >= FRAME_OPEN) return found
      if (share > most) [best, most] = [found, share]
    }
    return best
  }

  /** The hosts that write a frame's head over the rest of it: 屵 is 山 over 厂, so 岸 (⿱山厈) and 崖 (⿱山厓)
   *  draw it round 干 and 圭. They come before the hosts listed for it, as 炭 draws 𠂇 below its 山. */
  stackedFrames(written, op) {
    const parsed = ch => { const s = this.sequenceOf(ch); try { return s ? this.parse(s) : null } catch { return null } }
    const frame = op in this.AXIS || op === '⿺' ? null : parsed(written)
    if (!Array.isArray(frame) || frame.length !== 3 || frame[0] !== '⿱' || frame.slice(1).some(n => typeof n !== 'string')) return []
    const out = []
    for (const h of this.hostsOf(frame[1], 'T', true, false)) {
      if (h.v !== 1 || h.d || h.op !== '⿱' || h.i !== 0 || h.ok?.length !== 1) continue
      const rest = parsed(h.ok[0])
      if (Array.isArray(rest) && rest.length === 3 && rest[0] === op && rest[1] === frame[2]) out.push({ ...h, op, ok: [keyOf(rest[2])], pc: undefined })
    }
    return out
  }

  /** A host's entry with what stays of its glyph without the part it holds (`left`), or null where the
   *  export did not name the part in it. */
  frameLeft(h) {
    const glyph = this.glyph(h.h), kept = glyph && this.keptWithout(h.h, h.ok[0])
    if (!kept) return null
    const part = derived(glyph, kept), box = tightBox(part)
    return { ...h, b: box, fr: tightBox(glyph), wh: 1, g: 0, left: { ...part, box } }
  }

  /** Whether the export lists a host for a node's operands in their places. An export that names
   *  its host places (`files.hosts.places`) can carry some operands only; a node without a list
   *  takes the plain shares. An export without the list is taken to cover what it carries. */
  hasHosts(op, children) {
    if (!this.hosted) return false
    const places = this.data.manifest.files?.hosts?.places
    if (!places) return true
    return children.some((child, i) => places.includes(`${this.slot(op, i)}\t${tianLength(child) ? '天' : this.renderKey(child)}`))
  }

  /** What a host entry's cut is known by before its outlines are read: its box and its contour
   *  count; null for an entry the composer could not cut. An entry carries its piece's outlines
   *  (`p`), or the indices of the host glyph's contours it keeps (`k`). */
  cutOf(h) {
    // What a host leaves is read from its own glyph, whatever the export cut from it.
    if (h.left) return { box: h.b, count: h.left.contours.length }
    // A cut only a parity drawing made, under its exclusion, is no cut for a sequence typed whole.
    if (h.pc && !this.exclude.size) return null
    if (h.p) return { box: h.b, count: h.p.length }
    if (h.k) return { box: h.b, count: h.k.length }
    return null
  }

  /** A host entry's piece: its own outlines, or the contours it keeps of its host's glyph, read from
   *  the host's record when the piece is chosen. */
  pieceOf(h) {
    if (h.left) return h.left
    let piece = h.p ? partOf(h) : h._piece
    if (!piece) {
      // A character drawn as a component form (天 in Sans) has no glyph in its own record, and the
      // cut names contours of the font's.
      let glyph = this.glyph(h.h)
      if (!glyph) {
        const own = this.data.rec(h.h)?.G
        if (own) glyph = partOf(own)
      }
      if (!glyph) return makePart([], h.b.slice())
      const dots = h._dots ? strayDots(glyph, h, h._dots) : [], beside = dots.length ? null : dottedBeside(h)
      const lent = beside ? this.lentDots(h, glyph, beside) : []
      // The box stays the cut's, which is where the layout expects the part.
      piece = cutContours(glyph, [...h.k.filter(i => !lent.includes(i)), ...dots], h.b.slice())
      // Kureedo's fourth 魚 dot touches 辶 in 鰱, so its whole-contour fish cut loses the dot.
      if (this.fontStyle === 'pen-writing' && h.h === '鰱' && h.k.join(',') === '0,3,6,7,8,10,4,9,12'
        && outlineDigest(this.glyphRecord('鰱').p) === '46d78f68e7dac1e202a1ecb331bbd475926aafd303871dc1eee108dc9c75827f') {
        const dot = contourSections(glyph.contours, [2, 69, 81])
        piece.withFishDot = { ...piece, contours: [...piece.contours, dot] }
      }
      Object.defineProperty(h, '_piece', { value: piece, enumerable: false })
    }
    // A piece cut along KanjiVG's groups, which a drawing using it credits.
    if (h.kv && !piece.kv) Object.defineProperty(piece, 'kv', { value: true, enumerable: false })
    return piece
  }

  /** The contours in a host entry's cut that are dots of the dotted part beside it. */
  lentDots(h, glyph, { part, place }) {
    const beside = this.hostsOf(part, place).find(o => o.h === h.h && o.d === h.d && o.k)
    return beside?._dots ? strayDots(glyph, beside, beside._dots).filter(i => h.k.includes(i)) : []
  }

  finishPenParts(parts) {
    finishGrassTang(parts, this)
    // Restore the shared stroke after spacing and weight have used the original host metrics.
    for (const p of parts) if (p.part.withFishDot) p.part = p.part.withFishDot
  }

  /** A ranked host as the callers take it: the entry, and its piece read when first asked for. */
  chosen(h) {
    const self = this
    return { record: h, get piece() { return self.pieceOf(h) } }
  }

  /** The parts drawing `node` in `region`, with the correction its description carries, where the
   *  component is one the font cuts wrong (`COMPONENT_FIXES`). */
  node(node, region, atRoot = false, sideBySide = false) {
    const ticked = this.headTick(node, region)
    if (ticked) return ticked
    const fallen = !this.hosted || this.fallen.has(node) || this.excluded('丿') || this.excluded('㇒') || this.forced('丿') || this.forced('㇒')
      ? null : fallingTop(node, child => isStroke(unwrapVariant(child)))
    if (fallen && (node[1] === '㇒' || this.glyph('㇒'))) {
      this.fallen.add(fallen)
      const parts = this.node(fallen, region, atRoot, sideBySide)
      seatFallingTop(parts, fallen, this.cutStroke(FALLING_TOP), this.ink('㇒'))
      return parts
    }
    const reviewed = this.reviewedParts(keyOf(node), region, atRoot)
    if (reviewed) return reviewed
    const ge = woodblockGeParts(this, keyOf(node), region)
    if (ge) return ge
    const dotted = isDottedHe(node)
    const pair = dotted ? fangsongDottedHe(this, region, atRoot) : null
    const parts = pair ?? geFrameParts(this, keyOf(node), region) ?? this.constructed(node, region, atRoot) ?? componentFix(keyOf(node), this.drawNode(node, region, atRoot, sideBySide), this, region)
    if (dotted) markDottedHe(parts, this)
    // An operand drawn from several pieces is still one leaf: how they number the operands of its own
    // description says nothing of the one written.
    if (this.separate && typeof node === 'string') parts.forEach((part, i) => {
      if (i) part.sameLeaf = true
      for (const name of ['rccGroup', 'rccLeaf', 'rccLeafCount', 'leafParts', 'leafSpan']) delete part[name]
    })
    if (this.fontStyle === 'pen-writing' && isGrassTang(keyOf(node))) return markGrassTang(parts, keyOf(node))
    if (checkedHook(node)) markHook(this, node, parts)
    fitBareHookRow(this, node, parts)
    if (Array.isArray(node) && node[0] === '⿺' && node[1] !== '乚' && !node.note && DOTS.has(node[2]) && parts.length > 1) {
      const own = this.excluded(node[2]) ? null : this.glyph(node[2])
      if (own?.contours?.length) seatLoneDot(parts, own, tightBox(own), drawnBox, region ?? this.face, this.ink(node[2]), !brushFace(this.fontStyle))
    }
    return parts
  }

  /** The parts a nested construct draws `node` with in `region`: null for a description that is no
   *  such construct, and for one left to the composer, where a glyph it is drawn from is excluded or
   *  missing or the export draws another. */
  constructed(node, region, atRoot = false) {
    const construct = CONSTRUCTS[keyOf(node)]
    if (!construct?.nested) return null
    const hosts = constructHosts(construct)
    if ([...hosts].some(host => this.excluded(host))) return null
    const parts = constructParts(construct, [], Object.fromEntries([...hosts].map(host => [host, this.glyphRecord(host)])), region, atRoot)
    return parts.length ? parts : null
  }

  fitMetricKeInterior(parts, tree) {
    const style = this.fontStyle
    const seat = metricKeSeat(tree, style, parts[0])
    if (!seat || parts.length < 2) return
    const inner = parts.slice(1)
    const bounds = union(inner.map(drawnBox))
    for (const p of inner) p.target = targetFor(p, mapped(drawnBox(p), bounds, seat))

    // Fit the face's own strokes before measuring them. Contextual cuts from
    // unrelated hosts can carry very different weights into the same 克 opening.
    if (style !== 'regular' && style !== 'serif' && !(style === 'fangsong' && tree[2] === '意')) return
    const char = tree[2]
    if (typeof char === 'string' && !this.excluded(char) && !this.forced(char)) {
      const glyph = this.drawnGlyph(char, true)
      if (glyph) {
        const native = placed(glyph, tightBox(glyph), seat, this.ink(char), `glyph ${char}`)
        if (glyph.fixed) native.fixed = true
        if (inner[0].leaf !== undefined) native.leaf = inner[0].leaf
        parts.splice(1, inner.length, native)
      }
    }
    if (this.partial) return
    const group = [{ ...parts[0], fixed: true }, ...parts.slice(1)]
    if (this.weighted) this.balance(group)
    else if (this.staticFace) this.staticBalance(group)
  }

  /** A narrow borrowed cut of 口 or 日 may have been stretched already. Use
   * the leaf's native proportions when fitting it in the space taken by 百. */
  baiSeat(inner, room) {
    const operand = unflippedOperand(inner)
    const flipped = operand !== inner
    inner = operand
    const width = room[2] - room[0], height = room[3] - room[1]
    const narrow = Math.max(0, Math.min(1, (0.72 - width / height) / 0.18))
    if ((inner === '呂' && !this.excluded(inner)) || keyOf(inner) === '⿱口口') {
      if (this.fontStyle === 'regular') {
        return [room[0], room[1] + height * (narrow * 0.16 + (flipped ? 0.12 : 0)), room[2] + width * 0.045, room[3] + height * 0.25]
      }
      // Keep the height of the two mouths and lower them towards the foot.
      // Inset the lower right corner so its serif clears the upturned hook.
      return [room[0] + width * ((flipped ? 0.09 : 0.07) + narrow * 0.09), room[1] - height * (flipped ? 0.10 : 0.18),
        room[2] - width * 0.035, room[3] + height * 0.22]
    }
    if ((inner !== '口' && inner !== '日') || this.excluded(inner)) return null
    const own = this.glyph(inner)
    if (!own) return null
    const seat = fitted(tightBox(own), room, 1.12)
    if (this.fontStyle === 'serif' && (inner === '口' || inner === '日')) {
      // Use the space beside the crossbar as well as the opening above the
      // foot. 日 has a middle horizontal and needs the taller of the two seats.
      // Nested cells retain stroke weight as they narrow. Their crossbar
      // needs a larger share of the opening to clear the left upright.
      const leftInset = Math.max(width * 0.030, Math.min(width * 0.14, (430 - width) * 0.20))
      return [room[0] + leftInset, room[1] - height * (inner === '日' ? 0.13 : 0.09),
        room[2] - width * 0.035, room[3] + height * (inner === '日' ? 0.245 : 0.175)]
    }
    if (this.fontStyle === 'regular' && inner === '口') {
      return [seat[0], room[1] + height * 0.055, seat[2], room[1] + height * 0.88]
    }
    if (this.fontStyle === 'regular' && inner === '日') {
      // As 克 narrows in a column, fitting 日 by width would also shorten it.
      if (narrow) return [room[0] - width * 0.03 * narrow, room[1] - height * 0.13 * narrow, room[2] - width * 0.04 * narrow,
        room[3] + height * 0.065 * narrow]
    }
    return seat
  }

  /** The right-side 口 of TW-Kai 加 is slightly taller than wide. */
  baiMouth(inner, target) {
    if (this.fontStyle !== 'regular' || unflippedOperand(inner) !== '口' || this.excluded('口') || this.excluded('加')) return null
    const record = this.glyphRecord('加')
    if (!record || outlineDigest(record.p) !== '18f8376be5630db9a6c13a7423007a387914997469e59a097a3cc3ea228489ac') return null
    const glyph = partOf(record), mouth = derived(glyph, glyph.contours.slice(1, 3))
    return placed(mouth, tightBox(mouth), target, this.ink('加'), 'host 加')
  }

  counterInFrame(node, region, nested) {
    if (!Array.isArray(node) || node[0] !== '⿺') return null
    const outer = node[1], inner = unflippedOperand(node[2])
    const box = counterBox(outer, inner, nested, this.fontStyle)
    if (!box || this.excluded(inner)) return null
    if (outer === '毛' && node[2] !== inner) {
      // Flipping the counter brings its broad corners beside the crossbars and hook.
      box[0] += 0.04
      box[1] += 0.04
      box[2] -= 0.04
    }
    const enclosure = this.lowerLeftFrame(node, region, counterFrames[outer])
    if (!enclosure) return null
    let glyph = this.glyph(inner), donor = inner
    if (this.fontStyle === 'fangsong' && inner === '罒') {
      const record = !this.excluded('罡') && this.glyphRecord('罡')
      if (!record || outlineDigest(record.p) !== 'ebabf3a9b7e3e1f9d6da96fe2d690b010776824a8dacf681fbc9bac6e9842c92') return null
      const source = partOf(record)
      glyph = derived(source, source.contours.slice(1, 5))
      donor = '罡'
    }
    if (!glyph) return null
    const frame = enclosure.frame
    if (outer === '爪') {
      if (!(nested && inner === '日')) frame.part = clawAroundCounter(frame, this.fontStyle)
      // Automatic emboldening in narrow columns can join the two uprights.
      frame.weightLimit = [0.16, this.fontStyle === 'fangsong' ? 0.16 : 1]
    }
    const target = mapped(box, [0, 0, 1, 1], frame.target)
    if (outer === '尢' && node[2] !== inner) {
      // A reflected corner can meet the upturned tip of the brush hook.
      const inset = this.fontStyle === 'regular' ? (nested ? 0.06 : 0.03)
        : this.fontStyle === 'fangsong' ? (nested ? 0.04 : 0.02) : 0
      target[2] -= inset * (frame.target[2] - frame.target[0])
    }
    if (outer === '米' && inner === '罒') {
      // Slide the net past the crossbar. When space runs short, scale 米
      // uniformly about the net's midline and preserve the net's height.
      const flipped = node[2] !== inner
      const clearance = {
        sans: flipped ? 0.105 : 0.075,
        serif: frame.origin === 'host 米' ? 0 : 0.115,
        fangsong: 0.095,
        regular: 0,
        'pen-writing': flipped ? 0.065 : 0.025,
        woodblock: 0.08,
      }
      const shift = (clearance[this.fontStyle] ?? 0.115) * (frame.target[2] - frame.target[0])
      const left = frame.target[0], right = Math.max(frame.target[2], target[2] + shift)
      const scale = Math.min(1, (region[2] - region[0]) / (right - left))
      const start = Math.max(region[0], Math.min(left, region[2] - (right - left) * scale))
      const mid = (target[1] + target[3]) / 2
      for (const i of [0, 2]) {
        frame.target[i] = start + (frame.target[i] - left) * scale
        target[i] = start + (target[i] + shift - left) * scale
      }
      for (const i of [1, 3]) frame.target[i] = mid + (frame.target[i] - mid) * scale
      const radius = this.fontStyle === 'fangsong' ? 4 : this.fontStyle === 'pen-writing' ? 2 : 0
      if (radius && nested && region[2] - region[0] < region[3] - region[1]) {
        frame.part = derived(frame.part, frame.part.contours.map(c => strengthenRiceStroke(c, radius)), frame.source)
      }
    }
    // The wider bottom mouth of 呂 faces the crossbar when rotated.
    if (inner === '呂' && node[2] !== inner) target[0] += 0.045 * (frame.target[2] - frame.target[0])
    const counter = placed(glyph, tightBox(glyph), target, this.ink(donor), donor === inner ? `glyph ${inner}` : `host ${donor}`)
    for (let operand = node[2]; operand !== inner; operand = operand[1]) {
      counter.flips ??= []
      counter.flips.push({ x: true, y: operand[0] === ROTATE, about: centre(target) })
    }
    if (this.fontStyle === 'pen-writing' && (outer === '米' || inner === '口')) {
      // Kureedo's synthetic heavy master grows inward. Moving in the opposite
      // direction adds ink to the uprights and the strokes between them.
      counter.weight = [-0.32, -0.32]
      counter.fixed = true
    } else if (this.fontStyle === 'fangsong' && outer === '米' && inner === '日') {
      // Fitting 日 by width thins its uprights more than its crossbars.
      // Match the upright weight of a 日 scaled uniformly to this height.
      counter.weight = [0.85, 0]
      counter.fixed = true
    }
    return [frame, counter]
  }

  /** The enclosed form of 首 keeps its native head, shoulder and eye together. */
  enclosedShou() {
    if (this.excluded('馗') || this.forced('馗')) return null
    const record = this.glyphRecord('馗')
    const indices = record?.ls?.首, frame = record?.ls?.九
    if (record?.v !== 1 || !indices?.length || !frame?.length) return null
    const glyph = partOf(record)
    if (glyph.contours.length !== indices.length + frame.length ||
        !glyph.contours.every((_, i) => indices.includes(i) !== frame.includes(i))) return null
    const part = derived(glyph, indices.map(i => glyph.contours[i]))
    const host = tightBox(glyph)
    return { part, heightShare: (part.box[3] - part.box[1]) / (host[3] - host[1]) }
  }

  /** When a lower-left enclosure (⿺) outer glyph has native ⿺0 hosts in the export without
   *  pre-cut contour indices (e.g. 风 in 飐/飓/飏/飕, 瓜 in 瓟/瓞/㼎, 尺 in 咫, 文 in 彣),
   *  geometrically separate the native outer frame (sweeping floor + left body contours matching
   *  the outer glyph's contour count) and its inner bay directly from a non-excluded ⿺0 host. */
  cutLowerLeftHost(node, region, atRoot) {
    if (!this.hosted || !Array.isArray(node) || node.note || node[0] !== '⿺') return null
    const outer = node[1]
    if (typeof outer !== 'string' || this.excluded(outer) || this.forced(outer)) return null
    const enc = this.bySequence(keyOf(node))
    if (enc && !this.excluded(enc)) return null
    // A host whose ⿺ is nested (𫁽 ⿱𥫗⿺尺八) draws more than the enclosure: only a whole ⿺ is cut.
    const hosts = this.hostsOf(outer, '⿺0', true).filter(h => !h.d && !this.excluded(h.h))
    if (!hosts.length) return null
    if (this.host('⿺', 0, outer, [node[2]], region)?.record?.op === '⿺') return null
    const own = this.glyph(outer)
    if (!own?.contours?.length) return null
    // A glyph whose foot sweeps under the part by itself (見, 堯) makes the frame from its own ink.
    const middle = (region[0] + region[2]) / 2
    if (sweptPart(placed(own, own.box, region, 0, outer), middle - this.C.FACING[0], this.C, this.tailForm(outer))) return null
    return this.cutSweptFrame(own, hosts, region, atRoot)
  }

  /** The frame and the bay of the whole ⿺ among `hosts` that leaves its inner part the most room,
   *  taken from the host's own outline: the stroke that runs under the part, and the contours left of
   *  it. `edge` is the share of the width the host's inner part has to start beyond, and `merged` takes
   *  hosts that draw the frame in fewer contours than the glyph alone. */
  cutSweptFrame(own, hosts, region, atRoot, edge = 0.38, merged = false) {
    const need = own.contours.length
    let best = null
    for (const h of hosts.slice(0, 6)) {
      const host = this.glyph(h.h)
      if (!host?.contours?.length || (!merged && host.contours.length <= need)) continue
      const [hx0, hy0, hx1, hy1] = host.box
      const hw = hx1 - hx0, hh = hy1 - hy0
      if (!(hw > 0 && hh > 0)) continue
      const boxes = host.contours.map(c => pointsBox(c.light))
      const sweeps = boxes.map((b, i) => [b, i]).filter(([b]) =>
        b[2] >= hx1 - 0.12 * hw && b[1] <= hy0 + 0.10 * hh && (b[2] - b[0]) >= 0.40 * hw)
      if (sweeps.length !== 1) continue
      const splits = (left, inner) => {
        // A frame drawn as one contour (尢) has nothing left of the part but itself.
        const maxLeftCx = left.length ? Math.max(...left.map(x => x.cx)) : hx0
        const minInnerCx = Math.min(...inner.map(x => x.cx))
        if (maxLeftCx > hx0 + (edge < 0.38 ? 0.60 : 0.48) * hw || minInnerCx - maxLeftCx < 0.12 * hw) return false
        return !inner.some(x => x.b[0] < hx0 + edge * hw || x.b[1] < hy0 + 0.04 * hh)
      }
      const sweepIdx = sweeps[0][1]
      const others = boxes.map((b, i) => ({ i, b, cx: (b[0] + b[2]) / 2 })).filter(x => x.i !== sweepIdx)
      others.sort((a, b) => a.cx - b.cx)
      let left = others.slice(0, need - 1), inner = others.slice(need - 1)
      // A host can draw the frame's strokes joined (見 in 𧠕), which leaves fewer contours, its counters
      // among them: then what starts and ends on the left is the frame's.
      const parted = left.length === need - 1 && inner.length && splits(left, inner)
      if (!parted && merged) {
        left = others.filter(x => x.b[0] < hx0 + 0.30 * hw && x.b[2] <= hx0 + 0.48 * hw)
        // A counter goes with the stroke around it, wherever it stands. The control points of a curved
        // one can lie outside the stroke, so most of its points decide.
        const around = [sweepIdx, ...left.map(x => x.i)].map(i => host.contours[i].light)
        const held = (/** @type {number[]} */ light) => around.some(ring => {
          const within = light.filter((x, i) => !(i % 2) && inside([x, light[i + 1]], ring))
          return within.length > light.length / 4
        })
        // So does a stroke that ends short of the frame's own shoulder (the right dot of 光).
        const shoulder = Math.max(...around.map(ring => Math.max(...ring.filter((x, i) => !(i % 2) && ring[i + 1] > hy0 + 0.40 * hh))))
        left = others.filter(x => left.includes(x) || x.b[2] <= shoulder || held(host.contours[x.i].light))
        inner = others.filter(x => !left.includes(x))
      }
      if (!parted && !(merged && left.length < need - 1 && inner.length && splits(left, inner))) continue
      // A frame with ink in the bay has kept a stroke of the part inside: it rises over the bay, or
      // stands on the floor short of the hook. Clean floors reach 0.17 of the height at most, and
      // those with a stroke left on them 0.26 or more, in all six faces.
      if (edge < 0.38 && [sweepIdx, ...left.map(x => x.i)].some(k => {
        const { light } = host.contours[k]
        return light.some((v, i) => {
          if (i % 2) return false
          const x = (v - hx0) / hw, y = (light[i + 1] - hy0) / hh
          return y > 0.40 ? x > 0.62 : y > 0.20 && x > 0.52 && x < 0.86
        })
      })) continue
      const keep = new Set([sweepIdx, ...left.map(x => x.i)])
      const part = derived(host, host.contours.filter((_, i) => keep.has(i)))
      // A host that draws the frame in one half of itself (人 at the foot of 龰) lends none as tall as
      // the glyph.
      if (part.box[3] - part.box[1] < FRAME_HEIGHT * (own.box[3] - own.box[1])) continue
      const room = union(inner.map(x => x.b))
      const roomArea = (room[2] - room[0]) * (room[3] - room[1])
      if (!best || roomArea > best.roomArea) best = { host, h: h.h, part, room, roomArea }
    }
    if (!best) return null
    const frame = atRoot ? this.face : best.host.box
    const target = mapped(best.part.box, frame, region)
    const room = mapped(best.room, frame, region)
    return {
      parts: [placed(best.part, best.part.box, target, this.ink(best.h), `host ${best.h}`)],
      room,
    }
  }

  /** A hook frame pressed to `share` of its width, its stems brought to the width the font gives a
   *  part at that scale (`PART_STEMS`). Done before anything is seated in the bay, so clearances
   *  are measured from the stems that are drawn. */
  liftPressedStems(hook, share) {
    // `plain` draws every part at its own weight.
    if (!this.weighted && !this.staticFace) return hook
    const [light, heavy] = this.stem0[0], own = hook.part.contours[0]?.width?.[0] ?? light
    const grownBy = Math.abs(heavy - light) / own
    if (!(grownBy > 0) || !(share > 0 && share < 1)) return hook
    const power = this.C.PART_STEMS?.[0] ?? PRESSED_STEM_POWER
    const lift = Math.min(this.C.WEIGHT_GROWTH ?? STATIC_WEIGHT, (share ** (power - 1) - 1) / grownBy)
    // A face whose contours wind the other way has its heavy master inside the light one.
    const ink = weight => raster([{ ...placed(hook.part, hook.part.box, hook.part.box, 1, ''), weight }], 64)
      .reduce((sum, value) => sum + value, 0)
    const growth = ink([1, 0]) - ink([0, 0])
    if (!growth) return hook
    return liftHookStems(hook, growth > 0 ? lift : -lift, share, lift * grownBy * own * share / 2)
  }

  /** Select a verified low hook only after the face's contextual forms have had priority. */
  hookFrame(node, region, atRoot) {
    if (this.measuringHookInk) return null
    if (!Array.isArray(node) || node.note || node[0] !== '⿺') return null
    const [, outer] = node
    const explicit = Array.isArray(outer)
    const stacked = explicit ? stackOverFoot(outer) : null
    if (explicit && !stacked) return null
    if (!explicit && (this.excluded(outer) || this.forced(outer) || lowerLeftFrames.has(outer) ||
        outer === '几' || outer === '乙' || outer === '木' || outer === '爪' || ENCLOSURE_TAILS[outer] || enclosureEntry('⿺', outer, this.fontStyle))) return null
    // The face's own cuts of the frame serve where there are enough to choose from; a few come after a
    // whole native frame, and before a pressed one.
    const learned = explicit || outer === '乚' || !this.hosted ? 0 : this.hostsOf(outer, '⿺0', true)
      .filter(h => !this.excluded(h.h) && !h.ok?.every(o => DOTS.has(o)) && this.cutOf(h)).length
    if (learned > FEW_CUTS) return null
    // An encoded character is drawn whole, unless its parts are wanted apart. A dot (尤) fills no bay.
    const whole = this.bySequence(keyOf(node))
    if (whole && (!this.separate || DOTS.has(node[2]))) return null
    // Resolve the face's own stroke cuts (or atomic native component form, e.g. Regular/Fangsong 𲋄)
    // before considering a fallback outline. For ⿺𲋄X, lift the sweeping-floor 半包圍 frame directly
    // from native 𫗀 (falling back to 𫖿) so Sans/Serif/Woodblock/Pen-writing also sweep underneath
    // the inner operand instead of using standalone 𲋄's short tick.
    const openStem = outer === '乚' && this.ruleOn('bare-hook-layout')
    let u322c4Frame = null
    if (!explicit && outer === '𲋄') {
      for (const donor of ['𫗀', '𫖿', '𫖼']) {
        if (this.excluded(donor)) continue
        const host = this.glyph(donor)
        if (!host?.contours?.length) continue
        const [x0, y0, x1, y1] = host.box
        const kept = host.contours.filter(c => {
          const b = pointsBox(c.light)
          return b[0] <= x0 + 0.10 * (x1 - x0) && b[1] <= y0 + 0.10 * (y1 - y0)
        })
        if (kept.length === 1 && kept.length < host.contours.length) {
          const part = derived(host, kept)
          if (hookFloor(part, true)) { u322c4Frame = part; break }
        }
      }
    }
    const declaredHook = !explicit && isAtomicForm(outer, this.fontStyle) ? this.declaredParts(outer, this.face)?.[0]?.part ?? null : null
    let glyph = explicit ? null : u322c4Frame ?? declaredHook ?? (outer === '乚' && !openStem ? this.glyph(outer)
      : this.drawnGlyph(outer) ?? this.borrowedGlyph(outer))
    let topCounts = []
    if (!glyph) {
      // Some exports omit both the outline and its identity. U+2155A is
      // recorded as ⿱夂見 (G,T) in data/vocab/han-ids.tsv.
      const sequence = explicit ? null : this.sequenceOf(outer) ?? (outer === '𡕚' ? '⿱夂見' : '')
      const stack = stacked ?? (([op, ...parts]) => op === '⿱' && parts.length === 2 ? parts : null)([...sequence])
      if (!stack?.every(ch => typeof ch === 'string' && !this.excluded(ch) && !this.forced(ch) && this.own(ch))) return null
      // A falling stroke at the head is the short tick of 鬼 over a frame such as 田, else the flat one of 千.
      const headed = explicit && fallingTop(['⿱', ...stack.slice(0, 2)], () => false)
      const ticked = headed && stack.length > 2 && this.takesTick(stack[1])
      const fall = headed ? this.cutStroke(ticked ? TICK : FALLING_TOP) : null
      const caps = stack.slice(0, -1).map((ch, i) => (i ? null : fall) ?? this.glyph(ch))
      const base = this.glyph(stack.at(-1))
      if (!hookFloor(base)) return null
      // One part keeps the width it has over the foot, two the places they have in a stack of their own.
      // A source without a layout seats them in even shares.
      const learnedSeats = explicit && this.layout ? this.learnedBoxes('⿱', caps.length > 1 ? stack.slice(0, -1) : stack, [0, 0, 1, 1]) : null
      const seats = !explicit ? undefined : caps.length > 1
        ? [...learnedSeats ?? [[0, 0.5, 1, 1], [0, 0, 1, 0.5]]]
        : (learnedSeats ?? [[0, 0, 1, 1]]).slice(0, 1).map(([x0, , x1]) => [x0, 0, x1, 1])
      if (fall) {
        seats[0] = [0.1, caps.length > 1 ? 0.75 : 0, 0.9, 1]
        if (caps.length > 1) seats[1] = [seats[1][0], 0, seats[1][2], 0.78]
        if (ticked) seats[0] = [0.42, 0.75, 0.62, 1]
      }
      glyph = stackedHookPart(caps, base, seats, fall && caps.length === 1 ? 0.8 : undefined)
      if (!glyph) return null
      topCounts = caps.map(cap => cap.contours.length)
    }
    // A native ⿺ of the same frame draws a shorter tip and a wider bay than the glyph alone.
    if (!explicit && this.hosted && node[2] !== '首' && outer !== '乚' && outer !== '𲋄' && hookFloor(glyph)) {
      // A host that encloses only a dot (尤) leaves no bay to seat a part in.
      const hosts = this.hostsOf(outer, '⿺0', true).filter(h => !h.d && !this.excluded(h.h) && !h.ok?.every(o => DOTS.has(o)))
      // A dense part takes a wider bay than a light one: the hosts nearest its ink come first.
      const inked = this.ink(node[2]), apart = h => Math.abs(Math.log((h.si || 1) / (inked || 1)))
      // The character's own drawing, where it is among them, is the frame itself.
      const nearest = hosts.map(h => ({ h, d: h.h === whole ? -1 : apart(h) })).sort((a, b) => a.d - b.d).map(x => x.h)
      // Of the three nearest hosts that can be cut, the one whose tip and stem let the part stand largest.
      let best = null, tried = 0
      for (const h of nearest.slice(0, 24)) {
        const native = this.cutSweptFrame(glyph, [h], region, atRoot, 0.30, true)
        if (!native) continue
        const seat = this.seatInNativeBay(node[2], outer, native, region)
        const size = (seat.room[2] - seat.room[0]) * (seat.room[3] - seat.room[1])
        if (!best || size > best.size * 1.02) best = { native, seat, size }
        if (h.h === whole) { tried = 3; break }
        if (++tried === 3) break
      }
      // One or two hosts are no choice either, and leave it to a cut the face exports.
      if (best && !(learned && tried < 3)) {
        return { parts: best.native.parts, openStem: false, weighs: Boolean(this.C.PART_STEMS), expanded: true,
          ...best.seat, previous: best.native.room }
      }
    }
    if (learned) return null
    const outerInk = partInk(glyph)
    const innerInk = node[2] === '首' ? 0 : this.ink(node[2])
    const bodyShare = outerInk > 0 && innerInk > 0
      ? Math.min(0.52, Math.max(0.39, outerInk / (outerInk + innerInk) + 0.07))
      : 0.52
    const stemOnly = openStem || Boolean(u322c4Frame)
    const pressed = hookFloor(glyph, stemOnly, bodyShare)
    if (!pressed) return null
    const hook = stemOnly ? pressed : this.liftPressedStems(pressed, bodyShare)
    // The inner part is weighted with the frame where the export states the stems its parts take.
    const weighs = !stemOnly && Boolean(this.C.PART_STEMS)
    const place = (part, char) => {
      const target = mapped(part.box, glyph.box, region)
      return { ...placed(part, part.box, target, partInk(part), `enclosing ${char}`), fixed: true,
        ...(openStem ? { sharedFrame: 'bare-hook-layout', balanceWeight: true } : {}) }
    }
    let taken = 0
    const parts = stacked ? stacked.map((ch, i) => {
      const from = taken
      taken = i < topCounts.length ? from + topCounts[i] : hook.part.contours.length
      return place(derived(hook.part, hook.part.contours.slice(from, taken)), ch)
    }) : [place(hook.part, outer)]
    let fullRoom = mapped(hook.room, glyph.box, region), room = fullRoom, counterFit = null
    const inner = typeof node[2] === 'string' && !this.forced(node[2]) && this.glyph(node[2])
    if (inner) {
      const ink = tightBox(inner), fit = fitted(ink, room, stacked && !isHookCounter(node[2]) ? STACK_STRETCH : 1.15)
      if (openStem && isHookCounter(node[2])) {
        const width = Math.min(fit[2] - fit[0], (region[2] - region[0]) * 0.60)
        const cx = (fit[0] + fit[2]) / 2
        fit[0] = cx - width / 2
        fit[2] = cx + width / 2
      }
      const seat = [fit[0], room[1], fit[2], room[1] + fit[3] - fit[1]]
      room = lowerHookSeat(hook.part, glyph.box, inner, ink, seat, region, hook.floor, openStem)
      if (node[2] !== '首' && !this.excluded(node[2])) {
        counterFit = openHookCounters(hook.part, glyph.box, inner, ink, room, region, node[2], this.fontStyle, openStem)
      }
    }
    if (atRoot && !hasSlot(node)) {
      const reference = this.hookInkBounds(node)
      if (reference) {
        const actual = union(groupRings(parts, 32).map(pointsBox))
        if (actual[2] > actual[0] && actual[3] > actual[1]) {
          for (const part of parts) part.target = mapped(part.target, actual, reference)
          fullRoom = mapped(fullRoom, actual, reference)
          room = mapped(room, actual, reference)
          region = mapped(region, actual, reference)
        }
      }
    }
    // Root ink restoration can scale the two axes differently. Place the
    // native donor after that remap so its head and eye keep their proportions.
    if (inner && node[2] === '首' && !this.excluded('首')) {
      const donor = this.enclosedShou()
      const fittedSeat = donor && fitHookDonor(hook.part, glyph.box, donor, room, region, outer, this.fontStyle)
      if (fittedSeat) {
        let part = donor.part
        if (this.fontStyle === 'pen-writing' && (outer === '龜' || outer === '亀')) {
          // Kureedo's inward master lightens the bars of 首 beside the dense turtle frame.
          part = derived(part, part.contours.map(c => ({
            ...c, light: c.light.map((v, i) => v + 0.14 * (c.heavy[i] - v)),
          })))
        }
        return { parts, room: fittedSeat, previous: room, openStem, weighs,
          counterFit: { part, source: part.box, origin: 'host 馗' } }
      }
    }
    if (counterFit) {
      const previous = room
      room = [room[0], room[1], room[2], room[3] + (room[3] - room[1]) * counterFit.factor]
      return { parts, room, previous, counterFit, openStem, weighs }
    }
    if (inner && !(openStem && isHookCounter(node[2])) && !this.excluded(node[2]) && (fullRoom[3] - Math.min(fullRoom[1], room[1])) > (room[3] - room[1]) * 1.08) {
      const baySeat = this.seatInHookBay(parts, hook, glyph.box, node[1], node[2], inner, fullRoom, room, region)
      if (baySeat) return { parts, ...baySeat, openStem, weighs }
    }
    return { parts, room, openStem, weighs }
  }

  /** Where a part stands in `bay`, the ink box of the part a native frame encloses. A single glyph
   *  fills it with its ink, as itself or as its cut from beside another part, whichever is bent less;
   *  any other part is given the bay as its cell. Both are cleared of the frame here, since the cells
   *  of an editable drawing are not refitted once weighted. */
  seatInNativeBay(child, outer, { parts, room: bay }, region) {
    const clear = seated => {
      const stroke = this.stem0[0][0]
      if (this.partial || !near(parts, seated, region, this.C.ROOM_MARGIN * stroke, SETTLE_SIZE)) return
      fitInside(parts, seated, region, 2 * stroke, this.C, { size: SETTLE_SIZE, room: bounds(seated), bounds: bay })
    }
    const own = typeof child === 'string' && !this.forced(child) && !this.excluded(child) && this.glyph(child)
    if (!own?.contours?.length) {
      const seated = this.node(child, bay), stood = bounds(seated)
      clear(seated)
      return { room: mapped(bay, stood, bounds(seated)) }
    }
    const choices = [{ part: own, origin: `glyph ${child}`, ink: this.ink(child) }]
    for (const op of ['⿺', '⿰']) {
      const found = this.host(op, 1, child, [outer], bay)
      if (found?.piece?.contours?.length) {
        choices.push({ part: found.piece, origin: `host ${found.record.h}`, ink: this.ink(found.record.h) })
      }
    }
    const scored = choices.map(c => ({ ...c, source: tightBox(c.part) })).map(c => ({ ...c, bent: stretchOf(c.source, bay) }))
    const { part, source, ink, origin } = scored.reduce((a, b) => b.bent < a.bent - 0.05 ? b : a)
    const seated = [placed(part, source, fitted(source, bay, this.C.STRETCH), ink, origin)]
    clear(seated)
    return { room: seated[0].target, counterFit: { part, source, ink, origin, weighed: true } }
  }

  /** Seat a non-counter inner operand inside the full vertical bay of a hook frame:
   *  1) a host cut proportioned for the bay, fitted within `STRETCH` and lowered toward the floor;
   *  2) its IDS description composed into the bay when standalone proportions would crush it;
   *  3) otherwise null to keep the 1.15 floor-pinned standalone seat. */
  seatInHookBay(frameParts, hook, frameBox, outer, child, own, fullRoom, floorRoom, region) {
    const bay = [fullRoom[0], Math.min(fullRoom[1], floorRoom[1]), fullRoom[2], fullRoom[3]]
    const candidates = []
    if (this.hosted) {
      for (const op of ['⿺', '⿰']) {
        const found = this.host(op, 1, child, [outer], bay)
        if (found?.piece?.contours?.length) candidates.push(found)
      }
    }
    if (candidates.length) {
      const scored = candidates.map(c => {
        const ink = tightBox(c.piece)
        return { c, ink, stretch: stretchOf(ink, bay) }
      }).sort((a, b) => a.stretch - b.stretch)
      const best = scored[0]
      const fit = fitted(best.ink, fullRoom, this.C.STRETCH)
      if ((fit[3] - fit[1]) > (floorRoom[3] - floorRoom[1]) * 1.05 || (bay[3] - bay[1]) > (floorRoom[3] - floorRoom[1]) * 1.12) {
        const seat = [fit[0], fullRoom[1], fit[2], fullRoom[1] + fit[3] - fit[1]]
        let seated = lowerHookSeat(hook.part, frameBox, best.c.piece, best.ink, seat, region, hook.floor)
        if (fullRoom[3] > seated[3] + 10) {
          const tallerBay = [seated[0], seated[1], seated[2], fullRoom[3]]
          const tallFit = fitted(best.ink, tallerBay, this.C.STRETCH)
          const grown = [tallFit[0], seated[1], tallFit[2], seated[1] + tallFit[3] - tallFit[1]]
          const probe = [placed(best.c.piece, best.ink, grown, 0, `host ${best.c.record.h}`)]
          if (grown[3] > seated[3] + 5 && this.collide(frameParts, probe, region, 128) <= this.C.COLLIDE) {
            seated = grown
          }
        }
        if ((seated[3] - seated[1]) > (floorRoom[3] - floorRoom[1]) * 1.05) {
          return {
            room: seated,
            previous: floorRoom,
            counterFit: {
              part: best.c.piece,
              source: best.ink,
              origin: `host ${best.c.record.h}`,
              ink: this.ink(best.c.record.h),
            },
          }
        }
      }
    }
    if (!this.atomic(child) && stretchOf(own.box, bay) > this.C.STRETCH) {
      const sequence = this.sequenceOf(child)
      if (sequence) {
        try {
          if (Array.isArray(this.parse(sequence))) return { room: [floorRoom[0], bay[1], floorRoom[2], bay[3]], expanded: true }
        } catch {}
      }
    }
    return null
  }

  /** Keep the established root ink extent, including overshoot after stroke weighting.
   * A fresh composer isolates the ordinary layout's joints and weight adjustments.
   * The result is local to this loader pass, since more source shards can arrive. */
  hookInkBounds(node) {
    const key = keyOf(node)
    this.hookInkMeasurements ??= new Map()
    if (!this.hookInkMeasurements.has(key)) {
      const ordinary = new Composer(this.data, {
        face: this.face, fontStyle: this.fontStyle, exclude: this.exclude,
        keepBars: this.keepBars,
      })
      ordinary.measuringHookInk = true
      let bounds = null
      try {
        const baseline = ordinary.compose(key)
        if (baseline.length && baseline.every(part => part.empty === undefined && part.pua === undefined && part.space === undefined && !part.cut)) {
          const ink = union(groupRings(baseline, 32).map(pointsBox))
          if (ink.every(Number.isFinite) && ink[2] > ink[0] && ink[3] > ink[1]) bounds = ink
        }
      } catch (error) {
        if (!(error instanceof LookupError)) throw error
      }
      this.hookInkMeasurements.set(key, bounds)
    }
    return this.hookInkMeasurements.get(key)
  }

  /** Whether an enclosing lower-left operand has a usable native `⿺0` host library. */
  hasNativeLowerLeftHost(outer) {
    return outer === '走' && this.hosted && this.hostsOf(outer, '⿺0', true).some(h => !this.excluded(h.h) && this.cutOf(h))
  }

  /** Place the enclosing strokes and map their opening into the same cell. */
  lowerLeftFrame(node, region, counterEntry = null) {
    if (!Array.isArray(node) || node[0] !== '⿺' || !(counterEntry || lowerLeftFrames.has(node[1]) || brushClaw(node[1], this.fontStyle))) return null
    if (!counterEntry && this.hasNativeLowerLeftHost(node[1])) return null
    const cut = this.enclosureForm('⿺', node[1], counterEntry)
    if (!cut?.piece.held) return null
    const { piece } = cut
    const frame = this.place(piece, region, this.ink(cut.record.h), `host ${cut.record.h}`)
    return { frame, room: mapped(piece.held, frame.source, frame.target) }
  }

  /** Place a designed ⿹ halberd frame (戈, 戋, 㦮, 弋) and map its lower-left cavity into the cell. */
  rightTopFrame(node, region) {
    if (!Array.isArray(node) || node[0] !== '⿹' || !rightTopFrames.has(node[1])) return null
    const cut = this.enclosureForm('⿹', node[1])
    if (!cut?.piece.held) return null
    const { piece } = cut
    const frame = this.place(piece, region, this.ink(cut.record.h), `host ${cut.record.h}`)
    return { frame, room: mapped(piece.held, frame.source, frame.target) }
  }

  /** Reuse the 木 and the opening from the manuscript form. The dot in 术 sits
   * beside an ordinary 木 and keeps the export's existing glyph or layout. */
  woodFrame(node, region) {
    if (!Array.isArray(node) || node[0] !== '⿺' || node[1] !== '木' || node[2] === '丶' || this.excluded('木')) return null
    const parts = componentParts('⿰氵⿺木罒', undefined, this.fontStyle)
    if (!parts) return null
    const [, frame, net] = parts
    const bounds = union([frame.target, net.target])
    frame.target = mapped(frame.target, bounds, region)
    frame.origin = 'enclosing 木'
    const fallback = net.target.slice()
    fallback[3] = (fallback[3] + bounds[3]) / 2
    const opening = this.roomFromInk('⿺', [frame], region)
    return { frame, room: opening ?? mapped(fallback, bounds, region) }
  }

  /** Digest-pinned donor cuts for the wheat enclosure in Zhuque, TW-Kai and Nôm Na Tống.
   *  The cut catalogue carries each face's placement, decomposed stroke bodies and explicit weights. */
  wheatFaceParts(node, region) {
    if (node[0] !== '⿺' || keyOf(node) !== WHEAT_FACE || this.excluded('麺')) return null
    const frame = this.glyphRecord('麺')
    if (!frame) return null
    const digest = outlineDigest(frame.p)
    const cuts = Object.values(wheatFaceCuts).find(cuts => cuts.some(cut => cut.host === '麺' && cut.digest === digest))
    if (!cuts || cuts.some(cut => this.excluded(cut.host))) return null
    const records = Object.fromEntries(cuts.map(cut => [cut.host, this.glyphRecord(cut.host)]))
    const parts = constructParts({ host: '麺', cuts }, [], records, region)
    return parts.length ? parts : null
  }

  /** 吉祥如意: 陈坚, 2011-01-12 (https://news.fznews.com.cn/kjww/2011-1-12/2011112ql7wk9qCih23027.shtml).
   *  Sets top 士 (host 吉) directly over the shared 口 beside left-radical 女 (host 如), with
   *  lower wings 女 and 意, and a narrow, tall 祥 descending beneath the shared mouth. */
  auspiciousInscription(node, region) {
    if (!Array.isArray(node) || node[0] !== '⿳' || keyOf(node) !== '⿳士⿲女口意祥') return null
    const cells = [
      ['士', [0.30, 0.79, 0.70, 0.99]],
      ['女', [0.02, 0.43, 0.36, 0.75]],
      ['口', [0.39, 0.49, 0.61, 0.72]],
      ['意', [0.64, 0.42, 0.97, 0.78]],
      // 羊's stem is right of its glyph centre: this optical offset aligns it with 吉.
      ['祥', [0.15, 0.00, 0.68, 0.44]],
    ]
    if (cells.some(([ch]) => this.excluded(ch))) return null
    const emboldenByStyle = {
      sans: [[0.04, -0.06], [0.16, 0.06], [0.38, 0.26], [0.18, 0.04], [0.12, 0.08]],
      serif: [[0.10, 0.02], [0.18, 0.08], [0.44, 0.26], [0.20, 0.04], [0.16, 0.08]],
      fangsong: [[0.08, 0.04], [0.08, 0.04], [0.20, 0.14], [0.06, 0.02], [0.06, 0.04]],
      regular: [[0.04, 0.02], [0.06, 0.04], [0.14, 0.10], [0.04, 0.02], [0.04, 0.04]],
      'pen-writing': [[0.06, 0.04], [0.08, 0.04], [0.18, 0.12], [0.06, 0.02], [0.06, 0.04]],
      woodblock: [[0.04, 0.02], [0.06, 0.04], [0.14, 0.10], [0.04, 0.02], [0.04, 0.04]],
    }
    const embolden = emboldenByStyle[this.fontStyle] ?? emboldenByStyle.sans
    let frame = region
    if (this.face) {
      const fw = this.face[2] - this.face[0], fh = this.face[3] - this.face[1]
      const rw = region[2] - region[0], rh = region[3] - region[1]
      const leftInset = region[0] > this.face[0] + 0.02 * fw ? 0.05 * rw : 0
      const topInset = region[3] < this.face[3] - 0.02 * fh ? 0.05 * rh : 0
      if (leftInset || topInset) frame = [region[0] + leftInset, region[1], region[2], region[3] - topInset]
    }
    // These exports separate 礻 from 羊. Lift the short radical's foot while preserving
    // both masters and the full-height 羊; the last stem then makes the diamond's point.
    const shortRadicalContours = {
      'e1790d52f4670ecf50be07b3dd1c49d156d2ce4471fdab22e53344933fc321fc': [6, 7, 8, 9, 10],
      'd0ea6214f6d2c64c060297c585960b0f2351748d919f44b1660e2656df5b4c3c': [6, 7, 8, 9, 10],
      'c034b85001c05e44d066ab649510ed2e2ff25fe140869a69f0c9088c4a917a17': [1, 2],
      'b765606db0608d7d96b98e3f9d6abc8e9879bb0dc286dcd999b58883a112a08d': [0, 1],
      'f0f3e847c7d0b9f91baa65b4b07b3652c09b0441d09961eea06b70e3cf5ba516': [0, 3],
      'cc2ba2061a0c346fb15054a6d4cf1d2699ce4e1bd33a10bdca496be7b8801956': [0, 2],
    }
    const taperedAuspice = glyph => {
      const record = this.glyphRecord?.('祥')
      const indices = record?.p && shortRadicalContours[outlineDigest(record.p)]
      if (!indices) return glyph
      const lift = points => points.map((v, i) => i % 2 ? glyph.box[3] + (v - glyph.box[3]) * 0.76 : v)
      return derived(glyph, glyph.contours.map((c, i) => indices.includes(i)
        ? { ...c, light: lift(c.light), heavy: lift(c.heavy) } : c))
    }
    const parts = []
    for (let i = 0; i < cells.length; i++) {
      const [ch, box] = cells[i]
      const target = mapped(box, [0, 0, 1, 1], frame)
      const cut = (this.data || this._customHost)
        ? (ch === '士' && !this.excluded('吉') ? this.host('⿱', 0, '士', ['口'], target) : ch === '女' && !this.excluded('如') ? this.host('⿰', 0, '女', ['口'], target) : null)
        : null
      let base
      if (cut && !this.excluded(cut.record.h)) {
        base = placed(cut.piece, cut.piece.box, target, partInk(cut.piece), `host ${cut.record.h}`)
      } else {
        let glyph = this.glyph(ch)
        if (!glyph) return null
        if (ch === '祥') glyph = taperedAuspice(glyph)
        base = placed(glyph, glyph.box, target, partInk(glyph), `glyph ${ch}`)
      }
      const dir = growthDirection(base)
      const [ex, ey] = embolden[i]
      parts.push({ ...base, weight: [dir * ex, dir * ey], fixed: true })
    }
    return parts
  }

  /** Native brush drawings at the operand bounds recorded for a particular character. */
  referenceParts(node, region) {
    // The preview substitutes an empty slot for the color emoji. Its written identity
    // distinguishes this composition from a user-authored blank under 車.
    const carSlot = this.carSlots.length && Array.isArray(node) && node[0] === '⿱' &&
      node[1] === '車' && isEmpty(node[2]) && this.carSlots.includes(Number(node[2].slice(1)))
    const entry = referenceLayout(carSlot ? ['⿱', '車', '🚗'] : node, this.fontStyle)
    if (!entry || (entry.encoded && this.own(entry.encoded)) || node.slice(1).some(child => typeof child === 'string' && this.excluded(child))) return null
    const { cells, donors } = entry
    const cuts = donors && cells.map(([source, , , donorKey]) => {
      const donor = donors[donorKey ?? source]
      if (!donor) return donorKey ? null : undefined
      if (donor.parts) {
        const contours = []
        let reverse = false
        for (const piece of donor.parts) {
          if (this.excluded(piece.char)) return null
          const record = this.glyphRecord(piece.char)
          if (record?.v !== 1 || outlineDigest(record.p) !== piece.digest) return null
          const parent = partOf(record)
          if (!contours.length) reverse = parent.reverse
          const selected = derived(parent, piece.indices.map(k => parent.contours[k]))
          const from = selected.box, to = piece.box ?? from
          const sx = (to[2] - to[0]) / (from[2] - from[0]) || 1
          const sy = (to[3] - to[1]) / (from[3] - from[1]) || 1
          const fit = pts => {
            const out = new Float64Array(pts.length)
            for (let j = 0; j < pts.length; j += 2) {
              out[j] = to[0] + (pts[j] - from[0]) * sx
              out[j + 1] = to[1] + (pts[j + 1] - from[1]) * sy
            }
            return out
          }
          for (const c of selected.contours) contours.push({ ...c, light: fit(c.light), heavy: fit(c.heavy) })
        }
        const glyph = makePart(contours)
        glyph.reverse = reverse
        const chars = [...new Set(donor.parts.map(p => p.char))].join('')
        return {
          glyph,
          box: donor.box ? mapped(donor.box, EM_BOX, region) : null,
          origin: `${source} from ${chars}`,
        }
      }
      if (this.excluded(donor.char)) return null
      const record = this.glyphRecord(donor.char)
      if (record?.v !== 1 || outlineDigest(record.p) !== donor.digest) return null
      const parent = partOf(record)
      if (donor.variant === 'jian-birang') {
        const dots = donor.dots
        if (!dots || this.excluded(dots.char)) return null
        const dotsRecord = this.glyphRecord(dots.char)
        if (dotsRecord?.v !== 1 || outlineDigest(dotsRecord.p) !== dots.digest) return null
        return {
          glyph: fangsongJianBirang(parent, partOf(dotsRecord)),
          box: mapped(donor.box, EM_BOX, region),
          origin: `${source} from ${donor.char}+${dots.char}`,
        }
      }
      return {
        glyph: derived(parent, donor.indices.map(k => parent.contours[k])),
        box: mapped(donor.box, EM_BOX, region),
        origin: `${source} from ${donor.char}`,
      }
    })
    // The contextual cuts share a placement. Standalone forms have their own boxes.
    const useCuts = cuts && cuts.some(Boolean) && cuts.every(cut => cut !== null)
    const boxes = referenceBoxes(cells, region)
    const parts = []
    for (const [i, [source, , weight]] of cells.entries()) {
      if (carSlot && i === 1) {
        parts.push(this.placeholder(node[2], boxes[i]))
        continue
      }
      if (this.excluded(source)) return null
      const cut = useCuts ? cuts[i] : null
      if (!cut && (isAtomicForm(source, this.fontStyle) || containsForcedForm(source, this.fontStyle))) {
        const forced = componentParts(source, boxes[i], this.fontStyle, false, this.exclude)
        if (forced) { parts.push(...forced); continue }
      }
      let glyph = cut?.glyph ?? this.glyph(source), origin = cut?.origin ?? `glyph ${source}`
      if (!glyph && source === '𭕄') {
        const [host, digest, indices] = this.fontStyle === 'fangsong'
          ? ['脳', 'f3ecea561b15851e58679c16d71f94d07649200e571b2a9d40768f9bf17eaa26', [3, 4, 5]] : ['巣', '854271dc2551b432e1521599551d57882cb69ff5380cfa36582ab2c494cb9770', [5, 6, 7]]
        const record = !this.excluded(host) && this.glyphRecord(host)
        if (record && outlineDigest(record.p) === digest) {
          const native = partOf(record)
          glyph = derived(native, indices.map(i => native.contours[i]))
          origin = `host ${host}`
        }
      }
      if (!glyph) {
        const fragments = []
        for (const [ch, box] of referenceSources(source, this.fontStyle) ?? []) {
          if (this.excluded(ch)) return null
          const part = this.glyph(ch)
          if (!part) return null
          fragments.push(placed(part, part.box, box, partInk(part), `glyph ${ch}`))
        }
        if (!fragments.length) return null
        glyph = joinedDrawing(fragments, source).part
        origin = `${source} from ${fragments.map(part => part.origin.slice(6)).join('')}`
      }
      parts.push({ ...placed(glyph, glyph.box, cut?.box ?? boxes[i], partInk(glyph), origin, weight), fixed: true })
    }
    return parts
  }

  sharedMouthInscription(node, region) {
    // 唯吾知足: UHK 港生活, 2015-02-12 (https://hk.ulifestyle.com.hk/topic/detail/200474/).
    // Primary 4-leaf form: ⿱五⿻足⿰矢隹 (and its lower 3-leaf form ⿻足⿰矢隹), keeping 足 natively
    // connected while 五 caps 口 (吾) and left-radical 矢 and tall 隹 flank 口 (知, 唯).
    // Also supports the 5-leaf spelling ⿳五⿲矢口隹龰 with 龰 joined directly onto 口's bottom bar.
    if (!Array.isArray(node)) return null
    const key = keyOf(node)
    const kind = node[0] === '⿱' && key === '⿱五⿻足⿰矢隹' ? 'connected'
      : node[0] === '⿻' && key === '⿻足⿰矢隹' ? 'lower'
      : node[0] === '⿳' && key === '⿳五⿲矢口隹龰' ? 'split' : null
    if (!kind) return null
    const chars = kind === 'connected' ? ['五', '足', '矢', '隹']
      : kind === 'lower' ? ['足', '矢', '隹']
      : ['五', '矢', '口', '隹', '龰']
    if (chars.some(ch => this.excluded(ch))) return null
    const connectedSpecs = {
      sans: {
        frame: [0.00, 0.00, 1.00, 1.00],
        boxes: [[0.275, 0.715, 0.725, 0.995], [0.14, 0.005, 0.87, 0.67], [0.01, 0.34, 0.335, 0.72], [0.675, 0.315, 0.995, 0.72]],
        embolden: [[0.42, 0.52], [-0.10, -0.06], [0.46, 0.45], [0.42, 0.35]],
      },
      serif: {
        frame: [0.00, 0.00, 1.00, 1.00],
        boxes: [[0.275, 0.715, 0.725, 0.995], [0.14, 0.005, 0.87, 0.67], [0.01, 0.34, 0.335, 0.72], [0.675, 0.315, 0.995, 0.72]],
        embolden: [[0.50, 0.60], [-0.04, 0.04], [0.55, 0.55], [0.48, 0.52]],
      },
      fangsong: {
        frame: [-0.01, -0.01, 1.02, 0.99],
        boxes: [[0.27, 0.705, 0.73, 1.00], [0.16, 0.00, 0.85, 0.668], [0.005, 0.34, 0.325, 0.715], [0.68, 0.325, 0.995, 0.715]],
        embolden: [[0.72, 0.72], [-0.05, -0.06], [0.65, 0.62], [0.72, 0.68]],
      },
      regular: {
        frame: [-0.04, -0.03, 1.04, 1.02],
        boxes: [[0.27, 0.705, 0.73, 1.00], [0.16, 0.00, 0.85, 0.668], [0.005, 0.355, 0.315, 0.715], [0.675, 0.325, 0.995, 0.715]],
        embolden: [[0.72, 0.72], [-0.02, -0.04], [0.65, 0.60], [0.72, 0.68]],
      },
      'pen-writing': {
        frame: [-0.02, -0.01, 1.02, 1.00],
        boxes: [[0.27, 0.705, 0.73, 1.00], [0.16, 0.00, 0.85, 0.668], [0.005, 0.35, 0.315, 0.715], [0.68, 0.325, 0.995, 0.715]],
        embolden: [[0.75, 0.75], [-0.04, -0.06], [0.72, 0.68], [0.80, 0.72]],
      },
      woodblock: {
        frame: [0.00, 0.00, 1.00, 1.00],
        boxes: [[0.275, 0.715, 0.725, 0.995], [0.14, 0.005, 0.87, 0.67], [0.01, 0.34, 0.335, 0.72], [0.675, 0.315, 0.995, 0.72]],
        embolden: [[0, 0], [0, 0], [0, 0], [0, 0]],
      },
    }
    const splitSpecs = {
      sans: {
        frame: [0.00, 0.00, 1.00, 1.00],
        boxes: [[0.285, 0.715, 0.715, 0.995], [0.01, 0.365, 0.335, 0.725], [0.378, 0.43, 0.622, 0.665], [0.68, 0.345, 0.995, 0.725], [0.125, 0.005, 0.895, 0.47]],
        embolden: [[0.42, 0.52], [0.45, 0.45], [0.65, 0.65], [0.42, 0.35], [-0.14, -0.10]],
      },
      serif: {
        frame: [0.00, 0.00, 1.00, 1.00],
        boxes: [[0.285, 0.715, 0.715, 0.995], [0.01, 0.375, 0.335, 0.725], [0.378, 0.43, 0.622, 0.665], [0.695, 0.365, 0.995, 0.725], [0.125, 0.005, 0.895, 0.483]],
        embolden: [[0.50, 0.60], [0.55, 0.55], [0.70, 0.70], [0.48, 0.52], [-0.08, 0.02]],
      },
      fangsong: {
        frame: [-0.01, -0.01, 1.02, 0.99],
        boxes: [[0.275, 0.70, 0.725, 1.00], [0.01, 0.35, 0.335, 0.72], [0.378, 0.425, 0.622, 0.665], [0.68, 0.35, 0.995, 0.72], [0.12, 0.00, 0.90, 0.468]],
        embolden: [[0.72, 0.72], [0.65, 0.62], [0.75, 0.75], [0.72, 0.68], [-0.18, -0.22]],
      },
      regular: {
        frame: [-0.04, -0.03, 1.04, 1.02],
        boxes: [[0.275, 0.70, 0.725, 1.00], [0.01, 0.35, 0.335, 0.72], [0.378, 0.43, 0.622, 0.672], [0.68, 0.34, 0.995, 0.72], [0.12, 0.00, 0.90, 0.478]],
        embolden: [[0.72, 0.72], [0.65, 0.60], [0.65, 0.65], [0.72, 0.68], [-0.12, -0.15]],
      },
      'pen-writing': {
        frame: [-0.02, -0.01, 1.02, 1.00],
        boxes: [[0.275, 0.70, 0.725, 1.00], [0.01, 0.34, 0.34, 0.72], [0.378, 0.43, 0.622, 0.668], [0.665, 0.325, 0.995, 0.72], [0.12, 0.00, 0.90, 0.478]],
        embolden: [[0.75, 0.75], [0.72, 0.68], [0.75, 0.75], [0.80, 0.72], [-0.15, -0.20]],
      },
      woodblock: {
        frame: [0.00, 0.00, 1.00, 1.00],
        boxes: [[0.285, 0.715, 0.715, 0.995], [0.01, 0.375, 0.335, 0.725], [0.378, 0.43, 0.622, 0.665], [0.695, 0.365, 0.995, 0.725], [0.125, 0.005, 0.895, 0.483]],
        embolden: [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]],
      },
    }
    // Digest-pinned narrowing of Sans/Serif 足's wide 口 (shifting left/right walls inward so wall
    // thickness and Ming serifs stay intact) and right 卜 crossbar, keeping 足's wide sweeping foot.
    const compactFootSpecs = {
      'e88d68526cee2f7bcff57bcca64ae7d7f064ca62bf61b3e9160b808c6b158914': { mouth: [3, 4], bar: 0, dx: 145, barDx: 120 },
      '4306ecdd8224bf5c7edaaf897cacbb991ac5ed162bd0ec067fdf7d0f4adad3bd': { mouth: [0, 5, 6], bar: 2, dx: 125, barDx: 115 },
    }
    const shiftX = (contour, fn) => {
      const mapArr = arr => {
        const out = Float64Array.from(arr)
        for (let k = 0; k < out.length; k += 2) out[k] = fn(out[k])
        return out
      }
      return { ...contour, light: mapArr(contour.light), heavy: mapArr(contour.heavy ?? contour.light) }
    }
    const compactFoot = glyph => {
      const rec = this.glyphRecord?.('足')
      const footSpec = rec?.p && compactFootSpecs[outlineDigest(rec.p)]
      if (!footSpec) return glyph
      const mid = (glyph.box[0] + glyph.box[2]) / 2
      return derived(glyph, glyph.contours.map((c, idx) =>
        footSpec.mouth.includes(idx) ? shiftX(c, x => x < mid ? x + footSpec.dx : x - footSpec.dx)
        : idx === footSpec.bar ? shiftX(c, x => x > mid + 80 ? x - footSpec.barDx : x)
        : c))
    }
    const baseSpec = (kind === 'split' ? splitSpecs : connectedSpecs)[this.fontStyle]
      ?? (kind === 'split' ? splitSpecs.sans : connectedSpecs.sans)
    const rawBoxes = kind === 'lower' ? baseSpec.boxes.slice(1) : baseSpec.boxes
    const embolden = kind === 'lower' ? baseSpec.embolden.slice(1) : baseSpec.embolden
    const boxes = kind === 'lower' ? rawBoxes.map(b => mapped(b, union(rawBoxes), [0, 0, 1, 1])) : rawBoxes
    const atRoot = !this.face || region.every((v, i) => Math.abs(v - this.face[i]) < 1)
    let frame = region
    if (!atRoot && this.face) {
      const fw = this.face[2] - this.face[0], fh = this.face[3] - this.face[1]
      const rw = region[2] - region[0], rh = region[3] - region[1]
      const leftInset = region[0] > this.face[0] + 0.02 * fw ? 0.04 * rw : 0
      const topInset = region[3] < this.face[3] - 0.02 * fh ? 0.05 * rh : 0
      if (leftInset || topInset) frame = [region[0] + leftInset, region[1], region[2], region[3] - topInset]
    }
    const inkFrame = atRoot && kind !== 'lower' ? mapped(baseSpec.frame, [0, 0, 1, 1], frame) : frame
    const parts = []
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i]
      const target = mapped(boxes[i], [0, 0, 1, 1], inkFrame)
      const useFoot = ch === '龰' && ['fangsong', 'woodblock'].includes(this.fontStyle) && !this.own('龰') && !this.excluded('足')
      const arrowCut = ch === '矢' && (this.data || this._customHost) ? this.host('⿰', 0, '矢', ['口'], target) : null
      let base
      if (arrowCut) {
        base = placed(arrowCut.piece, arrowCut.piece.box, target, partInk(arrowCut.piece), `host ${arrowCut.record.h}`)
      } else {
        let glyph = useFoot ? partOf(fangsongFoot) : this.glyph(ch)
        if (!glyph) return null
        if (ch === '足') glyph = compactFoot(glyph)
        base = placed(glyph, glyph.box, target, partInk(glyph), useFoot ? 'host 足' : `glyph ${ch}`)
      }
      const dir = growthDirection(base)
      const [ex, ey] = embolden[i]
      parts.push({ ...base, weight: [dir * ex, dir * ey], fixed: true })
    }
    return parts
  }

  koreanPair(node, region, atRoot = false) {
    if (!Array.isArray(node) || node[0] !== '⿴' || (node[1] !== '口' && node[1] !== '囗') || node[2] !== '도') return null
    const spec = KOREAN_DO_PAIR[this.fontStyle]
    if (!spec || this.excluded(node[1]) || this.excluded('도')) return null
    let framePart = null, frameDonor = null, frameOrigin = null, fromHost = false
    if (!this.excluded('囗')) {
      const missingBefore = this.data.missing?.size ?? 0
      const hosts = this.hostsOf('囗', '⿴0')
      if ((this.data.missing?.size ?? 0) > missingBefore) return null
      const preferred = new Map(KOREAN_ENCLOSURE_HOSTS.map((ch, i) => [ch, i]))
      const candidates = hosts
        .filter(h => !this.excluded(h.h))
        .sort((a, b) => {
          const pa = preferred.has(a.h) ? preferred.get(a.h) : KOREAN_ENCLOSURE_LATE.has(a.h) ? 1e6 : 1e3
          const pb = preferred.has(b.h) ? preferred.get(b.h) : KOREAN_ENCLOSURE_LATE.has(b.h) ? 1e6 : 1e3
          return pa - pb || a.r - b.r
        })
      for (const h of candidates) {
        const before = this.data.missing?.size ?? 0
        const rec = this.glyphRecord(h.h)
        if (!rec) {
          if ((this.data.missing?.size ?? 0) > before) return null
          continue
        }
        const piece = this.pieceOf(h)
        if (piece.contours.length) {
          framePart = piece
          frameDonor = h.h
          frameOrigin = `host ${h.h}`
          fromHost = true
          break
        }
      }
    }
    if (!framePart) {
      const fallback = !this.excluded('囗') && this.glyph('囗') ? '囗'
        : node[1] === '口' && this.glyph('口') ? '口' : null
      if (!fallback) return null
      framePart = this.glyph(fallback)
      frameDonor = fallback
      frameOrigin = `glyph ${fallback}`
    }
    const frameTarget = fromHost && atRoot
      ? mapped(framePart.box, this.C.face, region)
      : fitted(framePart.box, region, this.C.STRETCH)
    const frame = { ...placed(framePart, framePart.box, frameTarget, this.ink(frameDonor), frameOrigin), fixed: true }
    const opening = enclosureCavity(frame) ?? this.room('⿴', [frame], region)
    if (!opening) return null
    const native = spec.native ? this.glyph('도') : null
    const [l, b, r, t] = opening, dx = (r - l) * spec.padX, dy = (t - b) * spec.padY
    const slot = [l + dx, b + dy, r - dx, t - dy]
    let syllable = null, inside = null
    if (native) {
      syllable = native
      inside = fitted(syllable.box, slot, spec.stretch)
    } else {
      let slant = spec.slant
      if (spec.matchFrameSlope) {
        // Measure the enclosing 囗 frame's horizontal bar slope and solve for the exact
        // pre-fit shear needed so rendered 도 matches it after aspect scaling (sy / sx).
        const frameSlope = horizontalBarSlope(frame.part.contours, frame.source, frame.target)
        if (Math.abs(frameSlope) > 1e-4) {
          const base = koreanDoPart(spec.offset, 0)
          const baseSlope = horizontalBarSlope(base.contours)
          const ratioOf = (part, box) => ((box[3] - box[1]) / Math.max(part.box[3] - part.box[1], 1e-6)) /
            ((box[2] - box[0]) / Math.max(part.box[2] - part.box[0], 1e-6))
          let guess = Math.max(-0.12, Math.min(0.12, frameSlope / ratioOf(base, fitted(base.box, slot, spec.stretch)) - baseSlope))
          const probe = koreanDoPart(spec.offset, guess)
          guess = Math.max(-0.12, Math.min(0.12, frameSlope / ratioOf(probe, fitted(probe.box, slot, spec.stretch)) - baseSlope))
          slant = Math.round(guess * 1e5) / 1e5
        }
      }
      syllable = koreanDoPart(spec.offset, slant)
      inside = fitted(syllable.box, slot, spec.stretch)
    }
    const weight = native ? spec.weight.slice() : [0, 0]
    return [frame, { ...placed(syllable, syllable.box, inside, partInk(syllable), native ? 'glyph 도' : 'Gowun Batang 도', weight), fixed: true }]
  }

  /** The two hands, 同, the cover and the lower body as drawn in the face's own 爨. */
  cuanParts(node, region, atRoot) {
    if (!Array.isArray(node) || node[0] !== '⿱' || node[2] !== '𤍾' ||
        keyOf(node[1]) !== '⿱⿴𦥑同冖' || !Object.hasOwn(cuanForms, this.fontStyle) ||
        ['爨', '𦥑', '同', '冖', '𤍾'].some(ch => this.excluded(ch))) return null
    const form = cuanForms[this.fontStyle], record = this.glyphRecord('爨')
    if (record) {
      if (outlineDigest(record.p) !== form.digest) return null
    } else {
      // The sparse Pen export omits 爨 but identifies the font that supplied these cuts.
      const fonts = this.data.manifest?.composer?.font_sha256
      if (this.fontStyle !== 'pen-writing' || fonts?.['KureedoFull-Regular.ttf'] !==
          '737f04de3b2b222664b5386628b0a15b009c7dd69086a1050dac0e507117c5d6') return null
    }
    const frame = atRoot ? this.C.face : record?.b ?? union(form.groups.map(group => group.b))
    return form.groups.map((g, i) => {
      const part = partOf(g)
      return { ...placed(part, part.box, mapped(part.box, frame, region), partInk(part),
        '爨 ' + ['𦥑', '同', '冖', '𤍾'][i]), fixed: true }
    })
  }

  dragonCuts() {
    if (this.excluded('龍')) return null
    if (this._dragonCuts !== undefined) return this._dragonCuts
    const record = this.glyphRecord('龍')
    const left = record && DRAGON_LEFT[outlineDigest(record.p)]
    if (!left) return this._dragonCuts = null
    const glyph = partOf(record)
    const cut = indices => ({
      b: derived(glyph, indices.map(i => glyph.contours[i])).box, w: record.w, v: record.v,
      p: indices.map(i => record.p[i]),
    })
    const right = glyph.contours.map((_, i) => i).filter(i => !left.includes(i))
    return this._dragonCuts = { box: glyph.box, '𦚏': cut(left), '𳑳': cut(right) }
  }

  dragonParts(node, region, atRoot) {
    if (!Array.isArray(node) || node[0] !== '⿰' || node[1] !== '𦚏' || node[2] !== '𳑳' ||
        this.excluded('𳑳') || this.excluded('𦚏')) return null
    const cuts = this.dragonCuts()
    if (!cuts) return null
    return node.slice(1).map(ch => {
      const part = partOf(cuts[ch])
      return { ...placed(part, part.box, mapped(part.box, atRoot ? this.C.face : cuts.box, region),
        partInk(part), `龍 ${ch}`), fixed: true }
    })
  }

  /** R+06D8, 出土文獻與古文字教程 p. 15. The two sides of 棘 flank a shorter 企. */
  thornRowParts(node, region) {
    if (!isThornRow(node) || ['棘', '企', '朿'].some(ch => this.excluded(ch))) return null
    const record = this.glyphRecord('棘'), middle = this.glyph('企')
    const indices = record && thornRightCuts[outlineDigest(record.p)]
    if (!middle || !indices) return null
    const pair = partOf(record)
    const right = derived(pair, pair.contours.filter((_, i) => indices.includes(i)))
    const left = derived(pair, pair.contours.filter((_, i) => !indices.includes(i)))
    const fit = (part, box, origin, weight = [0, 0]) => ({
      ...placed(part, part.box, mapped(box, [0, 0, 1, 1], region), partInk(part), origin, weight),
      fixed: true,
    })
    return [
      fit(left, [0, 0.025, 0.337, 0.975], 'left 朿 from 棘'),
      fit(middle, [0.345, 0.09, 0.665, 0.945], 'glyph 企', [this.fontStyle === 'pen-writing' ? -0.65 : 0.65, 0]),
      fit(right, [0.67, 0.025, 1, 0.975], 'right 朿 from 棘'),
    ]
  }

  /** Fit the two editable operands in the opening of the face's own む. */
  muKoParts(node, region) {
    if (!isMuKo(node) || this.excluded('む') || this.excluded('子')) return null
    const form = muKoForms[this.fontStyle]
    if (!form) return null
    const record = this.glyphRecord('む')
    if (!record || outlineDigest(record.p) !== form.mu) return null
    const serif = this.fontStyle === 'serif'
    if (serif && this.excluded('𛄧')) return null
    const child = serif ? partOf(alternateNe) : this.glyph('子')
    if (!child) return null
    const outer = partOf(record)
    const frame = mapped(form.outer, this.C.face, region), room = mapped(form.inner, this.C.face, region)
    const weight = [form.innerWeight, form.innerWeight]
    return [
      { ...placed(outer, outer.box, frame, partInk(outer), 'glyph む'), fixed: true },
      { ...placed(child, child.box, room, partInk(child), serif ? '𛄧 for 子' : 'glyph 子', weight), fixed: true },
    ]
  }

  diamondSyllable(node, region) {
    if (this.fontStyle === 'fangsong' && keyOf(node) === '⿱⿰◇ㅏㄴ' &&
        !['◇', 'ㅏ', 'ㄴ', '안'].some(ch => this.excluded(ch))) {
      // 안 supplies the three positions of a syllable with a vertical vowel and final ㄴ.
      const parts = diamondSyllable.map(g => partOf(g))
      const frame = union(parts.map(part => part.box)), target = fitted(frame, region, 1)
      return parts.map((part, i) => ({ ...placed(part, part.box, mapped(part.box, frame, target),
        partInk(part), ['Zhuque ◇', 'Gowun Batang ㅏ', 'Gowun Batang ㄴ'][i]), fixed: true }))
    }
    return null

  }

  /** Keep each copy of a repeated glyph at the same size across both rows. */
  penGrid(node, region, atRoot) {
    if (this.fontStyle !== 'pen-writing' || !Array.isArray(node) || node[0] !== '⿱') return null
    const [upper, lower] = node.slice(1)
    const expand = row => row === '𡥦' && !this.excluded(row) ? ['⿲', '子', '子', '子'] : row
    const row = expand(upper)
    if (!Array.isArray(row) || keyOf(row) !== keyOf(expand(lower))) return null
    const child = row[1]
    const pair = row[0] === '⿰' && ['林', '竹', '幺'].includes(child)
    const triple = row[0] === '⿲' && child === '子'
    if (!(pair || triple) || !row.slice(1).every(part => part === child) ||
        this.excluded(child) || !this.glyph(child)) return null
    let parts = null
    if (triple) {
      // Use Pen's narrow side-host cuts for ⿲子子子 when available so the six 子 match
      // native 𡦪 weight and proportions instead of squeezing six standalone glyphs.
      const rowBands = [[0.02, 0.53, 0.98, 0.99], [0.02, 0.00, 0.98, 0.50]]
      const colBoxes = [[0.00, 0, 0.31, 1], [0.345, 0, 0.655, 1], [0.69, 0, 1.00, 1]]
      const colWeights = [[-0.22, -0.20], [-0.22, -0.20], [-0.35, -0.22]]
      const firstRegion = mapped(rowBands[0], [0, 0, 1, 1], region)
      const probe = componentFix(keyOf(row), this.drawNode(row, firstRegion, false), this, firstRegion)
      if (probe.length === 3 && probe.some(part => part.origin !== 'glyph 子')) {
        parts = rowBands.flatMap((band, r) => {
          const rowRegion = mapped(band, [0, 0, 1, 1], region)
          const drawn = r === 0 ? probe : componentFix(keyOf(row), this.drawNode(row, rowRegion, false), this, rowRegion)
          return drawn.map((part, i) => ({
            ...part, target: mapped(colBoxes[i], [0, 0, 1, 1], rowRegion),
            weight: colWeights[i], fixed: true,
          }))
        })
      }
    }
    if (!parts) parts = this.cellLayout(['⿱', row, row], region, { leafIndices: false })
    if (atRoot && this.separate) {
      const width = row.length - 1, firstLeaves = upper === '𡥦' ? 1 : width
      parts.forEach((part, i) => {
        part.leaf = i < width ? (upper === '𡥦' ? 0 : i) : firstLeaves + (lower === '𡥦' ? 0 : i - width)
      })
    }
    return parts
  }

  /** Preserve the weight of the encoded pyramid when extracting its six editable leaves. */
  yuanParts(node, region) {
    if (!usesYuan(keyOf(node), this.fontStyle)) return null
    return yuanParts(this, keyOf(node), region, sequence => {
      try {
        return new Composer(this.data, { fontStyle: this.fontStyle, exclude: this.exclude, face: this.face }).compose(sequence)
      } catch (error) {
        if (error instanceof LookupError) return null
        throw error
      }
    })
  }

  /** Use the native vessel or its lower rows inside the ordinary stack’s ink bounds. */
  qiParts(node, region) {
    if (this.readingQiReference) return null
    const operands = qiOperands(node, keyOf)
    if (!operands || operands.leaves.some(ch => this.excluded(ch))) return null
    // Measuring the ordinary stack has its own balance, joints and stroke state.
    const ordinary = new Composer(this.data, { fontStyle: this.fontStyle, exclude: this.exclude, face: this.face, keepBars: this.keepBars })
    ordinary.readingQiReference = true
    const measure = sequence => {
      try { return ordinary.compose(sequence) } catch (error) {
        if (error instanceof LookupError) return null
        throw error
      }
    }
    return qiFamilyParts(this, operands, region, measure)
  }

  drawNode(node, region, atRoot = false, sideBySide = false, regroup = true) {
    const crown = Array.isArray(node) ? node[CROWN] : undefined
    if (this.separate) {
      const apart = this.yenLeafParts(node, region, atRoot)
      if (apart) return apart
    }
    const spared = this.lessNative(node, region) ?? this.lessSeated(node, region, atRoot)
    if (spared) return spared
    const lid = this.separate ? null : this.drawnLid(node)
    if (lid) return this.node(lid, region, atRoot, sideBySide)
    const onFoot = this.yenFootParts(node, region, atRoot)
    if (onFoot) return onFoot
    const shrine = shrineJadeParts(this, node, region)
    if (shrine) return shrine
    const auspicious = this.auspiciousInscription(node, region)
    if (auspicious) return auspicious
    const inscription = this.sharedMouthInscription(node, region)
    if (inscription) return inscription
    const eul = nativeEulParts(this, keyOf(node), region)
    if (eul) return eul
    const ku = kuEnclosureParts(this, keyOf(node), region)
    if (ku) return ku
    const korean = this.koreanPair(node, region, atRoot)
    if (korean) return korean
    const cuan = this.cuanParts(node, region, atRoot)
    if (cuan) return cuan
    const dragon = this.dragonParts(node, region, atRoot)
    if (dragon) return dragon
    const sweep = brushSweepParts(this, node, region, !atRoot)
    if (sweep) return sweep
    const yuan = this.yuanParts(node, region)
    if (yuan) return yuan
    if (Array.isArray(node) && node[0] === '⿱') {
      const syllable = this.diamondSyllable(node, region)
      if (syllable) return syllable
    }
    const grid = this.penGrid(node, region, atRoot)
    if (grid) return grid
    const key = keyOf(node), hasChain = key.includes('#(')
    const rcc = rccParts(this, key, region)
    if (rcc) return rcc
    const bird = birdChainParts(this, node, region, atRoot) ?? birdOutlineParts(this, key, region)
    if (bird) return bird
    const turns = this.doubleTurnParts(node, region)
    if (turns) return turns
    const thorns = this.thornRowParts(node, region)
    if (thorns) return thorns
    const rou = rouOverlayParts(this, node, region)
    if (rou) return rou
    const yi = yiCrossParts(this, node, region)
    if (yi) return yi
    const qi = this.qiParts(qiStack(node), region)
    if (qi) return qi
    const ghost = ghostParts(this, node, region, atRoot)
    if (ghost) return ghost
    const mianTu = mianTuParts(this, node, region, atRoot)
    if (mianTu) return mianTu
    const specimen = specimenParts(this, node, region, keyOf)
    if (specimen) return specimen
    const reference = this.referenceParts(node, region)
    if (reference) return reference
    const kana = this.muKoParts(node, region)
    if (kana) return kana
    // Use an encoded glyph first when the donor is specific to a rectangular counter.
    const deferredCounter = Array.isArray(node) && node[0] === '⿺' && counterFrames[node[1]]
    const counters = deferredCounter ? null : this.counterInFrame(node, region, !atRoot)
    if (counters) return counters
    const wheat = this.wheatFaceParts(node, region)
    if (wheat) return wheat
    const wood = this.woodFrame(node, region)
    if (wood) return [wood.frame, ...this.node(node[2], wood.room)]
    if (isEmpty(node)) return [this.placeholder(node, region)]
    if (isSpace(node)) return [this.spacePlaceholder(node, region)]
    if (!atRoot && sideBySide && typeof node === 'string') {
      const designed = this.designedCut(node)
      if (designed) return [placed(designed.piece, designed.piece.box, fitted(designed.piece.box, region, this.C.STRETCH), this.ink(designed.record.h), `host ${designed.record.h}`)]
    }
    const pyramid = this.pyramid(node)
    if (pyramid) {
      const cells = pyramidCells(region, pyramid.layers, { direction: pyramid.direction })
      // A pyramid of empty slots draws one placeholder per cell, numbered in reading order; a cell
      // of several slots takes the next numbers each time it repeats.
      if (hasSlot(pyramid.cell)) {
        const slots = slotsIn(pyramid.cell)
        return cells.flatMap((box, i) => this.node(i ? shiftedSlots(pyramid.cell, i * slots) : pyramid.cell, box))
      }
      return cells.flatMap(box => this.node(pyramid.cell, box))
    }
    const native = this.enclosureParts(node, region)
    if (native) return native
    const interlocked = this.leafParts(node, region)
    if (interlocked) return interlocked
    const designed = this.variantParts(node, region)
    if (designed) return designed
    const recorded = hasChain && this.recordedParts(node, region, key, atRoot)
    if (recorded) return recorded
    const nativeSource = yanGlyphs.get(key) ?? yanSources.get(key)
    // A description the font draws as a variation sequence keeps that outline, where the export
    // still draws the glyph the outline was read against. An export that draws another base composes
    // its operands; a source without a drawable base keeps the prepared form.
    const ivd = IVD_FORMS[key]
    const ivdRecord = ivd && !this.excluded(ivd.base) ? this.glyphRecord(ivd.base) : null
    if (ivd && ivdRecord && (!this.separate || isGroupedForm(key, this.fontStyle))) {
      const variant = ivdParts(ivd, key, ivdRecord, this.fontStyle, region, atRoot)
      if (variant) return variant
    }
    const allowBundled = (!nativeSource || !this.excluded(nativeSource)) && (!this.separate || isGroupedForm(key, this.fontStyle) || isAtomicForm(key, this.fontStyle)) && !ivdRecord
    const repeated = this.declaredParts(key, region, atRoot, allowBundled)
    if (repeated) return repeated
    const hasRepetition = containsComponentForm(key, this.fontStyle)
    const C = this.C
    let encoded = typeof node === 'string' ? node : hasRepetition ? null : this.spelled.has(key) ? null : this.bySequence(key)
    // A character written with an operand spelled out (𬞑 as ⿱艹⿰口南, where its own sequence is
    // ⿱艹喃) is that character (`_joined`).
    if (!encoded && Array.isArray(node) && !hasRepetition && !this.spelled.has(key)) encoded = this.bySequence(keyOf(this.joined(node)))
    if (!encoded && atRoot && typeof node !== 'string' && !hasRepetition && !this.spelled.has(key) && this.rootDescription) encoded = this.rootDescription
    if (atRoot && typeof node !== 'string') {
      const redrawn = [...this.exclude].find(ch => this.sequenceOf(ch) === key)
      if (redrawn) encoded = redrawn
    }
    // A description names the shape of each grass head, and a character's glyph draws one: 菄's Sans
    // glyph splits its 艹 in two, so ⿱艹東 there is no 菄 and ⿱⺿東 is (`grassGlyph`).
    if (Array.isArray(node)) encoded = this.grassGlyph(node, encoded)
    if (Array.isArray(node)) encoded = this.erGlyph(node, encoded)
    if (Array.isArray(node)) encoded = this.xiaoGlyph(node, encoded)
    if (Array.isArray(node)) encoded = this.shuGlyph(node, encoded)
    // 𥩚 (U+25A5A) draws ⿰立玄 (with final dot 丶) across faces, not the Kangxi taboo form ⿰立𤣥.
    if (Array.isArray(node) && encoded === '𥩚'
        && (key.includes('𤣥') || key.includes('㇯玄丶') || keyOf(this.joined(node)).includes('𤣥'))) {
      encoded = null
    }
    const yuMismatch = Array.isArray(node) && yuGlyphDisagrees(node, encoded, this.data.manifest?.style ?? this.fontStyle)
    if (yuMismatch) encoded = null
    if (Array.isArray(node) && encoded && !this.doorAgrees(key, encoded)) encoded = null
    // A syllable with tone marks splits before any whole-character lookup, since no character
    // carries a tone. A mark with nothing to follow has no syllable to tone and stays an ordinary
    // component, drawn as its own glyph.
    if (typeof node === 'string' && X_00103_KEYS.has(node) && this.fontStyle !== 'sans') {
      const nativeX00103 = this.x00103Parts(region, atRoot)
      if (nativeX00103) return nativeX00103
    }
    if (typeof node === 'string') {
      const { rest, tones } = splitToneMarks(node)
      if (tones && rest) return this.toneLeaf(rest, tones, region)
      // A run of conjoining jamo has no glyph of its own; its letters stand in the syllable's 配置.
      if (isJamoRun(node)) return this.runLeaf(node, region)
    }
    if (typeof node === 'string') {
      const chain = this.chainParts(node, region, atRoot)
      if (chain) return chain
    }
    if (this.separate && Array.isArray(node)) encoded = null
    if (encoded && !this.expanding.has(encoded) && (typeof node === 'string' || !this.excluded(encoded))) {
      let glyph = this.drawnGlyph(encoded, !atRoot)
      if (glyph && encoded === '夊' && this.fontStyle === 'serif') glyph = suiUnhooked(glyph)
      if (glyph && encoded === '吝' && key === '⿱文口' && this.fontStyle === 'serif') glyph = linUnhooked(glyph)
      let tree = typeof node !== 'string' ? node : null
      const sequence = !tree && !this.excluded(encoded)
        ? this.sequenceOf(encoded) ?? (!glyph && this.missingDescription(encoded)) : null
      if (sequence) {
        try { tree = this.parse(sequence) } catch (error) {
          if (!glyph && !this.borrowedGlyph(encoded)) throw new LookupError(`${encoded} has no glyph, and its sequence is malformed.`)
        }
        if (typeof tree === 'string') tree = null
      }
      let squeezed = glyph !== null && stretchOf(glyph.box, region) > C.STRETCH
      const squeezedStrokes = !atRoot && Array.isArray(node) && !namesStroke(node)
        && node.slice(1).every(c => isStroke(unwrapVariant(c)))
      if (!squeezedStrokes && (this.atomic(encoded) || this.stroked(tree ?? encoded))) squeezed = false
      if (glyph && this.forced(encoded)) {
        return this.replaceGlyph(this.place(glyph, region, this.ink(encoded), `glyph ${encoded}`), encoded, tree)
      }
      if (glyph && squeezed && !tree && !atRoot && !this.separate && !this.spelled.has(encoded)) {
        // A squeezed leaf without an IDS decomposition still reuses a non-sided host cut
        // (such as 惠 from 穗) rather than collapsing its height inside `fitted(..., STRETCH)`.
        const leafInstance = this.instance(encoded, region)
        if (leafInstance) return [leafInstance]
      }
      if (glyph && !(squeezed && tree)) {
        if (sideBySide && encoded === '\u{F2A9}' && this.fontStyle === 'sans') {
          // The native cut from 葭 already has its contextual proportions.
          const context = partOf(numberedFiveContext.G)
          const [x0, y0, x1, y1] = context.box
          const scale = Math.min((region[2] - region[0]) / (x1 - x0), (region[3] - region[1]) / (y1 - y0))
          const cx = (region[0] + region[2]) / 2, cy = (region[1] + region[3]) / 2
          const w = (x1 - x0) * scale, h = (y1 - y0) * scale
          return [{ ...placed(context, context.box, [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2], numberedFiveContext.ink, `glyph ${encoded}`), fixed: true, nativeAspect: true }]
        }
        return [this.place(glyph, region, this.ink(encoded), `glyph ${encoded}`)]
      }
      if (!tree) {
        // A character the face does not draw may still be a designed cut of one it does.
        const designed = this.designedCut(encoded)
        if (designed) return [this.place(designed.piece, region, this.ink(encoded), `designed ${designed.record.h}`)]
        const borrowed = this.borrowedGlyph(encoded, !atRoot)
        if (borrowed) return [this.place(borrowed, region, this.ink(encoded), `glyph ${encoded}`)]
        if (isPua(encoded)) return [this.puaPlaceholder(encoded, region)]
        throw new LookupError(`No glyph or sequence draws ${encoded}.`)
      }
      const missing = [...this.missingGlyphs]
      if (!glyph && typeof node === 'string') this.missingGlyphs.add(encoded)
      // The two strokes 〢 hang from the frame's bar; laid out as a part of their own they float in it.
      // So does the bar 艹 lays across them in 𠕁.
      const hung = glyph ? null : node === '𦉫' ? this.barredFrame(node, region) : node === BAR_HELD ? this.heldFrame(region) : null
      if (hung) {
        if (this.separate) for (const part of hung.slice(1)) part.sameLeaf = true
        return hung
      }
      this.expanding.add(encoded)
      try {
        const parts = this.node(this.normalizeFormRuns(tree), region, atRoot)
        // An enclosing part no character of the face holds is its bare glyph around a small
        // inside (⿺乙母): the whole glyph stays. So it does where the sequence holds a part nothing
        // draws, or the character itself.
        const whole = !glyph && parts.some(part => part.origin?.startsWith('enclosing ') || part.pua ||
          part.origin === `glyph ${encoded}`) ? this.borrowedGlyph(encoded, !atRoot) : null
        if (!whole) return parts
        this.restoreMissing(missing)
        return [this.place(whole, region, this.ink(encoded), `glyph ${encoded}`)]
      } catch (error) {
        if (!(error instanceof LookupError)) throw error
        const designed = glyph ? null : this.designedCut(encoded)
        if (designed) return [this.place(designed.piece, region, this.ink(encoded), `designed ${designed.record.h}`)]
        const whole = glyph ?? this.borrowedGlyph(encoded, !atRoot)
        if (!whole && isPua(encoded)) {
          this.missingGlyphs.delete(encoded)
          return [this.puaPlaceholder(encoded, region)]
        }
        // A bundled sequence is not what was written: the failure names the character itself.
        if (!whole && typeof node === 'string' && !this.rec(encoded)?.s) throw new LookupError(`No glyph or sequence draws ${encoded}.`)
        if (!whole) throw error
        this.restoreMissing(missing)
        return [this.place(whole, region, this.ink(encoded), `glyph ${encoded}`)]
      } finally { this.expanding.delete(encoded) }
    }
    if (typeof node === 'string') {
      let glyph = this.drawnGlyph(node, !atRoot) ?? this.borrowedGlyph(node, !atRoot)
      if (node === '夊' && glyph && this.fontStyle === 'serif') glyph = suiUnhooked(glyph)
      if (!glyph) {
        if (isPua(node)) return [this.puaPlaceholder(node, region)]
        throw new LookupError(`No glyph or sequence draws ${node}.`)
      }
      const standaloneCut = atRoot && (node === '&X-00070;' || node === '&CDP-8CAC;')
      const target = standaloneCut ? mapped(glyph.box, this.C.face, region) : region
      const part = this.place(glyph, target, this.ink(node), `glyph ${node}`)
      return [standaloneCut ? { ...part, fixed: true } : part]
    }
    if (deferredCounter) {
      const fitted = this.counterInFrame(node, region, !atRoot)
      if (fitted) return fitted
    }
    const renGun = this.renGunTriple(this.respelled(node), region)
    if (renGun) return renGun
    const coverHead = Array.isArray(node) && typeof node[1] === 'string' && this.isCover(node[1])
    const found = this.separate || hasRepetition || isRepeatedRow(node) || this.spelled.has(keyOf(node)) || coverHead || yuMismatch || this.forced(node) ? null : this.instance(node, region)
    if (found) return [found]
    const stacked = this.pyramidWithBase(node)
    if (stacked) return this.baseParts(stacked, region)
    // A shared frame must be measured before a nested ⿵ is rewritten
    // as a stack in a single opening.
    const run = this.sharedRooms(node, region)
    if (run) {
      const inside = run.slots.flatMap(({ child, part, room }) => {
        if (part) return [part]
        const parts = this.node(child, room)
        if (!parts.some(p => p.empty !== undefined || p.cut)) this.sweeps.push([[run.frame], parts])
        return parts
      })
      return [run.frame, ...inside]
    }
    const siSib = this.siSibling(node, region)
    if (siSib) return siSib
    // Before a run of the row is regrouped: ⿰亻丨 is a body in some exports, which would split 亻 and
    // 丨 from different hosts again.
    const personBar = this.personBarRow(node, region)
    if (personBar) return personBar
    const xingGe = this.xingGe(node, region)
    if (xingGe) return xingGe
    const hui = this.huiFrame(node, region)
    if (hui) return hui
    const written = this.respelled(node)
    // Once nothing draws this node whole, a run of it the export designs as one body is regrouped.
    // A rewrite stands as it is: an enclosure written as a stack (㗊 as ⿳吅X吅) holds its operand
    // between the halves of a frame, which is no run to group.
    node = (written === node ? this.groupedStack(node) : null) ?? written
    // A row regrouped into pairs may now spell a character (⿲氵木目 as ⿰氵⿰木目, which is 湘): it
    // is drawn as that character is.
    if (!this.separate && !hasRepetition && keyOf(node) !== key && !this.spelled.has(keyOf(node)) && this.bySequence(keyOf(this.joined(node))))
      return this.drawNode(node, region, atRoot, sideBySide, regroup)
    const op = node[0], children = node.slice(1)
    const allowRoofRegroup = op === '⿳' && children.length === 3 && children[1] === '𠆢'
    // Do not break a flanking horizontal frame pair (e.g. 彳…亍 = 行 in 衜/衕/衏, 辛…辛 = 辡, 木…木 = 林)
    // into an asymmetric binary ⿰ pair where one flank absorbs ~40% of the width.
    const flankingPair = op === '⿲' && children.length === 3
      && typeof children[0] === 'string' && typeof children[2] === 'string'
      && Boolean(this.bySequence(keyOf(['⿰', children[0], children[2]])))
    if (regroup && this.hosted && !flankingPair && (!this.separate || allowRoofRegroup) && (op === '⿲' || op === '⿳') && children.length === 3 &&
        !children.slice(1).every(child => keyOf(child) === keyOf(children[0]))) {
      // Few characters hold a part in the middle of three, so it often has no host and its whole
      // glyph is squeezed into the slot (木 a third as wide in ⿲氵木目). Two operands have hosts
      // and a learned layout: the same row is drawn through each pairing of its neighbours as
      // well, and the drawing that scales its parts most evenly is kept (`_node`).
      const pair = op === '⿲' ? '⿰' : '⿱'
      const [first, middle, last] = children
      const drawings = [this.drawNode(node, region, atRoot, sideBySide, false)]
      for (const tree of [[pair, first, [pair, middle, last]], [pair, [pair, first, middle], last]]) {
        // Only a pairing that names a character the fonts draw (or a middle 𠆢 roof paired with the
        // part under it, as in ⿳儿𠆢口): the three-part layout has rules of its own (a cover over a
        // middle band) that a pairing of bare parts would lose.
        const named = tree.slice(1).find(Array.isArray)
        const roofBottom = op === '⿳' && middle === '𠆢' && named === tree[2]
        if (this.separate && !roofBottom) continue
        if (!roofBottom && !this.bySequence(keyOf(this.joined(named))) && !this.bySequence(keyOf(this.joined(tree)))) continue
        try { drawings.push(this.node(tree, region, atRoot, sideBySide)) } catch (error) { if (!(error instanceof LookupError)) throw error }
      }
      return drawings.reduce((best, drawing) => evenness(drawing) > evenness(best) ? drawing : best)
    }
    // A pair aligned along the axis of the row it is an operand of stands beside that row's other
    // parts: its operand list is marked for `narrowRow`, and so are such pairs among its operands.
    if (this.beside.has(node)) this.beside.add(children)
    if (op in this.AXIS) for (let child of children) {
      while (Array.isArray(child) && child.length === 2 && child[0] === VARIANT) child = child[1]
      if (Array.isArray(child) && child.length === 3 && this.AXIS[child[0]] === this.AXIS[op]) this.beside.add(child)
    }
    const pairOfTian = tianPair(op, children, region, this.fontStyle, this.exclude)
    if (pairOfTian) return this.flatten(pairOfTian)
    // Two syllables in one block close up as the manuscript sets them; an ideograph's two operands
    // would halve the face and leave the pair standing apart.
    if (op === '⿱' && children.length === 2 && children.every(isHangulSyllable)) return this.hangulBlock(children, region)
    if (!this.fillLetters && (op === '⿱' || op === '⿳') && children.every(isBopomofoLetter)) return this.bopomofoBlock(children, region)
    if (isKanaStack(node)) {
      const block = this.kanaBlock(children, region)
      if (block) return block
    }
    const alphaLines = alphabeticLines(node)
    if (alphaLines) {
      const block = alphabeticBlockParts(this, alphaLines, region, atRoot)
      if (block) return block
    }
    if (op === ROTATE && node.note) return this.turnedPart(turnAngle(node.note), children[0], region, atRoot)
    if (op === MIRROR || op === ROTATE) return this.flipped(op, children[0], region, atRoot)
    if (op === VARIANT) return this.node(children[0], region, atRoot)
    if (op === SUBTRACT) return this.subtracted(node, region, atRoot)
    if (!(op in this.AXIS) && !(op in this.ENCLOSE) && op !== '⿻') throw new LookupError(`${op} is not laid out.`)
    const min = this.minFrame(node, region)
    if (min) return min
    if (op === '⿻') return this.overlay(children, region, node.note)
    if (op in this.ENCLOSE && node.note) {
      const indexed = indexedEnclose(this, op, children, node.note, region)
      if (indexed) return indexed
    }
    if (op === '⿵' && !node.note) {
      const penetrated = this.shangJiongPenetrate(children, region)
      if (penetrated) return penetrated
      const halberd = this.halberdFrame(node, region)
      if (halberd) {
        const inner = halberd.tall ?? this.node(children[1], halberd.room)
        if (inner.length === 2) inner[1].target = airedBox(children[1], halberd.room, inner[0].target, inner[1].target)
        this.fitHalberd(halberd, children[1], inner, region)
        if (inner.length === 1) inner[0].target = insetBox(children[1], inner[0].target)
        return [halberd.frame, ...inner]
      }
    }
    if (op === '⿵') {
      const filled = this.filledFrame(children, region)
      if (filled) return filled
    }
    // A ⿵ whose outer operand is a roof (入 over 一, as in 兪's top) has no opening for the inner
    // part: the description as a whole is a stack, the bar under the roof. Laid as an enclosure,
    // the roof stretches over the whole cell and the bar lands in the slot between its feet. The
    // stack is laid out from its two operands; written ⿱, the same pair also spells 𠓛, whose
    // glyph is the font's cut of it.
    if (atRoot && op === '⿵' && this.roof(children[0])) return this.shares('⿱', children, region, atRoot, crown)
    if (!this.separate && this.rowHoldsEnclosure(node)) {
      const adopted = this.enclosureRow(op, children, region)
      if (adopted) return adopted
    }
    if (op === '⿺') {
      const sibling = this.formSibling(op, children, region, atRoot)
      if (sibling) return sibling
    }
    const quadrant = this.quadrantSurround(op, children, region)
    if (quadrant) return quadrant
    if (op in this.AXIS && ((this.beside.has(children) && children.every(child => isStroke(unwrapVariant(child))))
      || (atRoot && this.compoundStrokeRow(op, children))))
      return this.shares(op, children, region, atRoot, crown)
    const stroke = op === '⿸' && this.strokeEnclosure(children, region)
    if (stroke) return stroke
    const legs = !this.separate && op === '⿸' && this.legEnclosure(children, region)
    if (legs) return legs
    const yan = !this.separate && op === '⿸' && this.yanEnclosure(children, region)
    if (yan) return yan
    // As a left-bottom surround, ⿳𠂉一乙 uses 𣱪's frame across the whole cell.
    // Its standalone construct uses 气; the enclosing form keeps the host's wider opening.
    const surround = op === '⿺' && !this.separate ? SURROUND_CONSTRUCTS[keyOf(children[0])] : null
    if (surround) {
      const frame = constructBody(surround, region)
      if (frame) {
        // The frame's own ink leaves the room the surrounded part fills, as 𣱪 draws it; the natural
        // stack would leave a smaller pocket between its strokes.
        const [x0, y0, x1, y1] = this.INSIDE[op]
        const w = region[2] - region[0], h = region[3] - region[1]
        const room = this.room(op, [frame], region)
          ?? [region[0] + x0 * w, region[1] + y0 * h, region[0] + x1 * w, region[1] + y1 * h]
        return [frame, ...this.node(children[1], room)]
      }
    }
    const chained = op in this.ENCLOSE ? this.chainEnclosure(node, region) : null
    if (chained) return chained.parts
    // Hook-floor enclosures (such as ⿺𲋄末 in Regular/Fangsong) run before the generic cutFrame
    // fallback so hooked atomic component forms open their full hook room instead of stuffing the
    // inner into a small unstretched cavity.
    const hooked = this.hookFrame(node, region, atRoot)
    if (hooked) {
      if (hooked.counterFit) {
        const { part, source, ink } = hooked.counterFit
        const innerPart = { ...placed(part, source, hooked.room, ink ?? this.ink(node[2]), hooked.counterFit.origin ?? `glyph ${node[2]}`), fixed: true, balanceWeight: hooked.openStem || (hooked.weighs && (hooked.counterFit.weighed || !hooked.counterFit.origin)) }
        if (hooked.openStem && hooked.parts.length === 1) {
          const pair = Symbol()
          hooked.parts[0].hookPair = innerPart.hookPair = pair
        }
        if (innerPart.balanceWeight && !hooked.openStem) this.sweeps.push([hooked.parts, [innerPart]])
        return [...hooked.parts, innerPart]
      }
      const inner = this.node(node[2], hooked.room)
      if (hooked.expanded && !this.partial && this.collide(hooked.parts, inner, region, 64) > this.C.COLLIDE) {
        this.fit(hooked.parts, inner, region, this.stem0[0][0], this.C, { room: hooked.room })
      }
      for (const part of inner) {
        part.fixed = true
        part.balanceWeight = hooked.openStem || hooked.weighs
      }
      if (hooked.openStem && hooked.parts.length === 1 && inner.length === 1) {
        const pair = Symbol()
        hooked.parts[0].hookPair = inner[0].hookPair = pair
      }
      if (hooked.weighs && !hooked.openStem) this.sweeps.push([hooked.parts, inner])
      return [...hooked.parts, ...inner]
    }
    const llHost = op === '⿺' ? this.cutLowerLeftHost(node, region, atRoot) : null
    if (llHost) {
      const inner = this.node(node[2], llHost.room)
      if (!this.partial && this.collide(llHost.parts, inner, region, 64) > this.C.COLLIDE) {
        this.fit(llHost.parts, inner, region, this.stem0[0][0], this.C, { room: llHost.room })
      }
      this.sweeps.push([llHost.parts, inner])
      return [...llHost.parts, ...inner]
    }
    // A cut form round a part (a stroke chain such as the frame of 马, or a declared frame such as
    // ⿴尸一 / ⿴尸〢) has no character that places what it holds, so the part fills the room the form's
    // own ink leaves, as a surround construct's does.
    const outerKey = keyOf(children[0])
    const outerIsCutCandidate = typeof children[0] === 'string'
      || (Array.isArray(children[0]) && children[0][0] in this.ENCLOSE)
    const cutFrame = this.separate || !(op in this.ENCLOSE) || !outerIsCutCandidate
      || (op === '⿴' && SPLIT_FRAMES.has(outerKey)) ? null
      : isComponentForm(outerKey, this.fontStyle) && !this.data.rec(outerKey)?.G
        ? this.declaredParts(outerKey, region) : null
    if (cutFrame) {
      const [x0, y0, x1, y1] = this.INSIDE[op]
      const w = region[2] - region[0], h = region[3] - region[1]
      const room = this.room(op, cutFrame, region)
        ?? [region[0] + x0 * w, region[1] + y0 * h, region[0] + x1 * w, region[1] + y1 * h]
      return [...cutFrame, ...this.node(children[1], room)]
    }
    const lao = this.laoComposition(op, children, region)
    if (lao) return lao
    const sibling = op === '⿺' ? null : this.formSibling(op, children, region, atRoot)
    if (sibling) return sibling
    const expandsRow = n => this.unknownAligned(n, 0)
      || (this.unknownAligned(n, 1) && n.slice(1).some(expandsRow))
    const unreadableRow = !atRoot && op === '⿰' && children.some(expandsRow)
    const binaryGaoMouth = op === '⿱' && children.length === 2 && children[0] === '羔' && Array.isArray(children[1])
      && children[1][0] === '⿱' && children[1][1] === '口' && keyOf(children[1][2]) === '⿵𦉪十' && !this.partial && this.ruleOn('gao-mouth')
    const ownTian = hasRepetition && onlyTianForms(key, this.fontStyle) ? this.tianCharacter(op, children, region, atRoot) : null
    if (ownTian) return ownTian
    // 門 round 天 inside a larger character is laid out at full size and set into its cell whole.
    if (!atRoot && this.hosted && this.layout?.ops.includes(op) && this.gateSeat(op, children)) {
      const gate = this.learned(op, children, null, true, crown)?.flat()
      if (gate) {
        const whole = union(gate.map(p => p.target))
        return gate.map(p => ({ ...p, target: mapped(p.target, whole, region) }))
      }
    }
    if (!binaryGaoMouth && this.hosted && this.layout && (!hasRepetition || ownFormsOnly(this.fontStyle) || onlyTianForms(key, this.fontStyle)) && !unreadableRow && children.length === 2 && this.hasHosts(op, children) && (atRoot ? this.layout.ops.includes(op) : op === '⿰' || op === '⿱')) {
      // A description nothing in the export spells as one character has nothing to integrate a host
      // cut with, so each operand is drawn from its own glyph.
      const learned = this.learned(op, children, atRoot ? null : region, !this.bySequence(keyOf(node)), crown)
      if (learned) return learned
    }
    if (!binaryGaoMouth && !this.separate && !hasRepetition && atRoot && op in this.AXIS && !this.rowHoldsEnclosure(node) && !this.forced(node) && !yuMismatch) {
      const moved = this.transplant(op, children)
      if (moved) return moved
    }
    return this.shares(op, children, region, atRoot, crown)
  }

  /** The letters of one Bopomofo syllable stacked in the block, centered and separated by a small
   *  gap. The letters come from the bundled Bopomofo outlines; without this a three-letter spelling
   *  shares by ink and the ㄙ, ㄨ and ㄥ fill the cell unevenly.
   *  @param {(string | any[])[]} children @param {number[]} region */
  bopomofoBlock(children, region) {
    const [x0, y0, x1, y1] = region, width = x1 - x0, height = y1 - y0
    const slot = height / children.length, tall = slot * 0.88
    const wide = width * 0.60, cx = (x0 + x1) / 2
    return children.flatMap((child, i) => {
      const top = y1 - (slot - tall) / 2 - i * slot
      return this.node(child, [cx - wide / 2, top - tall, cx + wide / 2, top])
    })
  }

  /** Stacked kana (`⿱` / `⿳`) spaced evenly with a clear vertical gap and natural aspect ratios,
   *  then optically tightened where tapered or slanted kana (e.g. `ア` over `イ`) leave excess
   *  ink-to-ink whitespace, so the Han neural layout never crams or overlaps them (e.g. `⿴囗⿱エン`).
   *  @param {string[]} children @param {number[]} region */
  kanaBlock(children, region) {
    const glyphs = children.map(ch => this.excluded(ch) ? null : this.glyph(ch))
    if (glyphs.some(g => !g)) return null
    const [x0, y0, x1, y1] = region, width = x1 - x0, height = y1 - y0
    if (width <= 0 || height <= 0) return null
    const cx = (x0 + x1) / 2, rcy = (y0 + y1) / 2
    const gapRatio = children.length === 2 ? 0.11 : 0.07
    const gap = height * gapRatio
    const bandH = (height - (children.length - 1) * gap) / children.length
    const maxW = width * 0.94
    const maxVertStretch = 1.35
    const maxHorizExtend = 1.22
    const parts = children.map((ch, i) => {
      const glyph = /** @type {any} */ (glyphs[i])
      const [gx0, gy0, gx1, gy1] = glyph.box
      const gw = gx1 - gx0, gh = gy1 - gy0
      const ratio = gw > 0 && gh > 0 ? gw / gh : 1
      const natW = bandH * ratio
      const w = Math.min(maxW, natW * maxHorizExtend)
      const h = natW > maxW * maxVertStretch ? (maxW * maxVertStretch) / ratio : bandH
      const bandTop = y1 - i * (bandH + gap)
      const cy = bandTop - bandH / 2
      return this.place(glyph, [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2], this.ink(ch), `glyph ${ch}`)
    })
    // Optically close excess ink-to-ink gap between tapered/slanted kana (e.g. ア over イ)
    // while keeping a crisp minimum ink clearance for flat-edged pairs (e.g. エ over ン).
    const minClear = height * (children.length === 2 ? 0.085 : 0.055)
    const optClear = height * (children.length === 2 ? 0.135 : 0.09)
    let totalClosed = 0
    for (let i = 0; i + 1 < parts.length; i++) {
      const gaps = facing([parts[i]], [parts[i + 1]], 1)
      if (!gaps || gaps.min <= minClear || gaps.median <= optClear) continue
      const close = Math.min(gaps.min - minClear, gaps.median - optClear, bandH * 0.30)
      if (close <= 0) continue
      for (let j = i + 1; j < parts.length; j++) {
        parts[j].target = [parts[j].target[0], parts[j].target[1] + close, parts[j].target[2], parts[j].target[3] + close]
      }
      totalClosed += close
    }
    if (totalClosed > 0) {
      const stackY0 = Math.min(...parts.map(p => p.target[1]))
      const stackY1 = Math.max(...parts.map(p => p.target[3]))
      const stackCy = (stackY0 + stackY1) / 2
      const stackH = Math.max(stackY1 - stackY0, 1)
      const maxPartW = Math.max(...parts.map(p => p.target[2] - p.target[0]), 1)
      const scale = Math.min(1.10, height / stackH, maxW / maxPartW)
      for (const p of parts) {
        const [px0, py0, px1, py1] = p.target
        p.target = [
          cx + (px0 - cx) * scale,
          rcy + (py0 - stackCy) * scale,
          cx + (px1 - cx) * scale,
          rcy + (py1 - stackCy) * scale,
        ]
      }
    }
    return parts
  }

  /** Two syllables in one block, set at the split the manuscript's blocks keep: the upper takes
   *  the top 54%, the lower the rest, and the lower reaches a little into the upper's band so the
   *  pair closes up rather than standing apart as two characters. @param {(string | any[])[]} children @param {number[]} region */
  hangulBlock(children, region) {
    const [x0, y0, x1, y1] = region, w = x1 - x0, h = y1 - y0
    const parts = children.map(child => {
      const { rest, tones } = typeof child === 'string' ? splitToneMarks(child) : { rest: child, tones: '' }
      return { run: typeof rest === 'string' ? runOfSyllable(rest) : '', node: rest, tones }
    })
    // Two syllables whose vowels sit under their initials run their letters down one column:
    // ᄃᆞ over 륵 sets ㄷ ᆞ ㄹ ㅡ ㄱ from top to bottom.
    const below = part => DOT_VOWELS.has(jamoVowel(part.run)) || BELOW_VOWELS.has(jamoVowel(part.run))
    const column = parts.every(part => part.run && below(part))
    // In a column the marks of both syllables stand together at the left of the block.
    // In a column the marks of both syllables stand together at the left of the block, sized as a
    // syllable's mark is rather than as the whole block's.
    const markFrame = [x0, y0 + h * 0.25, x0 + w * 0.5, y0 + h * 0.75]
    const marks = column ? markParts(this, parts.map(part => part.tones).join(''), markFrame, region) : []
    const face = marks.length ? markFace(region, union(marks.map(part => part.target))).face : region
    const [fx0, fy0, fx1, fy1] = face
    const fw = fx1 - fx0, fh = fy1 - fy0
    const letters = column ? parts.flatMap(part => [...part.run]) : []
    let drawn
    if (column) {
      // The consonants keep one size and the vowels most of it, so nothing runs thin, and every
      // letter takes the block's width the way the workshop's own drawings fill their face.
      const VOWEL = 0.78
      // Each letter's box runs a little past its slot, so neighbour strokes close up as they do in
      // the workshop's own drawings instead of leaving white between them.
      const OVERLAP = 0.1
      const kinds = letters.map(letter => jamoClass(letter))
      const consonants = kinds.filter(kind => kind !== 'V').length, vowels = kinds.length - consonants
      const unit = fh / (consonants + vowels * VOWEL)
      let top = fy1
      drawn = []
      letters.forEach((letter, i) => {
        const tall = kinds[i] === 'V', slot = tall ? unit * VOWEL : unit
        const height = slot * (1 + OVERLAP), width = fw * (tall ? 0.9 : 0.72)
        const cx = fx0 + fw / 2
        drawn.push(...this.runLeaf(letter, [cx - width / 2, top - height + (height - slot) / 2, cx + width / 2, top + (height - slot) / 2]))
        top -= slot
      })
    } else {
      // Both syllables share one span across the block, so neither stands off its partner.
      const upper = [x0 + 0.02 * w, y0 + 0.52 * h, x0 + 0.98 * w, y1]
      const lower = [x0 + 0.02 * w, y0, x0 + 0.98 * w, y0 + 0.58 * h]
      // A tone mark takes room at the left of its syllable; both syllables keep the same body
      // box, at full height, so neither is squashed or stands off the other.
      const boxes = [upper, lower]
      const voice = parts.map((part, index) => (part.tones ? markParts(this, part.tones, boxes[index], boxes[index]) : []))
      const gap = Math.min(w, h) * 0.06
      const inset = Math.max(0, ...voice.map(marks => (marks.length ? Math.max(...marks.map(mark => mark.target[2] - x0)) + gap : 0)))
      const syllable = (index) => {
        const part = parts[index], [, by0, bx1, by1] = boxes[index]
        const inner = inset ? [x0 + inset, by0, bx1, by1] : boxes[index]
        const body = part.run ? this.runLeaf(part.run, inner) : this.node(part.node, inner)
        for (const mark of voice[index]) mark.fixed = true
        return [...body, ...voice[index]]
      }
      drawn = [...syllable(0), ...syllable(1)]
    }
    for (const mark of marks) mark.fixed = true
    return [...drawn, ...marks]
  }

  /** A run of conjoining jamo that no glyph spells, stood in its syllable's 配置: the initial
   *  above a horizontal vowel or beside a vertical one, the final below, and the 아래아 a dot of
   *  its own under the initial. Every letter is drawn from its own outline, so the run carries the
   *  drawing's ink and weight like any other component.
   *  @param {string} run @param {number[]} region */
  runLeaf(run, region) {
    const [x0, y0, x1, y1] = region, w = x1 - x0, h = y1 - y0
    /** @param {number} a @param {number} b @param {number} c @param {number} d */
    const box = (a, b, c, d) => [x0 + a * w, y0 + b * h, x0 + c * w, y0 + d * h]
    const chars = [...run]
    const classes = chars.map(jamoClass)
    let at = 0
    // A run opens with one initial or several; a lone letter of any class stands for itself.
    /** @type {string[]} */ const initials = [chars[at++]]
    while (classes[at] === 'L') initials.push(chars[at++])
    /** @type {string[]} */ const vowels = []
    while (classes[at] === 'V') vowels.push(chars[at++])
    /** @type {string[]} */ const finals = []
    while (classes[at] === 'T') finals.push(chars[at++])
    if (!vowels.length) return this.node(initials[0], region)
    const below = BELOW_VOWELS.has(vowels[0]) || DOT_VOWELS.has(vowels[0])
    const hasFinal = finals.length > 0
    const parts = []
    // A stacked pair keeps room for its final; a pair side by side hangs the final under both.
    // The initial takes the width a consonant takes in a column, and beside a vowel it stands at
    // that vowel's middle without being squeezed.
    const initialBox = below
      ? (hasFinal ? box(0.14, 0.54, 0.86, 0.98) : box(0.14, 0.26, 0.86, 0.98))
      : (hasFinal ? box(0.02, 0.24, 0.50, 0.90) : box(0.01, 0.12, 0.52, 0.88))
    // Several initials share the initial's place side by side, as finals share theirs.
    const [ix0, iy0, ix1, iy1] = initialBox
    initials.forEach((letter, i) => {
      const from = ix0 + (ix1 - ix0) * (i / initials.length), to = ix0 + (ix1 - ix0) * ((i + 1) / initials.length)
      parts.push(...this.node(letter, [from, iy0, to, iy1]))
    })
    if (DOT_VOWELS.has(vowels[0])) {
      // 아라아 and its fellows are dots: a dot drawn to fill a letter's room would be a blob.
      // A dot keeps its own round shape: squaring it to a letter's room would draw a lozenge.
      const side = Math.min(w, h) * 0.15
      const cx = x0 + 0.5 * w
      const dot = hasFinal
        ? [cx - side / 2, y0 + 0.40 * h, cx + side / 2, y0 + 0.40 * h + side]
        : [cx - side / 2, y0 + 0.04 * h, cx + side / 2, y0 + 0.04 * h + side]
      for (const part of this.node(vowels[0], dot)) { part.fixed = true; parts.push(part) }
    } else {
      const vowelBox = below
        ? (hasFinal ? box(0.10, 0.34, 0.90, 0.56) : box(0.10, 0.14, 0.90, 0.42))
        : (hasFinal ? box(0.50, 0.34, 0.98, 0.98) : box(0.50, 0.06, 0.98, 0.96))
      // A compound vowel is written as its two letters, the first at the left or below.
      const [vx0, vy0, vx1, vy1] = vowelBox
      const count = vowels.length
      vowels.forEach((letter, i) => {
        const from = vx0 + (vx1 - vx0) * (i / count), to = vx0 + (vx1 - vx0) * ((i + 1) / count)
        parts.push(...this.node(letter, [from, vy0, to, vy1]))
      })
    }
    if (hasFinal) {
      const [fx0, fy0, fx1, fy1] = box(0.18, 0.02, 0.82, 0.32)
      const count = finals.length
      finals.forEach((letter, i) => {
        const from = fx0 + (fx1 - fx0) * (i / count), to = fx0 + (fx1 - fx0) * ((i + 1) / count)
        parts.push(...this.node(letter, [from, fy0, to, fy1]))
      })
    }
    return parts
  }

  /** A syllable carrying tone marks: it keeps only the part of the box the marks leave free, at the
   *  right, and the marks stand at the left as the tone of the syllable is written.
   *  @param {string} base @param {string} tones @param {number[]} region */
  toneLeaf(base, tones, region, cell = false) {
    const marks = markParts(this, tones, region, region)
    const face = markFace(region, union(marks.map(part => part.target)))
    const glyph = cell ? this.glyph(base) : null
    // The syllable draws as it would alone, in what the marks leave of the box; in a cell it fills
    // that remainder, as a cell lets a leaf stretch further than a composed part.
    const body = glyph
      ? [placed(glyph, tightBox(glyph), fitted(tightBox(glyph), face.face, Math.max(this.C.STRETCH, CELL_STRETCH)), this.ink(base), `cells ${base}`)]
      : this.node(base, face.face)
    // A dot has no stem, so the weight pass leaves it its size.
    for (const part of marks) part.fixed = true
    return [...body, ...marks]
  }

  /** The brush exports have no 𮇇. The two upper strokes of their own 米
   * sit on either side of the tall stem of their enclosing 木. */
  brushRiceFrame(rice, [left, right]) {
    if (this.excluded('木')) return null
    const parts = componentParts('⿰氵⿺木罒', undefined, this.fontStyle)
    if (!parts) return null
    const [, wood] = parts
    const dot = (index, target) => {
      const c = rice.contours[index]
      const stroke = placed(derived(rice, [c]), pointsBox(c.light), target, 0, '米')
      const [points] = drawnContours(stroke)
      return { ops: c.ops, light: points, heavy: points }
    }
    // Coordinates in the 木 outline, before the entire frame is fitted.
    const dots = [dot(left, [218, 554, 333, 695]), dot(right, [426, 561, 529, 728])]
    // The borrowed ⿰氵⿺木罒 sweep starts high (~480) for a flat 罒. Shear its
    // separate 捺 contour down along 木's stem (~230) so tall operands seat cleanly
    // above a low lower-left sweep while keeping the native brush tail intact.
    const woodContours = wood.part.contours.map((c, idx) => {
      if (idx !== 1 || wood.part.contours.length !== 2) return c
      const [x0, , x1] = pointsBox(c.light)
      let leftY = 0, minX = Infinity
      for (let k = 0; k < c.light.length; k += 2) {
        if (c.light[k] < minX) { minX = c.light[k]; leftY = c.light[k + 1] }
      }
      const drop = Math.max(0, leftY - 230)
      if (drop < 20 || x1 <= x0) return c
      const shear = pts => pts.map((v, k) => {
        if (k % 2 === 0) return v
        const t = Math.max(0, Math.min(1, (pts[k - 1] - x0) / (x1 - x0)))
        return v - drop * (1 - t)
      })
      return { ...c, light: shear(c.light), heavy: shear(c.heavy) }
    })
    const piece = derived(wood.part, [...woodContours, ...dots])
    piece.held = [480, 120, 940, 790]
    return { record: { h: '米' }, piece: this.clearLowerLeftRoom(piece, '米') }
  }

  /** Noto Serif CJK 𮇇 has a narrow, chopped right foot. Build the enclosing 米
   * from native 米 (dropping its short right diagonal) and 咫's unscaled sweeping foot. */
  serifRiceFrame(rice, indices) {
    if (this.excluded('咫')) return null
    const zhiRecord = this.glyphRecord('咫')
    if (!zhiRecord) return null
    const sweepIndex = SERIF_ZHI_SWEEP[outlineDigest(zhiRecord.p)]
    if (sweepIndex === undefined) return null
    const zhi = partOf(zhiRecord)
    const bake = (part, target, lightWeight, heavyWeight = [1, 1]) => {
      const base = placed(part, part.box, target, 0, '米')
      const light = drawnContours({ ...base, weight: lightWeight })
      const heavy = drawnContours({ ...base, weight: heavyWeight })
      return part.contours.map((c, i) => ({ ops: c.ops, light: light[i], heavy: heavy[i] }))
    }
    const miLeft = derived(rice, indices.map(i => rice.contours[i]))
    const sweep = derived(zhi, [zhi.contours[sweepIndex]])
    // Narrowing 米 to ~47% width thins its vertical stem; compensate its light master
    // to match native 𮇇/咫 (~60 em) and preserve full heavy-master travel for nested columns.
    const piece = derived(rice, [
      ...bake(miLeft, [45, -75, 445, 835], [0.90, 0.05], [1.85, 1.05]),
      ...bake(sweep, [252, -52, 952, 437], [0, 0], [1, 1]),
    ])
    piece.held = [470, 220, 940, 760]
    return { record: { h: '米' }, piece: this.clearLowerLeftRoom(piece, '米') }
  }

  /** 戶 or 户 raised over the part it frames, in a face whose cuts draw another door. */
  doorForm(op, node) {
    const frame = op === '⿸' ? doorFrame(this.fontStyle, node) : null
    const glyph = frame && !this.excluded(node) && this.own(node) ? this.glyph(node) : null
    if (!frame || !glyph) return null
    if (!this.doorCuts.has(node)) this.doorCuts.set(node, raisedDoor(glyph, frame))
    return { record: { h: node }, piece: this.doorCuts.get(node) }
  }

  /** A designed enclosing form of a whole operand, where the export has no cut of it: 电 as ⿺'s
   *  enclosing part from 𫌷. Answers a host-like `{ record, piece }`, or null. */
  enclosureForm(op, node, counterEntry = null) {
    if (op === '⿵' && node === '乃' && !this.ruleOn('top-enclosure-layout')) return null
    const door = this.doorForm(op, node)
    if (door) return door
    let entry = counterEntry ?? (typeof node === 'string' ? enclosureEntry(op, node, this.fontStyle) : null)
    if (!entry || this.excluded(node)) return null
    let [char, cuts] = entry, record = this.glyphRecord(char)
    if ((!record || this.excluded(char)) && (entry === DAI_GE_FRAME || entry === SERIF_RICE_SWEEP)) {
      entry = entry === DAI_GE_FRAME ? GE_FRAME : ENCLOSURE_FORMS['⿺']['米']
      ;[char, cuts] = entry; record = this.glyphRecord(char)
    }
    if (!record || this.excluded(char)) return null
    let digest = outlineDigest(record.p), indices = cuts[digest]
    if (!indices && (entry === DAI_GE_FRAME || entry === SERIF_RICE_SWEEP)) {
      entry = entry === DAI_GE_FRAME ? GE_FRAME : ENCLOSURE_FORMS['⿺']['米']
      ;[char, cuts] = entry; record = this.glyphRecord(char)
      if (!record || this.excluded(char)) return null
      digest = outlineDigest(record.p); indices = cuts[digest]
    }
    if (!indices) return null
    const glyph = partOf(record)
    if (entry === RICE_DOTS || entry === WOODBLOCK_RICE_DOTS) return this.brushRiceFrame(glyph, indices)
    if (entry === SERIF_RICE_SWEEP) {
      const built = this.serifRiceFrame(glyph, indices)
      if (built) return built
      return this.enclosureForm(op, node, ENCLOSURE_FORMS['⿺']['米'])
    }
    let contours = indices.map(i => glyph.contours[i])
    if (digest === FANGSONG_ZHI_HASH) {
      // In 咫 the left leg of 八 branches off 尺's sweep at (522, 172)
      // and returns at (548, 151). Join these two points in both masters.
      const c = contours[0], keep = c.ops.slice(0, 43), branch = c.ops.slice(43, 52)
      const size = ops => ops.reduce((n, op) => n + op[1] * 2, 0)
      const from = size(keep), to = from + size(branch)
      const trim = points => new Float64Array([...points.slice(0, from), ...points.slice(to)])
      contours[0] = { ...c, ops: [...keep, ...c.ops.slice(52)], light: trim(c.light), heavy: trim(c.heavy) }
    }
    if (digest === SERIF_BAI_HASH) {
      // Bring the upright of 克 inward, tapering the displacement to zero
      // at the tip of its hooked foot. Coordinates are from the 兡 donor.
      const [left, , tip] = glyph.box
      const shoulder = 520
      const narrow = points => points.map((v, i) => {
        if (i % 2) {
          // Only the upturned tip lies beyond x=830. Lower it above the
          // baseline so the bottom serif of a reflected 日 clears the hook.
          const tipShare = Math.max(0, Math.min(1, (points[i - 1] - 830) / 60))
          return v - Math.max(0, v) * 0.48 * tipShare
        }
        const distance = v <= shoulder ? v - left : (tip - v) * (shoulder - left) / (tip - shoulder)
        return v - 0.12 * Math.max(0, distance)
      })
      contours = contours.map(c => ({ ...c, light: narrow(c.light), heavy: narrow(c.heavy) }))
    }
    const wangSpec = COMPRESSED_WANG[digest]
    if (wangSpec) {
      // Compress 网's two internal 乂 contours into the upper half of 冂, opening the lower pocket.
      const [s0, s1] = wangSpec.srcY, [d0, d1] = wangSpec.dstY
      const mapY = points => points.map((v, i) => i % 2 ? d0 + ((v - s0) / (s1 - s0)) * (d1 - d0) : v)
      contours = contours.map((c, idx) => idx === wangSpec.frame ? c : { ...c, light: mapY(c.light), heavy: mapY(c.heavy) })
    }
    let piece = derived(glyph, contours)
    // Where the designed character sets what the frame holds: 巴's box in 爬.
    const held = glyph.contours.filter((_, i) => !indices.includes(i)).map(c => pointsBox(c.light))
    // 𭰲 holds 氵 beside its 冂 as well as 并 inside, so its other strokes mark no seat; the part is
    // fitted to the frame's opening.
    if (held.length && char !== '𭰲') piece.held = union(held)
    if (digest === REGULAR_MEN_HASH) piece.held = [305, 80, 685, 535]
    if (digest === WOODBLOCK_JI_HASH) piece.held = [274, 47, 646, 681]
    if (wangSpec) piece.held = wangSpec.held
    if (char === '罔' && piece.held) {
      // Keep the enclosed component clear below 罔's middle horizontal bar so top dots do not fuse into it.
      const bars = contours.map(c => pointsBox(c.light)).filter(b => b[2] - b[0] > 350 && b[1] > 350 && b[3] < 660)
      if (bars.length) {
        const barBottom = Math.min(...bars.map(b => b[1]))
        piece.held = [piece.held[0], piece.held[1], piece.held[2], Math.min(piece.held[3], barBottom - 25)]
      }
    }
    if (op === '⿹' && (node === '戋' || node === '㦮')) {
      const multi = this.addHalberdBars(glyph, piece, contours, node === '戋' ? 1 : 2)
      if (!multi) return null
      multi.held = piece.held
      piece = multi
    } else if (op === '⿹' && char === '戴') {
      const [bx0, by0, bx1, by1] = piece.box, bw = bx1 - bx0, bh = by1 - by0
      const bar = contours.find(c => { const b = pointsBox(c.light); return (b[2] - b[0]) > 0.7 * bw && (b[3] - b[1]) < 0.22 * bh })
      if (bar) piece.barBottom = pointsBox(bar.light)[1]
    }
    // 寸 interlocks with the crossbar and hook of 克. A box-shaped replacement
    // needs clearance at both corners, even though 寸 itself leaves them empty.
    if (char === '兡') {
      // Serif's 百 projects its top 一 over 克. Its rectangular body is the
      // usable seat for baiSeat operands; other operands use the full ink-free opening.
      const body = digest === SERIF_BAI_HASH
        ? union([2, 3, 4, 5].map(i => pointsBox(glyph.contours[i].light))) : piece.held
      piece.held = digest === SERIF_BAI_HASH
        ? [body[0] - 48, body[1] + 85, body[2] - 7, body[3]]
        : shrunk(body, 0.92)
      const opening = this.roomFromInk('⿺', [placed(piece, piece.box, piece.box, 0, 'host 兡')], piece.box)
      if (opening) {
        const tipInset = (piece.box[2] - piece.box[0]) * 0.02
        piece.openHeld = [opening[0], opening[1], opening[2] - tipInset, opening[3]]
      }
    } else if ((lowerLeftFrames.has(node) || brushClaw(node, this.fontStyle)) && piece.held) this.clearLowerLeftRoom(piece, char)
    else if (op === '⿹' && rightTopFrames.has(node) && piece.held) this.clearRightTopRoom(piece, char)
    return { record: { h: char }, piece }
  }

  /** Add one (戋) or two (㦮) horizontal bars to 戴/戒's 戈 frame, matching bar weight and angle. */
  addHalberdBars(glyph, basePiece, contours, extra) {
    const [bx0, by0, bx1, by1] = basePiece.box, bw = bx1 - bx0, bh = by1 - by0
    const barIdx = contours.findIndex(c => {
      const b = pointsBox(c.light)
      return (b[2] - b[0]) > 0.7 * bw && (b[3] - b[1]) < 0.22 * bh
    })
    if (barIdx >= 0) {
      const bar = contours[barIdx]
      const lb = pointsBox(bar.light), hb = pointsBox(bar.heavy)
      const lh = lb[3] - lb[1], hh = hb[3] - hb[1]
      const dotIdx = contours.findIndex((c, idx) => {
        if (idx === barIdx) return false
        const b = pointsBox(c.light)
        return (b[2] - b[0]) < 0.35 * bw && b[1] > by0 + 0.6 * bh
      })
      // Clone 戴/戒's own flat horizontal bar (no slant, matching woodblock) with staggered upper/lower widths.
      const lift = extra === 1 ? 58 : 88
      const scaleY = extra === 1 ? 0.90 : 0.80
      const scaleYHeavy = extra === 1 ? 0.80 : 0.68
      const stepLight = Math.max(lh * (extra === 1 ? 1.85 : 1.55), bh * (extra === 1 ? 0.125 : 0.105))
      const stepHeavy = Math.max(hh * scaleYHeavy * (extra === 1 ? 1.35 : 1.18), stepLight)
      const transformBar = (pts, box, sy, dy, trimLeft, trimRight) => {
        const cy = (box[1] + box[3]) / 2
        const [x0, , x1] = box, w = x1 - x0 || 1
        const tx0 = x0 + trimLeft * w, tx1 = x1 - trimRight * w
        const out = new Float64Array(pts.length)
        for (let i = 0; i < pts.length; i += 2) {
          out[i] = tx0 + (pts[i] - x0) * (tx1 - tx0) / w
          out[i + 1] = cy + (pts[i + 1] - cy) * sy + dy
        }
        return out
      }
      const nextContours = contours.map((c, idx) => {
        if (idx === barIdx) {
          return {
            ...c,
            light: transformBar(c.light, lb, scaleY, lift, 0.08, 0.03),
            heavy: transformBar(c.heavy, hb, scaleYHeavy, lift, 0.08, 0.03),
          }
        }
        if (idx === dotIdx) {
          const shiftY = pts => pts.map((v, i) => i % 2 ? v + lift * 0.82 : v)
          return { ...c, light: shiftY(c.light), heavy: shiftY(c.heavy) }
        }
        return c
      })
      let lowestBottom = lb[1] + lift
      for (let k = 1; k <= extra; k++) {
        const isLast = k === extra
        const tl = isLast ? 0 : 0.04, tr = isLast ? 0 : 0.015
        const light = transformBar(bar.light, lb, scaleY, lift - k * stepLight, tl, tr)
        const heavy = transformBar(bar.heavy, hb, scaleYHeavy, lift - k * stepHeavy, tl, tr)
        const lBot = pointsBox(light)[1], hBot = pointsBox(heavy)[1]
        lowestBottom = Math.min(lowestBottom, lBot - 0.50 * Math.max(0, lBot - hBot))
        nextContours.push({ ...bar, light, heavy })
      }
      const result = derived(glyph, nextContours)
      result.barBottom = lowestBottom
      return result
    }
    if (this.excluded('一')) return null
    const oneGlyph = this.glyph('一')
    if (!oneGlyph?.contours?.length) return null
    const baseFrame = placed(basePiece, basePiece.box, basePiece.box, 0, 'host 戒')
    const opening = this.roomFromInk('⿹', [baseFrame], basePiece.box)
    if (!opening) return null
    // Measure 戒's horizontal bar thickness and slope via vertical scanlines strictly left of ㇂.
    const measureBar = (part, box, frac1, frac2, yMin, yMax) => {
      const N = 256, mask = fill(groupRings([part]), N, box)
      const w = box[2] - box[0] || 1, h = box[3] - box[1] || 1
      const sample = frac => {
        const col = Math.round(frac * (N - 1))
        const rMin = Math.max(0, Math.floor((box[3] - yMax) / h * N))
        const rMax = Math.min(N - 1, Math.ceil((box[3] - yMin) / h * N))
        let top = -1, bot = -1
        for (let r = rMin; r <= rMax; r++) {
          if (mask[r * N + col]) {
            if (top < 0) top = r
            bot = r
          } else if (top >= 0) break
        }
        if (top < 0) return null
        const yTop = box[3] - top / N * h, yBot = box[3] - (bot + 1) / N * h
        return { x: box[0] + frac * w, mid: (yTop + yBot) / 2, thick: yTop - yBot }
      }
      const s1 = sample(frac1), s2 = sample(frac2)
      if (!s1 || !s2) return null
      return {
        thick: (s1.thick + s2.thick) / 2,
        slope: (s2.mid - s1.mid) / (s2.x - s1.x),
        midAt: x => s1.mid + (x - s1.x) * (s2.mid - s1.mid) / (s2.x - s1.x),
      }
    }
    const geM = measureBar(baseFrame, basePiece.box, 0.15, 0.35, by0 + 0.45 * bh, by1 - 40)
    const onePart = placed(oneGlyph, oneGlyph.box, oneGlyph.box, 0, '一')
    const oneM = measureBar(onePart, oneGlyph.box, 0.25, 0.75, oneGlyph.box[1], oneGlyph.box[3])
    if (!geM || !oneM) return null
    const one = oneGlyph.contours[0]
    const ob = pointsBox(one.light), ow = ob[2] - ob[0] || 1
    const oneCy = oneM.midAt((ob[0] + ob[2]) / 2)
    const barScaleY = (geM.thick / oneM.thick) * (extra === 1 ? 1.0 : 0.90)
    const isHighBar = geM.midAt(bx0 + 0.3 * bw) > by0 + 0.74 * bh
    const tx0 = bx0 + 0.01 * bw, tx1 = bx1 - 0.09 * bw
    const mapBar = (pts, targetMidAtCenter, x0 = tx0, x1 = tx1, sy = barScaleY) => {
      const cx = (x0 + x1) / 2, sx = (x1 - x0) / ow
      const deltaSlope = geM.slope - oneM.slope * (sy / sx)
      const out = new Float64Array(pts.length)
      for (let i = 0; i < pts.length; i += 2) {
        const x = x0 + (pts[i] - ob[0]) * sx
        const y = targetMidAtCenter + (pts[i + 1] - oneCy) * sy + (x - cx) * deltaSlope
        out[i] = x
        out[i + 1] = y
      }
      return out
    }
    const added = []
    let lowestBottom
    let nextContours = contours
    const stepY = Math.max(geM.thick * (extra === 1 ? 2.85 : 2.45), bh * (extra === 1 ? 0.135 : 0.115))
    if (!isHighBar) {
      // In FangSong, Regular, and Pen-Writing, 戒's bar sits in the middle-upper band with generous
      // room above it. Place the shorter upper bar ABOVE 戒's bar (parallel and weight-matched),
      // lifting 丶 cleanly above it, and split 㦮 one above and one below.
      const dotIdx = contours.findIndex(c => {
        const b = pointsBox(c.light)
        return (b[2] - b[0]) < 0.35 * bw && b[1] > by0 + 0.6 * bh
      })
      if (dotIdx >= 0) {
        const liftDot = extra === 1 ? 72 : 76
        const shiftY = pts => pts.map((v, i) => i % 2 ? v + liftDot : v)
        nextContours = contours.map((c, idx) => idx === dotIdx ? { ...c, light: shiftY(c.light), heavy: shiftY(c.heavy) } : c)
      }
      const upX0 = tx0 + 0.16 * (tx1 - tx0), upX1 = tx1 - 0.06 * (tx1 - tx0)
      const upMid = geM.midAt((upX0 + upX1) / 2) + stepY
      added.push({ ...one, light: mapBar(one.light, upMid, upX0, upX1), heavy: mapBar(one.heavy, upMid, upX0, upX1) })
      if (extra === 2) {
        const loX0 = tx0 - 0.02 * bw, loX1 = tx1 + 0.02 * bw
        const loMid = geM.midAt((loX0 + loX1) / 2) - stepY
        const light = mapBar(one.light, loMid, loX0, loX1)
        const heavy = mapBar(one.heavy, loMid, loX0, loX1)
        lowestBottom = pointsBox(light)[1]
        added.push({ ...one, light, heavy })
      }
    } else {
      // Woodblock's 戒 bar sits high under 丶; place weight- and angle-matched bar(s) below it,
      // slightly wider than the upper bar like native 戋/㦮.
      const wbStep = Math.max(geM.thick * (extra === 1 ? 3.5 : 2.8), bh * (extra === 1 ? 0.125 : 0.105))
      for (let k = 1; k <= extra; k++) {
        const growL = k === extra ? 0.03 * bw : 0.01 * bw
        const growR = k === extra ? 0.02 * bw : 0.01 * bw
        const x0 = tx0 - growL, x1 = tx1 + growR
        const mid = geM.midAt((x0 + x1) / 2) - k * wbStep
        const light = mapBar(one.light, mid, x0, x1, barScaleY * 0.96)
        const heavy = mapBar(one.heavy, mid, x0, x1, barScaleY * 0.96)
        lowestBottom = lowestBottom === undefined ? pointsBox(light)[1] : Math.min(lowestBottom, pointsBox(light)[1])
        added.push({ ...one, light, heavy })
      }
    }
    const result = derived(glyph, [...nextContours, ...added])
    if (lowestBottom !== undefined) result.barBottom = lowestBottom
    return result
  }

  /** Set the lower-left cavity of a ⿹ donor frame, keeping full baseline height and clear right edge. */
  clearRightTopRoom(piece, char) {
    const [l, b, r, t] = piece.held
    const [bx0, by0, bx1, by1] = piece.box, bw = bx1 - bx0, bh = by1 - by0
    const gap = Math.max(28, bh * 0.032)
    const top = piece.barBottom !== undefined ? Math.min(t, piece.barBottom - gap) : t
    // Trim the right edge just enough to clear 戈's curved 丿 without uniformly shrinking the inner glyph.
    const maxRight = char === '戴' ? bx0 + 0.545 * bw : char === '貳' ? r : Math.min(r, bx0 + 0.52 * bw)
    const right = Math.min(r, maxRight)
    const left = l
    if (top > b + 60 && right > left + 60) {
      piece.held = [left, b, right, top]
    } else {
      const frame = placed(piece, piece.box, piece.box, 0, `host ${char}`)
      const opening = this.roomFromInk('⿹', [frame], piece.box)
      if (opening) piece.held = [Math.max(left, opening[0]), Math.max(b, opening[1]), Math.min(right, opening[2]), Math.min(t, opening[3])]
    }
    return piece
  }

  /** Intersect a donor's interior with the ink-free space above its foot on the closed sides
   *  (left, bottom), while keeping the full ink-free opening on the open sides (right, top)
   *  with a small sweep-tip allowance on the right. Keep 尅's shoulder-aligned cap so 口/日
   *  in 克 stay proportional; let 𮇇/米 use the full opening without 亡's narrow left inset. */
  clearLowerLeftRoom(piece, char) {
    const frame = placed(piece, piece.box, piece.box, 0, `host ${char}`)
    const opening = this.roomFromInk('⿺', [frame], piece.box)
    if (opening) {
      const [l, b, r, t] = piece.held
      if (char === '尅') {
        const clear = [Math.max(l, opening[0]), Math.max(b, opening[1]), Math.min(r, opening[2]), Math.min(t, opening[3])]
        if (clear[0] < clear[2] && clear[1] < clear[3]) piece.held = shrunk(clear, 0.90)
      } else {
        const tipInset = (piece.box[2] - piece.box[0]) * 0.02
        const left = (char === '𮇇' || char === '米') ? opening[0] : Math.max(l, opening[0])
        const bottom = (char === '𮇇' || char === '米') ? opening[1] : Math.max(b, opening[1])
        const clear = [left, bottom, opening[2] - tipInset, opening[3]]
        if (clear[0] < clear[2] && clear[1] < clear[3]) piece.held = clear
      }
    }
    return piece
  }

  /** The kin an enclosing part is drawn as (`_kin`): of the characters written over the same lower
   *  part that many hold in that place (走 for 足, 麥 for ⿱𡗗夂), the one with most hosts there, as
   *  `{ char, own }` with the outer's own tree; null when the outer is written otherwise, has no such
   *  kin, or the export has no kin table (`data.kin`). */
  kin(op, outer) {
    let own
    if (typeof outer === 'string') {
      const sequence = this.sequenceOf(outer)
      if (!sequence) return null
      try { own = this.parse(sequence) } catch { return null }
    } else if (op === '⿺') {
      // A described outer only round a part held beside its upper part, over its sweep, where a
      // stack leaves that part no room; under ⿸ (⿱丷厂) the stack already holds it.
      own = outer
    } else return null
    if (!(Array.isArray(own) && own[0] === '⿱' && typeof own[2] === 'string')) return null
    // A pass still loading host lists finds no host for parts that have them: the table is asked
    // for once they are read.
    if (this.partial) return null
    const table = this.data.kin?.()
    if (!table) return null
    const place = this.slot(op, 0)
    let best = null
    for (const [char, held] of table.lower[place]?.[own[2]] ?? []) {
      // A drawing that excludes hosts counts the kin's hosts again without them.
      const count = this.exclude.size ? this.hostsOf(char, place, true).filter(h => !this.excluded(h.h)).length : held
      if (char !== outer && count >= table.KIN_OUTER_HOSTS && (!best || count > best.count)) best = { count, char }
    }
    return best && { char: best.char, own }
  }

  /** An enclosing part drawn as its kin's (`_kin_outer`): 足 round 羽 in 䟳 as 走's sweep, cut from a
   *  host, under 口 in 土's place; ⿱𡗗夂 round 面 as 麥's sweep, under 𡗗 in 來's place. Null when
   *  no host cuts. */
  kinOuter(op, outer, kin, inner, box, innerBox) {
    const C = this.C, table = this.data.kin(), place = this.slot(op, 0)
    const cuts = table.cuts[`${place}\t${kin.char}`] ?? {}
    // The kin cut along KanjiVG's groups of its own two parts (走 into 土 and 龰), whose outlines
    // interlock too closely for a geometric cut: so only from characters KanjiVG draws (those the
    // table cuts), the best ranked first.
    const ranked = this.ranked(op, 0, kin.char, [inner], box, true).map(([, found]) => found.record.h)
    const listed = this.hostsOf(kin.char, place, true).map(h => h.h).filter(h => !this.excluded(h))
    const chars = [...new Set([...ranked, ...listed])].filter(h => Object.hasOwn(cuts, h)).slice(0, table.KIN_TRIED)
    const candidates = []
    let unread = false
    for (const char of chars) {
      if (!cuts[char]) continue
      const glyph = this.glyph(char)
      // A host whose record is still loading is tried once it is read.
      if (!glyph) { if (this.partial) unread = true; continue }
      const [top, lower] = cuts[char].map(indices => kanjivgCut(derived(glyph, indices.map(k => glyph.contours[k]))))
      candidates.push({ char, top, lower, frame: union([top.box, lower.box]) })
    }
    if (!candidates.length) return null
    // A ranked host is the one the place scores best. The export's list is otherwise unranked, and
    // a cut splitting the kin at the wrong height leaves the upper operand too little room
    // (Zhuque's 麩 keeps 來's legs in the sweep): take the split nearest the middle of those listed.
    let chosen = candidates.find(c => ranked.includes(c.char))
    if (!chosen && unread) return null
    if (!chosen) {
      const shares = candidates.map(c => (c.top.box[3] - c.top.box[1]) / Math.max(c.frame[3] - c.frame[1], 1)).sort((a, b) => a - b)
      const middle = shares.length % 2 ? shares[(shares.length - 1) / 2] : (shares[shares.length / 2 - 1] + shares[shares.length / 2]) / 2
      let nearest = Infinity, even = Infinity
      for (const c of candidates) {
        const share = (c.top.box[3] - c.top.box[1]) / Math.max(c.frame[3] - c.frame[1], 1)
        const distance = Math.abs(share - middle), fromMiddle = Math.abs(share - 0.5)
        if (distance < nearest || (distance === nearest && fromMiddle < even)) { chosen = c; nearest = distance; even = fromMiddle }
      }
    }
    const { char, top, lower, frame } = chosen
    const drawn = [placed(lower, lower.box, mapped(lower.box, frame, box), this.ink(char), `kin ${char}`)]
    const room = mapped(top.box, frame, box)
    // A cut holding only the outer's left half (Zhuque's 麩 keeps no room for 面) is carried across
    // the enclosing box as it stands, and the upper part keeps clear of the enclosed part's box; a
    // cut spanning the box already leaves that room.
    const narrow = (frame[2] - frame[0]) < (table.KIN_NARROW ?? C.KIN_NARROW ?? 0.8) * (box[2] - box[0])
    const right = op === '⿺' || op === '⿸' ? Math.min(room[2], innerBox[0] - C.FACING[0]) : room[2]
    const upper = typeof outer === 'string' ? this.upperOf(outer) : null
    // An enclosing character's own upper part always stands narrow over its sweep; a described one
    // keeps the cut's width unless the cut spans only part of the box.
    const left = upper || narrow ? Math.max(right, room[0] + (room[2] - room[0]) / 3) : room[2]
    let above
    if (upper) {
      // In the kin's upper part's room, short of the enclosed part's box by the gap neighbours
      // keep, its proportions kept within `STRETCH`.
      const target = fitted(upper.part.box, [room[0], room[1], left, room[3]], C.STRETCH)
      above = [placed(upper.part, upper.part.box, target, this.ink(upper.source), `kin ${upper.source}`)]
    } else above = this.node(kin.own[1], [room[0], room[1], left, room[3]])
    this.settle(above, placed(top, top.box, room, 0, `kin ${char}`), drawn)
    // A separated drawing keeps reading order, the upper operand first.
    return this.separate ? [...above, ...drawn] : [...drawn, ...above]
  }

  /** An upper part drawn into a kin's upper room, its foot lowered as far as it stands short of the
   *  lower part where the kin's own upper part stands (`_settled`): 𡗗's 人 ends above 夊 where 來's
   *  legs reach into it in 麥. Each part's own gap counts, so a part ending lower than its
   *  neighbours is not lowered into the sweep by their median. Its proportions stay within `STRETCH`.
   *  The parts move in place, so a joint or sweep recorded on them follows. */
  settle(upper, kinTop, lower) {
    const gaps = upper.map(p => facing([p], lower, 1)).filter(Boolean).map(g => g.median)
    const kin = facing([kinTop], lower, 1)
    if (!gaps.length || !kin || Math.min(...gaps) <= kin.median) return
    const frame = union(upper.map(p => p.target))
    const lowered = [frame[0], frame[1] - (Math.min(...gaps) - kin.median), frame[2], frame[3]]
    const targets = upper.map(p => mapped(p.target, frame, lowered))
    if (targets.every((target, k) => stretchOf(upper[k].source, target) <= this.C.STRETCH)) upper.forEach((p, k) => { p.target = targets[k] })
  }

  /** Horizontally tuck a sweeping foot whose upper stroke leans past `limit` (serif/regular 𬼂):
   *  linearly compresses `[leftInk, topMaxX]` into `[leftInk, limit]` and stretches the bottom
   *  tail `[topMaxX, rightInk]` across `[limit, rightInk]` so straight strokes stay straight and
   *  brush curves keep their form. Returns null when no tuck is needed. */
  tuckSweepUpper(parts, low, innerLeft, limit) {
    const [x0, y0, , y1] = low
    if (limit <= x0 || y1 <= y0) return null
    const midY = y0 + (y1 - y0) * 0.45
    let topMaxX = x0, rMax = x0, lMin = Infinity, found = false
    for (const p of parts) {
      if (p.target[0] >= innerLeft || p.target[2] <= innerLeft) continue
      const rings = groupRings([p])
      let rX = x0, lX = Infinity, tX = x0
      for (const r of rings) {
        for (let i = 0; i < r.length; i += 2) {
          if (r[i] > rX) rX = r[i]
          if (r[i] < lX) lX = r[i]
          if (r[i + 1] >= midY && r[i] > tX) tX = r[i]
        }
      }
      // Only a sweeping foot (bottom extends noticeably past its upper stroke) is tucked.
      if (rX > innerLeft && tX < rX - (rX - x0) * 0.1 && tX > topMaxX) {
        topMaxX = tX; rMax = rX; lMin = lX; found = true
      }
    }
    if (!found || topMaxX <= limit || rMax <= topMaxX || limit <= lMin) return null
    const sLeft = (limit - lMin) / Math.max(1, topMaxX - lMin)
    const sRight = (rMax - limit) / Math.max(1, rMax - topMaxX)
    const warp = (pts, src, tgt) => {
      const sx = (tgt[2] - tgt[0]) / Math.max(1, src[2] - src[0])
      if (sx <= 0) return pts
      const out = new Float32Array(pts.length)
      for (let i = 0; i < pts.length; i += 2) {
        const tx = tgt[0] + (pts[i] - src[0]) * sx
        const ntx = tx <= topMaxX ? lMin + (tx - lMin) * sLeft : tx <= rMax ? limit + (tx - topMaxX) * sRight : tx
        out[i] = src[0] + (ntx - tgt[0]) / sx
        out[i + 1] = pts[i + 1]
      }
      return out
    }
    return parts.map(p => {
      if (p.target[0] >= innerLeft) return p
      const contours = p.part.contours.map(c => {
        const light = warp(c.light, p.source, p.target)
        return { ...c, light, heavy: c.heavy === c.light ? light : warp(c.heavy, p.source, p.target) }
      })
      const part = derived(p.part, contours)
      const nb = part.box
      return { ...p, part, source: nb, target: mapped(nb, p.source, p.target) }
    })
  }

  /** A described lower-left enclosing part no kin draws (⿱日⿽𬼂丶 round 頁, R+1C14): its upper part in the
   *  column left of the enclosed part's box, its lower part along the foot where the stack sets it,
   *  so the enclosed part stands beside the upper part over the foot: the parts, and the enclosed
   *  part's box cut to the room they leave it. Null for any other outer. */
  describedSweep(op, outer, box, innerBox, region) {
    // A hook frame (⿱日乚) measures the ink it restores against the plain stack.
    if (op !== '⿺' || this.partial || this.measuringHookInk || !Array.isArray(outer) || outer.note) return null
    // Of three parts the last is the foot: ⿳十日九 stands as ⿱十日 over 九.
    if (outer[0] === '⿳' && outer.length === 4) outer = ['⿱', ['⿱', outer[1], outer[2]], outer[3]]
    if (outer[0] !== '⿱' || outer.length !== 3) return null
    const stack = this.learnedBoxes('⿱', outer.slice(1), box)
    if (!stack) return null
    const [top, rawLow] = stack
    const right = Math.min(top[2], innerBox[0] - this.C.FACING[0])
    if (right - box[0] < (box[2] - box[0]) / 4) return null
    // Keep the foot clear of the upper part's underside when the learned stack overlaps them.
    const lowTop = Math.min(rawLow[3], top[1] - this.C.FACING[1] * 0.5)
    const low = lowTop > rawLow[1] ? [rawLow[0], rawLow[1], rawLow[2], lowTop] : rawLow
    const above = this.node(outer[1], [box[0], top[1], right, top[3]])
    const footNode = outer[2]
    const rawBelow = this.node(footNode, low)
    let below = this.tuckSweepUpper(rawBelow, low, innerBox[0], right) ?? rawBelow
    // For a lower-right surround foot (⿽𬼂丶) that needed tucking, seat the inner dot natively in the tucked sweep's cavity.
    if (below !== rawBelow && Array.isArray(footNode) && !footNode.note && footNode[0] === '⿽' && footNode.length === 3) {
      const tuckedSweep = this.tuckSweepUpper(this.node(footNode[1], low), low, innerBox[0], right)
      if (tuckedSweep) {
        const sweepY0 = Math.min(...tuckedSweep.map(p => p.target[1]))
        const sweepY1 = Math.max(...tuckedSweep.map(p => p.target[3]))
        const dotRoom = this.room('⿽', tuckedSweep, [low[0], Math.max(low[1], sweepY0), right, Math.min(low[3], sweepY1)])
        let dotBox = dotRoom || [low[0], low[1] + (low[3] - low[1]) * 0.35, Math.min(right, low[0] + (right - low[0]) * 0.55), low[3]]
        const maxW = (right - low[0]) * 0.45, maxH = (low[3] - low[1]) * 0.48
        const dw = dotBox[2] - dotBox[0], dh = dotBox[3] - dotBox[1]
        if (dw > maxW || dh > maxH) {
          const nw = Math.min(dw, maxW), nh = Math.min(dh, maxH)
          const cx = (dotBox[0] + dotBox[2]) / 2, cy = (dotBox[1] + dotBox[3]) / 2
          dotBox = [cx - nw / 2, cy - nh / 2, cx + nw / 2, cy + nh / 2]
        }
        below = [...tuckedSweep, ...this.node(footNode[2], dotBox)]
      }
    }
    // A separated drawing keeps reading order, the upper operand first.
    const parts = this.separate ? [...above, ...below] : [...below, ...above]
    // A lower part rising at the right leaves the enclosed part only the room above it.
    const room = this.room(op, parts, region)
    const cut = room && [Math.max(room[0], innerBox[0]), Math.max(room[1], innerBox[1]), Math.min(room[2], innerBox[2]), Math.min(room[3], innerBox[3])]
    return { parts, held: cut && cut[0] < cut[2] && cut[1] < cut[3] ? cut : innerBox }
  }

  /** The upper part of an enclosing character written over a lower part (`_upper`), as the first
   *  character holding it on the left draws it, narrow as it stands over a sweep (⻊'s 口), cut along
   *  KanjiVG: `{ part, source }`, or null. */
  upperOf(outer) {
    const found = this.data.kin?.()?.upper[outer]
    if (!found || this.excluded(found[0])) return null
    const glyph = this.glyph(found[0])
    return glyph && { part: kanjivgCut(derived(glyph, found[1].map(k => glyph.contours[k]))), source: found[0] }
  }

  /** Seat the inner group where the designed character sets its own: ⿺爪口's 口 in 巴's place in
   *  爬, so the inner part keeps clear of the sweep. */
  seatInDesignedFrame(op, children, groups) {
    if (!enclosureEntry(op, children[0], this.fontStyle)) return
    if (this.gateSeat(op, children)) return
    const frame = groups[0]?.find(p => p.part?.held)
    if (!frame || !groups[1]?.length) return
    let room = mapped(frame.part.held, frame.source, frame.target)
    const box = union(groups[1].map(drawnBox))
    const inner = unflippedOperand(children[1])
    const borrowed = groups[1].every(p => /^(learned|host) /.test(p.origin ?? ''))
    const bai = enclosureEntry(op, children[0], this.fontStyle) === KE_BAI && this.baiSeat(children[1], room)
    if (!bai && frame.part.openHeld) room = mapped(frame.part.openHeld, frame.source, frame.target)
    const own = (children[0] === '米' || children[0] === '走') && !borrowed && typeof inner === 'string' && !isEmpty(inner) && !this.excluded(inner) && this.glyph(inner)
    const ownSeat = own ? fitted(tightBox(own), room, 1.15) : bai
    const seat = ownSeat || fitted(box, room, this.C.STRETCH)
    // Never enlarge a single dot (丶) to fill a multi-stroke donor room (e.g. 风's 乂 room in 凡 ⿵几丶).
    if (children[1] === '丶') {
      const bw = box[2] - box[0], bh = box[3] - box[1]
      const sw = seat[2] - seat[0], sh = seat[3] - seat[1]
      if (sw > bw && sh > bh) {
        const cx = (room[0] + room[2]) / 2, cy = (room[1] + room[3]) / 2
        seat[0] = cx - bw / 2; seat[1] = cy - bh / 2; seat[2] = cx + bw / 2; seat[3] = cy + bh / 2
      }
    }
    const mouth = children[0] === '克' && ownSeat && groups[1].length === 1 && this.baiMouth(children[1], groups[1][0].target)
    if (mouth) {
      Object.assign(groups[1][0], mouth)
      // Keep 克 at its native weight when balancing the borrowed mouth.
      frame.weightLimit = [0, 0]
    }
    for (const p of groups[1]) {
      p.target = mapped(p.target, box, seat)
      if (p.flips) p.flips = p.flips.map(flip => ({
        ...flip, about: mapped([...flip.about, ...flip.about], box, seat).slice(0, 2),
      }))
    }
    if (op === '⿺' && !bai && !this.partial) {
      const fitRegion = union([...groups[0].map(p => p.target), room])
      if (this.collide(groups[0], groups[1], fitRegion, 128) > this.C.COLLIDE) {
        const beforeFit = union(groups[1].map(drawnBox))
        if (this.fit(groups[0], groups[1], fitRegion, this.stem0[0][0], this.C, { size: 128, room, anchor: centre(room), bounds: room })) {
          const afterFit = union(groups[1].map(drawnBox))
          for (const p of groups[1]) {
            if (p.flips) p.flips = p.flips.map(flip => ({
              ...flip, about: mapped([...flip.about, ...flip.about], beforeFit, afterFit).slice(0, 2),
            }))
          }
        }
      }
    }
    if (op === '⿹' && rightTopFrames.has(children[0])) {
      if (this.fontStyle === 'pen-writing' && !this.partial) {
        // Kureedo's synthetic heavy master grows inward, so staticBalance's STATIC_WEIGHT / 2 cap
        // (0.375) leaves scaled inner glyphs noticeably thinner than the full-scale outer frame.
        const stem = this.stem0
        const ratio = [0, 1].map(axis => stem[axis][1] / stem[axis][0] - 1)
        const fScale = scaleOf(frame), fMeasured = frame.part.contours[0]?.width
        const aim = [0, 1].map(axis => fScale[axis] * (fMeasured ? fMeasured[axis] : this.C.STEM_CURVE[axis][0]))
        for (const p of groups[1]) {
          if (p.empty !== undefined || p.fixed) continue
          const scale = scaleOf(p), measured = p.part.contours[0]?.width
          const ink = w => {
            const was = p.weight
            p.weight = [w, w]
            const mask = raster([p], 32)
            p.weight = was
            return mask.reduce((sum, value) => sum + value, 0)
          }
          const dir = ink(1) >= ink(0) ? 1 : -1
          p.weight = [0, 1].map(axis => {
            const current = scale[axis] * (measured ? measured[axis] : this.C.STEM_CURVE[axis][0])
            if (!(current > 0) || current >= aim[axis] || ratio[axis] <= 0) return 0
            const lift = Math.min(0.95, p.weightLimit?.[axis] ?? 1, (aim[axis] / current - 1) / ratio[axis])
            return dir * lift
          })
        }
      }
      const fitRegion = union([...groups[0].map(p => p.target), room])
      if (this.collide(groups[0], groups[1], fitRegion, 128) > 0) {
        this.fit(groups[0], groups[1], fitRegion, this.stem0[0][0], this.C, { size: 128, room, anchor: centre(room), bounds: room })
      }
    }
  }

  /** Whether the face draws `ch` as one turned stroke `turnedSweep` presses round another part. */
  turned(ch) {
    const glyph = this.own(ch) && !this.excluded(ch) ? this.glyph(ch) : null
    if (!glyph) return false
    const part = placed(glyph, glyph.box, glyph.box, this.ink(ch), `glyph ${ch}`)
    const contours = drawnContours(part), box = union(contours.map(pointsBox))
    return turnedSweep(part, contours, box, Infinity, this.C) !== undefined
  }

  /** The designed tail of `node`'s pressed enclosure, or null where the face draws none. */
  tailForm(node) {
    const entry = typeof node === 'string' ? ENCLOSURE_TAILS[node] : null
    if (!entry) return null
    const [char, cuts] = entry, record = this.glyphRecord(char)
    if (!record || this.excluded(char)) return null
    const indices = cuts[outlineDigest(record.p)]
    if (!indices) return null
    const glyph = partOf(record)
    return derived(glyph, indices.map(i => glyph.contours[i]))
  }

  /** Preserve the font's designed shape while retaining one adjustable piece per leaf. */
  enclosureParts(node, region) {
    const key = keyOf(node)
    // Where the description matches the donor itself, the other contours
    // are the complete inner leaf in its original position.
    const claw = this.fontStyle === 'regular' ? '⿺爪包' : '⿺爪巴'
    const split = this.separate && (key === '⿺米日' || key === '⿺走且' || (key === claw && brushFace(this.fontStyle))) &&
      !this.excluded(node[1]) && !this.excluded(node[2])
    const entry = split && key === claw ? enclosureEntry('⿺', '爪', this.fontStyle)
      : split ? ENCLOSURE_FORMS['⿺'][node[1]] : ENCLOSURE_CUTS[key]
    // Expansion adapts a squeezed character to its region; do not replace it with that same glyph.
    if (!entry || this.expanding.size || this.excluded(entry[0])) return null
    const [char, cuts] = entry, record = this.glyphRecord(char)
    if (!record) return null
    const indices = cuts[outlineDigest(record.p)]
    if (!indices) return null
    this.nativeEnclosures.add(keyOf(node))
    const glyph = partOf(record), target = fitted(glyph.box, region, this.C.STRETCH)
    if (!this.separate) return [placed(glyph, glyph.box, target, this.ink(char), `glyph ${char}`)]
    const groups = split ? [indices, glyph.contours.map((_, i) => i).filter(i => !indices.includes(i))] : indices
    return groups.map(group => {
      const part = derived(glyph, group.map(i => glyph.contours[i]))
      return { ...placed(part, part.box, mapped(part.box, glyph.box, target), this.ink(char), `glyph ${char}`), balanceBox: glyph.box }
    })
  }

  /** The leaf boxes of a partitioned designed glyph, in the sketch's own units, so a document view
   *  frames each piece by the box the drawing gives it. */
  leafCutSketch(sequence) {
    const entry = LEAF_CUTS[sequence]
    if (!entry || this.excluded(entry[0])) return null
    const [char, cuts] = entry, record = this.glyphRecord(char)
    if (!record) return null
    const glyph = partOf(record), target = fitted(glyph.box, this.face, this.C.STRETCH)
    const groups = cuts[outlineDigest(record.p)]
    if (!groups) return null
    const tree = this.parse(sequence)
    const count = node => typeof node === 'string' ? 1 : node.slice(1).reduce((sum, kid) => sum + count(kid), 0)
    if (typeof tree === 'string' || groups.length !== count(tree)) return null
    return groups.map((group, index) => {
      const part = derived(glyph, group.map(i => glyph.contours[i]))
      return { index, box: mapped(part.box, glyph.box, target), empty: false }
    })
  }

  /** The designed glyph of a description whose operands interlock, partitioned one piece per leaf;
   *  a face the partition does not name draws the whole glyph, which still reads as the character. */
  leafParts(node, region) {
    const entry = Array.isArray(node) ? LEAF_CUTS[keyOf(node)] : null
    if (!entry || this.expanding.size || this.excluded(entry[0])) return null
    const [char, cuts] = entry, record = this.glyphRecord(char)
    if (!record) return null
    const glyph = partOf(record), target = fitted(glyph.box, region, this.C.STRETCH)
    const count = node => typeof node === 'string' ? 1 : node.slice(1).reduce((sum, kid) => sum + count(kid), 0)
    const groups = cuts[outlineDigest(record.p)]
    if (!this.separate || !groups || groups.length !== count(node)) return [placed(glyph, glyph.box, target, this.ink(char), `glyph ${char}`)]
    return groups.map(group => {
      const part = cutContours(glyph, group)
      return { ...placed(part, part.box, mapped(part.box, glyph.box, target), this.ink(char), `glyph ${char}`), balanceBox: glyph.box }
    })
  }

  /** The font's designed glyph of a description written with a variant component, partitioned one
   *  piece per leaf. The export has no cut for it: the operands' strokes overlap, so the parts do
   *  not separate into contours the way a host cut expects. */
  variantParts(node, region) {
    const entry = Array.isArray(node) ? VARIANT_CUTS[keyOf(node)] : null
    if (!entry || this.expanding.size || this.excluded(entry[0]) || !node.slice(1).every(child => typeof child === 'string')) return null
    if (node.slice(1).some(child => this.excluded(child))) return null
    const [char, cuts] = entry, record = this.glyphRecord(char)
    if (!record) return null
    const glyph = partOf(record)
    if (!this.separate) return [this.place(glyph, region, this.ink(char), `glyph ${char}`)]
    const groups = cuts[outlineDigest(record.p)]
    if (!groups || groups.length !== node.length - 1) return null
    const used = groups.flat().sort((a, b) => a - b)
    if (used.length !== glyph.contours.length || used.some((index, i) => index !== i)) return null
    const target = fitted(glyph.box, region, this.C.STRETCH)
    return groups.map(group => {
      const part = derived(glyph, group.map(index => glyph.contours[index]))
      return { ...placed(part, part.box, mapped(part.box, glyph.box, target), this.ink(char), `glyph ${char}`), balanceBox: glyph.box }
    })
  }

  /** Place an arbitrary inner operand in the room designed for these native enclosures. */
  yanStackedDays(outer, contents) {
    const source = yanSources.get(keyOf(outer))
    return !this.separate && !ownFormsOnly(this.fontStyle) && source && !this.excluded(source)
      && !this.excluded('昌') && !this.excluded('菖') && !this.excluded('儿') && !this.excluded('元')
      && Array.isArray(contents) && contents[0] === '⿱' && contents[1] === '儿'
      && ['昌', '⿱日日'].includes(keyOf(contents[2]))
  }

  /** Any ⿸ whose contents begin ⿱儿: the native legs join the enclosing bar. */
  legEnclosure(children, region) {
    if (this.separate || ownFormsOnly(this.fontStyle)) return null
    const key = keyOf(children[0]), contents = children[1]
    if (yanSources.has(key) || this.excluded('儿') || this.excluded('元') || this.excluded('詹')
      || !Array.isArray(contents) || contents[0] !== '⿱' || contents[1] !== '儿') return null
    const outer = this.node(children[0], region)
    const opening = this.room('⿸', outer, region)
    if (!opening) return null
    // 詹, 擔 and 檐 set the width: the 八 under 厃 spans almost the whole
    // opening at roughly a third of its height. Lift the native cut so its
    // left leg joins the bar.
    const form = (opening[2] - opening[0]) < 550 ? '儿:dan' : '儿:zhan'
    const box = componentPositionBox(form, this.fontStyle)
    if (!box) return null
    const openW = opening[2] - opening[0], openH = opening[3] - opening[1], cx = (opening[0] + opening[2]) / 2
    const width = openW * 0.88
    const height = width * (box[3] - box[1]) / Math.max(box[2] - box[0], 1)
    const top = opening[3] + this.C.ROOM_MARGIN * this.stem0[0][0] + 40
    const bottom = top - height
    const legs = componentPosition(form, [cx - width / 2, bottom, cx + width / 2, top], this.fontStyle, height)
    if (!legs) return null
    const lowerBox = [opening[0], opening[1], opening[2], bottom - 25]
    const lowerKey = keyOf(contents[2])
    if (lowerKey === '木') {
      lowerBox[0] += openW * 0.10
      lowerBox[2] -= openW * 0.10
      lowerBox[3] += openH * 0.03
    }
    else if (lowerKey === '𢀛' || lowerKey === '⿱工口') {
      lowerBox[0] += openW * 0.10
      lowerBox[2] -= openW * 0.10
      lowerBox[1] += openH * 0.04
      lowerBox[3] -= openH * 0.04
    }
    const lower = this.node(contents[2], lowerBox)
    return [...outer, legs, ...lower]
  }

  /**
   * ⿸ whose upper-left operand is a bare stroke no character is described with there (丿, 丶, 丨).
   * Such a stroke's glyph runs across the whole face and encloses nothing, so the layout a real
   * enclosure gets sets it over the cell and its operand wherever the stroke leaves room. Here the
   * stroke goes to the upper left and the operand, drawn smaller, to the lower right.
   * @param {(string | any[])[]} children @param {number[]} region
   */
  strokeEnclosure(children, region) {
    const [outer, inner] = children
    if (this.partial || typeof outer !== 'string' || !this.stroked(outer) || this.host('⿸', 0, outer, [inner], region)) return null
    const glyph = this.drawnGlyph(outer, true)
    if (!glyph) return null
    const [x0, y0, x1, y1] = region, w = x1 - x0, h = y1 - y0
    // Beside the stroke, a part that is one small glyph keeps near its own size, set in the room's
    // lower-right corner. A brush face draws many characters as one outline, so a glyph with its
    // strokes listed is a bare stroke only where it has one.
    const own = typeof inner === 'string' ? this.glyph(inner) : null
    const bare = own && (own.strokes ? own.strokes.length === 1 : this.stroked(inner))
    const growth = bare ? UNDER_STROKE_STROKE : UNDER_STROKE_GROWTH
    const held = (/** @type {number[]} */ room) => {
      if (!own) return room
      const wide = Math.min(room[2] - room[0], growth * w * (own.box[2] - own.box[0]) / (this.face[2] - this.face[0]))
      const tall = Math.min(room[3] - room[1], growth * h * (own.box[3] - own.box[1]) / (this.face[3] - this.face[1]))
      return [room[2] - wide, room[1], room[2], room[1] + tall]
    }
    if (FALLING_STROKES.has(outer)) return this.fallingEnclosure(outer, glyph, inner, region, held)
    // The stroke keeps its own proportion and stands in the box's upper-left corner, a dot at the
    // size its glyph has.
    const at = (/** @type {number[]} */ share) => [x0 + share[0] * w, y0 + share[1] * h, x0 + share[2] * w, y0 + share[3] * h]
    const kept = fitted(glyph.box, at(SIDE_STROKE), this.C.STRETCH)
    const tall = Math.min(kept[3] - kept[1], h * (glyph.box[3] - glyph.box[1]) / (this.face[3] - this.face[1]))
    const wide = (kept[2] - kept[0]) * tall / Math.max(kept[3] - kept[1], 1)
    return [placed(glyph, glyph.box, [x0, y1 - tall, x0 + wide, y1], this.ink(outer), `glyph ${outer}`), ...this.node(inner, held(at(SIDE_BODY)))]
  }

  /**
   * A falling stroke at the upper left, as 久, 夂 and 𫝄 draw it: the face's own such stroke,
   * falling from the top of the cell down the left side of the part at the lower right. Where the
   * part's top edge starts as a bar (ス, 口, 日, a frame) the stroke runs through that corner.
   * @param {string} outer @param {any} glyph The stroke's own glyph.
   * @param {string | any[]} inner @param {number[]} region
   * @param {(room: number[]) => number[]} held
   */
  fallingEnclosure(outer, glyph, inner, region, held) {
    const [x0, y0, x1, y1] = region, w = x1 - x0, h = y1 - y0
    // A pass short of the donor's glyph fetches it and is drawn again.
    const [donor, piece] = this.strokeOf(FALL_DONORS) ?? [outer, glyph]
    const wide = FALL_SIZE[0] * w, tall = FALL_SIZE[1] * h
    const set = (/** @type {number} */ left, /** @type {number} */ top) =>
      placed(piece, piece.box, [left, top - tall, left + wide, top], this.ink(donor), piece === glyph ? `glyph ${outer}` : `stroke ${donor}`)
    const upright = this.stem0[0][0] * w / (this.face[2] - this.face[0]), level = this.stem0[1][0] * h / (this.face[3] - this.face[1])
    // Where the stroke's middle line lies at the joint, from its left.
    const nominal = set(x0, y1), across = strokeMiddle(nominal, FALL_JOINT) - x0
    const under = this.node(inner, [x0, y0, x1, y1 - FALL_JOINT * tall + level / 2])
    const box = union(under.map(part => part.target))
    const corner = topEdgeStart(under, box, [upright, level])
    if (!corner) {
      const stroke = set(x0, y1), room = held([x0, y0, x1, y1 - FALL_OPEN * tall]), below = this.node(inner, room)
      // A part short of its room stands at the room's top, under the stroke.
      const short = below.length ? room[3] - Math.max(...below.map(part => part.target[3])) : 0
      if (short > 0) squeeze(below, 1, short, short)
      for (let i = 0; i < FALL_STEP[1] && near([stroke], below, region, FALL_CLEAR * upright); i++) squeeze(below, 0, FALL_STEP[0] * w, 0)
      return centredIn([stroke, ...below], region)
    }
    // The corner's left end lies half a stroke left of the stroke's middle line, or further in
    // where its tip stands over the bar: the tip is covered at its own height too.
    const tip = Math.max(0, FALL_JOINT - (corner[2] - corner[1] + level / 2) / tall)
    const reach = Math.max(across - upright / 2, strokeCross(nominal, tip)[0] - x0 + FALL_SUNK * upright)
    // The part moves in from the left until its corner lies there.
    const lead = corner[0] - box[0], span = box[2] - box[0]
    const left = lead < span ? (x0 + reach - lead * box[2] / span) / (1 - lead / span) : box[0]
    let end = corner[0]
    if (left > box[0]) {
      squeeze(under, 0, left - box[0], 0)
      end = left + lead * (box[2] - left) / span
    }
    // The stroke follows the bar down where the part is short of its room (一, 乛).
    const top = Math.min(corner[1] - level / 2 + FALL_JOINT * tall, y1)
    return centredIn([set(Math.max(end - reach, x0), top), ...under], region)
  }

  /** The stroke this face draws by itself in one of the donors, as [donor, piece]: a donor's
   *  stroke that is an outline of its own.
   *  @param {(string | number)[][]} donors Each a character and its stroke's number. */
  strokeOf(donors) {
    for (const [donor, stroke] of donors) {
      const record = this.excluded(donor) ? null : this.glyphRecord(donor)
      // A donor still loading is waited for, not passed over for the next.
      if (!record) { if (this.partial) return null; continue }
      const glyph = partOf(record), groups = /** @type {[number, number[]][]} */ (glyph.strokes ?? [])
      const own = groups.find(([id]) => id === stroke)?.[1]
      if (!own?.length || groups.some(([id, contours]) => id !== stroke && contours.some(c => own.includes(c)))) continue
      return [donor, derived(glyph, own.map(i => glyph.contours[i]))]
    }
    return null
  }

  yanEnclosure(children, region) {
    if (ownFormsOnly(this.fontStyle)) return null
    const key = keyOf(children[0])
    if (!yanSources.has(key) || this.excluded(yanSources.get(key))) return null
    const outer = componentParts(key, region, this.fontStyle, true)
    const serif = this.fontStyle === 'serif', traditional = key !== '⿳亠丷厂'
    const contents = children[1]
    if (Array.isArray(contents) && contents[0] === '⿱' && contents[1] === '儿' && !this.excluded('儿') && !this.excluded('元')) {
      const top = serif ? (traditional ? 461 : 415) : (traditional ? 450 : 390)
      const baseBottom = traditional ? 210 : 180
      const stackedDays = this.yanStackedDays(children[0], contents)
      // A denser lower subtree needs more of the opening than a simple 丅.
      const ink = stackedDays ? YAN_STACK_INK : isEmpty(contents[2]) ? 0 : this.ink(contents[2])
      const extra = Math.max(0, Math.min(top - 120 - baseBottom, (Math.sqrt(ink / 3700) - 1) * 150))
      const bottom = baseBottom + extra
      const legs = componentPosition('儿:under-bar', mapped([250, bottom, 920, top + 2], componentConstants.face, region), this.fontStyle, top + 2 - bottom)
      if (legs) {
        const box = mapped(stackedDays ? [300, -59, 880, bottom - 25] : [240, -59, 940, bottom - 25], componentConstants.face, region)
        const days = stackedDays && componentPosition('昌:stack', box, this.fontStyle)
        const lower = days ? [days] : this.node(contents[2], box)
        // Strong vertical weight expansion closes the counters of compact,
        // dense lower components. Keep their native light-master detail.
        if (ink > 7400) for (const part of lower) part.weightLimit = [1, 0]
        return [...outer, legs, ...lower]
      }
    }
    // The traditional boxes follow 生 in Noto 產. The 产 enclosure's
    // lower crossbar leaves a shorter opening, so its top is lowered.
    const box = serif ? [198, -51, 954, traditional ? 445 : 330]
      : [227, -59, 944, traditional ? 431 : 335]
    const inner = this.node(children[1], mapped(box, componentConstants.face, region))
    // Fitting clears collisions, but must not enlarge the already calibrated
    // inner drawing to fill every available pixel of the opening.
    this.fit(outer, inner, region, this.stem0[0][0], this.C, { room: union(inner.map(p => p.target)), size: 128 })
    return [...outer, ...inner]
  }

  leafOwners(tree, cells = false) {
    let index = 0, split = false, valid = true
    const walk = node => {
      if (!Array.isArray(node)) return [index++]
      if (this.youOverlay(node)) {
        split = true
        const [frame] = walk(node[1]), mouths = walk(node[2])
        return [frame, mouths.at(-1), mouths[0]]
      }
      if (cells) return node.slice(1).flatMap(walk)
      const pyramid = this.pyramid(node)
      if (pyramid) {
        split = true
        return node.slice(1).flatMap(walk)
      }
      const grid = this.repeatedGrid(node)
      if (grid) {
        split = true
        const owners = node.slice(1).flatMap(walk)
        return grid.order.map(i => owners[i])
      }
      const enclosure = this.splitEnclosure(node)
      if (enclosure) {
        split = true
        const outer = walk(node[1]), inner = walk(node[2])
        const count = n => Array.isArray(n) ? n.slice(1).reduce((sum, child) => sum + count(child), 0) : 1
        const sourceInner = count(node[2])
        const outside = outer.length === 1 ? Array(count(enclosure.tree) - sourceInner).fill(outer[0]) : outer
        // A split frame among the layout's own leaves is drawn as two parts of its leaf.
        const drawn = n => !Array.isArray(n) ? [1] : this.splitsFrame(n[0], n.slice(1)) ? [2, ...drawn(n[2])] : n.slice(1).flatMap(drawn)
        const pieces = drawn(enclosure.tree)
        pieces.splice(enclosure.innerIndex, sourceInner)
        const owned = outside.map((owner, i) => Array(pieces[i] ?? 1).fill(owner))
        return [...owned.slice(0, enclosure.innerIndex).flat(), ...inner, ...owned.slice(enclosure.innerIndex).flat()]
      }
      // A split frame is drawn as two halves, both its own leaf's, before what it holds.
      if (this.splitsFrame(node[0], node.slice(1))) {
        split = true
        const [frame] = walk(node[1])
        return [frame, frame, ...walk(node[2])]
      }
      // Native 𦉪 forms already mark their internal strokes as the frame's leaf.
      if (node[0] === '⿵' && node[1] === '𦉪'
        && (woodblockGeParts(this, keyOf(node), this.face) || geFrameParts(this, keyOf(node), this.face))) return node.slice(1).flatMap(walk)
      const written = this.respelled(node)
      if (written !== node && node[0] === '⿵' && FILLED_TOP_FRAMES.has(node[1])) {
        split = true
        const [frame] = walk(node[1])
        return [frame, frame, ...walk(node[2])]
      }
      // Other rewrites can merge or introduce leaves; leave their grouping to geometry.
      if (written !== node) valid = false
      return node.slice(1).flatMap(walk)
    }
    const owners = walk(tree)
    return valid ? { owners, split } : null
  }

  /** Two reflections restore the subtree, and turns in a row are one turn, before lookup and layout. */
  cancelTransforms(node) {
    if (!Array.isArray(node)) return node
    const kids = node.slice(1).map(child => this.cancelTransforms(child))
    if (node[0] === MIRROR && Array.isArray(kids[0]) && kids[0][0] === MIRROR) return kids[0][1]
    if (node[0] === ROTATE) {
      const inner = Array.isArray(kids[0]) && kids[0][0] === ROTATE ? kids[0] : null
      const angle = (turnAngle(node.note) + (inner ? turnAngle(inner.note) : 0)) % 360, child = inner ? inner[1] : kids[0]
      if (!angle) return child
      return Object.assign([ROTATE, child], angle === 180 ? {} : { note: String(angle) })
    }
    return Object.assign([node[0], ...kids], node.note ? { note: node.note } : {})
  }

  /** The same yan enclosure can put its contents inside 厂 before grouping the upper strokes. */
  normalizeYan(node) {
    if (!Array.isArray(node)) return node
    const op = node[0], kids = node.slice(1).map(child => this.normalizeYan(child))
    const tail = kids.at(-1)
    if (Array.isArray(tail) && tail.length === 3 && tail[0] === '⿸' && tail[1] === '厂') {
      if (op === '⿳' && kids.length === 3 && kids[0] === '亠' && (kids[1] === '㐅' || kids[1] === '丷'))
        return ['⿸', ['⿳', kids[0], kids[1], '厂'], tail[2]]
      if (op === '⿱' && kids.length === 2 && kids[0] === '文')
        return ['⿸', ['⿱', '文', '厂'], tail[2]]
    }
    return Object.assign([op, ...kids], node.note ? { note: node.note } : {})
  }

  /** Whole-character lookup for attested overlays; nested editing keeps its leaves. */
  standaloneExpandedOverlay(node) {
    if (!Array.isArray(node) || node[0] !== '⿻') return null
    const equivalents = {"⿻大⿰人人": "夾", "⿻工⿰人人": "巫", "⿻⿰人人土": "坐"}
    const expanded = equivalents[keyOf(node)]
    const char = expanded ?? this.bySequence(keyOf(node))
    if (!expanded && char && this.overlayTeachers(node.slice(1)).length) return null
    return char && !this.excluded(char) && this.glyph(char) ? char : null
  }

  /** Whole-character lookup for attested expanded pyramid-glyphs; nested editing keeps its leaves. */
  standalonePyramid(node) {
    const char = pyramidGlyphs.get(keyOf(node))
    // A whole glyph can draw a different first stroke than the specified component.
    if (char && isAtomicForm(node[1], this.fontStyle)) return null
    return char && !this.excluded(char) && this.glyph(char) ? char : null
  }

  /** A complete attested grid uses its designed glyph, including separated previews. */
  standaloneRepeatedGrid(node) {
    for (const [part, char] of Object.entries({ 口: '㗊', 火: '燚', 又: '叕', 水: '㵘', 屮: '茻' })) {
      if ([`⿰⿱${part}${part}⿱${part}${part}`, `⿱⿰${part}${part}⿰${part}${part}`].includes(keyOf(node))
        && !this.excluded(char) && this.glyph(char)) return char
    }
    return null
  }

  /** Canonicalize attested grids before lookup; preserve the editor's tree and leaf order. */
  normalizeRepeatedGrids(node) {
    if (!Array.isArray(node)) return node
    const grid = this.repeatedGrid(node)
    return grid ? grid.tree : mapOperands(node, child => this.normalizeRepeatedGrids(child))
  }

  /** The 𭀠/𭀣 family shares one operand identity across layout, hosts and editor previews. */
  normalizeMianTu(node) {
    if (!Array.isArray(node) || node.note) return node
    const canonical = mianTuCanonical(this, node)
    return canonical ?? mapOperands(node, child => this.normalizeMianTu(child))
  }

  repeatedGrid(node) {
    for (const part of ['口', '火', '又', '水', '屮']) {
      if (keyOf(node) === `⿰⿱${part}${part}⿱${part}${part}`)
        return { tree: ['⿱', ['⿰', part, part], ['⿰', part, part]], order: [0, 2, 1, 3] }
    }
    return null
  }

  /** These host aliases use their expanded form for glyph lookup and parent layout features. */
  requestedEnclosure(node) {
    if (!Array.isArray(node) || node.length !== 3 || node.note) return null
    const [op, outer, inner] = node
    if (op === '⿹' && (outer === '須' || keyOf(outer) === '⿰彡頁')) return { tree: ['⿰', ['⿱', '彡', inner], '頁'], innerIndex: 1 }
    if (op === '⿸' && (outer === '攸' || keyOf(outer) === '⿲亻丨攵')) return { tree: ['⿲', '亻', '丨', ['⿱', '攵', inner]], innerIndex: 3 }
    if (op === '⿸' && (outer === '𪧇' || keyOf(outer) === '⿱宀爿')) return { tree: ['⿱', '宀', ['⿰', '爿', inner]], innerIndex: 2 }
    if (op === '⿸' && (outer === '朕' || keyOf(outer) === '⿰月关')) return { tree: ['⿰', '月', ['⿱', '关', inner]], innerIndex: 2 }
    // CHISE (𩯢 = ⿱⿸髟犬首), zi.tools (𩬬/𩯫/𫙀/𬴬) and MOE variants (TVAR-C16926_001 ⿸髟兆)
    // write ⿸髟X for ⿰镸⿱彡X, placing 镸 full-height on the left and X below 彡 on the right.
    if (op === '⿸' && ((typeof outer === 'string' && partKey(outer) === '髟') || keyOf(outer) === '⿰镸彡')) {
      return { tree: ['⿰', '镸', ['⿱', '彡', inner]], innerIndex: 2 }
    }
    // CHISE writes 耂 (and its CJK Radical Supplement ⺹) with ⿸ (e.g. 老 = ⿸耂匕, 者 = ⿱⿸耂丶日),
    // which is structurally identical to a vertical stack ⿱耂X.
    if (op === '⿸' && typeof outer === 'string' && partKey(outer) === '耂') {
      return { tree: ['⿱', outer, inner], innerIndex: 1 }
    }
    return null
  }

  /** A cover holds the part below it, whatever stands above the cover: ⿱⿱士冖亚 (壸) is laid out as
   *  士 over ⿱冖亚, so the 亚 is drawn inside the 冖's legs as it is under a 冖 alone, rather than
   *  as a band below the whole crown. Leaf order is unchanged. A compound above the cover is a crown
   *  the font closes on it as one (⿴𦥑同 over 冖 in 爂, as 爨 draws it), and where the cover and the
   *  part below it spell a character of their own (⿱冖儿 is 㓁, in 売) the writer named no such
   *  character: these stacks stay as written. The bundled ⿱士冖 crown stands over a part only where
   *  the two make a form of their own (⿱⿱士冖一); elsewhere it would set the part below its legs. */
  coverHolds(node) {
    if (!Array.isArray(node)) return node
    const held = mapOperands(node, child => this.coverHolds(child))
    const [op, top, below] = held
    if (op !== '⿱' || held.length !== 3 || !Array.isArray(top) || top[0] !== '⿱' || top.length !== 3 || held.note || top.note || typeof top[1] !== 'string') return held
    if (!SIDE_COVERS.has(top[2]) || this.bySequence(keyOf(['⿱', top[2], below]))) return held
    // A crown with a layout of its own keeps it: the KRM ⿱⺊冖 top tucks the part below under its
    // bar, and a crown drawn with its foot as one form (⿱⿱士冖一, as ⿳士冖一) stays that form.
    if (keyOf(top) === '⿱⺊冖' || isComponentForm(keyOf(held), this.fontStyle)) return held
    // A stack that is a character draws as that character (壸 for ⿱⿱士冖亚 while 壸 is drawable).
    const char = this.bySequence(keyOf(held))
    if (char && !this.excluded(char)) return held
    const inner = ['⿱', top[2], below]
    Object.defineProperty(inner, CROWN, { value: top[1] })
    return Object.assign(['⿱', top[1], inner], held.note ? { note: held.note } : {})
  }

  /** A description the font draws as a variation sequence (`IVD_FORMS`) is that sequence's glyph,
   *  where the export holds it: the dotted ⿻者丶 is 者 U+E0101, laid out among its siblings as the
   *  character it is and weighted like any glyph of the face. A separated drawing keeps the written
   *  leaves, so each part still answers to its own. */
  variationLeaves(node) {
    if (this.separate || !Array.isArray(node)) return node
    const ivd = IVD_FORMS[keyOf(node)]
    if (ivd && !this.excluded(ivd.base) && !this.excluded(ivd.sequence) && this.glyphRecord(ivd.sequence)) return ivd.sequence
    return mapOperands(node, child => this.variationLeaves(child))
  }

  /** A flat stack or row holding a pair the faces draw as one prepared form takes that pair as one
   *  operand: ⿳八⿻王丷X draws 金 with its roof opened into 八 (the form ⿱八⿻王丷) over X. A
   *  sequence that is itself a form or an encoded character keeps its own drawing. Leaf order is
   *  unchanged, so editable leaf indices still hold. */
  normalizeFormRuns(node) {
    if (!Array.isArray(node)) return node
    const key = keyOf(node), char = this.bySequence(key)
    if (isComponentForm(key, this.fontStyle) || (char && !this.excluded(char) && !this.expanding.has(char) && this.own(char))) return node
    const op = node[0], kids = node.slice(1).map(child => this.normalizeFormRuns(child))
    if ((op === '⿳' || op === '⿲') && kids.length === 3) {
      const pair = op === '⿳' ? '⿱' : '⿰'
      for (const at of [0, 1]) {
        const run = [pair, kids[at], kids[at + 1]]
        if (isComponentForm(keyOf(run), this.fontStyle)) return at ? [pair, kids[0], run] : [pair, run, kids[2]]
      }
    }
    // A crown stacked over an upper-left enclosure whose outer frame joins it into an explicitly
    // supported enclosure-crown form (e.g. ⿱⺊⿸{84}X → ⿸⿱⺊{84}X, i.e. 虍's hood {13} over X)
    // keeps leaf order unchanged without regrouping unrelated prepared crowns like ⿱宀儿.
    if (op === '⿱' && kids.length === 2 && Array.isArray(kids[1]) && kids[1][0] === '⿸' && kids[1].length === 3 && !node.note && !kids[1].note) {
      const crown = ['⿱', kids[0], kids[1][1]]
      const crownKey = keyOf(crown)
      if (ENCLOSURE_CROWNS.has(crownKey) && isComponentForm(crownKey, this.fontStyle)) return ['⿸', crown, kids[1][2]]
    }
    return Object.assign([op, ...kids], node.note ? { note: node.note } : {})
  }

  /** Normalize the rendering tree only; the source tree still owns editable leaf indices. */
  normalizeRequestedEnclosures(node) {
    if (!Array.isArray(node)) return node
    const overlay = this.youOverlay(node)
    if (overlay) return overlay
    const rewritten = this.requestedEnclosure(node)
    const tree = rewritten?.tree ?? node
    return mapOperands(tree, child => this.normalizeRequestedEnclosures(child))
  }

  /** Layout and first inner leaf for two-part descriptions with a disconnected outer part. */
  splitEnclosure(node) {
    if (!Array.isArray(node) || node.length !== 3) return null
    const [op, outer, inner] = node
    // Match explicit hosts without merging the original editable leaves.
    const requested = this.requestedEnclosure(node)
    if (requested) return requested
    // A left neighbour of 厂 stays in its column while 厂 encloses the new body.
    // The standalone compound (𡉃, 𬑹) reserves too much width for that neighbour.
    if (op === '⿸' && !node.note) {
      let row = outer
      if (typeof row === 'string') {
        try { row = this.parse(this.sequenceOf(row) ?? '') } catch { /* no recorded decomposition */ }
      }
      if (Array.isArray(row) && row[0] === '⿰' && row.length === 3 && !row.note && row[2] === '厂'
        // A subset export can draw the compound without drawing its separate components.
        && row.slice(1).every(part => this.outlines(part) > 0)) {
        return { tree: ['⿰', row[1], ['⿸', '厂', inner]], innerIndex: leafTexts(row[1]).length + 1 }
      }
    }
    if (op === '⿵' && keyOf(outer) === '⿲彳⿱山一攵') return { tree: ['⿲', '彳', ['⿱', ['⿱', '山', '一'], inner], '攵'], innerIndex: 3 }
    if (op === '⿴' && keyOf(outer) === '⿰彳亍') return { tree: ['⿲', '彳', inner, '亍'], innerIndex: 1 }
    if (op === '⿴' && keyOf(outer) === '⿰弓弓') return { tree: ['⿲', '弓', inner, '弓'], innerIndex: 1 }
    if (op === '⿴' && keyOf(outer) === '⿰𤣩王') return { tree: ['⿲', '𤣩', inner, '王'], innerIndex: 1 }
    if (op === '⿴' && keyOf(outer) === '⿰辛辛') return { tree: ['⿲', '辛', inner, '辛'], innerIndex: 1 }
    if (op === '⿴' && keyOf(outer) === '⿰隹隹') return { tree: ['⿲', '隹', inner, '隹'], innerIndex: 1 }
    if (op === '⿴' && keyOf(outer) === '⿱亠𧘇') return { tree: ['⿳', '亠', inner, '𧘇'], innerIndex: 1 }
    if (op === '⿸' && keyOf(outer) === '⿰方𠂉') return { tree: ['⿰', '方', ['⿱', '𠂉', inner]], innerIndex: 2 }
    if (op === '⿹' && keyOf(outer) === '⿰匕頁') return { tree: ['⿰', ['⿱', '匕', inner], '頁'], innerIndex: 1 }
    if (op === '⿸' && keyOf(outer) === '⿰𠦝𠆢') return { tree: ['⿰', '𠦝', ['⿱', '𠆢', inner]], innerIndex: 2 }
    if (op === '⿶' && keyOf(outer) === '⿱⿰弓弓鬲') return { tree: ['⿱', ['⿲', '弓', inner, '弓'], '鬲'], innerIndex: 1 }
    if (op === '⿹' && keyOf(outer) === '⿰⿳士冖一殳') return { tree: ['⿰', ['⿱', ['⿳', '士', '冖', '一'], inner], '殳'], innerIndex: 3 }
    if (op === '⿴' && (outer === '林' || keyOf(outer) === '⿰木木')) return { tree: ['⿲', '木', inner, '木'], innerIndex: 1 }
    const sides = { 行: ['彳', '亍'], 弜: ['弓', '弓'], 玨: ['𤣩', '王'], 辡: ['辛', '辛'], 雔: ['隹', '隹'] }
    if (op === '⿴' && Object.hasOwn(sides, outer)) return { tree: ['⿲', sides[outer][0], inner, sides[outer][1]], innerIndex: 1 }
    if (op === '⿴' && outer === '衣') return { tree: ['⿳', '亠', inner, '𧘇'], innerIndex: 1 }
    if (op === '⿸' && outer === '𭤨') return { tree: ['⿰', '方', ['⿱', '𠂉', inner]], innerIndex: 2 }
    if (op === '⿴' && (outer === '𨺅' || keyOf(outer) === '⿰𨸏⿾𨸏')) return { tree: ['⿲', '𨸏', inner, ['⿾', '𨸏']], innerIndex: 1 }
    if (op === '⿹' && outer === '頃') return { tree: ['⿰', ['⿱', '匕', inner], '頁'], innerIndex: 1 }
    if (op === '⿴' && ['⿰⿱口口⿱口口', '⿱⿰口口⿰口口'].includes(keyOf(outer))) {
      return { tree: ['⿳', ['⿰', '口', '口'], inner, ['⿰', '口', '口']], innerIndex: 2 }
    }
    if (op === '⿴' && outer === '㗊') return { tree: ['⿳', '吅', inner, '吅'], innerIndex: 1 }
    if (op === '⿸' && outer === '倝') return { tree: ['⿰', '𠦝', ['⿱', '𠆢', inner]], innerIndex: 2 }
    if (op === '⿶' && outer === '𩰲') return { tree: ['⿱', ['⿲', '弓', inner, '弓'], '鬲'], innerIndex: 1 }
    // 𲻋 is the frame of 興 without what it holds: 𦥑 over 一 over 八. What it encloses stands between
    // the halves of 𦥑, above the bar (CHISE writes 𮍫 as ⿶𲻋夕 where BabelStone writes ⿳⿴𦥑夕一八).
    if (op === '⿶' && (outer === '𲻋' || keyOf(outer) === '⿳𦥑一八')) return { tree: ['⿳', ['⿴', '𦥑', inner], '一', '八'], innerIndex: 1 }
    if (op === '⿹' && outer === '𣪊') return { tree: ['⿰', ['⿱', ['⿳', '士', '冖', '一'], inner], '殳'], innerIndex: 3 }
    return this.splitBetween(node)
  }

  /**
   * An enclosure round a character that two parts spell and no character is written round: a whole
   * character leaves no room inside it, so the enclosed part stands between its two parts or beside
   * the one on the open side (⿴排字 as ⿲扌字非, ⿸早一 as ⿱日⿰十一, ⿸𰮤言 as ⿰月⿱龹言). A right half
   * that is a frame holds the part itself (⿸㕧毛 as ⿰口⿸尸毛). Strokes spell a frame (勹 as
   * ㇒𠃌, 厂 as 一丿), which stays whole, as does a character with a part the face cannot draw, and
   * one whose pocket the sequence numbers.
   */
  splitBetween(node) {
    const [op, outer, inner] = node
    if (typeof outer !== 'string' || node.note) return null
    let spelled
    try { spelled = this.parse(this.sequenceOf(outer) ?? '') } catch { return null }
    if (!Array.isArray(spelled) || spelled.length !== 3) return null
    const draws = part => Array.isArray(part) ? part.slice(1).every(draws)
      : Boolean(this.drawnGlyph(part) ?? this.borrowedGlyph(part) ?? this.sequenceOf(part)) || this.data.places(part).length > 0 || isPua(part)
    const foldHalf = part => {
      if (!Array.isArray(part)) return part
      const joined = this.joined(part)
      if (typeof joined === 'string') return joined
      const alias = COMPOUND_HALVES.get(keyOf(joined))
      return alias && !this.excluded(alias) && draws(alias) ? alias : joined
    }
    const [head, rawFirst, rawSecond] = spelled
    const first = foldHalf(rawFirst), second = foldHalf(rawSecond)
    const leaves = n => Array.isArray(n) ? n.slice(1).reduce((sum, kid) => sum + leaves(kid), 0) : 1
    const form = `${op}${head}`
    if (!draws(first) || !draws(second)) return null
    if (form === '⿸⿰' && CORNER_FRAMES.has(second) && !CORNER_FRAMES.has(outer) && !isStroke(first))
      return { tree: ['⿰', first, ['⿸', second, inner]], innerIndex: leaves(first) + leaves(second) }
    if (this.data.places(outer).includes(this.slot(op, 0)) || enclosureEntry(op, outer, this.fontStyle) || isStroke(first) || isStroke(second)) return null
    if (form === '⿴⿰') return { tree: ['⿲', first, inner, second], innerIndex: leaves(first) }
    if (form === '⿴⿱') return { tree: ['⿳', first, inner, second], innerIndex: leaves(first) }
    if (form === '⿸⿱') return { tree: ['⿱', first, ['⿰', second, inner]], innerIndex: leaves(first) + leaves(second) }
    if (form === '⿸⿰' && !CORNER_FRAMES.has(outer)) return { tree: ['⿰', first, ['⿱', second, inner]], innerIndex: leaves(first) + leaves(second) }
    if (form === '⿹⿰') return { tree: ['⿰', ['⿱', first, inner], second], innerIndex: leaves(first) }
    if (form === '⿷⿸') return { tree: ['⿸', first, ['⿱', inner, second]], innerIndex: leaves(first) }
    if (form === '⿺⿺') {
      if (typeof first === 'string' && (this.sequenceOf(first) ?? '').startsWith('⿺')) return null
      return { tree: ['⿺', first, ['⿰', second, inner]], innerIndex: leaves(first) + leaves(second) }
    }
    return null
  }

  /**
   * How often the export cut `key` out of a character as one body, by its own key and by the name
   * of the character that spells it. Cuts on the left or the top are not counted, as `instance`
   * cannot use them, nor is the spelling character's own glyph: that a pair is a character of its
   * own (沐 for 氵木) says nothing about whether a font sets it as one body inside a wider one.
   */
  bodySupport(key) {
    if (key.includes(EMPTY)) return 0
    const open = place => !this.C.SIDED_PLACES.includes(place)
    // Only a host the drawing may take from, and only where the export could cut the body out of it.
    const usable = host => host.c && !this.excluded(host.h)
    const cuts = name => this.data.places(name).filter(open)
      .reduce((n, place) => n + this.data.hosts(name, place).filter(usable).length, 0)
    const encoded = this.bySequence(key)
    return cuts(key) + (encoded && !this.excluded(encoded) ? cuts(encoded) : 0)
  }

  /** A bare bar: one contour, far wider than it is tall. A stack's bar spans the whole character
   *  (the 一 of 寅, the base 一 of 𡩬), so it belongs to no narrower body inside it. */
  isBar(node) {
    if (typeof node !== 'string') return false
    const glyph = this.glyph(node)
    if (!glyph || glyph.contours.length !== 1) return false
    const [x0, y0, x1, y1] = glyph.box
    return x1 - x0 > BAR_ASPECT * (y1 - y0)
  }

  /**
   * A flat stack holding a run the export cuts as one body (亠厶 of ⿳亠厶十, the 𠫓 of 充 and 育),
   * regrouped so that run is one operand. The run then shares the stack as one body and divides its
   * own row, instead of each of the three operands taking a third of the stack and the body's two
   * halves standing as far apart as the operand beside them. Answers the rewritten node, or null
   * where no run is more of a body than the whole stack.
   */
  groupedStack(node) {
    if (!Array.isArray(node) || node.length !== 4) return null
    const op = node[0]
    if (op !== '⿳' && op !== '⿲') return null
    const key = keyOf(node)
    if (key.includes(EMPTY) || this.spelled.has(key) || containsComponentForm(key, this.fontStyle)) return null
    const pair = op === '⿳' ? '⿱' : '⿰'
    const children = node.slice(1)
    // ⺊ over 冖 is one designed top (the KRM vulgar 處, K07097330), not two stack operands:
    // draw the prepared ⿱⺊冖 and give it the top band, with the bottom operand below.
    if (op === '⿳' && (children[0] === '⺊' || children[0] === '卜') && children[1] === '冖'
      && isComponentForm('⿱⺊冖', this.fontStyle)) return ['⿱', ['⿱', '⺊', '冖'], children[2]]
    // An even run stays even, whatever cuts the export holds of a pair of it: three of the same
    // operand (品, 森, 焱), a pair of the same operand beside a third (⿲大糸糸), and a run that
    // reads the same from either end (呂, 粥), whose middle belongs to both sides at once.
    const keys = children.map(keyOf)
    if (keys[0] === keys[1] || keys[1] === keys[2] || keys[0] === keys[2]) return null
    // A stack the export draws whole keeps its own body; only a stronger run replaces it. A
    // character excluded from the drawing draws nothing, so the stack is free to regroup.
    const spelled = this.bySequence(key)
    if (spelled && !this.excluded(spelled)) return null
    const whole = this.bodySupport(key)
    let best = null
    for (const at of [0, 1]) {
      // A cover takes what follows it under its roof (`fitUnderCover`); a body may not come between.
      if (at === 0 && op === '⿳' && COVERS.has(children[1])) continue
      // A bar belongs to the whole character, not to a body inside it.
      if (this.isBar(children[at]) || this.isBar(children[at + 1])) continue
      const run = [pair, children[at], children[at + 1]]
      const support = this.bodySupport(keyOf(run))
      const encoded = this.bySequence(keyOf(run)), native = Boolean(encoded && !this.excluded(encoded) && this.own(encoded))
      // A witnessed body with its own native glyph remains a body when a larger description has
      // accumulated more fallback hosts. Keep its written leaves for separated drawings.
      if (support >= BODY_WITNESSES && (support > whole || native)
        && (!best || Number(native) > Number(best.native) || (native === best.native && support > best.support)))
        best = { at, run, support, native }
    }
    if (!best) return null
    return best.at === 0 ? [pair, best.run, children[2]] : [pair, children[0], best.run]
  }

  /** Rendering rewrites for split enclosures and compound corners (原 in 愿). */
  respelled(node) {
    const grid = this.repeatedGrid(node)
    if (grid) return grid.tree
    const enclosure = this.splitEnclosure(node)
    if (enclosure) return enclosure.tree
    // A filled frame shares its opening between its existing content and the new operand. A note
    // names a place in the frame as written, so a noted frame stays whole. One whose own inside is
    // raised instead (`filledFrame`) keeps its glyph.
    if (node[0] === '⿵' && node.length === 3 && !node.note && !FILLED_FRAMES.has(node[1])) {
      const outer = node[1]
      let filled = null
      if (outer === '戌' || this.ruleOn('top-enclosure-layout')) {
        if (Array.isArray(outer) && outer[0] === '⿵' && outer.length === 3) {
          filled = outer.slice(1)
        } else if (typeof outer === 'string') {
          filled = FILLED_TOP_FRAMES.get(outer) ?? null
          if (!filled && !this.roof(outer) && !enclosureEntry('⿵', outer, this.fontStyle) && !this.hostsOf(outer, '⿵0').length) {
            let parsed = null
            try { parsed = this.parse(this.sequenceOf(outer) ?? '') } catch {}
            if (Array.isArray(parsed) && parsed[0] === '⿵' && parsed.length === 3) filled = parsed.slice(1)
          }
        }
      }
      if (filled && filled.every(part => leafTexts(part).every(ch => !this.excluded(ch)))) {
        const next = ['⿵', filled[0], ['⿱', filled[1], node[2]]]
        return typeof filled[0] === 'string' && FILLED_TOP_FRAMES.has(filled[0]) ? this.respelled(next) : next
      }
    }
    if (node[0] !== '⿸' || node.length !== 3 || typeof node[1] !== 'string') return node
    let outer
    try { outer = this.parse(this.sequenceOf(node[1]) ?? '') } catch { return node }
    if (Array.isArray(outer) && outer[0] === '⿸' && outer.length === 3
      && !(typeof outer[1] === 'string' && (this.sequenceOf(outer[1]) ?? '').startsWith('⿸'))) return ['⿸', outer[1], ['⿱', outer[2], node[2]]]
    return node
  }

  // ---------------------------------------------------------------- hosts
  /** Whether `node` is a row (⿰ or ⿲) writing an enclosing description. Such a row keeps the row's
   *  layout: the enclosure takes its share of the cell and frames what it holds there, and the
   *  other operand keeps its own column. A host's piece is a whole row in the donor's proportions,
   *  which give the enclosure the donor's frame and the partner the donor's column. */
  rowHoldsEnclosure(node) {
    return Array.isArray(node) && this.AXIS[node[0]] === 0
      && node.slice(1).some(child => Array.isArray(child) && child[0] in this.ENCLOSE)
  }

  /** Whether a host cut would replace a row that writes an enclosing description, or the enclosing
   *  description written in that row. */
  keepsRowLayout(op, node) {
    if (this.rowHoldsEnclosure(node)) return true
    return this.AXIS[op] === 0 && Array.isArray(node) && node[0] in this.ENCLOSE
  }

  /** ⿲亻丨X, the row `⿸攸X` opens into: 亻 and its short 丨 are cut together from one character
   *  that writes them so (攸, 修, 條, 倏 …) and keep that character's spacing; X takes the room the
   *  host's own right column fills. Cut one by one, 丨 came from any middle column and was stretched
   *  to the full height and width of its cell. Null without such a host. */
  personBarRow(node, region) {
    if (!Array.isArray(node)) return null
    const op = node[0], children = node.slice(1)
    if (node.note || op !== '⿲' || children.length !== 3 || children[0] !== '亻' || children[1] !== '丨' || !this.hosted || this.partial) return null
    if (this.forced('亻') || this.forced('丨')) return null
    const people = this.hostsOf('亻', this.slot(op, 0)), right = this.slot(op, 2)
    const same = (a, b) => Boolean(a && b) && [0, 1, 2, 3].every(k => Math.abs(a[k] - b[k]) < 1)
    const partner = bar => people.find(entry => entry.h === bar.h && entry.op === op && same(entry.fr, bar.fr) && entry.b && this.cutOf(entry))
    // Only bars whose host also holds a cut 亻 qualify; they are paired before ranking, whose
    // shortlist would otherwise drop them behind middle columns of other rows (川, 州 …).
    const pairs = this.hostsOf('丨', this.slot(op, 1)).filter(bar => !this.excluded(bar.h) && bar.op === op && bar.b && bar.fr
      && bar.fr[2] > bar.fr[0] && bar.fr[3] > bar.fr[1] && this.cutOf(bar) && partner(bar))
    if (!pairs.length) return null
    const box = mapped([0.42, 0, 0.58, 1], [0, 0, 1, 1], region)
    const order = new Map(this.ranked(op, 1, '丨', [children[0], children[2]], box).map(([, chosen], i) => [chosen.record, i]))
    pairs.sort((a, b) => (order.get(a) ?? Infinity) - (order.get(b) ?? Infinity))
    for (const bar of pairs) {
      const frame = bar.fr, person = partner(bar)
      const written = this.identity(bar.h)?.s
      let tree = null
      try { tree = written ? this.parse(written) : null } catch { tree = null }
      const third = Array.isArray(tree) && tree[0] === op && tree.length === 4 ? tree[3] : null
      const column = third === null ? null : this.hostsOf(keyOf(third), right).find(entry => entry.h === bar.h && entry.op === op && same(entry.fr, frame) && entry.b)
      const left = Math.max(person.b[2], bar.b[2])
      const room = column ? [Math.max(column.b[0], left), frame[1], frame[2], frame[3]]
        : [left + 0.04 * (frame[2] - frame[0]), frame[1], frame[2], frame[3]]
      if (room[2] <= room[0]) continue
      const parts = [person, bar].map((entry, i) => {
        const piece = this.pieceFor(children[i], this.pieceOf(entry))
        return placed(piece, piece.box, mapped(piece.box, frame, region), this.ink(entry.h), `host ${entry.h}`)
      })
      return [...parts, ...this.node(children[2], mapped(room, frame, region))]
    }
    return null
  }

  /** A row writing an enclosing description laid out where a donor drew the same row: the donor's
   *  row frame gives the row's width, its cuts give each operand's share, and each operand is drawn
   *  from its own description. The rows the learned boxes would draw for such a description are the
   *  export's defaults (it has no glyph shape to read), which give the enclosure more of the cell
   *  than the font gives it beside its partner. Falls back when no one donor holds every operand. */
  enclosureRow(op, children, region) {
    if (this.partial || !this.layout) return null
    const anchor = children.findIndex(child => Array.isArray(child) && child[0] in this.ENCLOSE)
    if (anchor < 0) return null
    // A construct that is drawn sets its own frame at its own proportions: a donor's row would set
    // the row as wide as the donor drew it, a part of another character, and the row is laid out as
    // any pair. One left to the composer keeps the donor's row.
    if (this.constructed(children[anchor], region ?? this.face)) return null
    const lists = children.map((child, i) => this.hostsOf(keyOf(child), this.slot(op, i)))
    if (lists.some(list => !list.length)) return null
    const boxes = this.predict(op, children)
    const box = region ? mapped(boxes[anchor], union(boxes), region) : boxes[anchor]
    const same = (a, b) => Boolean(a && b) && [0, 1, 2, 3].every(k => Math.abs(a[k] - b[k]) < 1)
    for (const [, chosen] of this.ranked(op, anchor, children[anchor], children.filter((_, i) => i !== anchor), box, true)) {
      const h = chosen.record
      const row = children.map((child, i) => i === anchor ? h : lists[i].find(entry => entry.h === h.h && entry.op === h.op && same(entry.fr, h.fr)))
      if (row.some(entry => !entry?.fr || !entry.b)) continue
      const frame = h.fr
      if (!frame || frame[2] <= frame[0] || frame[3] <= frame[1]) continue
      const width = Math.min(frame[2] - frame[0], region ? region[2] - region[0] : frame[2] - frame[0])
      const middle = region ? (region[0] + region[2]) / 2 : (frame[0] + frame[2]) / 2
      const target = [middle - width / 2, region ? region[1] : frame[1], middle + width / 2, region ? region[3] : frame[3]]
      return this.flatten(row.map((entry, i) => this.node(children[i], mapped(entry.b, frame, target))))
    }
    return null
  }

  /** Differentiated 羽 (冫) / Kangxi 羽 (ノノ) host cut across all six faces and all positions.
   *  Returns `{ cut }` to short-circuit `host()` (where `cut` may be `null` to fall back to standalone),
   *  or `null` to let ordinary `host()` ranking run. */
  yuHostCut(op, index, node, siblings, box, isPlaced) {
    const faceStyle = this.data.manifest?.style ?? this.fontStyle
    const isTop = (op === '⿱' || op === '⿳') && index === 0
    const isFlat = op === '⿱' || op === '⿳'
    const rawGlyph = ch => {
      if (this.excluded(ch)) return null
      const rec = this.data.rec(ch, true)
      return rec?.G?.v === 1 ? partOf(rec.G) : null
    }
    const plainSet = plainYuHostSet(faceStyle)
    if (isKangxiYu(node)) {
      if (isTop) {
        if (faceStyle === 'sans' || faceStyle === 'serif' || faceStyle === 'pen-writing') {
          return { cut: sansSerifKangxiYuTop(this, box, stretchOf, partOf, faceStyle === 'pen-writing') }
        }
        if (faceStyle === 'fangsong') {
          const piece = twinXiSlants(rawGlyph('习'), rawGlyph('彡'), true)
          return { cut: piece ? { record: { h: '习', op: '⿱', wh: true }, piece } : null }
        }
        if (faceStyle === 'regular' || faceStyle === 'kaisho') {
          const piece = swapYuInners(rawGlyph('羿'), rawGlyph('彡'), 'slants', 350)
          return { cut: piece ? { record: { h: '羿', op: '⿱', wh: true }, piece } : null }
        }
        // woodblock: native top-羽 hosts already draw Kangxi ノノ.
        const found = this.ranked(op, index, '羽', siblings, box, isPlaced)[0]?.[1]
        if (found) return { cut: found }
        if (faceStyle === 'woodblock') {
          const yi = rawGlyph('羿')
          const top = yi?.contours.filter(c => pointsBox(c.light)[1] > 410)
          if (top && top.length >= 2) return { cut: { record: { h: '羿', op: '⿱', wh: true }, piece: derived(yi, top) } }
        }
        return { cut: null }
      }
      if (faceStyle === 'woodblock') {
        const found = this.ranked(op, index, '羽', siblings, box, isPlaced)[0]?.[1]
        return { cut: found ?? null }
      }
      if (plainSet) {
        const found = this.ranked(op, index, '羽', siblings, box, isPlaced).find(([, c]) => !plainSet.has(c.record.h))?.[1]
        return { cut: found ?? null }
      }
      return { cut: null }
    }
    if (isPlainYu(node)) {
      if (faceStyle === 'woodblock') {
        const piece = twinXiWings(rawGlyph('习'), isFlat)
        return { cut: piece ? { record: { h: '习', op, wh: true }, piece } : null }
      }
      if (faceStyle === 'fangsong' && isTop) {
        const piece = twinXiWings(rawGlyph('习'), true)
        return { cut: piece ? { record: { h: '习', op: '⿱', wh: true }, piece } : null }
      }
      if (faceStyle === 'pen-writing' && isTop) {
        const cui = rawGlyph('翠')
        const top = cui?.contours.filter(c => pointsBox(c.light)[1] > 440)
        return { cut: top && top.length >= 6 ? { record: { h: '翠', op: '⿱', wh: true }, piece: derived(cui, top) } : null }
      }
      if (plainSet) {
        const found = this.ranked(op, index, '羽', siblings, box, isPlaced).find(([, c]) => plainSet.has(c.record.h))?.[1]
        return { cut: found ?? null }
      }
    }
    return null
  }

  /** Whether a cut keeps only a scrap of `node`: fewer outlines than the face's own glyph of it, and
   *  under `FRAGMENT` of their points. FangSong's 錢 joins its two 戈, and the cut of one is its dot.
   *  @param {any} node @param {{contours:{light:ArrayLike<number>}[]}} piece */
  fragment(node, piece) {
    if (typeof node !== 'string' || !piece.contours.length || this.excluded(node)) return false
    const own = this.glyph(node)
    if (!own || piece.contours.length >= own.contours.length) return false
    const points = (/** @type {{light:ArrayLike<number>}[]} */ contours) => contours.reduce((n, c) => n + c.light.length, 0)
    return points(piece.contours) < FRAGMENT * points(own.contours)
  }

  /** The drawn part closest to what `node` needs at `index` of `op` inside `box`, as [record, piece]. */
  host(op, index, node, siblings, box, isPlaced = false) {
    // A forced operand is drawn from its own IDS, not replaced by a host's cut. A direct 艹 is
    // exempt: its form is placed by the caller, or the face's own cut is the connected component.
    if (!(typeof node === 'string' && node === '艹') && this.forced(node)) return null
    // Differentiate plain 羽 (冫 ticks) and Kangxi 羽 (羽󠄀, 羽︀, 羽, ノノ slants) across all
    // six faces and positions so both forms draw with native proportions and stroke weight.
    if (this.hosted && typeof node === 'string' && (isKangxiYu(node) || isPlainYu(node))) {
      const handled = this.yuHostCut(op, index, node, siblings, box, isPlaced)
      if (handled) return handled.cut
    }
    // 戶 and 户 frame a part as themselves: a face's cuts of one can draw the other's top.
    const door = this.hosted && index === 0 ? this.doorForm(op, node) : null
    if (door) return door
    // Redraw native positional 又 host cuts with the rising-entry hook instead of squeezing standalone 又.
    if (this.hosted && typeof node === 'string' && isYouChain(node)) {
      const found = this.host(op, index, '又', siblings, box, isPlaced)
      if (found) {
        // On the left 乀 may be a short 丶 below the bar. Elsewhere it meets the bar, as the whole glyph's does.
        const left = index === 0 && (op === '⿰' || op === '⿲')
        const place = { apart: left, within: index === 1 && op === '⿸' }
        const first = youHookPiece(this, found.piece, place)
        if (first) return { record: found.record, piece: first }
        // A cut that stops 丶 just short of the bar takes no entry: the next closest is tried.
        for (const [, next] of left ? this.ranked(op, index, '又', siblings, box, isPlaced) : []) {
          if (stretchOf(next.piece.box, box) > this.C.STRETCH) continue
          const piece = youHookPiece(this, next.piece, place)
          if (piece) return { record: next.record, piece }
        }
      }
    }
    // A 告 whose stem a form names takes the cut 告 takes here, given that stem. A host that draws
    // the stem through the bar lends none, so the next closest that stops on it is taken.
    const gao = this.hosted ? resolveGaoForm(node) : undefined
    if (gao) {
      if (this.excluded(gao.text) || this.excluded('告')) return null
      const first = this.host(op, index, '告', siblings, box, isPlaced)
      const rest = () => this.ranked(op, index, '告', siblings, box, isPlaced).map(([, found]) => found)
        .filter(found => stretchOf(found.piece.box, box) <= this.C.STRETCH)
      for (const list of [() => first ? [first] : [], rest]) {
        for (const found of list()) {
          const piece = gaoStem(found.piece, gao.id, this.fontStyle)
          if (piece) return { record: found.record, piece }
        }
      }
      return null
    }
    // An ideograph of `FOOTLESS` is cut from the form its character takes in this place, which the
    // face draws at the width and weight of the place, before its whole glyph is squeezed into it.
    if (typeof node === 'string' && Object.hasOwn(FOOTLESS, node) && !this.glyphRecord(node)) {
      const form = FOOTLESS[node]
      if (this.excluded(form.host) || this.excluded(node)) return null
      // The closest cut whose foot can be found: a cut joined to its neighbour's ink has none.
      for (const [, found] of this.ranked(op, index, form.host, siblings, box, isPlaced).slice(0, FOOTLESS_HOSTS)) {
        if (found.record.v !== 1) continue
        if (!this.footlessPieces.has(found.piece)) {
          const cut = withoutFoot(found.piece)
          this.footlessPieces.set(found.piece, cut && form.doubled ? doubledFlanks(cut) : cut)
        }
        const piece = this.footlessPieces.get(found.piece)
        if (piece) return { record: found.record, piece }
      }
      return null
    }
    if (node === '𮝾' && !this.glyphRecord('𮝾') && !['𮝾', '辰', '丨'].some(ch => this.excluded(ch))) {
      const gun = this.glyph('丨')
      if (gun) {
        for (const [, found] of this.ranked(op, index, '辰', siblings, box, isPlaced).slice(0, FOOTLESS_HOSTS)) {
          const piece = this.bridgeChenTo2e77e(found.piece, gun)
          if (piece) return { record: found.record, piece }
        }
      }
      return null
    }
    // The 齒-family cuts filed as 丛 put 一 above 从. Use the native 丛
    // in this stack so its baseline stays below both people.
    if (op === '⿱' && index === 1 && node === '丛' && siblings[0] === '一'
      && (this.fontStyle === 'sans' || this.fontStyle === 'serif') && !this.excluded('丛') && this.glyph('丛')) return null
    // The face's own cut of a component it does not draw stands ahead of a cut of another shape.
    if (node === '䒑') {
      const designed = this.designedCut(node)
      if (designed) return designed
    }
    // Use the enclosing posture drawn in 爬, 尅, 戴, 戒 or 貳 before borrowing a generic host.
    // 走 has native ⿺ host libraries (超, 趙, 赿, …), so prefer its best ranked ⿺ host
    // and fall back to the designed 趄 cut only when no native ⿺ host is present.
    const walkOuter = op === '⿺' && index === 0 && node === '走'
    if ((op === '⿺' && index === 0 && (node === '爪' || (lowerLeftFrames.has(node) && !this.hasNativeLowerLeftHost(node))))
      || (op === '⿹' && index === 0 && rightTopFrames.has(node))
      || (op === '⿵' && index === 0 && node === '几' && this.fontStyle === 'woodblock')) {
      const designed = this.enclosureForm(op, node)
      if (designed) return designed
    }
    // 天 takes the closest cut, its first stroke set to the length the spelling asks for.
    if (typeof node === 'string' && tianLength(node)) {
      if (this.excluded(node) || this.excluded('天')) return null
      for (const [, { record, piece: source }] of this.ranked(op, index, '天', siblings, box, isPlaced)) {
        let cuts = this.tianCuts.get(source)
        if (!cuts) this.tianCuts.set(source, cuts = new Map())
        if (!cuts.has(node)) cuts.set(node, tianCut(source, node, this.fontStyle))
        const piece = cuts.get(node)
        if (piece) return { record, piece }
      }
      return null
    }
    // A component form draws from its own outlines; a cut form with a library of host cuts (`P`, its
    // places) draws, like an encoded part, from the cut closest to its place. A description holding
    // a form is cut from the characters that draw it in their place (⿱宀儿 from 窈 and 突 for 窒,
    // where the form is 宂 whole), as the Python composer cuts it; a form the font draws only as a
    // variation sequence (the dotted ⿻者丶) has no host that draws it, and keeps its own outlines.
    const library = typeof node === 'string' && this.formRecord(node)?.P?.length
    const nodeKey = keyOf(node)
    if (!library && containsComponentForm(nodeKey, this.fontStyle)
      && (typeof node === 'string' || IVD_KEYS.some(form => nodeKey.includes(form)))) return null
    if (this.keepsRowLayout(op, node)) return null
    // A cut of an entire repeated row can include strokes belonging to its host.
    // Draw the row from its own glyph or its operands instead.
    if (isRepeatedRow(node)) return null
    // A separated drawing gives each leaf its own piece, so a host for a whole operand sequence is
    // not used; the sequence is drawn through `node` instead.
    if (this.separate && Array.isArray(node)) return null
    const ranked = this.ranked(op, index, node, siblings, box, isPlaced)
    // Read one at a time, as a piece loads its host's record when it is asked for.
    while (ranked.length && this.fragment(node, ranked[0][1].piece)) ranked.shift()
    if (walkOuter) {
      const walkMatch = ranked.find(([, cand]) => cand.record?.op === '⿺')
      if (walkMatch) return walkMatch[1]
      const designed = this.enclosureForm(op, node)
      if (designed) return designed
    }
    if (ranked.length) {
      // A cut set in a predicted box is ranked by how near it stands to the box, which can put a cut the
      // box would stretch past `STRETCH` ahead of one that fits (夭 from the right of 㗛 ahead of 笑's
      // under 𡗗). The layout drops a part stretched that far, so the closest cut that fits is taken.
      const fits = isPlaced && op in this.AXIS && stretchOf(ranked[0][1].piece.box, box) > this.C.STRETCH
        ? ranked.find(([, found]) => stretchOf(found.piece.box, box) <= this.C.STRETCH && !this.fragment(node, found.piece)) : null
      const best = (fits ?? ranked[0])[1]
      if (op in this.AXIS && typeof node === 'string' && !this.excluded(node)) {
        const own = this.glyph(node)
        if (own && preferOwnOverStretchedHost(best.piece.box, own.box, box, this.C.STRETCH)) return null
      }
      return best
    }
    return this.designedCut(node)
  }

  /** A described character that holds 天, drawn from its own two parts where it has them, with the first
   *  stroke of 天 the length its spelling asks for. */
  tianCharacter(op, children, region, atRoot) {
    if (!this.hosted || children.length !== 2 || !children.some(child => tianLength(child))) return null
    if (this.separate && children.some(Array.isArray) || children.some(child => this.excluded(keyOf(child)))) return null
    const spelled = children.map(child => tianLength(child) ? '天' : child)
    const char = this.excluded('天') ? null : this.bySequence(keyOf([op, ...spelled]))
    const glyph = char && !this.excluded(char) ? this.glyph(char) : null
    if (!glyph || !atRoot && stretchOf(glyph.box, region) > this.C.STRETCH) return null
    let cuts = spelled.map((child, i) => {
      const place = this.slot(op, i)
      const entry = this.alternatives(child, place).flatMap(written => this.hostsOf(written, place))
        .find(h => h.h === char && this.cutOf(h))
      return entry ? this.pieceOf(entry) : null
    })
    // A glyph borrowed from another font has that font's placement and weight.
    if (cuts.includes(null)) cuts = this.glyphRecord(char)?.v === 1 ? this.tianApart(glyph, op, spelled) : null
    if (!cuts) return null
    const parts = []
    for (const [i, child] of children.entries()) {
      const cut = cuts[i]
      const piece = tianLength(child) ? tianCut(cut, child, this.fontStyle) : this.pieceFor(child, cut)
      if (!piece) return null
      parts.push(placed(piece, piece.box, mapped(piece.box, atRoot ? this.C.face : glyph.box, region ?? this.face), this.ink(char), `host ${char}`))
    }
    // A first stroke drawn out past its own length can reach the other part: the pair is spaced anew.
    if (this.collide([parts[0]], [parts[1]], region ?? this.face, 256) > this.C.COLLIDE
      && children.some(child => tianLength(child) === 'longer')) return null
    return parts
  }

  /** The two parts of one of the face's own glyphs the export records no cuts of, where 天 is one contour
   *  standing about where the layout puts it. */
  tianApart(glyph, op, children) {
    const at = children.indexOf('天')
    if (at !== children.lastIndexOf('天') || !this.layout?.ops.includes(op)) return null
    const box = this.learnedBoxes(op, children, null)?.[at]
    if (!box) return null
    const found = glyph.contours.flatMap((contour, k) => {
      const own = pointsBox(contour.light), shared = Math.min(within(own, box), within(box, own))
      return shared > 0.6 && tianCut(cutContours(glyph, [k], own), '天', this.fontStyle) ? [k] : []
    })
    if (found.length !== 1 || glyph.contours.length < 2) return null
    const rest = glyph.contours.flatMap((_, k) => k === found[0] ? [] : [k])
    const pair = [found, rest].map(indices => cutContours(glyph, indices))
    // Where the parts are joined in one outline, the rest is only its holes, which lie on it and fill in apart.
    const [tian, others] = pair.map(piece => [placed(piece, piece.box, piece.box, 1, '')])
    if (collision(tian, others, glyph.box, 256) > this.C.COLLIDE) return null
    return at === 0 ? pair : pair.reverse()
  }

  /** The shares of its frame 天 takes inside 門, 门 or 鬥, measured on the face's own characters. 鬥
   *  has few of them and is seated as 門; the Regular face draws none with 门 and follows Fangsong. */
  gateSeat(op, [frame, inner]) {
    if (op !== '⿵' || !tianLength(inner)) return null
    const seats = enclosureSeats[this.fontStyle]
    if (!seats) return null
    if (frame === '门' && !seats.门) return this.fontStyle === 'regular' ? enclosureSeats.fangsong.门 : null
    return seats[frame] ?? (frame === '鬥' ? seats.門 : null)
  }
  /** The face's 天 whose last stroke is a dot, with the first stroke `text` asks for: from a character
   *  that sets it under a frame, or else 迗's. `{ char, piece }`, or null. */
  yieldingTian(text) {
    for (const entry of YIELDING_TIAN) {
      const cut = this.designedCut('天', { 天: entry }), piece = cut && tianCut(cut.piece, text, this.fontStyle)
      if (piece) return { char: entry[0], piece }
    }
    const host = this.hostsOf('天', '⿺1').find(h => h.v === 1 && !this.excluded(h.h) && this.cutOf(h))
    const piece = host && tianCut(this.pieceOf(host), text, this.fontStyle)
    return piece ? { char: host.h, piece } : null
  }
  /** 天 inside 門, 门 or 鬥, seated as the face seats its own flat-topped parts there, in the form whose last
   *  stroke yields to the hook where the face has one. A top that meets the frame's bars is lowered and a
   *  foot that meets its hook raised. */
  tianInGate(children, outer, box, region) {
    const text = children[1], seat = this.gateSeat('⿵', children)
    if (!seat || this.partial || this.excluded(text) || this.excluded('天')) return null
    const held = mapped(seat, [0, 0, 1, 1], union(outer.map(p => p.target)))
    if (children[0] !== '门') held[3] = Math.min(held[3], box[3])
    const yielding = this.yieldingTian(text)
    const part = yielding ? placed(yielding.piece, yielding.piece.box, held, this.ink(yielding.char), `learned ${yielding.char}`)
      : this.weightedTian(text, held)?.[0]
    if (!part) return null
    const clear = this.C.ROOM_MARGIN * this.stem0[0][0], step = (held[3] - held[1]) * 0.02
    const meets = (below, above) => {
      const [x0, y0, x1, y1] = part.target
      return this.collide(outer, [{ ...part, target: [x0 - below, y0 - below, x1 + below, y1 + above] }], region, 256) > 0
    }
    // The foot is settled with the top held well below the bars, so that each is tested alone.
    for (let n = 0; n < 10 && meets(clear, -8 * step); n++) part.target = part.target.with(1, part.target[1] + step)
    for (let n = 0; n < 5 && meets(0, clear / 2); n++) part.target = part.target.with(3, part.target[3] - step)
    // The drawn-out weight of a brush face folds the ends of strokes pressed this flat.
    if (brushFace(this.fontStyle)) part.weightLimit = [0.7, 0.7]
    const gate = {}
    for (const p of outer) p.gate = gate
    part.gate = gate
    part.gated = true
    return [part]
  }
  /** Weights are settled after the seats: 天 that has grown onto its 門 gives up height, then weight. */
  clearGate(parts) {
    for (const part of parts) {
      if (!part.gated) continue
      const outer = parts.filter(p => p.gate === part.gate && !p.gated)
      if (!outer.length) continue
      const region = union([...outer, part].map(drawnBox)), step = (part.target[3] - part.target[1]) * 0.02
      const touch = target => this.collide(outer, [{ ...part, target }], region, 512)
      for (let n = 0; n < 12; n++) {
        const now = touch(part.target)
        if (now === 0) break
        const raised = part.target.with(1, part.target[1] + step), lowered = part.target.with(3, part.target[3] - step)
        const [up, down] = [touch(raised), touch(lowered)]
        if (Math.min(up, down) < now) part.target = up <= down ? raised : lowered
        else part.weight = part.weight.map(w => w > 0 ? w * 0.8 : w)
      }
    }
  }

  /** A designed form from a character's glyph, for a component whose host cuts the export lacks: the
   *  outlines listed, or all that stays when the named part is taken out. */
  designedCut(node, cutsByPart = DESIGNED_CUTS) {
    const entry = typeof node === 'string' ? cutsByPart[node] : null
    if (!entry || this.excluded(entry[0])) return null
    const [char, cuts] = entry, record = this.glyphRecord(char)
    if (!record) return null
    const indices = cuts[outlineDigest(record.p)]
    if (!indices) return null
    if (!this.ruleOn('designed-cuts')) return null
    const glyph = partOf(record)
    const kept = indices.without ? this.keptWithout(char, indices.without) : indices.map(i => glyph.contours[i])
    return kept && { record: { h: char }, piece: derived(glyph, kept) }
  }

  /** Whether the export carries the left column's 身, cut from 射, 躬 or 躭. */
  hasLeftBody(node, place = 'L') {
    return this.alternatives(node, place).some(written =>
      this.hostsOf(written, place).some(h => LEFT_BODY_HOSTS.has(h.h) && !this.excluded(h.h)))
  }

  ranked(op, index, node, siblings, box, isPlaced = false) {
    const C = this.C, place = this.slot(op, index)
    const want = siblings.reduce((s, n) => s + this.ink(n), 0)
    const aspect = (box[2] - box[0]) / Math.max(box[3] - box[1], 1)
    const siblingKeys = siblings.map(child => this.renderKey(child))
    const stroke = isStroke(unwrapVariant(node))
    const strokeKey = key => STROKE_ALIASES[key] ?? key
    // The components a host's neighbours share with this part's (士 and 冖 of ⿳士冖一 for ⿱士冖).
    const wantLeaves = siblings.flatMap(child => leafTexts(child))
    const shared = (want, leaves) => {
      const left = [...leaves]
      let n = 0
      for (const ch of want) { const at = left.indexOf(ch); if (at >= 0) { n++; left.splice(at, 1) } }
      return n / want.length
    }
    const siblingKey = written => {
      try { return this.renderKey(this.parse(written)) } catch { return written }
    }
    const keysLeaves = new Map()
    const leavesOf = key => {
      let leaves = keysLeaves.get(key)
      if (leaves) return leaves
      try { leaves = leafTexts(this.parse(key)) } catch { leaves = [key] }
      keysLeaves.set(key, leaves)
      return leaves
    }
    // ⿰身X draws its 身 as 射, 躬 and 躭 do: the first stroke shortens and the foot lifts for the
    // narrow column. A cut from a dense neighbour (𨊂, 軀, 軆) keeps the standalone width.
    if (op === '⿰' && place === 'L' && keyOf(node) === '身') {
      const native = []
      for (const written of this.alternatives(node, place))
        for (const h of this.hostsOf(written, place))
          if (LEFT_BODY_HOSTS.has(h.h) && !this.excluded(h.h))
            native.push([Math.abs(Math.log(stretchOf(this.cutOf(h).box, box))), h])
      if (native.length) return [[0, this.chosen(native.sort((a, b) => a[0] - b[0])[0][1])]]
    }
    let hand = null
    if (node === '𠂇') {
      const drawn = [op, ...siblings.slice(0, index), node, ...siblings.slice(index)]
      const ch = this.bySequence(keyOf(drawn)) ?? ''
      hand = ch && !this.excluded(ch) ? this.rec(ch)?.hand ?? null : null
      // The hand forms are read from KanjiVG's stroke types.
      if (hand !== null) this.handForms = true
    }
    const weighed = (candidates, written, facing = false, emptySlot = false) => {
      const scored = []
      for (const [h, alien] of candidates) {
        if (this.excluded(h.h)) continue
        // A middle band of a ternary row/stack (M of ⿳, C of ⿲) cannot sit flush on the outer
        // edge of its host frame within that outer half: such entries are mislabeled outer cuts
        // (e.g. 溢/縊 carrying 䒑 at the top of the frame as M\t八).
        if ((place === 'M' || place === 'C') && h.op === op && h.i === 1) {
          const b = h.c?.b ?? h.b, fr = h.c?.fr ?? h.fr
          if (b && fr) {
            const ax = place === 'M' ? 1 : 0
            const span = fr[ax + 2] - fr[ax]
            if (span > 0 && (
              (b[ax + 2] >= fr[ax + 2] - 0.02 * span && b[ax] > fr[ax] + 0.5 * span)
              || (b[ax] <= fr[ax] + 0.02 * span && b[ax + 2] < fr[ax] + 0.5 * span)
            )) continue
          }
        }
        if (hand !== null) {
          // The hand an entry's node writes (`hd`).
          if (h.hd !== hand) continue
        }
        const okKeys = (h.ok == null ? [] : [h.ok].flat()).map(siblingKey)
        // A native stroke's matching neighbours matter even when its donor is a component outside
        // the Japanese character set; CJK stroke names and their ideographs name the same neighbour.
        const exact = (h.j === 1 || (stroke && h.v === 1)) && h.op === op && okKeys.length === siblingKeys.length
          && okKeys.every((key, j) => key === siblingKeys[j] || (stroke && strokeKey(key) === strokeKey(siblingKeys[j])))
        const ratio = Math.abs(Math.log(Math.max(h.si, 1) / Math.max(want, 1)))
          + (exact || !wantLeaves.length ? 0 : (C.NEIGHBOUR_UNLIKE ?? 0.1) * (1 - shared(wantLeaves, okKeys.flatMap(leavesOf))))
        scored.push([!exact, alien, ratio, h.d, h])
      }
      const cmp4 = (a, b) => (a[0] - b[0]) || (a[1] - b[1]) || (a[2] - b[2]) || (a[3] - b[3])
      const ordered = scored.slice().sort(cmp4)
      const limit = isPlaced ? 32 : 16
      // A host's grass heads are read from its glyph, which loads its record: only as many are read as
      // the hosts weighed need (`hostGrassAgrees`).
      const agreeing = rows => {
        const kept = []
        let next = 0
        return count => {
          while (kept.length < count && next < rows.length) {
            const row = rows[next++]
            if (this.hostGrassAgrees(row[4], node) && this.hostErAgrees(row[4], node) && this.hostXiaoAgrees(row[4], node) && this.hostYenAgrees(row[4], node) && this.hostDoorAgrees(row[4], node)) kept.push(row)
          }
          return kept.slice(0, count)
        }
      }
      const mineAll = agreeing(ordered.filter(r => r[4].v === 1)), foreignAll = agreeing(ordered.filter(r => r[4].v !== 1))
      const found = []
      const scoreCandidate = ([notExact, alien, ratio, depth, h]) => {
        // An entry the composer could not cut takes its place among those weighed, and is passed over.
        const cut = this.cutOf(h)
        if (!cut) return null
        if (alien) {
          const need = this.outlines(node)
          if (emptySlot) {
            if (need && (cut.count < C.INSTANCE_KEPT * need || cut.count > need + (C.EXTRA_OUTLINES ?? 2))) return null
          } else if (cut.count !== need) return null
        }
        const b = cut.box
        const shape = Math.abs(Math.log(((b[2] - b[0]) / Math.max(b[3] - b[1], 1)) / aspect))
        const size = Math.abs(Math.log(Math.max(b[2] - b[0], 1) * Math.max(b[3] - b[1], 1) / Math.max((box[2] - box[0]) * (box[3] - box[1]), 1)))
        if (emptySlot) {
          let placedBox = box
          const sameAxis = !h.op || this.AXIS[h.op] === this.AXIS[op]
          const sameSlot = sameAxis && (!h.op || h.i == null || this.slot(h.op, h.i) === place)
          if (isPlaced && h.wh && op in this.AXIS && sameSlot) {
            const s = stretchOf(b, box)
            if (!(C.HOST_SNAP < s && s <= C.HOST_EXTENT)) {
              const across = 1 - this.AXIS[op]
              placedBox = [0, 1, 2, 3].map(k => k % 2 === across ? b[k] : box[k])
            }
          }
          if (stretchOf(b, placedBox) > C.STRETCH) return null
        }
        const stretch = stretchPenalty(b, box, C.STRETCH)
        let near = 0
        if (isPlaced) near = h.wh && !facing ? [0, 1, 2, 3].reduce((s, k) => s + Math.abs(b[k] - box[k]), 0) / 4 / C.PLACED_UNITS : C.PLACED_NESTED
        return [notExact, ratio + shape + 0.5 * size + stretch + 0.1 * depth + near + C.KIN_COST * alien
          + C.FOREIGN_COST * (h.v !== 1) + C.UNJAPANESE_COST * (h.j !== 1), h, b]
      }
      for (const row of [...mineAll(limit), ...foreignAll(limit)].sort(cmp4)) {
        const entry = scoreCandidate(row)
        if (entry) found.push(entry)
      }
      if (!found.some(r => r[2].v === 1) && mineAll(limit + 1).length > limit) {
        let extraOwn = 0
        for (const row of mineAll(limit + 64).slice(limit)) {
          const entry = scoreCandidate(row)
          if (entry) {
            found.push(entry)
            if (++extraOwn >= 4) break
          }
        }
      }
      return found
    }
    const finalize = (found, written = null) => {
      const consensus = consensusLogAspect(found.map(r => ({ v: r[2].v, box: r[3] })))
      const targetLogAspect = Math.log(aspect)
      for (const row of found) {
        row[1] += consensusAspectPenalty(logAspect(row[3]), targetLogAspect, consensus)
      }
      found.sort((a, b) => (a[0] - b[0]) || (a[1] - b[1]))
      return this.strokesKept(this.nativeShapes(found.map(r => [r[1], this.chosen(r[2])]), written, place), written, place)
    }
    const facing = C.FACING_PLACES[place]
    for (const written of this.alternatives(node, place)) {
      const kin = C.KIN_PLACES[place]
      let candidates = this.hostsOf(written, place, true).map(h => [h, false])
      if (kin) candidates = candidates.concat(upTo(this.hostsOf(written, kin, true), C.KIN_HOSTS).map(h => [h, true]))
      let found = weighed(candidates, written)
      if (facing && found.length && !found.some(r => r[2].v === 1)) {
        // Strokes that all run along the row (二 beside 爲) or the stack have no stroke of their
        // own to set how far apart they stand: on the facing side they are spread to the
        // neighbour there (二 in 仁), so the face's own glyph is drawn at its own spacing instead.
        if (this.strokesAlong(written, PLACE_AXIS[place])) return []
        found = found.concat(weighed(this.hostsOf(written, facing, true).filter(h => h.v === 1).slice(0, C.KIN_HOSTS).map(h => [h, true]), written, true))
        const local = found.filter(r => r[2].v === 1 && r[2].j === 1)
        if (local.length) found = local
      }
      const foreign = found.length > 0 && !found.some(r => r[2].v === 1)
      const kept = found.length ? finalize(found, written) : []
      if (!kept.some(r => r[1].record.v === 1)) {
        const left = weighed(this.leftFrames(written, place).map(h => [h, false]), written)
        const frames = left.length ? finalize(left, written) : []
        if (frames.length) return frames
      }
      if (op in this.ENCLOSE && typeof node === 'string' && this.own(node) && foreign) return []
      if (kept.length) return kept
    }
    // When no positional alternative yields any usable cut in `place`, borrow native cuts from
    // non-sided, non-enclosing places (e.g. R, B, ⿺1) rather than collapsing to a squeezed square glyph.
    if (facing && !C.SIDED_PLACES.includes(facing) && !(op in this.ENCLOSE)
        && typeof node === 'string' && !this.stroked(node)
        && !this.strokesAlong(this.renderKey(node), PLACE_AXIS[place])) {
      const written = this.renderKey(node)
      const extraPlaces = [facing]
      for (const p of this.data.places(written)) {
        if (p !== facing && !C.SIDED_PLACES.includes(p)
            && !C.ENCLOSING_PLACES.includes(p) && !C.COMBINING_PLACES.includes(p)
            && !p.startsWith('⿻') && !extraPlaces.includes(p)) {
          extraPlaces.push(p)
        }
      }
      const candRows = []
      for (const p of extraPlaces) {
        for (const h of this.hostsOf(written, p, true).filter(h => h.v === 1 && !underHalberd(p, h)).slice(0, C.KIN_HOSTS)) {
          candRows.push([h, true])
        }
      }
      const found = weighed(candRows, written, true, true)
      if (found.length) {
        const kept = finalize(found, written)
        if (kept.length) return kept
      }
    }
    return []
  }

  /** Whether the face's own glyph of `ch` is strokes that all run along the axis its place shares
   *  (level strokes in a row, upright ones in a stack), each no thicker than `ACROSS_THICK` of its
   *  length. */
  strokesAlong(ch, axis) {
    if (typeof ch !== 'string' || axis === undefined || !this.own(ch) || this.excluded(ch)) return false
    const glyph = this.glyph(ch)
    return Boolean(glyph?.contours.length) && glyph.contours.every(contour => {
      const box = pointsBox(contour.light), along = box[2 + axis] - box[axis], thick = box[3 - axis] - box[1 - axis]
      return along > 0 && thick <= ACROSS_THICK * along
    })
  }

  /** Cuts that lost a stroke of their operand or took one of their neighbour's are left out
   *  (`Composer._strokes_kept`): a cut stays when it holds the strokes of the operand's own glyph, or
   *  those of enough other hosts' cuts of it ranked beside it (`TYPICAL_SHARE` of them, at least
   *  `TYPICAL_AGREE`), so that a positional form most hosts share stands. A cut with neither
   *  reference stays. The export draws its fellows from the whole index; a drawing takes the cuts it
   *  ranks, whose records it loads anyway. */
  strokesKept(ranked, written, place) {
    if (this.partial || ranked.length === 0) return ranked
    const C = this.C
    const rows = ranked.map(row => ({ row, piece: row[1].piece, host: row[1].record?.h }))
    const peers = []
    for (const r of rows) {
      if (!r.piece.contours.length || peers.some(p => p.host === r.host)) continue
      peers.push(r)
      if (peers.length > STROKE_PEERS) break
    }
    // A verdict holds for the cuts it was weighed against: another call may rank others, and a
    // host may give more than one cut of the operand there.
    const id = [written, place, ...peers.map(p => tagOf(p.row[1].record ?? p.piece))].join('\t')
    let verdicts = this.strokeVerdicts.get(id)
    if (!verdicts) this.strokeVerdicts.set(id, (verdicts = new Map()))
    const glyph = typeof written === 'string' && [...written].length === 1 && !C.COMBINING_PLACES.includes(place)
      && !this.excluded(written) && this.own(written) ? this.glyph(written) : null
    const own = glyph?.contours.length ? glyph : null
    const rule = { few: C.TYPICAL_FEW, agree: C.TYPICAL_AGREE, share: C.TYPICAL_SHARE }
    return rows.filter(({ row, piece, host }) => {
      const key = row[1].record ?? piece
      // Only the strokes of the part it held were taken out of it, each by its name.
      if (row[1].record?.left) return true
      if (!verdicts.has(key)) {
        const others = peers.filter(p => p.host !== host).slice(0, STROKE_PEERS).map(p => p.piece)
        // A piece with no outlines read is left to the checks that know it.
        verdicts.set(key, piece.contours.length === 0 || strokesHeld(piece, own, others, drawingOf, aspectOf(piece), rule))
      }
      return verdicts.get(key)
    }).map(({ row }) => row)
  }


  /** Truncated native cuts (missing strokes vs standalone without peer consensus) and fallback
   *  cuts missing structure or carrying a detached bar the native cuts lack are left out (`_native_shapes`). */
  nativeShapes(ranked, written = null, place = null) {
    if (this.partial) return ranked
    const C = this.C
    if (typeof written === 'string' && [...written].length === 1 && place != null
        && !C.COMBINING_PLACES.includes(place) && !C.ENCLOSING_PLACES.includes(place)
        && !place.startsWith('⿻') && !this.excluded(written) && this.own(written)) {
      const ref = this.glyph(written)
      if (ref?.contours.length && !ref.contours[0]?.width) {
        const refMask = square(ref, 64), refTotal = count(refMask)
        if (refTotal > 0) {
          const refExp = grown(refMask, 64, 2)
          const ownRows = ranked.filter(r => r[1].record.v === 1)
          const ownMasks = ownRows
            .map(r => { const m = square(r[1].piece, 64); return [r[1].record.h, m, count(m)] })
            .filter(r => r[2] > 0)
          const badOwn = new Set()
          for (const row of ownRows) {
            const piece = row[1].piece
            if (!(piece.contours.length && !piece.contours[0]?.width && piece.contours.length < ref.contours.length)) continue
            const m = square(piece, 64), total = count(m)
            if (!total) { badOwn.add(row); continue }
            const g = grown(m, 64, 2)
            let extra = 0, missing = 0
            for (let i = 0; i < m.length; i++) { extra += m[i] & (1 - refExp[i]); missing += refMask[i] & (1 - g[i]) }
            const missingFrac = missing / refTotal, extraFrac = extra / total
            if (!((missingFrac > C.TYPICAL_GLYPH && extraFrac > 0.15) || missingFrac > 0.25)) continue
            let peerAgrees = false
            for (const [pch, pm, pt] of ownMasks) {
              if (pch === row[1].record.h) continue
              let pmMissing = 0
              for (let i = 0; i < pm.length; i++) pmMissing += pm[i] & (1 - g[i])
              if (pmMissing / pt <= 0.15) { peerAgrees = true; break }
            }
            if (!peerAgrees) badOwn.add(row)
          }
          if (badOwn.size) ranked = ranked.filter(row => !badOwn.has(row))
        }
      }
    }
    const own = ranked.filter(r => r[1].record.v === 1)
    if (!own.length || own.length === ranked.length) return ranked
    const references = own.map(r => { const m = square(r[1].piece, 64); return [m, grown(m, 64, 2), count(m)] }).filter(r => r[2] > 0)
    if (!references.length) return ranked
    const extraLimit = this.C.TYPICAL_EXTRA, missingLimit = this.C.TYPICAL_GLYPH
    return ranked.filter(row => {
      if (row[1].record.v === 1) return true
      const piece = row[1].piece, mask = square(piece, 64), g = grown(mask, 64, 2)
      const total = count(mask)
      if (!total) return false
      let agrees = false, complete = false
      for (const [reference, expanded, refTotal] of references) {
        let extra = 0, missing = 0
        for (let i = 0; i < mask.length; i++) { extra += mask[i] & (1 - expanded[i]); missing += reference[i] & (1 - g[i]) }
        const extraFrac = extra / total, missingFrac = missing / refTotal
        if (extraFrac <= extraLimit && missingFrac <= missingLimit) { agrees = true; break }
        if (missingFrac <= missingLimit && !(missingFrac > extraLimit && extraFrac + missingFrac > extraLimit + missingLimit)) complete = true
      }
      if (agrees) return true
      if (!complete) return false
      return !extraBar(piece, mask, references.map(r => r[1]))
    })
  }

  // ---------------------------------------------------------------- learned layout
  /** Encoded character whose learned layout profile and shape features match a designed operand. */
  shapeProxy(child) {
    const raw = keyOf(child)
    if (this.constructed(child, this.face) && CONSTRUCTS[raw].like) return this.ruleOn('shape-proxy') ? CONSTRUCTS[raw].like : null
    const mianTu = mianTuBase(child)
    if (mianTu && ![raw, mianTu, '𠂉'].some(ch => this.excluded(ch))) return this.ruleOn('shape-proxy') ? mianTu : null
    if (!Array.isArray(child)) return null
    if (usesGhostForm(child, this.fontStyle) && !['鬼', '儿', child[1][1], child[2]].some(ch => this.excluded(ch))) return this.ruleOn('shape-proxy') ? '鬼' : null
    const vessel = qiOperands(qiStack(child), keyOf)
    if (vessel?.top && !this.excluded(vessel.host) && !vessel.leaves.some(ch => this.excluded(ch))) return this.ruleOn('shape-proxy') ? vessel.host : null
    if (Object.hasOwn(cuanForms, this.fontStyle) && raw === '⿱⿱⿴𦥑同冖𤍾' && !this.excluded('爨')) return this.ruleOn('shape-proxy') ? '爨' : null
    if (raw === BOAT_VERTICAL_KEY && !this.excluded('舟')) return this.ruleOn('shape-proxy') ? '舟' : null
    // Frames crossed by bars are laid out as the character that is such frames crossed by one.
    const barred = child[0] === '⿻' && !child.note ? barredFrameParts(child.slice(1)) : null
    const stems = child[0] === '⿻' && !child.note ? stemPair(child.slice(1)) : null
    const like = stems ? (stems.way === 'legs' ? '卌' : '冊') : !barred || barred.frames[0] === '凵' ? null : barred.frames[0] === '𦉫' ? '冊' : barred.frames.length > 1 ? '册' : null
    if (like && !this.excluded(like)) return this.ruleOn('shape-proxy') ? like : null
    if ((raw === '⿻火丷' || raw === '⿻丷火') && !this.excluded('癶')) return this.ruleOn('shape-proxy') ? '癶' : null
    const yiHost = yiCrossDonor(child, this.fontStyle)
    if (yiHost) {
      const proxy = yiHost === '戴' ? '𢦏' : yiHost
      if (![yiHost, proxy, '弋', '十'].some(ch => this.excluded(ch)) &&
          !(yiHost === '哉' && this.excluded('口'))) return this.ruleOn('shape-proxy') ? proxy : null
    }
    if (!yiHost) {
      const lrHost = yiLowerRightDonor(child, this.fontStyle)
      if (lrHost && ![lrHost, '𢦏', child[1], child[2]].some(ch => typeof ch === 'string' && this.excluded(ch))) {
        return this.ruleOn('shape-proxy') ? '𢦏' : null
      }
    }
    return null
  }

  /** Bottom-up shape record `{ o, f }` for an unseen compound operand whose export record lacks `f`. */
  subtreeRecord(child, baseRec) {
    if (baseRec?.f || !Array.isArray(child) || this.partial || !this.layout?.shape) return baseRec
    const raw = keyOf(child)
    if (this.subtreeFeatures.has(raw)) {
      const cached = this.subtreeFeatures.get(raw)
      return cached ? { ...baseRec, ...cached } : baseRec
    }
    if (this._probingSubtrees.has(raw)) return baseRec
    this._probingSubtrees.add(raw)
    const cols = this.columns.length, sp = this.spaced.length, il = this.interlocked.length, jts = this.joints.length, sw = this.sweeps.length
    const prevTrace = this.ruleTrace
    this.ruleTrace = null
    let measured = null
    try {
      const parts = this.node(child, this.face)
      if (!this.partial && parts?.length) measured = shapeFeaturesFromParts(parts, this.ink(child), this.layout.shape)
    } catch {
      measured = null
    } finally {
      this._probingSubtrees.delete(raw)
      this.columns.length = cols
      this.spaced.length = sp
      this.interlocked.length = il
      this.joints.length = jts
      this.sweeps.length = sw
      this.ruleTrace = prevTrace
    }
    this.subtreeFeatures.set(raw, measured)
    return measured ? { ...baseRec, ...measured } : baseRec
  }

  /**
   * A component's record with its usual box in `place`. An export can hold the cuts of a component in a
   * place without the mean of their boxes (Pen's 𡗗 is cut from 奉, 奏 and 秦 and has no usual box as a
   * top), and the layout then reads the default box of the place, which is no taller than a roof. The
   * mean, spread and count of the cuts' own boxes stand in.
   * @param {string} key @param {string} place @param {any} record @returns {any}
   */
  withUsual(key, place, record) {
    if (!record || record.u?.[place] || this.partial) return record
    const boxes = this.cutHosts(key, place).map(h => this.cutOf(h).box)
    if (!boxes.length) return record
    const mean = [0, 1, 2, 3].map(k => boxes.reduce((sum, box) => sum + box[k], 0) / boxes.length)
    const spread = [0, 1, 2, 3].map(k => Math.sqrt(boxes.reduce((sum, box) => sum + (box[k] - mean[k]) ** 2, 0) / boxes.length))
    return { ...record, u: { ...record.u, [place]: [mean, spread, boxes.length] } }
  }

  /** The whole-character hosts of `key` in `place` the drawing may cut from; a nested host's box and foot
   *  belong to its own parent, and another place's cut is not measured in this place.
   *  @param {string} key @param {string} place */
  cutHosts(key, place) {
    return this.hostsOf(key, place, false, false).filter(h => !this.excluded(h.h) && h.wh && !h.d && this.cutOf(h))
  }

  /** Geometric ink-share fallback boxes along `axis` in `this.face` for uncertainty blending. */
  inkShareBoxes(axis, children) {
    const w0 = Math.sqrt(Math.max(this.ink(children[0]), 1))
    const w1 = Math.sqrt(Math.max(this.ink(children[1]), 1))
    const f = this.face, lo = f[axis], span = f[axis + 2] - lo, gap = 0.04 * span
    const usable = span - gap, s0 = usable * w0 / (w0 + w1)
    if (axis === 1) {
      return [
        [f[0], f[3] - s0, f[2], f[3]],
        [f[0], f[1], f[2], f[3] - s0 - gap],
      ]
    }
    return [
      [lo, f[1], lo + s0, f[3]],
      [lo + s0 + gap, f[1], f[2], f[3]],
    ]
  }

  /** The unified ideograph a CJK stroke is laid out as in `place` where the layout has no usual box
   *  for the stroke itself (㇐ as 一), or null. */
  strokeProxy(child, place) {
    if (typeof child !== 'string' || !Object.hasOwn(STROKE_ALIASES, child) || this.rec(child, false)?.u?.[place]) return null
    const ideograph = STROKE_ALIASES[child]
    return this.excluded(ideograph) ? null : ideograph
  }

  /** The character a form is laid out as in `place` where the layout has no usual box for the form
   *  itself (`LAYOUT_ALIASES`: 𤣩 below as 王), or null. */
  layoutAlias(child, place) {
    if (typeof child !== 'string' || !Object.hasOwn(LAYOUT_ALIASES, child) || this.rec(child, false)?.u?.[place]) return null
    const like = LAYOUT_ALIASES[child]
    return this.excluded(like) ? null : like
  }

  /** The operand whose record the learned layout reads for `child` at `i` under `op`. */
  layoutKey(op, i, child) {
    const place = this.slot(op, i), raw = keyOf(child)
    // A positional form the layout has hardly seen in its place is laid out as its base: ⿱X朩 takes
    // the boxes of ⿱X木, and a compound built with one (⿺朩丶) as the character writing its base (术).
    const like = this.shapeProxy(child) || this.formProxy(child) || this.formBases(op, i, child)[0] || this.strokeProxy(child, place) || this.layoutAlias(child, place)
    const resolved = like || this.renderKey(child)
    const normalized = resolved === '⺿' || resolved === '⻀' || resolved === '卝' ? '艹' : resolved
    // Match Python's lookup order: literal key first (unless `like` maps it to a construct or a base form),
    // then its normalized/spelled character, then that character's positional forms in `place`.
    const candidates = [...(like ? [] : [raw]), normalized, ...this.formsIn(normalized, place), ...(like ? [] : this.formsIn(raw, place))]
    return candidates.find(alt => this.rec(alt, false)?.u?.[place]) ?? normalized
  }

  /** Whether the learned layout has a usual box for `child` at `i` under `op`; without one its box is a guess. */
  laidOut(op, i, child) {
    return !!this.rec(this.layoutKey(op, i, child))?.u?.[this.slot(op, i)]
  }

  /** Both operands' boxes in the em, as the learned layout sets them. A construct that is drawn has
   *  no character of its own, and is read as the character it is a shape of (`like`). */
  predict(op, children) {
    const places = [this.slot(op, 0), this.slot(op, 1)]
    const keys = children.map((child, i) => this.layoutKey(op, i, child))
    const given = children.map((child, i) => this.subtreeRecord(child, this.rec(keys[i])))
    const records = given.map((record, i) => this.withUsual(keys[i], places[i], record))
    const { boxes, spread } = forwardWithSpread(this.layout, features(this.layout, op, records, places))
    // The network never saw a part whose usual box is read from its cuts, and draws it as it draws the
    // parts it knows in that place. Such a top keeps the box of its cuts. The part under it stands on the
    // foot of those cuts' hosts and reaches halfway from the network's top to where the hosts' lower
    // parts reach, overlap included (天 in 奏 rises 223 units into 𡗗, 氺 in 泰 higher). It keeps the
    // proportions the network gave it where that narrows it.
    if (op === '⿱' && children.length === 2 && records[0] !== given[0]) {
      const hosts = this.cutHosts(keys[0], places[0]).filter(h => h.op === op && h.i === 0 && h.fr && Number.isFinite(h.g))
      if (!hosts.length) return boxes
      boxes[0] = records[0].u[places[0]][0].slice()
      this.fromCuts.add(boxes[0])
      const mean = (/** @type {(h: any) => number} */ at) => hosts.reduce((sum, h) => sum + at(h), 0) / hosts.length
      const [x0, y0, x1, y1] = boxes[1], bottom = mean(h => h.fr[1]), top = (mean(h => h.b[1] - h.g) + y1) / 2
      if (!(top > bottom)) return boxes
      const half = (x1 - x0) * Math.min(1, (top - bottom) / Math.max(y1 - y0, 1)) / 2, middle = (x0 + x1) / 2
      boxes[1] = [middle - half, bottom, middle + half, top]
      this.fromCuts.add(boxes[1])
      return boxes
    }
    if (op in this.AXIS && children.length === 2 && spread > 55
      && (!given[0]?.u?.[places[0]] || !given[1]?.u?.[places[1]])) {
      return blendByUncertainty(boxes, this.inkShareBoxes(this.AXIS[op], children), spread)
    }
    return boxes
  }

  /**
   * The description of a character the font draws as a rectangular grid of parts: a stack of rows,
   * each a row of the same length, as 㸚 is ⿱⿰㐅㐅⿰㐅乂. A designer may draw one row of such a grid
   * smaller than another, and inside a frame that reads as two rows out of balance; drawing the
   * description gives every row its own cell.
   * @param {any} node @returns {any[] | null}
   */
  gridTree(node) {
    if (typeof node !== 'string') return null
    const sequence = this.identity(node)?.s
    if (!sequence) return null
    let tree
    try { tree = this.parse(sequence) } catch { return null }
    if (!Array.isArray(tree) || !['⿱', '⿳'].includes(tree[0])) return null
    const row = child => Array.isArray(child) && (child[0] === '⿰' || child[0] === '⿲') ? child.length - 1 : 0
    const widths = tree.slice(1).map(row)
    if (!(widths.length >= 2 && widths.every(width => width >= 2 && width === widths[0]))) return null
    const drawn = child => typeof child === 'string' && (isEmpty(child) || this.glyph(child) !== null)
    return tree.slice(1).every(child => child.slice(1).every(drawn)) ? tree : null
  }

  /**
   * A frame the font draws as a left half and a right half cut down the middle: each half takes a
   * side of the cell and the enclosed part takes the space between them.
   * @param {any} glyph @param {string} char @param {number[]} region @returns {any[] | null}
   */
  frameHalves(glyph, char, region) {
    if (!glyph || !glyph.contours || glyph.contours.length < 2) return null
    const pieces = glyph.contours.map((_, i) => derived(glyph, [glyph.contours[i]]))
    const middle = (glyph.box[0] + glyph.box[2]) / 2
    const left = [], right = []
    pieces.forEach((piece, i) => ((piece.box[0] + piece.box[2]) / 2 < middle ? left : right).push(i))
    if (!left.length || !right.length) return null
    const w = region[2] - region[0], h = region[3] - region[1]
    const inset = glyph._splitInset ? 0.02 : 0
    const share = glyph._splitInset ? 0.23 : 0.25
    const LEFT_GAP = glyph._splitInset ? 0.015 : 0.025
    const RIGHT_GAP = glyph._splitInset ? 0.015 : 0.025
    const sideStretch = Math.min(this.C.ROW_STRETCH, 2.5)
    const side = (list, box) => {
      const part = derived(glyph, list.map(i => glyph.contours[i]))
      return placed(part, part.box, fitted(part.box, box, sideStretch), this.ink(char), `glyph ${char} half`)
    }
    const room = [region[0] + w * (inset + share + LEFT_GAP), region[1] + h * (glyph._splitInset ? 0.02 : 0.05),
      region[2] - w * (inset + share + RIGHT_GAP), region[3] - h * (glyph._splitInset ? 0.02 : 0.05)]
    return {
      sides: [side(left, [region[0] + w * inset, region[1], region[0] + w * (inset + share), region[3]]),
        side(right, [region[2] - w * (inset + share), region[1], region[2] - w * inset, region[3]])],
      room,
    }
  }

  /** The outline `frameHalves` splits: a declared open-bottom form (such as non-Noto 𦥑) when
   *  available, otherwise an open-bottom 𦥑 lifted from native 興/輿/舉/譽 (so 輿/舆/舉 share
   *  興's open-bottom outer form instead of standalone 𦥑's closed mortar bottom), else own glyph. */
  splitFrameGlyph(char) {
    const declared = this.declaredParts(char, this.face)?.[0]?.part
    if (declared) return declared
    if (char === '𦥑') {
      for (const donor of ['興', '輿', '舉', '譽']) {
        if (this.excluded(donor)) continue
        const host = this.glyph(donor)
        if (!host?.contours?.length) continue
        const [gx0, gy0, gx1, gy1] = host.box
        const gw = gx1 - gx0, gh = gy1 - gy0, cx = (gx0 + gx1) / 2
        if (!(gw > 0 && gh > 0)) continue
        const boxes = host.contours.map(c => pointsBox(c.light))
        const bar = boxes.find(b => (b[2] - b[0]) > 0.70 * gw && (b[3] - b[1]) < 0.14 * gh
          && b[1] > gy0 + 0.12 * gh && b[3] < gy0 + 0.45 * gh)
        if (!bar) continue
        const left = [], right = []
        host.contours.forEach((c, i) => {
          const b = boxes[i]
          if (b[1] < bar[1] || (b[2] - b[0]) > 0.35 * gw) return
          if (b[2] < cx - 0.10 * gw) left.push(c)
          else if (b[0] > cx + 0.10 * gw) right.push(c)
        })
        if (left.length >= 3 && right.length >= 3) {
          const part = derived(host, [...left, ...right])
          part._splitInset = true
          return part
        }
      }
    }
    return this.glyph(char)
  }

  /** A frame drawn as two halves with its inner part between them (𦥑 in ⿴𦥑囟 reads as ⿲), or
   *  null for any other enclosure. */
  splitFrame(op, children, region) {
    const frame = this.splitsFrame(op, children) ? this.frameHalves(this.splitFrameGlyph(children[0]), children[0], region) : null
    return frame ? [...frame.sides, ...this.node(children[1], frame.room)] : null
  }

  /** Whether `op` over `children` is a frame `splitFrame` draws as two halves. */
  splitsFrame(op, children) {
    return op === '⿴' && typeof children[0] === 'string' && SPLIT_FRAMES.has(children[0])
      && this.frameHalves(this.splitFrameGlyph(children[0]), children[0], this.face) !== null
  }

  /** The boxes the learned layout gives a node's operands (`_learned_boxes`), carried into `region`
   *  when nested; null when one has no extent. */
  learnedBoxes(op, children, region) {
    const C = this.C
    let boxes = this.predict(op, children.map(c => typeof c === 'string' ? (KANGXI_YU.has(c) ? '羽' : isYouChain(c) ? '又' : resolveGaoForm(c) ? '告' : c) : c))
    if (region) { const frame = union(boxes); boxes = boxes.map(b => mapped(b, frame, region)) }
    if (op in this.ENCLOSE && !region) {
      const unseenOuter = C.COVERING.includes(op) && !this.laidOut(op, 0, children[0])
      const jiongBarInner = op === '⿵' && children[0] === '冂' && (children[1] === '亠'
        || (Array.isArray(children[1]) && children[1][0] === '⿱' && children[1].length === 3
          && children[1][1] === '丶' && (children[1][2] === '㇐' || children[1][2] === '一')))
      const faceW = this.face[2] - this.face[0], faceH = this.face[3] - this.face[1]
      const outerW = boxes[0][2] - boxes[0][0], outerH = boxes[0][3] - boxes[0][1]
      if (area(boxes[0]) < C.ENCLOSING_LEAST * area(this.face)
        || (unseenOuter && (outerW < 0.85 * faceW || outerH < 0.85 * faceH))
        || (jiongBarInner && outerH < 0.80 * faceH)) {
        boxes[0] = this.face.slice()
      }
    }
    if (C.COVERING.includes(op)) boxes[0] = union(boxes)
    return boxes.some(b => b[2] <= b[0] || b[3] <= b[1]) ? null : boxes
  }

  /** `crown` is what stands above a cover that holds the part below it (`coverHolds`): the part's
   *  donors are weighed against the crown and cover together, as the part stood when written. */
  learned(op, children, region, ownParts = false, crown = undefined) {
    const split = this.splitFrame(op, children, region ?? this.face)
    if (split) return split
    const C = this.C, stem = this.stem0[0][0], frameOf = region ?? this.face
    let boxes = this.learnedBoxes(op, children, region)
    if (!boxes) return null
    // The network can give a rare nested stack a band its strokes do not fill: when the top of a
    // pair takes more than half the height while holding under 40% of the pair's ink, the plain ink
    // shares place the pair (⿱㇒𭕄 over 𠙻).
    if (op === '⿱' && children.length === 2 && Array.isArray(children[0]) && !Array.isArray(children[1])) {
      const frame = union(boxes), span = frame[3] - frame[1]
      const ink = this.ink(children[0]), other = this.ink(children[1])
      if (span > 0 && (boxes[0][3] - boxes[0][1]) / span > LEARNED_TOP && ink < LEARNED_INK * (ink + other)
        && this.ruleOn('learned-short-stack-fallback')) return null
    }
    // 王 as the left part of a compound body takes its combining form and a narrow column.
    const wangLeft = !region && op === '⿰' && children[0] === '王' && this.ruleOn('wang-left')
    if (wangLeft) {
      const frame = union(boxes), split = frame[0] + 0.28 * (frame[2] - frame[0])
      boxes[0] = [frame[0], frame[1], split, frame[3]]
      boxes[1] = [split, frame[1], frame[2], frame[3]]
    }
    // A row of one character repeated gives its operands one cell each: the layout's narrower left
    // and wider right are for different parts, and the same glyph drawn once from each shows as two
    // sizes of one shape (the two pairs of bars of ⿰𠄠𠄠).
    const even = isRepeatedRow([op, ...children]) ? evenCells(boxes, this.AXIS[op]) : null
    // Two operands set beside another part along their own axis stand in cells as narrow as a row
    // of three's, and fill them as its operands do.
    const narrow = op in this.AXIS && this.narrowRow(children)
    const groups = []
    // Whether the enclosing part is drawn as its kin's.
    let kinned = false
    let outerBay = null
    for (let i = 0; i < children.length; i++) {
      const child = children[i]
      const gated = i === 1 && op === '⿵' && tianLength(child) ? this.tianInGate(children, groups[0], boxes[1], frameOf) : null
      if (gated) { groups.push(gated); continue }
      const seated = i === 1 && this.topFrameInner(op, children, groups[0], frameOf)
      if (seated) { groups.push(seated); continue }
      // A repeated glyph takes one cell per operand, whichever path draws it.
      let box = even ? even[i] : boxes[i]
      // A ⿴ frame with a single closed counter (such as 尸, 戸, 巳) has one unambiguous
      // interior box: placing the inner operand outside belongs to ⿸.
      const singleCavity = i === 1 && op === '⿴' && !this.keptRoom(op, children[0], groups[0], box)
        ? this.singleClosedCavity(groups[0], frameOf)
        : null
      const useSingleCavity = Boolean(singleCavity && within(box, singleCavity) < C.ROOM_TRUST)
      if (useSingleCavity) box = singleCavity
      if (wangLeft && i === 0) {
        const glyph = this.glyph('𤣩')
        if (glyph) { groups.push([this.place(glyph, box, this.ink('𤣩'), 'glyph 𤣩')]); continue }
      }
      if (this.AXIS[op] === 0 && child === '\u{F2A9}' && this.fontStyle === 'sans') {
        groups.push(this.node(child, box, false, true))
        continue
      }
      // A component with a form of its own is drawn from it wherever it stands, before any host cut.
      const declared = typeof child === 'string' && !tianLength(child)
        ? this.declaredParts(child, box)
        : null
      if (declared) { groups.push(this.cutInCell(child, declared, box, op, i, children.length)); continue }
      if (typeof child === 'string' && child !== '艹' && this.forced(child)) { groups.push(this.node(child, box)); continue }
      // Under a cover, a child whose own glyph fits the box is drawn from it: a host cut can meet
      // the cover's bar through a turning stroke and leave a wedge (定's 𤴓 cut from 是).
      if (i === 1 && op === '⿱' && typeof children[0] === 'string' && COVERS.has(children[0])
        && typeof child === 'string' && !this.excluded(child) && (this.sequenceOf(child) || tianLength(child))) {
        const form = tianLength(child) && this.declaredParts(child, box)
        if (form && stretchOf(form[0].part.box, box) <= C.STRETCH) { groups.push(form); continue }
        const own = this.glyph(child)
        if (own && stretchOf(own.box, box) <= C.STRETCH) {
          groups.push([this.place(own, box, this.ink(child), `glyph ${child}`)])
          continue
        }
      }
      // A grid whose whole glyph overflows the opening keeps its rows equal only when its
      // description is drawn: the glyph and a host cut both carry the font's smaller row.
      const opening = op in this.ENCLOSE && i === 1 ? (useSingleCavity ? singleCavity : this.room(op, groups[0], frameOf)) : null
      const tightGrid = opening && area(opening) < area(box) && within(box, opening) >= C.ROOM_TRUST ? this.gridTree(child) : null
      if (tightGrid) {
        groups.push(this.cellLayout(tightGrid, opening, { leafIndices: false }))
        this.fit(groups[0], groups[1], frameOf, stem, C, { room: opening })
        continue
      }
      // Inside a variation sequence, which is drawn from its glyph, a part is set into the opening.
      let part = i === 1 && op in this.ENCLOSE && this.variantRecord(keyOf(children[0])) ? null : this.host(op, i, child, crown && i === 1 ? [['⿱', crown, children[0]]] : [...children.slice(0, i), ...children.slice(i + 1)], box, region === null)
      if (i === 0 && part?.record.left && boxes[1]) part = this.openFrame(op, children, box, boxes[1], frameOf, region === null) ?? part
      if (part && child === '円' && this.yenFits(box)) part = null
      if (!part && child === '円' && op === '⿱' && i === 1 && !region && this.glyphRecord('靑')?.v === 1 && !this.yenFits(box)) {
        // With no cut to draw, 円 comes from the foot of the face's own 靑, unless drawn far larger.
        const yen = this.yenForFeet(), seat = yen && yenSpread(yen.box, box)
        if (yen && yen.box[2] - yen.box[0] < box[2] - box[0]
          && Math.max((box[3] - box[1]) / (yen.box[3] - yen.box[1]), stretchOf(yen.box, seat)) <= C.STRETCH) {
          groups.push([placed(derived(yen.glyph, yen.contours, yen.box), yen.box, seat, this.ink('靑'), 'learned 靑')])
          continue
        }
      }
      const door = op === '⿸' && i === 1 && groups[0].length === 1 && this.doorForm(op, children[0])
      if (door && !tianLength(child)) {
        const seat = underDoor(box, /** @type {any} */ (doorFrame(this.fontStyle, children[0])), groups[0][0].source, groups[0][0].target)
        const cut = this.host(op, i, child, children.slice(0, 1), seat, region === null)
        const inner = cut && stretchOf(cut.piece.box, seat) <= C.STRETCH
          ? [placed(cut.piece, cut.piece.box, seat, this.ink(cut.record.h), `learned ${cut.record.h}`)] : this.node(child, seat)
        groups.push(inner)
        if (this.collide(groups[0], inner, frameOf, 256) > C.COLLIDE)
          this.fit(groups[0], inner, frameOf, stem, C, { size: 256, room: seat })
        continue
      }
      // 山 atop the middle column of 彳 and 攵 takes the 山 a kindred character draws there, at the
      // size and weight of the strokes beside it.
      if (op === '⿱' && i === 0 && child === '山' && this.atHuiTop(box) && !this.forced(child)) {
        const kin = this.kindredShan(box)
        if (kin) { groups.push([kin]); continue }
      }
      // 山 at the foot of a left column (⿰⿱X山Y, ⿲⿱X山YZ) takes the slanted 山 (斜山) form.
      if ((op === '⿱' || op === '⿳') && i === children.length - 1 && child === '山' && this.atLeftColumnFoot(box) && !this.forced(child)) {
        const slanted = this.declaredParts('㇯屿与', box)
        if (slanted) { groups.push(slanted); continue }
      }
      // A turned stroke cut from beside another part (乙 in 鳦) has no foot drawn out to hold one:
      // the face's own glyph is pressed instead.
      if (part && op === '⿺' && i === 0 && part.record.op !== op && typeof child === 'string' && this.turned(child)) part = null
      // 乚 through a body cut from a narrow place (𣃿) and drawn wide has its stems thinned past the
      // font's lightest weight, which turns the tips of its hooks inside out: it is assembled here.
      if (part && op in this.AXIS && this.isYinPierced(child) && stretchOf(part.piece.box, box) > YIN_CUT_STRETCH
        && this.hasGlyphs(child)) part = null
      if (op in this.ENCLOSE && i === 0 && (!part || (typeof child === 'string' && this.own(child)
        && stretchOf(part.piece.box, box) > C.ENCLOSING_STRETCH))) {
        // An enclosing part no host draws in its place, or every host squeezes, is drawn as its kin's.
        const kin = this.kin(op, child)
        let drawn = null
        if (kin && typeof child === 'string') drawn = this.kinOuter(op, child, kin, children[1], box, boxes[1])
        else if (kin) {
          // A description the layout never saw stands where the kin's character puts both parts: 面
          // low in 麥's opening, as in 麵, for ⿱𡗗夂 round it.
          const asKin = this.learnedBoxes(op, [kin.char, children[1]], region)
          drawn = asKin && this.kinOuter(op, child, kin, children[1], asKin[0], asKin[1])
          if (drawn) boxes = asKin
        }
        if (!drawn) {
          const swept = this.describedSweep(op, child, box, boxes[1], frameOf)
          if (swept) { drawn = swept.parts; boxes = [boxes[0], swept.held] }
        }
        if (drawn) {
          groups.push(drawn)
          kinned = true
          continue
        }
      }
      if (!part && op in this.ENCLOSE && i === 0) part = this.enclosureForm(op, child)
      // An operand with no host cut is drawn from its own glyph, which keeps the part inside its box.
      // A repeated component still has its cuts (⿱丑丑 takes both halves from 峱), so the glyph is
      // the fallback and never replaces a cut the export provides. A glyph the box would deform
      // beyond STRETCH is no form for that place (示's square glyph in a left column); 身 also takes
      // the left column's narrow form from 射, 躬 or 躭.
      const unseenEnclosed = C.COVERING.includes(op) && i === 1 && opening && !this.laidOut(op, 1, child)
        && (area(box) < 0.35 * area(opening) || within(box, opening) < C.ROOM_TRUST)
      if (!part && (ownParts || tianLength(child)) && typeof child === 'string' && !this.excluded(child)
        && !(op === '⿰' && i === 0 && keyOf(child) === '身' && this.hasLeftBody(child))
        && !((op === '⿴' && i === 1 && this.keptRoom(op, children[0], groups[0], box)) || (op in this.ENCLOSE && i === 1 && unseenEnclosed))) {
        if (X_00103_KEYS.has(child) && this.fontStyle !== 'sans') {
          const nativeX00103 = this.x00103Parts(box)
          if (nativeX00103) { groups.push(nativeX00103); continue }
        }
        const designed = this.designedCut(child)
        if (designed) {
          groups.push([this.place(designed.piece, box, this.ink(designed.record.h), `host ${designed.record.h}`)])
          continue
        }
        const own = this.glyph(child) ?? this.weightedTian(child, box)?.[0].part
        const ownStretch = op === '⿱' && own ? wideBandStretch(own.box, box, C) : C.STRETCH
        // The left column is where a square glyph loses its form; a right or upper operand keeps
        // its own glyph, which the box's size matches.
        if (own && (i > 0 || stretchOf(own.box, box) <= ownStretch)) {
          const group = [placed(own, own.box, fitted(own.box, box, ownStretch), this.ink(child), `glyph ${child}`)]
          if (own.fixed) group[0].fixed = true
          if (region && op === '⿱' && i === 0 && child === '山' && children[1] === '糸') group[0].weightReach = SHAN_REACH
          groups.push(narrow ? this.fillCell(child, group, box, this.beside.has(children)) : group)
          // The lower turn of む holds the inner glyph, and own-parts faces falling back to a standalone
          // glyph in an enclosure still need collision clearance against the outer frame (e.g. ⿵戊占, ⿹甲乙).
          if (i === 1 && op === '⿶' && children[0] === 'む') {
            this.fit(groups[0], group, frameOf, stem, C, { room: box, anchor: centre(opening ?? box) })
          } else if (useSingleCavity) {
            this.fit(groups[0], group, frameOf, stem, C, { room: singleCavity, anchor: centre(singleCavity), bounds: singleCavity })
          } else if (i === 1 && op in this.ENCLOSE && !groups[0]?.some(p => p.part?.held)
            && !(op === '⿹' && children[0] === '勹') && this.collide(groups[0], group, frameOf, 64) > (ownParts ? C.COLLIDE : 0)) {
            if (C.CLEARED.includes(op)) {
              const limit = !opening || area(opening) <= area(box) ? box : shrunk(opening, C.OPENING_SHARE)
              this.fit(groups[0], group, frameOf, stem, C, { room: limit, anchor: centre(limit) })
            } else {
              const fitRoom = opening && within(box, opening) >= C.ROOM_TRUST ? opening : box
              this.fit(groups[0], group, frameOf, stem, C, { room: fitRoom, anchor: centre(fitRoom), bounds: fitRoom })
            }
          }
          continue
        }
      }
      if (part && op in this.ENCLOSE && i === 0 && typeof child === 'string' && this.own(child)
        && stretchOf(part.piece.box, box) > C.ENCLOSING_STRETCH) part = null
      // A grid whose whole glyph overflows the opening keeps its rows equal only when its
      // description is drawn: the host cut carries the font's smaller row.
      if (!part && op in this.ENCLOSE && i === 0) part = this.enclosureForm(op, child)
      if (!part) {
        // A part with no host cut (a description, an empty slot) is set over a swept foot by
        // `shares`: where it will sweep the outer glyph, answer nothing and `node` hands it the pair.
        if (op === '⿺' && i === 1 && !kinned && this.sweptUnder(children, this.enclosing(op, children, frameOf), frameOf)) return null
        if (op in this.ENCLOSE && i === 1) {
          // An inner the opening cannot hold is drawn into the opening itself, so it cannot
          // overflow the frame. A grid drawn whole can still have one row smaller than the other
          // (㸚 in 冂); its description gives every row its own equal cell.
          const opening = useSingleCavity ? singleCavity : this.room(op, groups[0], frameOf)
          // An opening that overlaps little of the layout's box is a pocket beside the part. 𦉪's
          // own hook splits off a small box below it; 丅 belongs in the frame's wide opening under
          // the roof.
          // The network places a part it never saw enclosed by guess (龍 hanging out of 勹's foot):
          // under an enclosing part cut from a host it stays in the room that part's own characters
          // give what they enclose (`_enclosed_room`).
          const kanaCavity = op === '⿴' && children[0] === '囗' && isKanaStack(child)
            ? this.singleClosedCavity(groups[0], frameOf)
            : null
          const kept = kanaCavity || (op !== '⿴' && typeof child === 'string')
            ? null : this.keptRoom(op, children[0], groups[0], box)
          const unseenInner = !kanaCavity && !useSingleCavity && C.COVERING.includes(op) && !kept && opening && !this.laidOut(op, 1, child)
          const undersized = unseenInner && (area(box) < 0.35 * area(opening) || within(box, opening) < C.ROOM_TRUST)
          const tight = !kept && opening && area(opening) < area(box) && within(box, opening) >= C.ROOM_TRUST
          const grid = tight ? this.gridTree(child) : null
          const inner = kanaCavity ? shrunk(kanaCavity, 0.90) : useSingleCavity ? singleCavity : (kept ?? (undersized ? shrunk(opening, C.OPENING_SHARE) : (tight ? opening : box)))
          // A part centred in a room alone would sit away from a short arm: open the room out over
          // the sides the enclosure closes.
          const anchor = kanaCavity ? centre(kanaCavity) : useSingleCavity ? centre(singleCavity)
            : !kept && opening && (tight || undersized || area(opening) > area(box)) ? centre(this.held(opening, op, frameOf)) : centre(inner)
          const placedInner = grid ? this.cellLayout(grid, inner, { leafIndices: false }) : this.node(child, inner)
          if (!kanaCavity && !useSingleCavity) capFlatInner(placedInner, inner)
          groups.push(placedInner)
          this.fit(groups[0], groups[1], frameOf, stem, C, kanaCavity ? { room: inner, anchor, bounds: kanaCavity } : useSingleCavity ? { room: singleCavity, anchor, bounds: singleCavity } : { room: inner, anchor })
          if (op === '⿺' && groups[0].every(p => /^(learned|host|teacher) /.test(p.origin))) {
            this.descendEnclosureStem(groups[0], groups[1], frameOf, stem)
          }
        } else {
          const cell = even ? even[i] : box
          const prevLeft = this.leftColumn
          if ((op === '⿰' || op === '⿲') && i === 0 && Array.isArray(child) && (child[0] === '⿱' || child[0] === '⿳')) {
            this.leftColumn = cell
          }
          let group
          try {
            group = op === '⿵' && i === 0 && child === '凢' ? this.enclosing(op, children, cell) : this.node(child, cell)
          } finally {
            this.leftColumn = prevLeft
          }
          if (op === '⿱' && typeof child === 'string' && group.length === 1 && group[0].origin === `glyph ${child}`) {
            const stretch = wideBandStretch(group[0].source, cell, C)
            if (stretch > C.STRETCH) group[0].target = fitted(group[0].source, cell, stretch)
          }
          groups.push(narrow ? this.fillCell(child, group, cell, this.beside.has(children)) : group)
        }
        continue
      }
      let { record: drawn, piece: source } = part
      // A cut of 丑 carries the font's bar out past its right vertical, as its own glyph does.
      source = this.pieceFor(child, source)
      // An operand the layout has no usual box for has no learned evidence for its band: the network
      // reads its shape alone and can stretch a flat top far past the proportion the font draws it
      // with. Keep the cut's own proportion along the stack and give the rest to the operand below
      // (卝 over 干, as 咩 and 羋 set the cap wide and the body below it).
      if (op in this.AXIS && this.AXIS[op] === 1 && children.length === 2 && i === 0
        && !this.fromCuts.has(box) && !isComponentForm(keyOf(child), this.fontStyle) && !this.rec(this.strokeProxy(child, this.slot(op, 0)) ?? keyOf(child))?.u?.[this.slot(op, 0)]) {
        const natural = this.cutBand(box, source.box)
        if (natural > 0 && natural < box[3] - box[1]) {
          const low = box[3] - natural
          boxes[1] = [boxes[1][0], boxes[1][1], boxes[1][2], low]
          box = [box[0], low, box[2], box[3]]
        }
      }
      if (op === '⿺' && i === 1 && groups[0].length === 1 && groups[0][0].origin.startsWith('glyph')) {
        const tail = this.tailForm(keyOf(children[0]))
        const bareStroke = typeof children[0] === 'string' && /[\u31C0-\u31EF]/.test(children[0])
        const swept = bareStroke ? null : lowerLeftSweep(groups[0][0], box[0] - C.FACING[0], C, tail)
        if (swept) {
          groups[0] = swept
          this.sweeps.push(groups)
          const opening = this.room(op, groups[0], frameOf)
          if (opening) {
            const cut = [Math.max(opening[0], box[0]), Math.max(opening[1], box[1]), Math.min(opening[2], box[2]), Math.min(opening[3], box[3])]
            if (cut[0] < cut[2] && cut[1] < cut[3]) box = cut
          }
        } else {
          // This row places the foot of an enclosure. Its clearance belongs to the enclosure.
          const count = this.columns.length
          const pair = this.node(['⿰', ...children], frameOf)
          this.columns.length = count
          return pair
        }
      }
      if (op in this.ENCLOSE && i === 1 && groups[0].every(p => p.origin.startsWith('glyph'))) {
        if (useSingleCavity && stretchOf(source.box, box) > C.STRETCH) {
          groups.push(this.node(child, box))
        } else {
          groups.push([placed(source, source.box, fitted(source.box, box, C.STRETCH), this.ink(drawn.h), `learned ${drawn.h}`)])
        }
        this.fit(groups[0], groups[1], frameOf, stem, C, useSingleCavity ? { room: box, anchor: centre(box), bounds: box } : { room: box })
        continue
      }
      if (op in this.ENCLOSE && i === 1) {
        let room = useSingleCavity ? singleCavity : this.room(op, groups[0], frameOf)
        const inset = room && shrunk(room, C.OPENING_SHARE)
        room = useSingleCavity ? room : room && (op === '⿸' ? openedRoom(room, box) : inset)
        // A seat that is trusted only for its open sides still keeps clear of the strokes above it (虍).
        const touches = op === '⿸' && room && within(box, inset) < C.ROOM_TRUST
          && this.collide(groups[0], [this.place(source, box, this.ink(drawn.h), `learned ${drawn.h}`)], frameOf, 256) > OPEN_SEAT_TOUCH
        if (room && (useSingleCavity || touches || within(box, room) < C.ROOM_TRUST || stretchOf(source.box, box) > C.STRETCH)) {
          const other = this.host(op, i, child, children.slice(0, 1), room)
          if (other) ({ record: drawn, piece: source } = other)
          if (stretchOf(source.box, room) > C.STRETCH) {
            groups.push(this.node(child, room))
          } else groups.push([this.place(source, room, this.ink(drawn.h), `learned ${drawn.h}`)])
          this.fit(groups[0], groups[1], frameOf, stem, C, useSingleCavity ? { room, anchor: centre(room), bounds: room } : { room, anchor: centre(this.held(room, op, frameOf)) })
          continue
        }
      }
      const sameAxis = !drawn.op || this.AXIS[drawn.op] === this.AXIS[op]
      const sameSlot = sameAxis && (!drawn.op || drawn.i == null || this.slot(drawn.op, drawn.i) === this.slot(op, i))
      // A box read from cuts already holds the extent the font gives the part there.
      if (!region && op in this.AXIS && drawn.wh && sameSlot && !this.fromCuts.has(box)) {
        const s = stretchOf(source.box, box)
        if (!(C.HOST_SNAP < s && s <= C.HOST_EXTENT)) {
          const across = 1 - this.AXIS[op]
          const asked = box
          box = [0, 1, 2, 3].map(k => k % 2 === across ? source.box[k] : box[k])
          if (child === '円' && op === '⿱') box = yenSpread(source.box, asked)
        }
      }
      // Never thicken a single horizontal bar (一, ㇐) vertically past its donor stroke height in a stack.
      if (this.AXIS[op] === 1 && (child === '一' || child === '㇐')) {
        const srcH = source.box[3] - source.box[1], boxH = box[3] - box[1]
        if (srcH > 0 && boxH > srcH) {
          const cy = (box[1] + box[3]) / 2
          box = [box[0], cy - srcH / 2, box[2], cy + srcH / 2]
        }
      }
      const hostStretch = op in this.AXIS ? stretchOf(source.box, box) : 0
      // 山 over 糸 in a tall, narrow column: each part's own glyph replaces a cut stretched further
      // than it would be, and 糸 may stretch to fill the column.
      const shanSi = region && op === '⿱' && children[0] === '山' && children[1] === '糸'
      const stretchLimit = shanSi && i === 1 ? Math.max(C.STRETCH, C.CELL_STRETCH, 2.3) : C.STRETCH
      if (shanSi && (hostStretch > stretchLimit || (i === 0 && hostStretch > 1.35))) {
        const own = this.excluded(child) ? null : this.glyph(child)
        const ownStretch = own ? stretchOf(own.box, box) : Infinity
        if (ownStretch <= Math.max(stretchLimit, C.CELL_STRETCH)
          && (hostStretch > stretchLimit || ownStretch < hostStretch - 0.15)) {
          groups.push([{ ...this.place(own, box, this.ink(child), `glyph ${child}`), ...(i === 0 ? { weightReach: SHAN_REACH } : {}) }])
          continue
        }
      }
      if (hostStretch > stretchLimit) {
        const own = typeof child === 'string' && !this.excluded(child) ? this.glyph(child) : null
        const ownStretch = op === '⿱' && own ? wideBandStretch(own.box, box, C) : C.STRETCH
        if (own && stretchOf(own.box, box) <= ownStretch) {
          const p = placed(own, own.box, fitted(own.box, box, ownStretch), this.ink(child), `glyph ${child}`)
          if (own.fixed) p.fixed = true
          if (shanSi && i === 0) p.weightReach = SHAN_REACH
          groups.push([p])
          continue
        }
        return null
      }
      // 天 leads with a bar of its own, so it never rises into what stands above as it does under the 癶 of 癸.
      groups.push([{ ...placed(source, source.box, box, this.ink(drawn.h), `learned ${drawn.h}`), ...(this.AXIS[op] === 1 && !tianLength(child) ? { gap: drawn.g } : {}) }])
      if (i === 0 && op === '⿺' && drawn.k) {
        const hostGlyph = this.glyph(drawn.h)
        if (hostGlyph && hostGlyph.contours.length > drawn.k.length) {
          const keep = new Set(drawn.k)
          const rest = hostGlyph.contours.filter((_, idx) => !keep.has(idx))
          if (rest.length) outerBay = mapped(union(rest.map(c => pointsBox(c.light))), source.box, box)
        }
      }
      if (op === '⿺' && i === 1 && groups[0].every(p => /^(learned|host|teacher) /.test(p.origin))) {
        const share = this.rooms[`${op}\t${keyOf(children[0])}`]
        const bay = share ? mapped(share, [0, 0, 1, 1], union(groups[0].map(p => p.target))) : outerBay
        if (bay && stretchOf(source.box, bay) <= C.STRETCH) {
          const curCol = this.collide(groups[0], groups[1], frameOf, 64)
          const floatsHigh = box[1] - bay[1] > 0.09 * Math.max(bay[3] - bay[1], 1)
          if (curCol > 0.005 || floatsHigh) {
            const cand = [placed(source, source.box, bay, this.ink(drawn.h), `learned ${drawn.h}`)]
            if (this.collide(groups[0], cand, frameOf, 64) > 0.005) {
              this.fit(groups[0], cand, frameOf, stem, C, { room: bay, anchor: centre(bay) })
            }
            const candCol256 = this.collide(groups[0], cand, frameOf, 256)
            const curCol256 = this.collide(groups[0], groups[1], frameOf, 256)
            if ((curCol > 0.005 && candCol256 < curCol256) || (floatsHigh && candCol256 <= 0.005)) {
              groups[1] = cand
              box = cand[0].target
            }
          }
        }
        this.descendEnclosureStem(groups[0], groups[1], frameOf, stem)
        box = groups[1][0].target
      }
      if (op === '⿸' && Array.isArray(children[0]) && i === 1 && this.collide(groups[0], groups[1], frameOf, 256) > C.COLLIDE)
        this.fit(groups[0], groups[1], frameOf, stem, C, { size: 256, room: box })
      if (C.CLEARED.includes(op) && i === 1 && this.collide(groups[0], groups[1], frameOf, 64) > C.COLLIDE) {
        const opening = this.room(op, groups[0], frameOf)
        const limit = !opening || area(opening) <= area(box) ? box : shrunk(opening, C.OPENING_SHARE)
        this.fit(groups[0], groups[1], frameOf, stem, C, { room: limit, anchor: centre(limit) })
      }
    }
    if (op === '⿰' && children.length === 2 && !even && !wangLeft && !this.partial) {
      this.pairHorizontalDonors(children, boxes, groups, region)
    }
    if (op in this.AXIS) this.space(this.AXIS[op], groups, Boolean(region), this.AXIS[op] === 0 || !this.isCover(children[0]), children)
    if (this.ruleOn('cover-stack-adjustments')) {
      this.closeUnderCover(op, children, groups)
      this.fitUnderCover(op, children, groups, region)
      this.clearUnderCover(op, children, groups)
      this.openUnderCover(op, children, groups)
      this.containUnderCover(op, children, groups)
      this.joinUnderCover(op, children, groups)
    }
    this.clearOfLegs(op, children, groups)
    this.seatInDesignedFrame(op, children, groups)
    this.recordJoints(op, groups)
    if (!this.partial && this.AXIS[op] === 0 && columnClearance[this.fontStyle]) this.columns.push(groups)
    return this.flatten(groups)
  }

  /** Re-pair a ⿰ node's top-ranked donors when independent selection creates a facing-edge
   *  pinch or an excessively wide seam (`_pair_horizontal_donors`). */
  pairHorizontalDonors(children, boxes, groups, region) {
    if (groups.length !== 2 || !groups[0]?.length || !groups[1]?.length) return
    if (groups.every(g => g.length !== 1 || !g[0].origin?.startsWith('learned '))) return
    const C = this.C
    const least = this.facingLeast ? this.facingLeast(0) : (C.FACING_LEAST?.[0] ?? FACING_PAIR_LEAST[this.fontStyle] ?? 12)
    const broad = columnClearance[this.fontStyle]?.[0] ?? FACING_PAIR_BROAD[this.fontStyle] ?? 0.088
    const re0 = facingEdge(groups[0], 0, FACING_PAIR_SIZE)
    const le0 = facingEdge(groups[1], 1, FACING_PAIR_SIZE)
    const g0 = gapsFromEdges(re0, le0, FACING_PAIR_SIZE)
    if (!g0) return
    const boxOf = grp => union(grp.map(p => p.target))
    const b0Def = boxOf(groups[0]), b1Def = boxOf(groups[1])
    const w0 = Math.max(b1Def[2] - b0Def[0], 1)
    const push0 = Math.max(0, least - g0.min, C.FACING[0] - g0.median)
    const pg0 = push0 > 0 ? postApartGaps(re0, le0, b0Def, b1Def, push0, C.SQUEEZE, FACING_PAIR_SIZE) : g0
    if (pg0.p10 <= broad * w0 && push0 < FACING_PAIR_MIN_PUSH && pg0.p25 <= 1.55 * broad * w0) return

    const cands = []
    for (let i = 0; i < 2; i++) {
      const child = children[i], box = boxes[i]
      const pool = [{ dr: 0, group: groups[i], box: i === 0 ? b0Def : b1Def }]
      if (groups[i].length === 1 && groups[i][0].origin?.startsWith('learned ')) {
        const ranked = this.ranked('⿰', i, child, [children[1 - i]], box, region === null)
        if (ranked.length && ranked[0][1].record.h === groups[i][0].origin.slice(8)) {
          const baseSc = ranked[0][0]
          const baseOwn = ranked[0][1].record.v === 1
          for (const [sc, found] of ranked.slice(1, FACING_PAIR_HOSTS)) {
            const dr = Math.max(0, sc - baseSc)
            if (dr > FACING_PAIR_RANK_DELTA) continue
            if (baseOwn && found.record.v !== 1) continue
            const raw = found.piece
            if (!raw?.contours?.length) continue
            const source = this.pieceFor(child, raw)
            let b = box
            const sameAxis = !found.record.op || this.AXIS[found.record.op] === this.AXIS['⿰']
            const sameSlot = sameAxis && (!found.record.op || found.record.i == null || this.slot(found.record.op, found.record.i) === this.slot('⿰', i))
            if (!region && found.record.wh && sameSlot) {
              const s = stretchOf(source.box, b)
              if (!(C.HOST_SNAP < s && s <= C.HOST_EXTENT)) b = [b[0], source.box[1], b[2], source.box[3]]
            }
            if (stretchOf(source.box, b) > C.STRETCH) continue
            pool.push({ dr, group: [placed(source, source.box, b, this.ink(found.record.h), `learned ${found.record.h}`)], box: b })
          }
          if (i === 1 && ranked.length <= 3 && typeof child === 'string'
            && !this.excluded(child) && this.own(child) && !this.forced(child)) {
            const own = this.glyph(child)
            if (own?.contours?.length && stretchOf(own.box, box) <= C.STRETCH * 1.05) {
              const fitBox = fitted(own.box, box, C.STRETCH)
              pool.push({ dr: FACING_PAIR_GLYPH_COST, group: [placed(own, own.box, fitBox, this.ink(child), `glyph ${child}`)], box: fitBox })
            }
          }
        }
      }
      cands.push(pool)
    }

    // Wait for one parallel batch load if any candidate piece/glyph was not yet cached.
    if (this.partial) return
    if (cands[0].length <= 1 && cands[1].length <= 1) return

    const prof0 = [re0, ...cands[0].slice(1).map(c => facingEdge(c.group, 0, FACING_PAIR_SIZE))]
    const prof1 = [le0, ...cands[1].slice(1).map(c => facingEdge(c.group, 1, FACING_PAIR_SIZE))]

    const seamCost = (re, le, g, ba, bb) => {
      const width = Math.max(bb[2] - ba[0], 1)
      const push = Math.max(0, least - g.min, C.FACING[0] - g.median)
      const pg = push > 0 ? postApartGaps(re, le, ba, bb, push, C.SQUEEZE, FACING_PAIR_SIZE) : g
      const overlapPen = pg.min < 0 ? 1e6 - 100 * pg.min : 0
      const target = 0.78 * broad * width
      return overlapPen + Math.max(0, pg.p10 - target) + 0.5 * Math.max(0, pg.p25 - 1.55 * target)
        + 0.3 * Math.max(0, pg.median - 2.4 * target)
        + 0.35 * Math.max(0, push - FACING_PAIR_MIN_PUSH)
    }

    const baseCost = seamCost(re0, le0, g0, b0Def, b1Def)
    let bestCost = baseCost, bestA = 0, bestB = 0
    for (let a = 0; a < cands[0].length; a++) {
      for (let b = 0; b < cands[1].length; b++) {
        if (a === 0 && b === 0) continue
        const g = gapsFromEdges(prof0[a], prof1[b], FACING_PAIR_SIZE)
        if (!g) continue
        const cost = seamCost(prof0[a], prof1[b], g, cands[0][a].box, cands[1][b].box) + FACING_PAIR_RANK_WEIGHT * (cands[0][a].dr + cands[1][b].dr)
        if (cost < bestCost) { bestCost = cost; bestA = a; bestB = b }
      }
    }
    if ((bestA !== 0 || bestB !== 0) && bestCost < baseCost - FACING_PAIR_MIN_GAIN) {
      groups[0] = cands[0][bestA].group
      groups[1] = cands[1][bestB].group
    }
  }

  /** The bases an operand stands for when it is a positional form the learned layout has hardly
   *  seen in its place (木 for 朩 below or enclosing ⿺), in the table's order; none for any other
   *  operand (`_form_bases`). A form the layout has seen written there (訁 on the left) is laid out
   *  by it, and a compatibility ideograph (U+FA5D 艹) is the unified character it equals. */
  formBases(op, index, child) {
    if (typeof child !== 'string' || !FORM_PLACES.has(child) || child.normalize('NFC') !== child) return []
    const place = this.slot(op, index)
    if (this.layout && (this.rec(child, false)?.u?.[place]?.[2] ?? 0) >= (this.C.FORM_LEARNED ?? 3)) return []
    const bases = FORM_PLACES.get(child).filter(([, where]) => where === place).map(([base]) => base)
    if (!bases.length && place === '⿺0' && child === '朩') bases.push('𣎳', '木')
    return bases
  }

  /** The character a compound written with a rare positional form stands for in the learned
   *  layout (朩 for ⿺朩丶 so outer rows keep 朩's bar clearance, 棊 for ⿱其朩), or null
   *  (`_form_proxy`). */
  formProxy(child) {
    if (!Array.isArray(child) || this.bySequence(keyOf(child))) return null
    const [subOp, ...subChildren] = child
    if (subOp === '⿺' && subChildren.length === 2 && subChildren[0] === '朩' && subChildren[1] === '丶') {
      return this.excluded('朩') ? null : '朩'
    }
    for (let j = 0; j < subChildren.length; j++) {
      for (const base of this.formBases(subOp, j, subChildren[j])) {
        const ch = this.bySequence(keyOf([subOp, ...subChildren.slice(0, j), base, ...subChildren.slice(j + 1)]))
        if (ch && !this.excluded(ch)) return ch
      }
    }
    return null
  }

  /** 木 or 朩 at the foot of a stack, whose bar runs into or against the legs of the part above it (其,
   *  共), narrowed about its centre until it stands clear of them: as it was cut, or in the face's own
   *  glyph where that cut is too flat. Left as laid out where neither does, and where it meets no legs
   *  (`_clear_of_legs`). */
  clearOfLegs(op, children, groups) {
    const child = children.at(-1), last = groups.at(-1)
    if (op !== '⿱' || !BARRED_FEET.has(child) || last.length !== 1 || last[0].cut) return
    const size = this.C.FORM_SIZE ?? 128, cells = this.staticFace ? FORM_CLEAR : FORM_CLEAR_THIN
    const [foot] = last, above = groups.slice(0, -1).flat()
    const ink = grown(raster(above, size), size, cells), mask = raster([foot], size)
    const middle = (foot.target[0] + foot.target[2]) / 2, half = (foot.target[2] - foot.target[0]) / 2
    let met = false
    for (let i = 0; i < mask.length; i++) {
      if (!mask[i] || !ink[i]) continue
      if (Math.abs((i % size + 0.5) * 1000 / size - middle) < LEGLESS * half) return
      met = true
    }
    if (!met) return
    const stood = this.stoodClear(foot.part, foot.source, child, foot, above)
    if (!stood) return
    if (stood.part === foot.part) foot.target = stood.target
    else last[0] = placed(stood.part, stood.part.box, stood.target, this.ink(child), `glyph ${child}`)
  }

  /** `form`, or the face's own glyph of `child` where a cut from under a wide part is too flat for the room
   *  between two legs, with the box of `base` narrowed until it stands clear of `above` (`_stood_clear`). */
  stoodClear(form, source, child, base, above) {
    const C = this.C, own = this.excluded(child) || !this.own(child) ? null : this.glyph(child)
    for (let clear = this.staticFace ? FORM_CLEAR : FORM_CLEAR_THIN; clear >= FORM_CLEAR; clear--) {
      for (const [part, box] of own ? [[form, source], [own, own.box]] : [[form, source]]) {
        const target = noMoreCrossing(part, base, above, 0, C.FORM_NARROW ?? 0.05, C.FORM_SIZE ?? 128, C.STRETCH, clear, box)
        if (target) return { part, target }
      }
    }
    return null
  }

  /** A row or ⿺ enclosure with one operand written in a positional form the learned layout has
   *  hardly seen there (朩, 木 written below or in ⿺朩丶) laid out as the character that writes the
   *  base form instead (棊 for ⿱其朩, 朮/术 for ⿺朩丶, `_form_sibling`): its other operands as its
   *  designer drew and placed them, the form in the box of the base it stands for. */
  formSibling(op, children, region, atRoot) {
    if (!this.hosted || (!(op in this.AXIS) && op !== '⿺')) return null
    const C = this.C
    let bestEnclose = null
    for (let j = 0; j < children.length; j++) {
      const child = children[j]
      for (const base of this.formBases(op, j, child)) {
        const swapped = [op, ...children.slice(0, j), base, ...children.slice(j + 1)]
        const swappedKey = keyOf(swapped)
        const ch = this.lookupIdentity(swappedKey)?.e
          ?? (swappedKey === '⿺𣎳丶' ? this.lookupIdentity('⿺⿻十儿丶')?.e : null)
          ?? this.bySequence(swappedKey)
        if (!ch || this.excluded(ch)) continue
        if (op === '⿺' && j === 0 && children.length === 2) {
          const own = this.own(ch)
          const innerH = this.hostsOf(keyOf(swapped[2]), this.slot(op, 1))
            .find(h => h.h === ch && !h.d && h.op === op && h.i === 1 && this.hostErAgrees(h, swapped[2]) && this.hostXiaoAgrees(h, swapped[2]) && this.hostYenAgrees(h, swapped[2]) && this.hostDoorAgrees(h, swapped[2]))
          if (!own || !innerH) continue
          const innerPiece = this.pieceFor(keyOf(swapped[2]), this.pieceOf(innerH))
          if (!innerPiece) continue
          const frame = innerH.fr ?? this.glyph(ch)?.box
          if (!frame) continue
          const outerBox = atRoot ? frame.slice() : region.slice()
          const innerBox = atRoot ? innerPiece.box.slice() : mapped(innerPiece.box, frame, region)
          const kept = [placed(innerPiece, innerPiece.box, innerBox, this.ink(ch), `teacher ${ch}`)]
          const found = this.host(op, j, child, [children[1]], outerBox, atRoot)
          const drawn = found ? found.piece : this.glyph(child)
          let outerGroup
          if (drawn) {
            outerGroup = [found ? placed(drawn, drawn.box, outerBox, this.ink(found.record.h), `host ${found.record.h}`)
              : placed(drawn, drawn.box, outerBox, this.ink(child), `glyph ${child}`)]
          } else {
            outerGroup = this.node(child, outerBox)
            if (!outerGroup?.length) continue
          }
          const scale = clearUpward(outerGroup, kept, atRoot ? frame : region, this.stem0[0][0])
          const y0 = Math.min(...kept.map(p => p.target[1]))
          if (!bestEnclose || scale > bestEnclose.scale || (scale === bestEnclose.scale && y0 < bestEnclose.y0)) {
            bestEnclose = { scale, y0, parts: this.flatten([outerGroup, ...kept]) }
          }
          continue
        }
        if (!this.own(ch)) continue
        // The character's own cut of each operand, as its node at the top level lists it, all of one cut.
        const same = (a, b) => Boolean(a && b) && [0, 1, 2, 3].every(k => Math.abs(a[k] - b[k]) < 1)
        const entries = []
        for (const [i, operand] of swapped.slice(1).entries()) {
          const h = this.hostsOf(keyOf(operand), this.slot(op, i))
            .find(h => h.h === ch && !h.d && h.op === op && h.i === i && (!i || same(h.fr, entries[0].fr))
              && this.hostErAgrees(h, swapped[i + 1]) && this.hostXiaoAgrees(h, swapped[i + 1]) && this.hostYenAgrees(h, swapped[i + 1]) && this.hostDoorAgrees(h, swapped[i + 1]))
          if (!h) break
          entries.push(h)
        }
        if (entries.length !== children.length) continue
        const pieces = entries.map((h, i) => this.pieceFor(keyOf(swapped[i + 1]), this.pieceOf(h)))
        if (pieces.some(p => !p)) continue
        const frame = entries[0].fr ?? union(pieces.map(p => p.box))
        const boxes = pieces.map(p => atRoot ? p.box.slice() : mapped(p.box, frame, region))
        const kept = pieces.map((p, i) => placed(p, p.box, boxes[i], this.ink(ch), `teacher ${ch}`))
        const [standIn] = kept.splice(j, 1)
        const siblings = [...children.slice(0, j), ...children.slice(j + 1)]
        const found = this.host(op, j, child, siblings, boxes[j], atRoot)
        const drawn = found ? found.piece : this.glyph(child)
        if (!drawn || stretchOf(drawn.box, boxes[j]) > C.HOST_EXTENT) continue
        // The bar of 木 or 朩 under a stack stands clear of the legs above it where some width lets it;
        // where none does, it crosses them no more than the base.
        const across = 1 - this.AXIS[op], narrow = C.FORM_NARROW ?? 0.05, size = C.FORM_SIZE ?? 128
        const barred = this.AXIS[op] === 1 && j === children.length - 1 && BARRED_FEET.has(child)
        const stood = barred ? this.stoodClear(drawn, drawn.box, child, standIn, kept) : null
        if (stood && stood.part !== drawn) {
          kept.splice(j, 0, placed(stood.part, stood.part.box, stood.target, this.ink(child), `glyph ${child}`))
          return this.flatten(kept)
        }
        const target = stood?.target ?? noMoreCrossing(drawn, standIn, kept, across, narrow, size, C.STRETCH)
        kept.splice(j, 0, found ? placed(drawn, drawn.box, target, this.ink(found.record.h), `host ${found.record.h}`)
          : placed(drawn, drawn.box, target, this.ink(child), `glyph ${child}`))
        return this.flatten(kept)
      }
    }
    return bestEnclose ? bestEnclose.parts : null
  }

  /** A whole character's operands each taken unscaled from where a designer put them (`_transplant`). */
  transplant(op, children) {
    const C = this.C, axis = this.AXIS[op], options = []
    for (let i = 0; i < children.length; i++) {
      const siblings = [...children.slice(0, i), ...children.slice(i + 1)]
      const want = siblings.reduce((s, n) => s + this.ink(n), 0)
      const found = []
      for (const written of this.alternatives(children[i], this.slot(op, i)))
        for (const h of upTo(this.hostsOf(written, this.slot(op, i)), C.TRANSPLANT_HOSTS)) {
          if (h.d || this.excluded(h.h) || h.op !== op || h.ok.length !== children.length - 1
              || !this.hostErAgrees(h, children[i]) || !this.hostXiaoAgrees(h, children[i]) || !this.hostYenAgrees(h, children[i]) || !this.hostDoorAgrees(h, children[i])) continue
          found.push([Math.abs(Math.log(Math.max(h.si, 1) / Math.max(want, 1))), h])
        }
      found.sort((a, b) => a[0] - b[0])
      const pieces = found.slice(0, C.TRANSPLANT_CANDIDATES).map(([ratio, h]) => [ratio, h, this.cutOf(h), h.g, children[i]])
      if (!pieces.length) return null
      options.push(pieces)
    }
    const misfit = (a, b) => {
      const gap = axis === 0 ? b[2].box[0] - a[2].box[2] : a[2].box[1] - b[2].box[3]
      return Math.abs(gap - (a[3] + b[3]) / 2) + 40 * (a[0] + b[0])
    }
    let best = options[0].map(p => [0, [p]])
    for (const row of options.slice(1)) {
      best = row.map(p => best.map(([cost, chain]) => [cost + misfit(chain.at(-1), p), [...chain, p]])
        .reduce((a, b) => b[0] < a[0] ? b : a))
    }
    const [cost, chain] = best.reduce((a, b) => b[0] < a[0] ? b : a)
    if (cost > C.TRANSPLANT_TOLERANCE * (children.length - 1)) return null
    return chain.map(([, h, , , key]) => {
      const piece = this.pieceFor(key, this.pieceOf(h))
      return placed(piece, piece.box, piece.box.slice(), this.ink(h.h), `transplant ${h.h}`)
    })
  }

  // ---------------------------------------------------------------- no layout to follow
  /** The box a short two-part stack takes at the top of a tall column (`SHORT_STACK_PART`,
   *  `SHORT_STACK`), leaving the rest of the column empty; null for a stack that fills its column.
   *  The stack is drawn in the top `SHORT_STACK` of the column, where the layout gives its parts
   *  room, rather than stretched down the whole column. */
  shortStackBox(node, box) {
    if (!Array.isArray(node) || node[0] !== '⿱' || node.length !== 3) return null
    const leaves = node.slice(1)
    if (leaves.some(leaf => typeof leaf !== 'string' || isEmpty(leaf))) return null
    const width = box[2] - box[0], height = box[3] - box[1]
    if (!(width > 0 && height > 0)) return null
    const heights = []
    for (const leaf of leaves) {
      const glyph = this.glyph(leaf)
      if (!glyph) return null
      const span = glyph.box[2] - glyph.box[0], tall = glyph.box[3] - glyph.box[1]
      if (!(span > 0 && tall > 0)) return null
      heights.push(tall / span * width)
    }
    if (heights.some(tall => tall > SHORT_STACK_PART * height)) return null
    const natural = heights.reduce((sum, tall) => sum + tall, 0)
    if (natural > SHORT_STACK * height) return null
    return [box[0], box[3] - SHORT_STACK * height, box[2], box[3]]
  }

  /** The lower part of a short stack (`shortStackBox`) drawn `SHORT_STACK_GAP` of the column's
   *  height under the upper one. The layout spaces the two over a full column, so the gap has to
   *  close with them at the top, and the stack's own pair opens to the gap 徵 sets. */
  closeShortStack(parts, column) {
    const above = parts.filter(part => part.branch?.[0] === 0)
    const below = parts.filter(part => part.branch?.[0] === 1)
    if (!above.length || !below.length) return
    const gap = bounds(above)[1] - bounds(below)[3]
    const target = (column[3] - column[1]) * SHORT_STACK_GAP
    if (!(Math.abs(target - gap) > 1)) return
    const shift = gap - target
    for (const part of below) part.target = [part.target[0], part.target[1] + shift, part.target[2], part.target[3] + shift]
  }

  /** 戊 as it stands round another part, and the room it leaves that part; null where the face's
   *  donor is not to be used. A dense part gets a wider opening. `stretch` is the most the frame
   *  may change its proportions. @param {any} node @param {number[]} region */
  halberdFrame(node, region, stretch = this.C.STRETCH) {
    if (!holdsInHalberd(node) || this.excluded('戊')) return null
    const form = HALBERD_FRAMES[this.fontStyle]
    const record = form && !this.excluded(form.char) ? this.glyphRecord(form.char) : null
    if (!record || outlineDigest(record.p) !== form.digest) return null
    const glyph = partOf(record)
    let piece = derived(glyph, form.contours.map(i => glyph.contours[i])), seat = form.seat
    if (isDense(node[2])) {
      const [x0, , x1] = piece.box, across = openedAcross(seat[2])
      const open = (/** @type {ArrayLike<number>} */ points) => Float64Array.from(points, (v, i) => i % 2 ? v : x0 + across((v - x0) / (x1 - x0)) * (x1 - x0))
      piece = derived(glyph, piece.contours.map((/** @type {any} */ c) => ({ ...c, light: open(c.light), heavy: open(c.heavy) })))
      seat = [seat[0], seat[1], across(seat[2]), seat[3]]
    }
    const frame = placed(piece, piece.box, fitted(piece.box, region, stretch), this.ink(form.char), `host ${form.char}`)
    const full = mapped(seat, [0, 0, 1, 1], frame.target), [, foot, , head] = frame.target
    const cut = this.tallCut(node[2], full)
    const room = roomFor(node[2], full, [foot, foot + form.bar * (head - foot)], leaf => cut?.piece.box ?? this.glyph(leaf)?.box)
    return { frame, room, tall: cut && [placed(cut.piece, cut.piece.box, room, this.ink(cut.record.h), `host ${cut.record.h}`)] }
  }

  /** The cut of a lone part as characters draw it at the right of a row (吴 in 娱), narrower and
   *  taller than its glyph, where the glyph is too flat for the seat; null where there is none.
   *  @param {any} node @param {number[]} seat */
  tallCut(node, seat) {
    const own = typeof node === 'string' && !isBox(node) && !this.forced(node) ? this.glyph(node) : null
    if (!own || !isFlat(own.box, seat)) return null
    const cut = this.host('⿰', 1, node, ['女'], seat)
    const shape = (/** @type {number[]} */ b) => (b[3] - b[1]) / (b[2] - b[0])
    return cut && shape(cut.piece.box) > shape(own.box) ? cut : null
  }

  /** The part 戊 holds, moved clear of its strokes. A lone part whose feet meet them is drawn narrower
   *  where it stands taller for it. @param {{ frame: any, room: number[] }} halberd @param {any} node
   *  @param {any[]} inner @param {number[]} region */
  fitHalberd({ frame, room }, node, inner, region) {
    const from = inner.map(part => part.target), middle = centre(room)[0]
    let best = from, tallest = 0
    for (const width of typeof node === 'string' && !isBox(node) ? NARROWER : [1]) {
      inner.forEach((part, i) => {
        const [x0, y0, x1, y1] = from[i]
        part.target = [middle + (x0 - middle) * width, y0, middle + (x1 - middle) * width, y1]
      })
      this.fit([frame], inner, region, this.stem0[0][0], this.C, { room, anchor: centre(room), bounds: room })
      const [, foot, , head] = union(inner.map(part => part.target))
      if (head - foot > GAINED * tallest) [best, tallest] = [inner.map(part => part.target), head - foot]
    }
    inner.forEach((part, i) => { part.target = best[i] })
  }

  /** The enclosing operand as `shares` draws it over `region`: its designed form where it has one,
   *  its own drawing otherwise. */
  enclosing(op, children, region) {
    // 凢's slash crosses 几's roof. A face lacking 凢 must keep that contact instead of
    // allocating half the frame to a standalone ㇒ above a short 几.
    if (op === '⿵' && children[0] === '凢' && this.ruleOn('top-enclosure-layout') && !this.glyph('凢') && !['凢', '几', '㇒'].some(ch => this.excluded(ch))) {
      const [x0, y0, x1, y1] = region, w = x1 - x0, h = y1 - y0
      const frame = this.enclosing(op, ['几', children[1]], [x0, y0, x1, y1 - 0.16 * h])
      const slash = this.node('㇒', [x0 + 0.39 * w, y1 - 0.27 * h, x0 + 0.57 * w, y1])
      return [...slash, ...frame]
    }
    const outer = this.node(children[0], region)
    const designed = this.enclosureForm(op, children[0])
    if (designed && designed.record?.h === '𭰲' && (region[2] - region[0]) >= (region[3] - region[1])) {
      return outer
    }
    return designed
      ? [placed(designed.piece, designed.piece.box, fitted(designed.piece.box, region, this.C.STRETCH), this.ink(designed.record.h), `host ${designed.record.h}`)]
      : outer
  }

  /** The 円 a part of this face stands on: the foot of its 靑 where that is one, or its own glyph. */
  yenForFeet() {
    if (['円', '靑'].some(ch => this.excluded(ch))) return null
    const qing = this.glyph('靑'), own = this.drawnGlyph('円')
    const cut = qing && yenFoot(qing)
    if (cut && cut.bar !== null) return { glyph: qing, contours: cut.foot.map(i => qing.contours[i]), box: cut.box }
    return own && { glyph: own, contours: own.contours, box: tightBox(own) }
  }

  /** Wherever `tree` stands a part on 円 and the glyph or the cut drawing it stands on 月 instead
   *  (箐 and 精 in several faces), its foot becomes 円, so that every face draws what is written. */
  standOnYen(tree, parts) {
    const cells = this.partial ? [] : yenCells(tree)
    if (!cells.length) return
    const yen = this.yenForFeet()
    if (!yen) return
    const frame = bounds(parts)
    for (const cell of cells) {
      const held = parts.flatMap(p => {
        if (p.cut || p.flips || p.empty !== undefined || !p.part?.contours?.length) return []
        return p.part.contours.flatMap((c, i) => {
          const box = mapped(pointsBox(c.light), p.source, p.target)
          const x = (centre(box)[0] - frame[0]) / (frame[2] - frame[0]), up = v => (v - frame[1]) / (frame[3] - frame[1])
          // A cover's outline reaches past the cell it shelters (广 beside the foot of 靑).
          return x > cell[0] && x < cell[2] && up(centre(box)[1]) > cell[1] && up(box[3]) < cell[3] ? [{ p, i, y: box[1] }] : []
        })
      }).sort((a, b) => a.y - b.y)
      // The lowest frame is the foot: what a neighbour or a crossing stroke puts below it is passed over.
      let low = null, cut = null
      for (let at = 0; at < held.length && !cut; at++) {
        low = held[at]
        cut = yenFoot(low.p.part, held.slice(at).filter(h => h.p === low.p).map(h => h.i))
      }
      if (!cut || cut.bar !== null) continue
      const contours = onYen(low.p.part, cut, yen)
      if (contours) low.p.part = derived(low.p.part, contours, low.p.part.box)
    }
  }

  /** What a lid under 冂 or 𰀃 draws (`jiongLid`), where this face has every part of it. */
  drawnLid(node) {
    const lid = jiongLid(node)
    return lid && !['冂', '𰀃', '亠', '丄', '円', '一', '丶'].some(ch => this.excluded(ch))
      && ['円', '一', '丶'].filter(ch => keyOf(lid).includes(ch)).every(ch => this.drawnGlyph(ch)) ? lid : null
  }

  /** A lid under 冂 or 𰀃, or a stack on 円 or ⿵冂亠, drawn as `drawNode` draws it in one piece but with
   *  every written operand apart. Null where the drawing cannot be divided among them. */
  yenLeafParts(node, region, atRoot) {
    const stacked = yenTwin(node) ?? (this.yenApart ? null : yenStanding(node)), lid = this.drawnLid(stacked ? node[2] : node)
    if (!stacked && !lid || !this.yenAllowed()) return null
    const grass = Boolean(stacked) && node[1] === '𦬒' && node[2][1] === '𰀃', foot = stacked ? stacked.foot : lid[0] === '⿱' ? lid[2] : lid
    const twin = stacked ?? yenTwin(lid) ?? { twin: lid, foot }
    const whole = Object.create(this)
    whole.separate = false
    const stack = whole.yenStack(twin, region, atRoot)
    if (!stack) return null
    let above = this.yenAbove(twin.twin, stack, region, atRoot)
    if (!above) return null
    // Which operands are written below the frame: 亠 is one, ⿱丶㇐ is two.
    let holder = node
    while (holder[0] === '⿱') {
      holder = holder[2]
      if (holder[1] === '𦬒') return null
    }
    if (holder === '円') return above.length + 1 === leafTexts(node).length ? [...above, stack.yen] : null
    const written = Array.isArray(holder[2]) ? 2 : 1, joined = grass || !stacked
    const base = grass ? 1 : 0, group = { key: keyOf(joined ? node : holder) }
    const own = (part, rccLeaf) => Object.assign(part, { rccGroup: group, rccLeaf })
    let below
    if (foot === '円') {
      const divided = part => {
        const pieces = splitYen(part, this.glyph('冂'), this.glyph('一'))
        return pieces ? ['冂', '丄'].map((name, i) => [derived(part, pieces[i]), `${name} from 円`]) : [[part, 'glyph 円']]
      }
      if (divided(stack.yen.part).length < 2) return null
      below = [Object.assign(own({ ...stack.yen }, base), { rccLeafCount: 2, leafParts: divided })]
    } else {
      below = this.dottedFoot(foot, stack)
      if (below?.length !== 3) return null
      ;[base, base + 1, base + written].forEach((leaf, i) => own(below[i], leaf))
    }
    // The bar over 冂 is the frame's own: 𰀃 is written with it.
    if (!grass && holder[1] === '𰀃') {
      if (above.length < (stacked ? 2 : 1)) return null
      own(above.at(-1), 0)
    }
    if (grass) {
      const cross = above.at(-1)
      const divided = part => {
        const pieces = splitLowestBar(part)
        // Bars too close to part stay together with the strokes of 𦬒.
        return pieces ? ['𦬒', '𰀃'].map((name, i) => [derived(part, pieces[i]), `${name} from 龶`]) : [[part, '𦬒 from 龶']]
      }
      if (above.length < 2) return null
      above = above.map(part => own(part, 0))
      Object.assign(above.at(-1), { rccLeafCount: 2, leafParts: divided })
      if (!cross.part?.contours?.length) return null
    }
    return [...above, ...below]
  }

  /** The operands above the foot of `stack`, apart: the strokes of the whole drawing where they can be
   *  told from one another, else each as it is drawn alone, together filling the same box. */
  yenAbove(twin, stack, region, atRoot) {
    const over = [...stack.before, ...(stack.top ? [stack.top] : []), ...stack.after]
    if (!Array.isArray(twin) || !over.length) return over
    const operands = [twin[1], ...(Array.isArray(twin[2]) ? [twin[2][1]] : [])]
    if (operands.every(child => typeof child === 'string')) {
      if (over.length === operands.length) return over
      if (over.length === 1 && operands.length === 2) {
        const [whole] = over, sides = splitStack(whole.part.contours)
        if (sides) return sides.map(held => {
          const part = cutContours(whole.part, held)
          return { ...whole, part, source: part.box, target: mapped(part.box, whole.source, whole.target) }
        })
      }
    }
    let apart
    const alone = Object.create(this)
    alone.yenApart = true
    try { apart = alone.node(twin, region, atRoot) } catch (error) {
      if (error instanceof LookupError) return null
      throw error
    }
    apart = apart.slice(0, -1)
    if (!apart.length) return null
    const from = bounds(apart), to = bounds(over)
    for (const part of apart) part.target = mapped(part.target, from, to)
    return apart
  }

  /** Whether every part a lid under 冂 or a stack on one is drawn from may be used. */
  yenAllowed() {
    return !['冂', '亠', '丄', '円', '一', '丶', '𦬒', '𰀃'].some(ch => this.excluded(ch))
  }

  /** ⿵冂亠, or a stack on it, as its twin on 円 is drawn whole (⿱艹⿱龶⿵冂亠 beside 菁): the parts
   *  above the foot, the box the foot fills, how high in it the bar stands, and the 円 itself. Null
   *  where the lowest part neither is a 円 nor stands on one. */
  yenStack(twin, region, atRoot) {
    let parts
    try { parts = this.node(twin.twin, region, atRoot) } catch (error) {
      if (error instanceof LookupError) return null
      throw error
    }
    if (parts.some(p => p.leafParts || !p.part?.contours?.length)) return null
    // The foot is the lowest part's: 呂 over 円 has a lower 口 that is none.
    const floor = Math.min(...parts.map(p => p.target[1]))
    const at = parts.findIndex(p => p.target[1] === floor && (p.origin.startsWith('glyph ') && yenFoot(p.part) || yenBar(p.part) !== null))
    if (at < 0) return null
    const whole = parts[at], cut = yenFoot(whole.part), seat = box => mapped(box, whole.source, whole.target)
    const piece = part => ({ ...whole, part, source: part.box, target: seat(part.box) })
    if (!cut) return { parts, before: parts.slice(0, at), after: parts.slice(at + 1), top: null, box: seat(tightBox(whole.part)), bar: yenBar(whole.part), yen: whole }
    const own = this.yenForFeet()
    // A 月 there becomes the 円 of the face, whose bar then stands where 円 has it.
    const contours = cut.bar !== null ? cut.foot.map(i => whole.part.contours[i]) : own && onYen(whole.part, cut, own)?.slice(cut.top.length)
    if (!contours) return null
    return { parts, before: parts.slice(0, at), after: parts.slice(at + 1), top: piece(cutContours(whole.part, cut.top)),
      box: seat(cut.box), bar: cut.bar ?? yenBar(own), yen: piece(derived(whole.part, contours)) }
  }

  /** The 円 of `stack` as 冂, with its legs and roof as thick, round the operands of a dotted foot. */
  dottedFoot(foot, { box, bar, yen }) {
    const frame = this.glyph('冂'), old = yen.part, seat = tightBox(old)
    if (!frame) return null
    const contours = onYen(old, { top: [], foot: old.contours.map((_, i) => i), box: seat }, { contours: frame.contours, box: tightBox(frame) })
    const part = contours && derived(frame, contours)
    const outer = [part ? { ...yen, part, source: part.box, target: mapped(part.box, yen.source, yen.target), origin: 'glyph 冂' }
      : placed(frame, tightBox(frame), box, this.ink('冂'), 'glyph 冂')]
    const inner = this.topFrameInner('⿵', foot.slice(1), outer, box, bar)
    return inner && [...outer, ...inner]
  }

  /** ⿵冂亠 as large as 円, and a stack on it with the strokes and the proportions of its twin. */
  yenFootParts(node, region, atRoot) {
    const twin = this.separate ? null : yenTwin(node)
    if (!twin || !this.yenAllowed()) return null
    const stack = this.yenStack(twin, region, atRoot)
    if (!stack) return null
    if (twin.foot === '円') return stack.parts
    const foot = this.dottedFoot(twin.foot, stack)
    return foot && [...stack.before, ...(stack.top ? [stack.top] : []), ...stack.after, ...foot]
  }

  /** Simple top frames keep the incoming in their opening, including a bar's full width.
   *  丹 holds it below its crossing bar; the empty corner beside its upper dot is not a seat.
   *  `barAt` is how high in 冂 a bar under a dot stands, where a glyph tells it. */
  topFrameInner(op, children, outer, region, barAt = null) {
    if (op !== '⿵' || this.partial) return null
    if (children[0] === '冂') {
      const child = children[1]
      const dotBar = Array.isArray(child) && child[0] === '⿱' && child.length === 3
        && child[1] === '丶' && (child[2] === '㇐' || child[2] === '一')
      if (dotBar || child === '亠') {
        const room = this.room(op, outer, region)
        if (!room) return null
        const outerBox = bounds(outer)
        const outerW = Math.max(outerBox[2] - outerBox[0], 1)
        const outerH = Math.max(outerBox[3] - outerBox[1], 1)
        const [rx0, ry0, rx1, ry1] = room
        const rw = rx1 - rx0, rh = ry1 - ry0
        if (!(rw > 0 && rh > 0)) return null
        const stemV = this.stem0[0][0] * (outerW / 800)
        const pad = Math.min(0.65 * stemV, 0.14 * outerW)
        const bx0 = Math.max(outerBox[0] + 0.30 * stemV, rx0 - pad)
        const bx1 = Math.min(outerBox[2] - 0.30 * stemV, rx1 + pad)
        if (dotBar) {
          const barChar = child[2]
          const barGlyph = !this.excluded(barChar) ? ((this.excluded('一') ? null : this.glyph('一')) ?? this.glyph(barChar)) : null
          // The dot of 丹 is drawn for such an opening; 丶 pressed into it would be thin.
          const dan = this.excluded('丶') || this.excluded('丹') ? null : this.glyph('丹'), at = dan ? danDot(dan) : -1
          const own = at >= 0 ? cutContours(dan, [at]) : null
          const dotGlyph = own ?? (!this.excluded('丶') ? this.glyph('丶') : null)
          if (barGlyph && dotGlyph) {
            // A frame stretched to a flat cell keeps its stems, which moves its legs: settle them first.
            for (const p of outer) if (!p.stemStretched && p.origin?.startsWith('glyph ') && applyStemPreservingStretch(p, this.fontStyle)) p.stemStretched = true
            const barCy = barAt === null ? ry0 + 0.48 * rh : outerBox[1] + barAt * outerH
            const bar = wallBar(barGlyph, outer, outerBox, barCy, Math.min(1, outerH / 760))
            if (!bar) return null
            const by1 = bar.target[3]
            const barPart = placed(bar.part, bar.part.box, bar.target, this.ink('一'), `glyph ${barChar}`)
            barPart.fixed = true
            const uh = Math.max(ry1 - by1, 1)
            const dotW = Math.max(dotGlyph.box[2] - dotGlyph.box[0], 1)
            const dotH = Math.max(dotGlyph.box[3] - dotGlyph.box[1], 1)
            const scale = own ? Math.min((0.45 * rw) / dotW, (dotShare(uh / this.stem0[1][0]) * uh) / dotH, 1.15) : Math.min((0.38 * rw) / dotW, (0.58 * uh) / dotH)
            const w = dotW * scale, h = dotH * scale
            const cx = (rx0 + rx1) / 2, cy = by1 + 0.52 * uh
            const dotPart = placed(dotGlyph, dotGlyph.box, [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2], this.ink('丶'), 'glyph 丶')
            return [dotPart, barPart]
          }
        } else if (child === '亠' && !this.excluded('亠')) {
          const lidGlyph = this.glyph('亠')
          if (lidGlyph) {
            const stemH = this.stem0[1][0] * (outerH / 800)
            const by0 = ry0 + 0.44 * rh
            const topY = this.fontStyle === 'fangsong' || this.fontStyle === 'regular'
              ? ry1 - 0.04 * rh
              : Math.min(outerBox[3] - 0.25 * stemH, ry1 + 0.15 * stemH)
            return [placed(lidGlyph, lidGlyph.box, [bx0, by0, bx1, topY], this.ink('亠'), 'glyph 亠')]
          }
        }
      }
    }
    if (!['冇', '凢', '丹'].includes(children[0]) || !this.ruleOn('top-enclosure-layout')) return null
    const scan = region.slice()
    if (children[0] === '丹') {
      const box = bounds(outer)
      scan[3] = box[1] + 0.55 * (box[3] - box[1])
    }
    const child = children[1]
    const glyph = typeof child === 'string' && !this.excluded(child) && !this.forced(child) && this.glyph(child)
    const room = this.room(op, outer, scan)
    if (!room) return null
    const target = glyph && fitted(glyph.box, room, 1.15)
    // A dot keeps its stroke size even when the opening could hold a whole character.
    if (target && child === '丶') {
      const frame = bounds(outer), w = frame[2] - frame[0], h = frame[3] - frame[1]
      const dots = outer.flatMap(p => drawnContours(p).map(pointsBox))
        .filter(b => b[2] - b[0] < w / 2 && b[3] - b[1] < h / 2 && centre(b)[1] > centre(frame)[1])
        .sort((a, b) => area(b) - area(a))
      const dot = dots[0] ?? glyph.box
      const width = Math.min(target[2] - target[0], dot[2] - dot[0])
      const height = Math.min(target[3] - target[1], dot[3] - dot[1])
      const [cx, cy] = centre(target)
      target.splice(0, 4, cx - width / 2, cy - height / 2, cx + width / 2, cy + height / 2)
    }
    const inner = glyph ? [placed(glyph, glyph.box, target, this.ink(child), `glyph ${child}`)] : this.node(child, room)
    if (this.collide(outer, inner, region, 64) > this.C.COLLIDE)
      this.fit(outer, inner, region, this.stem0[0][0], this.C, { room, anchor: centre(room) })
    return inner
  }

  /** Rearrange the interior without changing the established visible size at the same em. */
  preserveEnclosureInk(tree, rendered, parts, cellRegion = null) {
    if (this.partial || !Array.isArray(tree)) return
    const top = tree[0] === '⿵' && ['乃', '内', '冇', '冈', '夙', '凢', '丹', '𦉪', '風', '风'].includes(tree[1])
      && this.ruleOn('top-enclosure-layout')
    if (!top && !parts.some(p => p.sharedFrame)) return
    if (parts.some(p => p.cut || p.pua)) return
    const shared = new Set(parts.map(p => p.sharedFrame).filter(Boolean))
    // Slots have no contours, but their editable boxes follow the same transform.
    if (!shared.has('yu-stroke-frame') && parts.some(p => p.empty !== undefined)) return
    const disableRules = [...(this.disabledRules ?? [])]
    // The unjoined layout can itself use the ordinary corner rules.
    const hooked = ['hooked-stroke-frame', 'yu-stroke-frame'].filter(id => shared.has(id))
    if (hooked.length) disableRules.push(...hooked)
    else {
      if (top) disableRules.push('top-enclosure-layout')
      disableRules.push(...shared)
    }
    const ordinary = new Composer(this.data, {
      face: this.face, fontStyle: this.fontStyle, exclude: this.exclude, separate: this.separate, keepBars: this.keepBars,
      disableRules,
    })
    // The baseline of a nested enclosure is still part of the same measurement.
    ordinary.readingQiReference = this.readingQiReference
    let baseline
    try {
      // compose() numbers placeholders again when parsing the reference.
      baseline = cellRegion ? ordinary.cellLayout(tree, cellRegion)
        : ordinary.compose(keyOf(shared.size ? rendered : tree).replace(/⬚\d+/gu, EMPTY))
    } catch (error) {
      if (!(error instanceof LookupError)) throw error
      return
    }
    // Curved brush strokes can stop short of their control points.
    const extent = group => hooked.length || shared.has('multiple-openings') || shared.has('rou-overlay') || shared.has('bare-hook-layout') || shared.has('middle-canopy') || shared.has('canopy-head') || shared.has('bare-hook-row')
      ? union(groupRings(group, 32).map(pointsBox)) : inkBounds(group)
    const before = extent(baseline), after = extent(parts)
    if (![before, after].every(b => b.every(Number.isFinite) && area(b) > 0)) return
    for (const part of parts) {
      part.target = mapped(part.target, after, before)
      if (part.flips) part.flips = part.flips.map(flip => ({ ...flip, about: mapped([...flip.about, ...flip.about], after, before).slice(0, 2) }))
    }
  }

  /** A glyph round the lower left of another part, pressed left and its foot drawn out under that
   *  part from the box the layout gives it: the swept pieces and that box mapped into `region`.
   *  Null where `outer` is no single glyph, the layout places nothing, or the glyph has no foot to
   *  sweep. */
  sweptUnder(children, outer, region) {
    if (!this.layout?.ops.includes('⿺') || !this.hosted || this.partial) return null
    const swept = this.sweptGlyph(children, outer, region)
    return this.framedFoot(children, swept?.swept ?? outer, region) ?? swept
  }

  /** Round the lower left where `outer` leaves the part no room: 是 cut from the foot of a stack (翨), drawn
   *  in two halves, or in one outline that no sweep parts. Its own glyph swept, else the 是 of a character
   *  that draws it round a part (匙), with the box the layout gives that part.
   *  @param {any[]} children @param {any[]} outer @param {number[]} region */
  framedFoot(children, outer, region) {
    const [frame] = children
    // A forced frame (蓮) keeps the form its own drawing was given.
    if (typeof frame !== 'string' || isStroke(frame) || this.excluded(frame) || this.forced(frame)) return null
    const held = this.heldBox(children, region)
    if (!held) return null
    const opens = (/** @type {any[]} */ parts) => {
      const left = this.room('⿺', parts, region)
      return left && within(held, left) >= this.C.ROOM_TRUST
    }
    if (opens(outer)) return null
    const own = this.glyph(frame)
    const swept = own && this.sweptGlyph(children, [this.place(own, region, this.ink(frame), `glyph ${frame}`)], region)
    if (swept && opens(swept.swept)) return swept
    const cut = this.host('⿺', 0, frame, children.slice(1), region)
    if (cut?.record?.op !== '⿺') return null
    const { piece, record } = cut
    const framed = [placed(piece, piece.box, fitted(piece.box, region, this.C.STRETCH), this.ink(record.h), `host ${record.h}`)]
    return opens(framed) ? { swept: framed, held } : null
  }

  /** The box the layout gives the part a lower-left surround holds, in `region`; null where it places nothing.
   *  @param {any[]} children @param {number[]} region */
  heldBox(children, region) {
    const boxes = this.predict('⿺', children), frame = union(boxes)
    // Boxes the layout leaves empty place nothing, as `learned` reads them.
    if (!(frame[2] > frame[0] && frame[3] > frame[1] && boxes.every(b => b[2] > b[0] && b[3] > b[1]))) return null
    return mapped(boxes[1], frame, region)
  }

  /** `sweptUnder` for an outer part that is one glyph. */
  sweptGlyph(children, outer, region) {
    if (outer.length !== 1 || !outer[0].origin.startsWith('glyph')) return null
    // A single CJK stroke (such as ㇉ in Noto Serif CJK) may carry several overlapping contours;
    // sweeping splits them apart as if it were a multi-stroke enclosure.
    if (typeof children[0] === 'string' && /[\u31C0-\u31EF]/.test(children[0])) return null
    const held = this.heldBox(children, region)
    if (!held) return null
    const swept = lowerLeftSweep(outer[0], held[0] - this.C.FACING[0], this.C, this.tailForm(keyOf(children[0])))
    return swept ? { swept, held } : null
  }

  /** A part under the raised inside of a frame that its own strokes fill (⿵両林): the frame with
   *  that inside flattened under its bar, and the part in the room below. */
  filledFrame(children, region) {
    const barred = typeof children[0] === 'string' ? FILLED_FRAMES.get(children[0]) : undefined
    if (barred === undefined || this.partial) return null
    const outer = this.node(children[0], region)
    const raised = raisedInside(groupRings(outer), barred)
    if (!raised) return null
    for (const part of outer) {
      const drawn = drawnContours(part), scale = (part.target[3] - part.target[1]) / Math.max(part.source[3] - part.source[1], 1)
      const across = (part.target[2] - part.target[0]) / Math.max(part.source[2] - part.source[0], 1)
      part.part = derived(part.part, part.part.contours.map((contour, k) => {
        const light = contour.light.slice(), heavy = contour.heavy.slice(), whole = raised.within(drawn[k])
        for (let i = 1; i < light.length; i += 2) {
          const [right, up] = raised.move(drawn[k][i - 1], drawn[k][i], whole)
          light[i - 1] += right / across; heavy[i - 1] += right / across
          light[i] += up / scale; heavy[i] += up / scale
        }
        return { ...contour, light, heavy }
      }), part.part.box)
    }
    const inner = this.node(children[1], raised.room)
    capFlatInner(inner, raised.room)
    // The room is wide and low: the part takes more of its width, in lighter strokes.
    const box = union(inner.map(p => p.target)), wide = heldBox(box, raised.room)
    for (const p of inner) { p.target = mapped(p.target, box, wide); p.lighter = HELD_STROKE }
    return [...outer, ...inner]
  }

  /** Operands sharing the region along an aligned operator by `SHARES`; an enclosed one in the room its
   *  enclosing part leaves. */
  shares(op, children, region, atRoot = false, crown = undefined) {
    const C = this.C
    if (op in this.ENCLOSE) {
      // Inside a larger description the halves stand apart as they do at the root.
      const split = this.splitFrame(op, children, region)
      if (split) return split
      let outer = this.enclosing(op, children, region)
      if (!this.partial) {
        for (const part of outer) {
          if (!part.stemStretched && (part.origin ?? '').startsWith('glyph ') && applyStemPreservingStretch(part, this.fontStyle)) {
            part.stemStretched = true
          }
        }
      }
      const seated = this.topFrameInner(op, children, outer, region)
      if (seated) return [...outer, ...seated]
      // 虍's whole glyph leaves the inner only the narrow hook. The export's designed 虍 cuts
      // (from 慮, 虜, 虞 …) open wider, so take one when the outer is 虍.
      if (op === '⿸' && typeof children[0] === 'string' && children[0] === '虍') {
        const cut = this.host(op, 0, children[0], children.slice(1), region)
        if (cut) outer = [placed(cut.piece, cut.piece.box, mapped(cut.piece.box, cut.piece.box, region), this.ink(cut.record.h), `host ${cut.record.h}`)]
      }
      if (op === '⿽') {
        let outerTree = children[0]
        if (typeof outerTree === 'string') {
          const seq = this.sequenceOf(outerTree)
          if (seq) {
            try { outerTree = this.parse(seq) } catch { /* keep literal */ }
          }
        }
        if (Array.isArray(outerTree) && outerTree.length === 3 && outerTree[0] === '⿹'
            && (outerTree[1] === '戈' || outerTree[1] === '弋')
            && yiLowerRightFrame(this, outerTree[1], region)) {
          return this.node(['⿹', ['⿽', outerTree[1], children[1]], outerTree[2]], region)
        }
      }
      // Standalone 弋 and 戈 keep their stem near the centre and crossbar high, leaving a tight
      // upper-left corner; the designed 𢦏/戴 frame lowers the crossbar and shifts the stem right.
      let designedLowerRight = false
      if (op === '⿽' && typeof children[0] === 'string' && (children[0] === '弋' || children[0] === '戈')) {
        const designedFrame = yiLowerRightFrame(this, children[0], region)
        if (designedFrame) {
          outer = designedFrame
          designedLowerRight = true
        }
      }
      // A glyph round the lower left of another part is swept under it inside a larger description
      // as it is at the root, from the box the layout gives the part it holds (⿺几力 under 助).
      const under = op === '⿺' ? this.sweptUnder(children, outer, region) : null
      if (under) outer = under.swept
      const held = under?.held ?? null
      const singleCavity = op === '⿴' ? this.singleClosedCavity(outer, region) : null
      const kanaInset = singleCavity && children[0] === '囗' && isKanaStack(children[1])
      let room = kanaInset ? shrunk(singleCavity, 0.90) : (singleCavity ?? this.room(op, outer, region))
      // Over a swept foot the part stands where the layout puts it, inside the opening.
      if (held) {
        const cut = room ? [Math.max(room[0], held[0]), Math.max(room[1], held[1]), Math.min(room[2], held[2]), Math.min(room[3], held[3])] : held
        room = cut[0] < cut[2] && cut[1] < cut[3] ? cut : room ?? held
      }
      if (op === '⿸' && typeof children[0] === 'string' && children[0] === '虍') {
        const [x0, y0, x1, y1] = region, w = x1 - x0, h = y1 - y0
        room = [x0 + 0.18 * w, y0 + 0.0 * h, x0 + 0.99 * w, y0 + 0.95 * h]
      }
      const fallback = !room
      let fitBounds = room
      if (!room) {
        const [x0, y0, x1, y1] = this.INSIDE[op], w = region[2] - region[0], h = region[3] - region[1]
        room = [region[0] + x0 * w, region[1] + y0 * h, region[0] + x1 * w, region[1] + y1 * h]
        fitBounds = room
      } else if (designedLowerRight) {
        const rw = region[2] - region[0], rh = region[3] - region[1]
        // Measure the crossbar's highest ink within room's x-span so sloped serif bars keep even clearance.
        let barTop = region[1]
        for (const p of outer) {
          const [sx0, sy0, sx1, sy1] = p.source, [tx0, ty0, tx1, ty1] = p.target
          const mx = x => tx0 + (x - sx0) / (sx1 - sx0) * (tx1 - tx0)
          const my = y => ty0 + (y - sy0) / (sy1 - sy0) * (ty1 - ty0)
          for (const c of p.part.contours) {
            let minX = Infinity, maxX = -Infinity
            for (let i = 0; i < c.light.length; i += 2) {
              const x = mx(c.light[i])
              if (x < minX) minX = x
              if (x > maxX) maxX = x
            }
            if (maxX - minX > 0.65 * rw) {
              for (let i = 0; i < c.light.length; i += 2) {
                if (mx(c.light[i]) <= room[2]) {
                  const y = my(c.light[i + 1])
                  if (y > barTop) barTop = y
                }
              }
            }
          }
        }
        let floorY = Math.max(room[1], barTop + 0.06 * rh)
        let topY = room[3] - 0.03 * rh
        if (children[1] === '二') {
          // Keep 二's internal bar gap equal to its gap above the crossbar, matching native 𧑰/貳.
          floorY = Math.max(floorY, barTop + 0.08 * rh)
          topY = Math.min(topY, floorY + 0.185 * rh)
        }
        room = [room[0] + 0.03 * rw, floorY, room[2] - 0.015 * rw, topY]
        // Pad bounds by one raster cell so 64x64 grid quantization does not shrink inner below room.
        fitBounds = [room[0] - 0.02 * rw, floorY - 0.02 * rh, room[2] + 0.02 * rw, topY + 0.02 * rh]
      }
      const hu = op === '⿸' && typeof children[0] === 'string' && children[0] === '虍' && this.ruleOn('hu-room')
      const [hx0, hy0, hx1, hy1] = region, hw = hx1 - hx0, hh = hy1 - hy0
      const huRoom = hu ? [hx0 + 0.30 * hw, hy0 + 0.0 * hh, hx0 + 0.97 * hw, hy0 + 0.55 * hh] : null
      const coveringRoom = !hu && !fallback && !held && !singleCavity && C.COVERING.includes(op) ? shrunk(room, C.OPENING_SHARE) : null
      const innerRoom = hu ? huRoom : (coveringRoom ?? room)
      const cut = designedLowerRight ? this.host('⿱', 0, children[1], [children[0]], room) : null
      let inner
      if (cut) {
        const source = this.pieceFor(children[1], cut.piece)
        inner = [placed(source, source.box, fitted(source.box, room, C.STRETCH), this.ink(cut.record.h), `host ${cut.record.h}`)]
      } else {
        inner = this.node(children[1], innerRoom)
      if (!singleCavity) capFlatInner(inner, innerRoom)
      }
      const bottomBounds = op === '⿶' && outer.length ? (() => {
        const ob = union(outer.map(p => p.target))
        return [ob[0], Math.max(region[1], ob[1]), ob[2], region[3]]
      })() : null
      if (!hu) this.fit(outer, inner, region, this.stem0[0][0], C,
        singleCavity ? { room: singleCavity, anchor: centre(singleCavity), bounds: singleCavity }
          : coveringRoom ? { room: coveringRoom, anchor: centre(this.held(coveringRoom, op, region)) }
          : op === '⿽' ? { room, bounds: fitBounds }
          : bottomBounds ? { room, anchor: centre(room), bounds: bottomBounds }
          : undefined)
      if (!hu && op === '⿸' && (children[0] === '厂' || children[0] === '广')) {
        relaxEnclosureProtrusion(this, op, outer, inner, region)
        const unframed = inner.filter(p => p.stemOverlay && !p.stemOverlay.overlay.frame)
        if (unframed.length) {
          const frame = {}
          for (const p of outer) p.stemOverlayFrame = frame
          for (const p of unframed) p.stemOverlay.overlay.frame = frame
        }
      }
      if ((op === '⿵' || lowerLeftFrames.has(children[0]) || rightTopFrames.has(children[0]) || brushClaw(children[0], this.fontStyle)) && outer[0]?.part.held) this.seatInDesignedFrame(op, children, [outer, inner])
      if (held) this.sweeps.push([outer, inner])
      return [...outer, ...inner]
    }
    const axis = this.AXIS[op]
    const besideStrokes = this.beside.has(children) && children.every(child => isStroke(unwrapVariant(child)))
    const strokeAllocation = besideStrokes || (atRoot && this.compoundStrokeRow(op, children))
    const binaryGaoMouth = axis === 1 && children.length === 2 && children[0] === '羔' && Array.isArray(children[1])
      && children[1][0] === '⿱' && children[1][1] === '口' && keyOf(children[1][2]) === '⿵𦉪十' && !this.partial && this.ruleOn('gao-mouth')
    // A stack the layout can place takes its learned boxes even where a component form kept `learned`
    // from running: sharing ink would leave an arbitrary band gap (the 冖 under ⿴𦥑同).
    if (!binaryGaoMouth && !strokeAllocation && axis === 1 && children.length === 2 && this.layout && this.hosted && !this.partial) {
      const learned = this.learned(op, children, atRoot ? null : region, false, crown)
      if (learned) return learned
    }
    // Without a host cut a whole glyph stands in for a component. Equal halves make a left 木 as
    // wide as the right one; a font draws it narrow instead. The learned boxes say how wide each
    // part is, so take the split from them, give both the full across-axis extent, and let each
    // glyph fill its share.
    if (!binaryGaoMouth && !strokeAllocation && !this.hasHosts(op, children) && this.layout && children.length === 2) {
      const boxes = this.predict(op, children), frame = union(boxes)
      if (frame[2] > frame[0] && frame[3] > frame[1] && boxes.every(b => b[2] > b[0] && b[3] > b[1])) {
        const [first, second] = boxes.map(b => mapped(b, frame, region))
        const across = 1 - axis, lo = region[axis], hi = region[axis + 2]
        const gap = (hi - lo) * 0.01, edge = (first[axis + 2] + second[axis]) / 2
        const ranges = [[Math.max(first[axis], lo), Math.min(first[axis + 2], edge - gap)],
          [Math.max(second[axis], edge + gap), Math.min(second[axis + 2], hi)]]
        if (ranges.every(([a, b]) => b > a)) {
          const groups = []
          for (const [i, child] of children.entries()) {
            const box = region.slice()
            box[axis] = ranges[i][0]
            box[axis + 2] = ranges[i][1]
            const designed = typeof child === 'string' ? this.designedCut(child) : null
            const glyph = typeof child === 'string' ? this.glyph(child) : null
            if (designed) groups.push(placed(designed.piece, designed.piece.box, fitted(designed.piece.box, box, C.STRETCH), this.ink(designed.record.h), `host ${designed.record.h}`))
            else if (glyph && !(axis === 0 && child === '\u{F2A9}' && this.fontStyle === 'sans')) groups.push(placed(glyph, glyph.box, box, this.ink(child), `glyph ${child}`))
            else groups.push(this.row(child, box, this.narrowRow(children), axis === 0, this.beside.has(children)))
          }
          return this.flatten(groups)
        }
      }
    }
    // A three-band stack over a compound foot, its middle an enclosed box: the bands follow the
    // reference, and each part takes the font's cut of it from a character that draws it in that
    // place — the top 羔 from a stack over it, the middle 口 from under a cover — rather than the
    // standalone glyph, which is drawn for a character of its own.
    if (binaryGaoMouth || (axis === 1 && children.length === 3 && ENCLOSED_MIDDLE.has(children[1]) && Array.isArray(children[2]) && !isComponentForm(keyOf(children[2]), this.fontStyle) && !this.partial && !this.isCover(children[0]))) {
      const stackChildren = binaryGaoMouth ? [children[0], children[1][1], children[1][2]] : children
      const stackOp = binaryGaoMouth ? '⿳' : op
      const gaoMouth = binaryGaoMouth || (stackChildren[0] === '羔' && stackChildren[1] === '口' && keyOf(stackChildren[2]) === '⿵𦉪十' && this.ruleOn('gao-mouth'))
      const exportStyle = this.data.manifest.style ?? this.fontStyle
      const style = exportStyle === 'kaisho' ? 'pen-writing' : exportStyle
      const bands = gaoMouth ? gaoMouthBands(region, style) : stackBands(region)
      // The Serif foot carries its ink a little above its band; close the band to the 口 so no
      // white seam stands between them.
      if (!gaoMouth && this.fontStyle === 'serif') bands.foot[3] = region[1] + 0.47 * (region[3] - region[1])
      const parts = []
      const goals = [bands.top, bands.mouth, bands.foot]
      for (const [i, child] of stackChildren.entries()) {
        const box = goals[i]
        if (gaoMouth && i === 2) {
          const foot = this.gaoMouthFoot(box, style)
          if (foot) { parts.push(foot); continue }
        }
        const mouth = gaoMouth && i === 1 && this.fontStyle === 'fangsong' && !this.excluded('口') ? this.designedCut(child, GAO_MOUTH_CUTS) : null
        const cut = mouth ?? this.host(stackOp, i, child, [...stackChildren.slice(0, i), ...stackChildren.slice(i + 1)], box)
        if (cut) {
          const source = this.pieceFor(child, cut.piece)
          // The cut's ink fills the band, not its own padded box, so the band leaves no gap.
          const ink = union(source.contours.map(contour => pointsBox(contour.light)))
          const target = gaoMouth ? box : fitted(ink, box, C.STRETCH)
          const part = placed(source, ink, target, this.ink(cut.record.h), `host ${cut.record.h}`)
          if (gaoMouth && i < 2) part.weightLimit = [0.45, 0.30]
          parts.push(part)
          continue
        }
        const group = this.row(child, box, this.narrowRow(stackChildren), false, this.beside.has(stackChildren))
        const from = union(group.map(drawnBox))
        const target = gaoMouth ? box : fitted(from, box, C.STRETCH)
        for (const part of group) part.target = targetFor(part, mapped(drawnBox(part), from, target))
        parts.push(group)
      }
      const stack = binaryGaoMouth ? this.flatten([parts[0], this.flatten([parts[1], parts[2]])]) : this.flatten(parts)
      if (gaoMouth && atRoot && !this.separate) balanceGaoMouth(stack, style)
      return stack
    }
    const share = this.sharesOf(op, children, axis, atRoot)
    const other = children[1]
    const compactYan = op === '⿰' && children[0] === '朱' && Array.isArray(other) && other[0] === '⿸'
      && yanSources.has(keyOf(other[1])) && !this.separate && !ownFormsOnly(this.fontStyle)
      && !this.excluded('朱') && !this.excluded('鴸') && !this.excluded(yanSources.get(keyOf(other[1])))
    // A font compresses a stacked middle band, but a full part reads better with the share its own
    // ink asks for than with 0.75 of it: at 0.75 the 六 of ⿳山六廾 was 217 units high. Bars and
    // covers (一, 冖, 丷) still take the compression.
    const wholeMiddles = children.map((child, k) => op === '⿳' && k > 0 && k < children.length - 1 && this.middleWhole(child))
    // A split-frame enclosure (⿴𦥑X) places its outer halves and inner part side by side, so in a
    // vertical stack its vertical weight follows the heavier column rather than summing both columns.
    const bandInk = child => axis === 1 && Array.isArray(child) && child[0] === '⿴'
      && typeof child[1] === 'string' && SPLIT_FRAMES.has(child[1])
      ? Math.max(this.ink(child[1]), this.ink(child[2])) : this.ink(child)
    const weights = children.map((child, k) => bandInk(child) ** share.power
      * (share.crossed ? this.crossings(child, axis) ** share.crossed : 1)
      * (k > 0 && k < children.length - 1 && !wholeMiddles[k] ? share.middle : 1))
    // A single horizontal bar (一) in a two-part vertical stack should not claim nearly half the
    // cell height and stretch into a thick slab (e.g. Regular ⿵入一 / ⿵人一 falling back to shares).
    if (axis === 1 && children.length === 2 && children[0] !== children[1]) {
      const barIdx = children.indexOf('一')
      if (barIdx >= 0) {
        const total = weights[0] + weights[1]
        const cap = 0.14 * total
        if (weights[barIdx] > cap) {
          weights[1 - barIdx] += weights[barIdx] - cap
          weights[barIdx] = cap
        }
      }
    }
    // Cap compact bottom feet (k === 2, median B height < 0.32, e.g. 八, 灬) in ternary ⿳ stacks
    // by their empirical median host height (floored at the glyph's own vertical thickness ratio so
    // strokes are never crushed), returning the surplus to the upper bands. Skip symmetric stacks
    // where top and bottom are identical (e.g. 噐 ⿳吅工吅, 彡 ⿳㇒㇒㇒), and leave middle bands to
    // `share.middle` so tall-foot stacks (妛, 气, 蚩) are not pushed upward.
    if (op === '⿳' && children.length === 3 && !this.partial && children[0] !== children[2]) {
      const faceSpan = Math.max(this.face[3] - this.face[1], 1)
      const total = weights.reduce((a, b) => a + b, 0)
      const ch = children[2]
      if (typeof ch === 'string') {
        const g = this.glyph(ch)
        const gH = g ? g.box[3] - g.box[1] : 0
        const gW = g ? g.box[2] - g.box[0] : 0
        const gRatio = gH / faceSpan
        const isFlatBar = gRatio > 0 && gRatio < 0.14 && gW > 3 * gH
        if (!isFlatBar) {
          const hs = this.hostsOf(ch, 'B')
            .filter(h => !this.excluded(h.h) && h.b)
            .map(h => (h.b[3] - h.b[1]) / faceSpan)
            .filter(v => v > 0 && v < 0.9)
            .sort((a, b) => a - b)
          if (hs.length >= 3) {
            const med = hs[Math.floor(hs.length / 2)]
            if (med < 0.32) {
              const cap = Math.max(med, gRatio < 0.32 ? gRatio : med) * total
              if (weights[2] > cap) {
                const surplus = weights[2] - cap
                weights[2] = cap
                const mid = children[1]
                const mg = typeof mid === 'string' ? this.glyph(mid) : null
                const mgH = mg ? mg.box[3] - mg.box[1] : 0
                const mgW = mg ? mg.box[2] - mg.box[0] : 0
                const midIsFlatBar = mgH > 0 && mgH / faceSpan < 0.14 && mgW > 3 * mgH
                if (midIsFlatBar) {
                  // Do not inflate a thin middle bar (一) with bottom-foot surplus; give it to the body above.
                  weights[0] += surplus
                } else {
                  const otherSum = weights[0] + weights[1]
                  if (otherSum > 0) {
                    weights[0] += surplus * (weights[0] / otherSum)
                    weights[1] += surplus * (weights[1] / otherSum)
                  }
                }
              }
            }
          }
        }
      }
    }
    // A thin single-stroke bar on the top or bottom of a ⿳ stack (e.g. 一 in 坙, 亜, 鿗, 佥)
    // does not receive `share.middle` compression and would otherwise claim 18-25% of the cell;
    // cap its share to its own glyph's vertical thickness ratio and return the surplus.
    if (op === '⿳' && children.length === 3) {
      const faceSpan = Math.max(this.face[3] - this.face[1], 1)
      const total = weights.reduce((a, b) => a + b, 0)
      const caps = children.map((ch, k) => {
        if (k === 1 || typeof ch !== 'string') return null
        const g = this.glyph(ch)
        if (!g) return null
        const h = g.box[3] - g.box[1], w = g.box[2] - g.box[0]
        const ratio = h / faceSpan
        return ratio > 0 && ratio < 0.14 && w > 3 * h ? ratio * total : null
      })
      let surplus = 0, otherSum = 0
      for (let k = 0; k < 3; k++) {
        if (caps[k] !== null && weights[k] > caps[k]) {
          surplus += weights[k] - caps[k]
          weights[k] = caps[k]
        } else if (caps[k] === null) otherSum += weights[k]
      }
      if (surplus > 0 && otherSum > 0) {
        for (let k = 0; k < 3; k++) if (caps[k] === null) weights[k] += surplus * (weights[k] / otherSum)
      }
    }
    let middleCover = null, resizedCover = false
    if (axis === 1 && children.length === 3) {
      const total = weights.reduce((a, b) => a + b, 0)
      // A single component over a cover is the roof of one unit: past its third the bottom takes
      // whatever height the top gives up (𰀉 over 冖, the top of 橐).
      if (typeof children[0] === 'string' && COVERS.has(children[1]) && weights[0] > TOP_BAND * total) {
        weights[2] += weights[0] - TOP_BAND * total
        weights[0] = TOP_BAND * total
      }
      // An enclosed middle band keeps its height: the bands above and below give way to it.
      if (ENCLOSED_MIDDLE.has(children[1])) {
        const least = MIDDLE_BAND * total
        if (weights[1] < least) {
          const grow = least - weights[1]
          weights[1] = least
          const other = weights[0] + weights[2]
          weights[0] -= grow * weights[0] / other
          weights[2] -= grow * weights[2] / other
        }
      }
      // A middle canopy must span a compound body within the same aspect limit
      // as other host cuts. Ink shares alone can give a tall donor too little
      // height, forcing fitted() to narrow its roof instead.
      if (children[1] === '冖' && typeof children[0] === 'string' && Array.isArray(children[2]) && this.ruleOn('middle-canopy')) {
        const height = region[3] - region[1], width = region[2] - region[0]
        const box = [region[0], region[3] - height * (weights[0] + weights[1]) / total,
          region[2], region[3] - height * weights[0] / total]
        middleCover = this.host(op, 1, children[1], [children[0], children[2]], box)
        if (middleCover) {
          const [l, b, r, t] = middleCover.piece.box
          const least = total * width * (t - b) / ((r - l) * Math.max(C.STRETCH, C.CELL_STRETCH) * height)
          const grow = Math.max(0, least - weights[1])
          // A pathological donor must not consume most of the compound body.
          if (Number.isFinite(grow) && grow < weights[2] / 2) {
            weights[1] += grow
            weights[2] -= grow
            resizedCover = grow > 0
          }
        }
      }
    }
    // ⿲彳<stack>攵 (such as composed ⿲彳⿱山糸攵): give 攵 its wider share and interlock
    // both side columns with the middle stack so the three columns sit compactly like native 徽.
    const rowSpan = region[2] - region[0]
    const huiMidProbe = [region[0] + rowSpan * 0.255, region[1], region[0] + rowSpan * 0.625, region[3]]
    const compactHui = op === '⿲' && children.length === 3 && children[0] === '彳' && children[2] === '攵'
      && Array.isArray(children[1]) && (children[1][0] === '⿱' || children[1][0] === '⿳')
      && !this.shortStackBox(children[1], huiMidProbe)
    if (compactHui) {
      weights[0] = 0.26
      weights[1] = 0.35
      weights[2] = 0.39
    }
    // A three-band stack is a vertical chain: each band is drawn on to the one below it (丅 on 口 on
    // 丄). Crossed shares carry their fitted gap directly; a pair keeps a row's gap unless the
    // learned boxes above place it.
    const gap = compactYan ? 0.01 : compactHui ? 0.005 : share.crossed ? share.gap : axis === 1 && children.length > 2 ? 0 : share.gap
    const fit = (1 - gap * (children.length - 1)) / weights.reduce((a, b) => a + b, 0)
    const lo = region[axis], span = region[axis + 2] - region[axis]
    // Predict across-axis extent for each band of a ternary row/stack from its adjacent binary
    // pairs so narrow components keep their native width/height instead of stretching across the cell.
    // For vertical stacks (⿳), also read any predicted pairwise vertical interlock (such as 丿乀
    // arches like 大/共/八 over the band below) so facing band edges overlap and `space()` can tuck
    // the lower operand cleanly into the arch cavity.
    const ternaryPred = (op === '⿳' || op === '⿲') && children.length === 3 && this.layout && !this.partial
      && !compactHui && !strokeAllocation && !children.some(isEmpty)
      ? (() => {
          const binOp = axis === 1 ? '⿱' : '⿰'
          const p01 = this.predict(binOp, [children[0], children[1]])
          const p12 = this.predict(binOp, [children[1], children[2]])
          if (!p01 || !p12) return null
          const pairOverlap = (p, w0, w1) => {
            const f = union(p), s = Math.max(f[3] - f[1], 1)
            const raw = (p[1][3] - p[0][1]) / s
            if (raw <= 0.08) return 0
            const pairSpan = (w0 + w1) * fit + gap
            return Math.min(0.22, raw) * pairSpan + gap
          }
          return {
            acrossBoxes: [
              p01[0],
              [0, 1, 2, 3].map(k => (p01[1][k] + p12[0][k]) / 2),
              p12[1],
            ],
            interlock: op === '⿳'
              ? [pairOverlap(p01, weights[0], weights[1]), pairOverlap(p12, weights[1], weights[2])]
              : [0, 0],
          }
        })()
      : null
    const acrossBoxes = ternaryPred?.acrossBoxes ?? null
    const interlock = ternaryPred?.interlock ?? null
    const groups = []
    let yanBox = null
    let at = 0
    // The middle column between 彳 and 攵 or 亍, whose 山 on top is drawn as 徽's kin draw it.
    const huiRow = op === '⿲' && children[0] === '彳'
    const huiColumn = this.huiColumn
    children.forEach((child, i) => {
      if (huiRow) this.huiColumn = null
      let a = at, b = at + weights[i] * fit
      at = b + gap
      if (axis === 1) [a, b] = [1 - b, 1 - a]
      const box = region.slice()
      box[axis] = lo + a * span
      box[axis + 2] = lo + b * span
      if (interlock) {
        if (i < 2 && interlock[i] > 0) box[1] = Math.max(region[1], box[1] - 0.5 * interlock[i] * span)
        if (i > 0 && interlock[i - 1] > 0) box[3] = Math.min(region[3], box[3] + 0.5 * interlock[i - 1] * span)
      }
      const colPlaces = i === 0 ? ['L'] : i === 2 ? ['R'] : ['L', 'R']
      const colRec = op === '⿲' && Array.isArray(child) && this.AXIS[child[0]] === 1 ? this.rec(this.renderKey(child), false) : null
      const unrecordedStack = op === '⿲' && Array.isArray(child) && this.AXIS[child[0]] === 1 && !colPlaces.some(p => colRec?.u?.[p])
      if (acrossBoxes && !unrecordedStack) {
        const across = 1 - axis
        const mb = mapped(acrossBoxes[i], this.face, region)
        const acLo = Math.max(region[across], mb[across])
        const acHi = Math.min(region[across + 2], mb[across + 2])
        if (acHi > acLo + 10) {
          box[across] = acLo
          box[across + 2] = acHi
        }
      }
      // The sloping right edge of 朱 leaves space for the enclosure's curved
      // left stroke; a gap between their bounding boxes exaggerates it.
      if (compactYan && i === 1) { box[0] -= span * 0.045; yanBox = box.slice() }
      // 鴸 supplies a full-height left 朱 even in exports without a usable host cut.
      if (compactYan && i === 0) {
        const native = componentPositionBox('朱:L', this.fontStyle)
        if (native) {
          const vertical = mapped(native, componentConstants.face, region)
          groups.push([componentPosition('朱:L', [box[0], vertical[1], box[2], vertical[3]], this.fontStyle)])
          return
        }
      }
      const contextualFive = axis === 0 && child === '\u{F2A9}' && this.fontStyle === 'sans'
      // A short stack in a tall column of a ⿲ keeps to the top of the column (山 over 一 in
      // ⿲彳⿱山一攵), leaving the rest empty for the column beside it to fill.
      const top = op === '⿲' && axis === 0 ? this.shortStackBox(child, box) : null
      const target = top ?? box
      if (huiRow && i === 1) this.huiColumn = target
      if ((op === '⿱' || op === '⿳') && i === 0 && child === '山' && this.atHuiTop(target) && !this.forced(child)) {
        const kin = this.kindredShan(target)
        if (kin) { groups.push([kin]); return }
      }
      if ((op === '⿱' || op === '⿳') && i === children.length - 1 && child === '山' && this.atLeftColumnFoot(target) && !this.forced(child)) {
        const slanted = this.declaredParts('㇯屿与', target)
        if (slanted) { groups.push(slanted); return }
      }
      const declared = typeof child === 'string' ? this.declaredParts(child, target) : null
      if (declared) { groups.push(this.cutInCell(child, declared, target, op, i, children.length)); return }
      const mHost = contextualFive ? null : (i === 1 ? middleCover : null) ?? this.host(op, i, child, [...children.slice(0, i), ...children.slice(i + 1)], target)
      const tArch = !mHost && !contextualFive && op === '⿳' && i === 1 && interlock?.[1] > 0
        ? this.host('⿱', 0, child, [children[2]], target)
        : null
      let part = mHost ?? tArch
      if (compactHui && i === 1 && part?.record.v === 0) part = null
      // A cut of 丑 carries the font's bar out past its right vertical, as its own glyph does; and a
      // part from a host cut fills its cell as a glyph does in a row of three: a cell is no designed
      // placement, so it may change its proportions up to `CELL_STRETCH` (𠆢's cut from 㓿 is half
      // the width of the cell it belongs in). A dot keeps the size and place its host gives it.
      const source = part ? this.pieceFor(child, part.piece) : undefined
      if (part) groups.push([{ ...placed(source, source.box, DOTS.has(child) ? dotBox(source.box, this.face, region, target, axis) : fitted(source.box, target, Math.max(C.STRETCH, C.CELL_STRETCH)), this.ink(part.record.h), `host ${part.record.h}`), ...(axis === 1 && !tArch ? { gap: part.record.g } : {}), ...(i === 1 && resizedCover ? { sharedFrame: 'middle-canopy' } : {}) }])
      else {
        const prevLeft = this.leftColumn
        if (axis === 0 && i === 0 && Array.isArray(child) && (child[0] === '⿱' || child[0] === '⿳')) {
          this.leftColumn = target
        }
        let stack
        try {
          stack = this.row(child, target, this.narrowRow(children), axis === 0, this.beside.has(children))
        } finally {
          this.leftColumn = prevLeft
        }
        if (top) this.closeShortStack(stack, box)
        groups.push(stack)
      }
      // The horizontal foot of a bottom turn shortens in a narrow column, while the vertical
      // stroke starts at its native height. Its bend keeps the ordinary cell aspect limit.
      const group = groups.at(-1)
      if (axis === 0 && this.narrowRow(children) && CORNER_STROKES.has(unwrapVariant(child))
        && group.length === 1 && !group[0].nativeAspect) {
        const part = group[0], fit = fitted(part.source, target, Math.max(C.STRETCH, C.CELL_STRETCH))
        const height = fit[3] - fit[1]
        const start = Math.min(target[3], Math.max(target[1] + height, mapped(part.source, this.face, region)[3]))
        part.target = [fit[0], start - height, fit[2], start]
      }
    })
    if (huiRow) this.huiColumn = huiColumn
    // A descending stroke beside a compact mark reaches into the whitespace below it. Its
    // bounding box belongs to the pair; confining that box to the right column shortens the sweep.
    const leftStroke = unwrapVariant(children[0]), rightStroke = unwrapVariant(children[1])
    let sweepingPair = false
    if (axis === 0 && besideStrokes && children.length === 2
      && (DOTS.has(leftStroke) || CORNER_STROKES.has(leftStroke))
      && FALLING_STROKES.has(rightStroke) && groups[1].length === 1) {
      const part = groups[1][0], candidate = { ...part, target: fitted(part.source, region, C.ROW_STRETCH) }
      const leftBox = union(groups[0].map(p => p.target))
      const arm = CORNER_STROKES.has(leftStroke) ? inkEdges([groupRings(groups[0])], (leftBox[0] + leftBox[2]) / 2) : []
      const contactTop = arm.length === 2 && arm[1] < (leftBox[1] + leftBox[3]) / 2 ? arm[1] : -Infinity
      const size = 96, a = fill(groupRings(groups[0]), size, region), b = fill(groupRings([candidate]), size, region)
      const obstructed = a.some((v, k) => v && b[k]
        && region[3] - (Math.floor(k / size) + 0.5) / size * (region[3] - region[1]) > contactTop)
      if (!obstructed) { part.target = candidate.target; sweepingPair = true }
    }
    const joinedCorner = axis === 0 && besideStrokes && this.joinCornerStrokes(children, groups, region)
    // Two dots either side of a part are one dot drawn twice: cut from different hosts, the left one
    // stands short and high and the right one long and low (丶 from 𭕄 and from 小 beside 讠).
    if (axis === 0 && children.length === 3 && DOTS.has(children[0]) && children[2] === children[0]
      && groups[0].length === 1 && groups[2].length === 1) {
      const [left] = groups[0], [right] = groups[2]
      const middle = (left.target[0] + left.target[2]) / 2, half = (right.target[2] - right.target[0]) / 2
      groups[0] = [{ ...right, target: [middle - half, right.target[1], middle + half, right.target[3]] }]
    }
    // When every operand of a linear node is cut from the character the node itself spells (雲 for
    // ⿱雨云, 龖 for ⿰龍龍), keep that character's own piece layout in `region` instead of raw ink shares.
    const sameHost = !compactYan && groups.length >= 2 && groups.every(g => g.length === 1 && g[0].origin.startsWith('host ') && g[0].origin === groups[0][0].origin)
      ? groups[0][0].origin.slice(5) : null
    if (sameHost && this.bySequence(keyOf([op, ...children])) === sameHost) {
      const sources = groups.map(g => g[0].source), frame = union(sources)
      const distinct = new Set(sources.map(b => b.join(','))).size === sources.length
      if (distinct && frame[2] > frame[0] && frame[3] > frame[1]) {
        for (const [part] of groups) part.target = mapped(part.source, frame, region)
      }
    }
    if (compactYan && !this.partial) {
      // Restore just enough room when a whole-glyph outline protrudes toward 朱.
      const size = 512, mask = grown(fill(groupRings(groups[0]), size, region), size, 1)
      const original = groups[1].map(part => part.target.slice())
      for (let step = 0; step <= 9; step++) {
        const frame = yanBox.slice()
        frame[0] += span * 0.005 * step
        groups[1].forEach((part, i) => { part.target = mapped(original[i], yanBox, frame) })
        const right = fill(groupRings(groups[1].filter(part => !part.cut)), size, region)
        if (!right.some((value, i) => value && mask[i])) break
      }
    } else if (compactHui && !this.partial && groups.every(g => g.length && g.every(p => p.empty === undefined && !p.cut))) {
      // If a narrow top part (e.g. pen-writing 山) sits over a wider bottom part in the middle stack,
      // widen the top slightly so it matches the column rhythm and avoids upper-corner voids.
      if (groups[1].length === 2) {
        const [topPart, botPart] = groups[1]
        const [tx0, ty0, tx1, ty1] = topPart.target
        const [bx0, , bx1] = botPart.target
        const tw = tx1 - tx0, bw = bx1 - bx0
        if (tw > 0 && bw > 0 && tw < bw * 0.82) {
          const want = Math.min(bw * 0.86, tw * 1.24)
          const cx = (tx0 + tx1) / 2
          topPart.target = [cx - want / 2, ty0, cx + want / 2, ty1]
        }
      }
      // Tuck 彳 right and 攵 left toward the middle stack without touching its ink; when a single
      // localized protrusion (such as the splayed bottom-right 丶 of B-slot 糸 meeting 攵's lower
      // sweep) leaves a wide median corridor, tuck past the pinch and yield only that protrusion.
      const size = 256
      const midInk = groups[1].filter(part => !part.cut)
      const mask = grown(fill(groupRings(midInk), size, region), size, 1)
      const shiftGroup = (group, dx) => group.map(part => {
        const [x0, y0, x1, y1] = part.target
        return { ...part, target: [x0 + dx, y0, x1 + dx, y1] }
      })
      const seamMedian = (leftGroup, rightGroup) => {
        const ma = fill(groupRings(leftGroup), size, region)
        const mb = fill(groupRings(rightGroup), size, region)
        const gaps = []
        for (let y = 0; y < size; y++) {
          const base = y * size
          let la = -1, fb = -1
          for (let x = size - 1; x >= 0; x--) if (ma[base + x]) { la = x; break }
          for (let x = 0; x < size; x++) if (mb[base + x]) { fb = x; break }
          if (la >= 0 && fb >= 0) gaps.push((fb - la) / size)
        }
        if (gaps.length < 5) return 0
        gaps.sort((a, b) => a - b)
        return gaps[Math.floor(gaps.length / 2)]
      }
      const tuck = (idx, dir, maxFrac) => {
        const orig = groups[idx].map(part => part.target.slice())
        let best = 0
        for (let step = 1; step <= 24; step++) {
          const dx = dir * span * (maxFrac * step / 24)
          const cand = shiftGroup(groups[idx].map((p, k) => ({ ...p, target: orig[k] })), dx)
          const hit = fill(groupRings(cand.filter(part => !part.cut)), size, region)
          if (hit.some((v, k) => v && mask[k])) break
          best = dx
        }
        if (best) groups[idx].forEach((part, k) => {
          part.target = [orig[k][0] + best, orig[k][1], orig[k][2] + best, orig[k][3]]
        })
        const leftG = idx === 0 ? groups[0] : groups[1]
        const rightG = idx === 0 ? groups[1] : groups[2]
        const med = seamMedian(leftG, rightG)
        if (med > 0.115) {
          const extra = dir * span * Math.min(0.055, (med - 0.105) * 0.85)
          groups[idx].forEach(part => {
            part.target = [part.target[0] + extra, part.target[1], part.target[2] + extra, part.target[3]]
          })
          yieldFacingProtrusions(leftG, rightG, { least: Math.max(12, Math.round(span * 0.014)), stem: this.stem0[0][0] })
        }
      }
      tuck(0, 1, 0.10)
      tuck(2, -1, 0.20)
      const allParts = groups.flat().filter(part => !part.cut)
      const curBox = union(allParts.map(drawnBox))
      const curW = curBox[2] - curBox[0]
      if (curW > 0) {
        // Center the tucked trio, then extend only the outer edges of 彳 (to region[0])
        // and 攵 (to region[2]) so outer bearings match native 徽 without reopening inner seams.
        const shift = region[0] + (span - curW) / 2 - curBox[0]
        for (const part of groups.flat()) {
          const [x0, y0, x1, y1] = drawnBox(part)
          part.target = targetFor(part, [x0 + shift, y0, x1 + shift, y1])
        }
        const leftBox = union(groups[0].map(p => p.target))
        if (leftBox[2] > leftBox[0] && leftBox[0] > region[0]) {
          const sL = Math.min(1.4, (leftBox[2] - region[0]) / (leftBox[2] - leftBox[0]))
          for (const part of groups[0]) {
            const [x0, y0, x1, y1] = part.target
            part.target = [leftBox[2] - (leftBox[2] - x0) * sL, y0, leftBox[2] - (leftBox[2] - x1) * sL, y1]
          }
        }
        const rightBox = union(groups[2].map(p => p.target))
        if (rightBox[2] > rightBox[0] && rightBox[2] < region[2]) {
          const sR = Math.min(1.4, (region[2] - rightBox[0]) / (rightBox[2] - rightBox[0]))
          for (const part of groups[2]) {
            const [x0, y0, x1, y1] = part.target
            part.target = [rightBox[0] + (x0 - rightBox[0]) * sR, y0, rightBox[0] + (x1 - rightBox[0]) * sR, y1]
          }
        }
      }
    } else if (!compactYan) {
      if (axis === 1 && children.length === 3) narrowMiddleBand(children[1], groups, region)
      if (!sweepingPair && !joinedCorner) this.space(axis, groups, Boolean(region), axis === 0 || !this.isCover(children[0]), children)
    }
    this.closeUnderCover(op, children, groups)
    this.fitUnderCover(op, children, groups, region)
    this.clearUnderCover(op, children, groups)
    this.openUnderCover(op, children, groups)
    this.containUnderCover(op, children, groups)
    this.joinUnderCover(op, children, groups)
    if (op === '⿳') fitCanopyHead(this, children, groups, region)
    this.seatInDesignedFrame(op, children, groups)
    this.recordJoints(op, groups)
    if (!this.partial && this.AXIS[op] === 0 && columnClearance[this.fontStyle] && !compactYan && !sweepingPair && !joinedCorner) this.columns.push(groups)
    return this.flatten(groups)
  }

  /** `child` drawn into `box` as one of the aligned operands of a row; in a narrow row
   *  (`narrowRow`) it fills its cell (`fillCell`). */
  row(child, box, narrow, sideBySide, pair = false) {
    const designed = typeof child === 'string' ? this.designedCut(child) : null
    if (designed) return [placed(designed.piece, designed.piece.box, fitted(designed.piece.box, box, this.C.STRETCH), this.ink(designed.record.h), `host ${designed.record.h}`)]
    const group = this.node(child, box, false, sideBySide)
    return narrow ? this.fillCell(child, group, box, pair, sideBySide) : group
  }

  /** Whether the cells of the aligned operands `children` are as narrow as a row of three's: three
   *  operands, or a pair written as an operand of a row along its own axis (the four columns of
   *  ⿰⿰週末⿰農場). A pair in a stack beside a row, or in the room of an enclosure, is neither. */
  narrowRow(children) { return children.length >= 3 || this.beside.has(children) }

  /** A compound row of bare strokes uses the face allocation. Feeding its own rendered shape
   *  back into a learned whole-character layout would change the outer extent when a stroke joins. */
  compoundStrokeRow(op, children) {
    const axis = this.AXIS[op]
    const aligned = node => {
      node = unwrapVariant(node)
      return isStroke(node) || (Array.isArray(node) && this.AXIS[node[0]] === axis && node.slice(1).every(aligned))
    }
    return axis !== undefined && children.some(child => Array.isArray(unwrapVariant(child))) && children.every(aligned)
  }

  /** A bottom turn facing an upright stroke ends at that stroke's ink, measured at the foot.
   *  Only the horizontal reach changes; the vertical start and the pair's outer edges stay put. */
  joinCornerStrokes(children, groups, region) {
    if (children.length !== 2 || groups.some(group => group.length !== 1)) return false
    const keys = children.map(child => STROKE_ALIASES[unwrapVariant(child)] ?? unwrapVariant(child))
    const index = (keys[0] === '𠃊' || keys[0] === '㇄') && VERTICAL_STROKES.has(keys[1]) ? 0
      : (keys[1] === '𠃎' || keys[1] === '」') && VERTICAL_STROKES.has(keys[0]) ? 1 : -1
    if (index < 0) return false
    const corner = groups[index][0], upright = groups[1 - index][0], box = corner.target
    const arm = inkEdges([groupRings([corner])], (box[0] + box[2]) / 2)
    if (arm.length !== 2 || arm[1] >= (box[1] + box[3]) / 2) return false
    const across = groupRings([upright]).map(ring => ring.map((_, i) => ring[i % 2 ? i - 1 : i + 1]))
    const ends = inkEdges([across], (arm[0] + arm[1]) / 2)
    if (ends.length !== 2) return false
    const end = (ends[0] + ends[1]) / 2
    if (end < region[0] || end > region[2] || (index === 0 ? end <= box[2] : end >= box[0])) return false
    corner.target = index === 0 ? [box[0], box[1], end, box[3]] : [end, box[1], box[2], box[3]]
    return true
  }

  /** What `node` drew for `child` in a narrow row's cell, filling the cell: a whole glyph may
   *  change its proportions up to `ROW_STRETCH`. A character is drawn from its description where
   *  the cell would squeeze its glyph; in a pair beside another part, when those parts cover under
   *  `CELL_FILLED` of the cell (辶 under 周 in a quarter column, 曲 and 辰 apart in theirs), the glyph
   *  fills it after all, so one column of the row is not smaller than the next. */
  fillCell(child, group, box, pair = false, sideBySide = true) {
    // A band of a stack of three is wide and low: a character flattened into it as far as a column
    // narrows one closes its counters (the 人 of 囚 in ⿳⺈囚儿), so it keeps to `CELL_STRETCH` there.
    const banded = !sideBySide && !pair && typeof child === 'string'
    const stretch = banded ? Math.min(this.C.ROW_STRETCH, Math.max(this.C.STRETCH, this.C.CELL_STRETCH)) : this.C.ROW_STRETCH
    if (group.length === 1 && !group[0].nativeAspect && canFillStroke(child, box)
        && (group[0].origin.startsWith('glyph ') || (isStroke(unwrapVariant(child)) && group[0].origin.startsWith('host ')))) group[0].target = fitted(group[0].source, box, stretch)
    else if (group.length > 1 && group[0].balanceBox && group.every(p => p.balanceBox === group[0].balanceBox)) {
      const frame = group[0].balanceBox, target = fitted(frame, box, this.C.ROW_STRETCH)
      for (const part of group) part.target = mapped(part.source, frame, target)
    } else if (pair && group.length > 1 && typeof child === 'string' && !this.excluded(child)) {
      const glyph = this.drawnGlyph(child, true)
      if (glyph && covered(group.filter(part => !part.cut).map(part => part.target)) < CELL_FILLED * area(box)) {
        const limit = canFillStroke(child, box) ? this.C.ROW_STRETCH : this.C.STRETCH
        const whole = placed(glyph, glyph.box, fitted(glyph.box, box, limit), this.ink(child), `glyph ${child}`)
        if (glyph.fixed) whole.fixed = true
        return this.forced(child) ? this.replaceGlyph(whole, child) : [whole]
      }
    }
    return group
  }

  /** A whole glyph a stack's middle band cannot compress: bars and covers (一, 冖, 丷) lie flat
   *  enough to be one, a full character such as 六 or 水 does not. */
  middleWhole(child) {
    const key = this.renderKey(child)
    const glyph = this.glyph(key)
    if (!glyph) return false
    const ink = tightBox(glyph)
    return this.outlines(child) > 1 && ink[2] - ink[0] <= MIDDLE_FLAT * (ink[3] - ink[1])
  }

  /** `box` brought inside the room the characters written `op` round `outer` give what they enclose,
   *  under an enclosing part cut from a host (`_enclosed_room`); null where the export gives that
   *  part no room or the part is drawn another way. */
  keptRoom(op, outer, drawn, box) {
    const share = this.rooms[`${op}\t${keyOf(outer)}`]
    if (!share || !drawn?.length || !drawn.every(p => /^(learned|host|teacher) /.test(p.origin))) return null
    return movedInto(box, mapped(share, [0, 0, 1, 1], union(drawn.map(p => p.target))))
  }

  /** Let a narrow descending bottom stem (such as 十 in 率/畢/奉/卓/軍) under a ⿺ sweep descend
   *  to normal stem clearance above the sweep directly beneath it, leaving wide-bottom parts high. */
  descendEnclosureStem(outer, inner, region, stem) {
    if (this.partial || inner.length !== 1) return
    const size = 128
    const [X0, Y0, X1, Y1] = region
    const w = X1 - X0, h = Y1 - Y0
    if (w <= 0 || h <= 0) return
    const a = fill(groupRings(outer), size, region)
    const b = fill(groupRings(inner), size, region)
    let rMin = size, rMax = -1, cMin = size, cMax = -1
    for (let r = 0; r < size; r++) {
      const off = r * size
      for (let col = 0; col < size; col++) {
        if (!b[off + col]) continue
        if (r < rMin) rMin = r
        if (r > rMax) rMax = r
        if (col < cMin) cMin = col
        if (col > cMax) cMax = col
      }
    }
    if (rMax < 0) return
    const cutRow = Math.floor(rMax - 0.12 * (rMax - rMin))
    let lowMin = size, lowMax = -1
    for (let r = cutRow; r <= rMax; r++) {
      const off = r * size
      for (let col = cMin; col <= cMax; col++) {
        if (!b[off + col]) continue
        if (col < lowMin) lowMin = col
        if (col > lowMax) lowMax = col
      }
    }
    if (lowMax < 0) return
    const lowW = (lowMax - lowMin + 1) / Math.max(cMax - cMin + 1, 1)
    if (lowW >= 0.25) return
    const tipRow = Math.floor(rMax - 0.03 * (rMax - rMin))
    const tipCols = []
    for (let r = tipRow; r <= rMax; r++) {
      const off = r * size
      for (let col = lowMin; col <= lowMax; col++) if (b[off + col]) tipCols.push(col)
    }
    if (!tipCols.length) return
    tipCols.sort((x, y) => x - y)
    const medCol = tipCols[Math.floor(tipCols.length / 2)]
    const stemX = X0 + (medCol + 0.5) / size * w
    const inY0 = Y1 - (rMax + 0.5) / size * h
    const colLo = Math.max(0, Math.floor((stemX - 15 - X0) / w * size))
    const colHi = Math.min(size - 1, Math.floor((stemX + 15 - X0) / w * size))
    let sweepRow = -1
    for (let r = rMax; r < size && sweepRow < 0; r++) {
      const off = r * size
      for (let col = colLo; col <= colHi; col++) {
        if (a[off + col]) { sweepRow = r; break }
      }
    }
    if (sweepRow < 0) return
    const sweepY = Y1 - (sweepRow + 0.5) / size * h
    const drop = (inY0 - sweepY) - Math.max(32, 0.52 * stem)
    if (drop <= 10) return
    const p = inner[0]
    for (const frac of [1.0, 0.85, 0.7, 0.55, 0.4]) {
      const t = [p.target[0], p.target[1] - drop * frac, p.target[2], p.target[3]]
      if (stretchOf(p.source, t) > this.C.STRETCH) continue
      const cand = { ...p, target: t }
      if (this.collide(outer, [cand], region, 256) <= 0.005) {
        inner[0] = cand
        return
      }
    }
  }

  /** When a compound with leaves from a sibling variant group (巳/己/已/㔾 or 夂/夊/攵/文/攴) has
   *  no glyph of its own, borrow the native frame and unchanged pieces of a sibling character that
   *  differs only in those leaves, placing each changed leaf into its sibling's exact slot box. */
  siSibling(node, region) {
    if (!this.hosted || !Array.isArray(node) || this.spelled.has(keyOf(node))) return null
    for (const group of SIBLING_VARIANT_GROUPS) {
      const sites = siblingGroupSites(node, group)
      if (!sites) continue
      const found = this.siblingForGroup(node, region, sites, group)
      if (found) return found
    }
    return null
  }

  /** @param {string} op @param {number} slotI @param {string} want @param {any[]} siblings @param {number[]} target
   *  @param {any} [before] the part already placed to the left */
  placeSiblingLeaf(op, slotI, want, siblings, target, before) {
    if (this.excluded(want) || (Object.hasOwn(HOOKED_BASES, want) && this.excluded(HOOKED_BASES[want]))) return null
    if (op === '⿰' && before && Object.hasOwn(HOOKED_BASES, want)) {
      // The hook fills the corner 攵 leaves open, so the slot starts clear of the neighbour's ink at
      // the hook's height, giving up at most a tenth of its width.
      const [x0, y0, x1, y1] = target
      const [sx0, sy0, sx1, sy1] = before.source, [tx0, ty0, tx1, ty1] = before.target
      let beside = -Infinity
      for (const { light } of before.part.contours) {
        for (let i = 0; i < light.length; i += 2) {
          const y = ty0 + (light[i + 1] - sy0) * (ty1 - ty0) / Math.max(sy1 - sy0, 1)
          if (y <= y0 + 0.55 * (y1 - y0) || y >= y0 + 0.92 * (y1 - y0)) continue
          beside = Math.max(beside, tx0 + (light[i] - sx0) * (tx1 - tx0) / Math.max(sx1 - sx0, 1))
        }
      }
      const clear = beside - 0.1 * (x1 - x0)
      target = [Math.max(x0, Math.min(clear, x0 + 0.1 * (x1 - x0))), y0, x1, y1]
    }
    // Positional host cuts for 攵/文/攴 (skipped for 巳/己/已/㔾, for 夂/夊/&VR-5902-02; whose
    // font hosts frequently conflate 夂/夊/攵 such as 𣱂/後/䒘, for hooked &VR-5902-06;, and for Serif vertical 文 hosts).
    const useHost = op !== '⿻'
      && (want === '攵' || want === '文' || want === '攴')
      && !(want === '文' && op === '⿱' && this.fontStyle === 'serif')
    const cut = useHost ? this.host(op, slotI, want, siblings, target) : null
    if (cut) {
      return placed(cut.piece, cut.piece.box, fitted(cut.piece.box, target, 2.3), this.ink(cut.record.h), `host ${cut.record.h}`)
    }
    let g = this.drawnGlyph(want, true) ?? this.borrowedGlyph(want, true)
    if (want === '夊' && g && this.fontStyle === 'serif') g = suiUnhooked(g)
    if (!g) return null
    return placed(g, g.box, fitted(g.box, target, 2.3), this.ink(want), `glyph ${want}`)
  }

  /** The first of `trees` the export's sibling table cuts: its character, frame, pieces and the
   *  pieces inside each operand. False when it cuts none, null where the host lists answer
   *  instead (an export without the table, a cut it could not index), undefined while a file it needs loads.
   *  @param {any[]} trees */
  siblingCut(...trees) {
    const table = this.data.siblings?.()
    if (!table) return this.partial ? undefined : null
    let bySequence = SIBLING_INDEX.get(table)
    if (!bySequence) {
      bySequence = new Map()
      for (const [char, spellings] of Object.entries(table.hosts))
        for (const [written, host] of Object.entries(spellings)) bySequence.set(written, { char, host })
      SIBLING_INDEX.set(table, bySequence)
    }
    for (const tree of trees) {
      const found = bySequence.get(keyOf(tree))
      if (!found || this.excluded(found.char)) continue
      if (!found.host) return null
      const glyph = this.glyph(found.char)
      if (!glyph) { if (this.partial) return undefined; continue }
      const { fr, c, in: inner = {}, kv, ikv = [] } = found.host
      /** @param {number[][]} list @param {any} credited */
      const pieces = (list, credited) => list.map(indices => {
        const part = cutContours(glyph, indices)
        return credited ? kanjivgCut(part) : part
      })
      return { char: found.char, frame: fr, pieces: pieces(c, kv),
        inner: Object.fromEntries(Object.entries(inner).map(([i, list]) => [i, pieces(/** @type {number[][]} */ (list), ikv.includes(+i))])) }
    }
    return false
  }

  /** @param {any} node @param {number[]} region @param {{ path: number[], leaf: string }[]} sites @param {readonly string[]} group */
  siblingForGroup(node, region, sites, group) {
    for (const { sibTree, repl } of siblingGroupCandidates(node, sites, group)) {
      // A host's cuts are filed under its operands as characters where they have one (復 as ⿰彳复),
      // and under the twin spelling of a radical (紋 as ⿰糸文).
      const collapsed = sibTree.slice(1).map((/** @type {any} */ child) => Array.isArray(child)
        ? this.bySequence(keyOf(child)) ?? child : SIBLING_RADICAL_TWINS[child] ?? child)
      const twinTree = Object.assign([sibTree[0], ...collapsed], sibTree.note ? { note: sibTree.note } : {})
      let sibChar = null
      /** @type {any[]} */
      let rootHosts = []
      const cut = this.siblingCut(sibTree, twinTree)
      if (cut === undefined) return null
      if (cut === false) continue
      if (cut) { sibChar = cut.char; rootHosts = cut.pieces.map(() => ({ fr: cut.frame })) }
      else for (const lookupTree of keyOf(twinTree) === keyOf(sibTree) ? [sibTree] : [sibTree, twinTree]) {
        const named = this.bySequence(keyOf(lookupTree))
        if (!named || this.excluded(named)) continue
        const op = lookupTree[0]
        const found = lookupTree.slice(1).map((/** @type {any} */ child, /** @type {number} */ i) =>
          this.hostsOf(keyOf(child), this.slot(op, i), true)
            .find(r => r.h === named && r.d === 0 && r.op === op && r.fr && this.cutOf(r)))
        if (found.every(Boolean)) { sibChar = named; rootHosts = found; break }
      }
      if (!sibChar) continue
      const frame = rootHosts[0].fr
      const ink = this.ink(sibChar)
      /** @type {Map<number, { path: number[], want: string, origSib: string }[]>} */
      const byTop = new Map()
      for (let k = 0; k < sites.length; k++) {
        const list = byTop.get(sites[k].path[0]) ?? []
        list.push({ path: sites[k].path, want: sites[k].leaf, origSib: repl[k] })
        byTop.set(sites[k].path[0], list)
      }
      /** @type {any[]} */
      const placedParts = []
      let ok = true
      for (let i = 0; i < rootHosts.length; i++) {
        const piece = cut ? cut.pieces[i] : this.pieceOf(rootHosts[i])
        const entries = byTop.get(i)
        if (!entries) {
          placedParts.push(placed(piece, piece.box, mapped(piece.box, frame, region), ink, `host ${sibChar}`))
          continue
        }
        if (entries.length === 1 && entries[0].path.length === 1) {
          const { want, origSib } = entries[0]
          if (want === origSib) {
            placedParts.push(placed(piece, piece.box, mapped(piece.box, frame, region), ink, `host ${sibChar}`))
          } else {
            const suiDonor = (want === '&VR-5902-02;' && this.fontStyle === 'serif')
              ? this.hookDonor('夊') : null
            const redrawn = (origSib === '夂' && (want === '夊' || want === '&VR-5902-02;'))
              ? zhiToSui(piece, want === '&VR-5902-02;', suiDonor, this.fontStyle, node[0] === '⿱' && i ? cut ? cut.pieces[i - 1] : this.pieceOf(rootHosts[i - 1]) : null) : null
            if (redrawn) {
              placedParts.push(placed(redrawn, redrawn.box, mapped(redrawn.box, frame, region), ink, `host ${sibChar}`))
            } else {
              const target = mapped(piece.box, frame, region)
              const siblings = node.slice(1).filter((_, k) => k !== i)
              const placedLeaf = this.placeSiblingLeaf(node[0], i, want, siblings, target, i ? placedParts.at(-1) : null)
              if (!placedLeaf) { ok = false; break }
              placedParts.push(placedLeaf)
            }
          }
        } else {
          const sub = sibTree[1 + i]
          const nodeSub = node[1 + i]
          const subOp = sub[0]
          /** @type {any[]} */
          const subHosts = []
          const inner = cut?.inner[i]
          let hasSubHosts = !cut || inner?.length === sub.length - 1
          if (cut && hasSubHosts) subHosts.push(...inner)
          for (let j = 0; !cut && j < sub.length - 1; j++) {
            const subH = this.hostsOf(keyOf(sub[1 + j]), this.slot(subOp, j), true)
              .find(r => r.h === sibChar && r.d === 1 && r.op === subOp && this.cutOf(r))
            if (!subH) { hasSubHosts = false; break }
            subHosts.push(subH)
          }
          if (hasSubHosts) {
            const byJ = new Map(entries.map(e => [e.path[1], e]))
            for (let j = 0; j < subHosts.length; j++) {
              const subPiece = cut ? subHosts[j] : this.pieceOf(subHosts[j])
              const entry = byJ.get(j)
              if (!entry || entry.want === entry.origSib) {
                placedParts.push(placed(subPiece, subPiece.box, mapped(subPiece.box, frame, region), ink, `host ${sibChar}`))
              } else {
                const suiDonor = (entry.want === '&VR-5902-02;' && this.fontStyle === 'serif')
                  ? this.hookDonor('夊') : null
                const redrawn = (entry.origSib === '夂' && (entry.want === '夊' || entry.want === '&VR-5902-02;'))
                  ? zhiToSui(subPiece, entry.want === '&VR-5902-02;', suiDonor, this.fontStyle, subOp === '⿱' && j ? cut ? subHosts[j - 1] : this.pieceOf(subHosts[j - 1]) : null) : null
                if (redrawn) {
                  placedParts.push(placed(redrawn, redrawn.box, mapped(redrawn.box, frame, region), ink, `host ${sibChar}`))
                } else {
                  const target = mapped(subPiece.box, frame, region)
                  const subSiblings = nodeSub.slice(1).filter((_, k) => k !== j)
                  const placedLeaf = this.placeSiblingLeaf(nodeSub[0], j, entry.want, subSiblings, target, j ? placedParts.at(-1) : null)
                  if (!placedLeaf) { ok = false; break }
                  placedParts.push(placedLeaf)
                }
              }
            }
            if (!ok) break
          } else if (cut) {
            ok = false
            break
          } else {
            placedParts.push(...this.node(nodeSub, mapped(piece.box, frame, region)))
          }
        }
      }
      if (ok) return placedParts
    }
    return null
  }

  /** A sequence drawn whole somewhere in the font, in any place but the left or the top (`_instance`). */
  instance(node, region) {
    const C = this.C, k = keyOf(node)
    if (k.includes(EMPTY)) return null
    if (this.rowHoldsEnclosure(node)) return null
    const names = [k, ...(this.bySequence(k) ? [this.bySequence(k)] : [])]
    // A description that maps to an excluded character keeps that identity here: the plan leaves
    // it out, and its host must still not be used.
    const mapped = typeof this.rec(k)?.e === 'string' ? this.rec(k).e : null
    const redrawn = names.some(n => this.excluded(n)) || (mapped !== null && this.excluded(mapped))
    if (redrawn && !this.stroked(node)) return null
    let best = null
    const isLeaf = typeof node === 'string'
    const need = this.outlines(node), stroked = this.stroked(node)
    // 乚 cut from around a host's contents is drawn to hold them, too wide to pierce its body.
    // Only where both operands can be drawn apart; otherwise the host is all there is.
    const pierced = Array.isArray(node) && node[0] === '⿻' && !node.note && !!this.yinPierce(node.slice(1), region)
    // What a frame's uncut hosts leave (`leftFrames`) is read only where no cut serves.
    for (const [name, left] of [...names.map(n => [n, false]), ...names.map(n => [n, true])]) {
      if (left && best && !best[1].left) break
      for (const place of this.data.places(name)) {
        if (C.SIDED_PLACES.includes(place)) continue
        if (pierced && place.endsWith('0') && place[0] in this.ENCLOSE) continue
        for (const h of left ? this.leftFrames(name, place) : upTo(this.hostsOf(name, place), C.INSTANCE_HOSTS)) {
          if (underHalberd(place, h)) continue
          // A character redrawn to test takes nothing from a host built of itself (吉 from 嚞).
          if (this.excluded(h.h) || (redrawn && h.ok.some(other => names.includes(other) || other === mapped))) continue
          if (isLeaf && h.v !== 1) continue
          const cut = this.cutOf(h)
          if (stroked && cut.count !== need) continue
          if (cut.count < C.INSTANCE_KEPT * need) continue
          if (isLeaf && need && cut.count > need + (C.EXTRA_OUTLINES ?? 2)) continue
          const s = stretchOf(cut.box, region)
          // Read last: a host's grass heads load its record (`hostGrassAgrees`).
          if (s <= C.STRETCH && (!best || s < best[0]) && this.hostGrassAgrees(h, node) && this.hostErAgrees(h, node) && this.hostXiaoAgrees(h, node) && this.hostYenAgrees(h, node) && this.hostDoorAgrees(h, node)) best = [s, h]
        }
      }
    }
    if (!best) return null
    const piece = this.pieceOf(best[1])
    return placed(piece, piece.box, region.slice(), this.ink(best[1].h), `instance ${best[1].h}`)
  }

  // ---------------------------------------------------------------- overlays
  /** Overlays the export holds both pieces of, sharing an operand of comparable ink. */
  overlayTeachers(children) {
    const C = this.C, keys = children.map(keyOf)
    const teachers = []
    for (const index of [0, 1]) {
      for (const h of upTo(this.hostsOf(keys[index], `⿻${index}`), C.OVERLAY_HOSTS)) {
        if (this.excluded(h.h) || h.op !== '⿻' || h.ok.length !== 1) continue
        const other = this.hostsOf(h.ok[0], `⿻${1 - index}`).find(o => o.h === h.h && o.d === h.d && o.op === '⿻')
        if (!other) continue
        const written = index === 0 ? [keys[0], h.ok[0]] : [h.ok[0], keys[1]]
        const pieces = index === 0 ? [h, other] : [other, h]
        teachers.push({ ch: h.h, pieces, written, frame: h.fr })
      }
    }
    return teachers.filter(t => keys.every((k, j) => t.written[j] === k
      || (1 / C.OVERLAY_INK <= this.ink(k) / Math.max(this.ink(t.written[j]), 1) && this.ink(k) / Math.max(this.ink(t.written[j]), 1) <= C.OVERLAY_INK)))
  }

  /** An overlay drawn whole in another character, where KanjiVG groups exactly its components and
   *  draws its two operands across each other (`kanjivg_cuts.groups_like`): the top of 脊 in 鶺 for
   *  ⿻人⿰二二, 束 in 整 for ⿻木口. The export lists such groups under `OVERLAY_GROUPS` by their
   *  components, sorted and joined, with each component's box as KanjiVG draws it (`gb`); a group
   *  whose operands do not cross is a stack or a row of them (呆 for ⿻木口) and is passed over. The
   *  one needing the least stretch is taken, if within `STRETCH`. Null where the export lists none.
   *  @param {(string | any[])[]} children @param {number[]} region */
  overlayGroup(children, region) {
    const C = this.C
    // Drawn part by part, an overlay keeps a piece for each operand, as `node` keeps off `instance`.
    if (!this.hosted || this.separate || !C.OVERLAY_GROUPS || this.spelled.has(keyOf(['⿻', ...children]))) return null
    /** @param {string | any[]} node @returns {string[]} */
    const leaves = node => typeof node === 'string' ? [node] : node.slice(1).flatMap(leaves)
    const sides = children.map(child => new Set(leaves(child)))
    const parts = children.flatMap(leaves)
    // A group is listed by components of one character each, in code point order.
    if (parts.length < 2 || parts.some(part => [...part].length !== 1)) return null
    const key = parts.sort((a, b) => (a.codePointAt(0) ?? 0) - (b.codePointAt(0) ?? 0)).join('')
    // An operand's box is the union of its components' boxes and the two operands cross where those
    // boxes overlap by `OVERLAY_CROSS` of the smaller both ways. An export before `gb` gives each
    // outline instead, and an operand holds the outlines carrying its components' strokes alone; a
    // font may fuse those outlines, so the component boxes are read when the export carries them.
    // It cannot be told for a component both operands name, or a side with no box of its own.
    const across = h => {
      if (children.length !== 2 || [...sides[0]].some(name => sides[1].has(name))) return true
      const componentBoxes = Array.isArray(h.gb) && h.gb.length === h.gn.length
      const contours = componentBoxes ? null : this.pieceOf(h).contours, boxes = []
      for (const side of sides) {
        const own = componentBoxes
          ? h.gn.flatMap((name, i) => side.has(name) ? [h.gb[i]] : [])
          : contours.filter((_, k) => h.gc[k].every(n => side.has(h.gn[n]))).map(contour => pointsBox(contour.light))
        if (!own.length) return true
        boxes.push(union(own))
      }
      const [a, b] = boxes
      return [0, 1].every(axis => Math.min(a[axis + 2], b[axis + 2]) - Math.max(a[axis], b[axis])
        >= C.OVERLAY_CROSS * Math.min(a[axis + 2] - a[axis], b[axis + 2] - b[axis]))
    }
    let best = null
    for (const h of this.hostsOf(key, C.OVERLAY_GROUPS)) {
      if (this.excluded(h.h) || !across(h)) continue
      const stretch = stretchOf(this.cutOf(h).box, region)
      if (!best || stretch < best[0]) best = [stretch, h]
    }
    if (!best || best[0] > C.STRETCH) return null
    const piece = this.pieceOf(best[1])
    return placed(piece, piece.box, region.slice(), this.ink(best[1].h), `instance ${best[1].h}`)
  }

  /** A row flanks the upright of 土 or 士 above its crossbar, as in 坐. */
  earthRow(row, base) {
    if (base !== '土' && base !== '士') return null
    if (Array.isArray(row)) return row[0] === '⿰' ? row : null
    const sequence = this.sequenceOf(row) ?? (row === '丷' ? '⿰丶㇒' : '')
    if (!sequence.startsWith('⿰')) return null
    try { return this.parse(sequence) } catch { return null }
  }

  /** Horizontal bar bands and upper stem edges of a 土/士 outline from its rasterized ink. */
  earthBands(part, size = 64, master = 'light') {
    const box = master === 'light' ? part.box : union(part.contours.map(c => pointsBox(c[master])))
    const [x0, y0, x1, y1] = box, w = x1 - x0, h = y1 - y0
    if (!(w > 0 && h > 0)) return null
    const mask = fill(rings(part.contours, part.contours.map(c => c[master]), 8), size, box)
    const spans = []
    for (let row = 0; row < size; row++) {
      let lo = size, hi = -1
      for (let col = 0; col < size; col++) {
        if (mask[row * size + col]) { if (col < lo) lo = col; hi = col }
      }
      spans.push(hi >= lo ? [lo, hi] : null)
    }
    // Contiguous wide horizontal bar runs (from bottom to top: bottom base bar, then middle crossbar).
    const runs = []
    let start = -1
    for (let row = size - 1; row >= 0; row--) {
      const s = spans[row]
      const wide = s && (s[1] - s[0] + 1) >= size * 0.45
      if (wide && start < 0) start = row
      else if (!wide && start >= 0) { runs.push([start, row + 1]); start = -1 }
    }
    if (start >= 0) runs.push([start, 0])
    if (runs.length < 2) return null
    const yOf = row => y1 - row * h / size
    const botBar = [yOf(runs[0][0] + 1), yOf(runs[0][1])]
    const midBar = [yOf(runs[1][0] + 1), yOf(runs[1][1])]
    // Measure the upper vertical stem horizontal span across the middle of the upper stem
    // (well above any upward-slanted crossbar tip and below top brush flares) using medians.
    const topRow = Math.max(0, runs[1][1] - 2)
    const los = [], his = []
    for (let row = Math.floor(topRow * 0.15); row < Math.ceil(topRow * 0.68); row++) {
      const s = spans[row]
      if (!s || (s[1] - s[0] + 1) >= size * 0.35) continue
      los.push(s[0])
      his.push(s[1])
    }
    const med = arr => { arr.sort((a, b) => a - b); return arr[arr.length >> 1] }
    const stemX = los.length
      ? [x0 + med(los) * w / size, x0 + (med(his) + 1) * w / size]
      : [x0 + w * 0.44, x0 + w * 0.56]
    return { box, botBar, midBar, stemX, crossNorm: ((midBar[0] + midBar[1]) / 2 - y0) / h }
  }

  /** Lower the middle crossbar of standalone 土 or 士 to 坐's level while keeping both bars' native thickness. */
  lowerEarthBar(part, targetNorm) {
    const mapperFor = master => {
      const bands = this.earthBands(part, 64, master)
      if (!bands || bands.crossNorm <= targetNorm + 0.06) return null
      const [, y0, , y1] = bands.box, h = y1 - y0
      const [, botTop] = bands.botBar, [midBot, midTop] = bands.midBar
      const barH = midTop - midBot
      const newMidBot = Math.max(botTop + h * 0.08, y0 + targetNorm * h - barH / 2)
      const newMidTop = newMidBot + barH
      if (newMidBot >= midBot - h * 0.02) return null
      const knots = [[y0, y0], [botTop, botTop], [midBot, newMidBot], [midTop, newMidTop], [y1, y1]]
      return y => {
        if (y <= knots[0][0] || y >= knots.at(-1)[0]) return y
        for (let i = 0; i < knots.length - 1; i++) {
          const [a0, b0] = knots[i], [a1, b1] = knots[i + 1]
          if (y <= a1) return a1 === a0 ? b0 : b0 + (y - a0) * (b1 - b0) / (a1 - a0)
        }
        return y
      }
    }
    const mapLight = mapperFor('light')
    if (!mapLight) return part
    const mapHeavy = mapperFor('heavy') ?? mapLight
    const warp = (pts, mapY) => {
      const out = new Float64Array(pts.length)
      for (let i = 0; i < pts.length; i += 2) { out[i] = pts[i]; out[i + 1] = mapY(pts[i + 1]) }
      return out
    }
    const out = makePart(part.contours.map(c => ({
      ...c,
      light: warp(c.light, mapLight),
      heavy: c.heavy === c.light ? warp(c.light, mapLight) : warp(c.heavy, mapHeavy),
    })), null, part.reverse)
    if (part.strokes) out.strokes = part.strokes
    return out
  }

  /** Designer-drawn low-crossbar 土 and flanking room proportions measured directly from native 坐. */
  earthReference() {
    if (this.excluded('坐')) return null
    const zuo = this.glyph('坐')
    if (!zuo || zuo.contours.length < 3) return null
    const [gx0, , gx1] = zuo.box, midX = (gx0 + gx1) / 2
    const tuIndices = [], leftBoxes = [], rightBoxes = []
    zuo.contours.forEach((c, i) => {
      const b = pointsBox(c.light)
      if (b[0] < midX && b[2] > midX) tuIndices.push(i)
      else if (b[2] <= midX) leftBoxes.push(b)
      else if (b[0] >= midX) rightBoxes.push(b)
    })
    if (!tuIndices.length || !leftBoxes.length || !rightBoxes.length) return null
    const tuPart = cutContours(zuo, tuIndices), [tx0, ty0, tx1, ty1] = tuPart.box
    const tw = tx1 - tx0, th = ty1 - ty0
    if (!(tw > 0 && th > 0)) return null
    const bands = this.earthBands(tuPart)
    if (!bands) return null
    const lb = union(leftBoxes), rb = union(rightBoxes)
    const norm = b => [(b[0] - tx0) / tw, (b[1] - ty0) / th, (b[2] - tx0) / tw, (b[3] - ty0) / th]
    const ln = norm(lb), rn = norm(rb)
    // Symmetrize vertical span so rectangular operands sit level across the stem,
    // keeping slight outer margins consistent with 坐/座/𡋑.
    const y0 = Math.max(ln[1], rn[1]), y1 = Math.min(0.92, (ln[3] + rn[3]) / 2)
    return {
      tuPart,
      crossNorm: bands.crossNorm,
      leftNorm: [Math.max(0.04, ln[0]), y0, ln[2], y1],
      rightNorm: [rn[0], y0, Math.min(0.96, rn[2]), y1],
    }
  }

  earthRooms(base, region) {
    const glyph = !this.excluded(base) && this.glyph(base)
    if (!glyph) return null
    const ref = this.earthReference()
    const fromZuo = base === '土' && Boolean(ref)
    const basePart = fromZuo ? ref.tuPart : this.lowerEarthBar(glyph, ref?.crossNorm ?? 0.30)
    const frame = this.place(basePart, region, this.ink(fromZuo ? '坐' : base), fromZuo ? '土 from 坐' : `glyph ${base}`)
    const bands = this.earthBands(basePart)
    const box = coords => mapped(coords, [0, 0, 1, 1], frame.target)
    if (bands) {
      const [bx0, by0, bx1, by1] = basePart.box, bw = bx1 - bx0, bh = by1 - by0
      const stemL = (bands.stemX[0] - bx0) / bw, stemR = (bands.stemX[1] - bx0) / bw
      const midTop = (bands.midBar[1] - by0) / bh
      const gapX = 0.042, gapY = 0.055
      const ln = ref ? ref.leftNorm : [0.02, Math.max(0.42, midTop + gapY), Math.min(0.41, stemL - gapX), 0.91]
      const rn = ref ? ref.rightNorm : [Math.max(0.57, stemR + gapX), Math.max(0.42, midTop + gapY), 0.96, 0.91]
      const left = box([ln[0], Math.max(ln[1], midTop + gapY), Math.min(ln[2], stemL - gapX), ln[3]])
      const right = box([Math.max(rn[0], stemR + gapX), Math.max(rn[1], midTop + gapY), rn[2], rn[3]])
      if (left[2] > left[0] && right[2] > right[0] && left[3] > left[1] && right[3] > right[1] && left[2] <= right[0]) {
        return { frame, rooms: [left, right] }
      }
    }
    // Fallback when a stylized outline has no clear two-bar split.
    const halves = [box([0, 0.25, 0.64, 1]), box([0.36, 0.25, 1, 1])]
    const rooms = halves.map((half, i) => this.roomFromInk(i ? '⿺' : '⿽', [frame], half))
    return rooms.every(Boolean) && rooms[0][2] <= rooms[1][0] ? { frame, rooms } : null
  }

  /** Flanking paired dots for 丷 over 土/士, cut from native 半/米/丷 with aspect preserved. */
  earthDots(rooms, frame) {
    const frameH = frame.target[3] - frame.target[1]
    for (const ch of ['半', '米', '丷']) {
      if (this.excluded(ch)) continue
      const g = this.glyph(ch)
      if (!g || g.contours.length < 2) continue
      const [gx0, gy0, gx1, gy1] = g.box, midX = (gx0 + gx1) / 2, midY = (gy0 + gy1) / 2
      const leftIdx = [], rightIdx = []
      g.contours.forEach((c, i) => {
        const b = pointsBox(c.light)
        if (ch !== '丷' && b[1] <= midY) return
        if (b[2] <= midX) leftIdx.push(i)
        else if (b[0] >= midX) rightIdx.push(i)
      })
      if (!leftIdx.length || !rightIdx.length) continue
      const parts = [cutContours(g, leftIdx), cutContours(g, rightIdx)]
      const donorH = Math.max(gy1 - gy0, 1)
      // Shared uniform scale preserves the designer's left/right stroke balance and aspect ratio.
      const maxScale = (ch === '丷' ? 1.15 : 1.85) * (frameH / donorH)
      const scale = Math.min(maxScale, ...parts.map((p, i) => {
        const pw = Math.max(p.box[2] - p.box[0], 1), ph = Math.max(p.box[3] - p.box[1], 1)
        const rw = rooms[i][2] - rooms[i][0], rh = rooms[i][3] - rooms[i][1]
        return Math.min((rw * 0.85) / pw, (rh * 0.76) / ph)
      }))
      if (!(scale > 0)) continue
      const placedDots = parts.map((p, i) => {
        const tw = (p.box[2] - p.box[0]) * scale, th = (p.box[3] - p.box[1]) * scale
        const cx = (rooms[i][0] + rooms[i][2]) / 2, cy = (rooms[i][1] + rooms[i][3]) / 2
        return placed(p, p.box, [cx - tw / 2, cy - th / 2, cx + tw / 2, cy + th / 2], this.ink(ch), `丷 from ${ch}`)
      })
      placedDots[1].sameLeaf = true
      return placedDots
    }
    return null
  }

  earthCorners(children, region) {
    const [row, base] = children, pair = this.earthRow(row, base)
    const layout = pair && this.earthRooms(base, region)
    if (!layout) return null
    const { frame, rooms } = layout
    if (row === '丷') {
      const dots = this.earthDots(rooms, frame)
      if (dots) return [...dots, frame]
    }
    try {
      const corners = pair.slice(1).flatMap((child, i) => {
        // Some exports carry the short left-fall in 丷 under 丿.
        if (row === '丷' && child === '㇒' && !this.glyph(child) && !this.excluded('丿') && this.glyph('丿')) child = '丿'
        return this.node(child, rooms[i])
      })
      if (typeof row === 'string') for (const piece of corners.slice(1)) piece.sameLeaf = true
      return [...corners, frame]
    } catch (error) {
      // A compact row may still have its own glyph when a constituent is unavailable.
      if (typeof row === 'string' && error instanceof LookupError) return null
      throw error
    }
  }

  /** The repetition mark in 日本的汉字 (2019), p. 95, has two turns offset vertically
   *  by three tenths of the total ink height. Their opposed diagonals cross once. */
  doubleTurnParts(node, region) {
    if (!Array.isArray(node) || node.note || node[0] !== '⿻' || node[1] !== '𡿨' || node[2] !== '𡿨') return null
    const parts = this.overlay(node.slice(1), region)
    if (parts.length !== 2 || parts.some(p => p.origin !== 'glyph 𡿨')) return null
    if (parts[0].target.some((v, i) => v !== parts[1].target[i])) return null
    if (!this.partial && this.weighted) this.balance(parts)
    if (!this.partial && this.staticFace) this.staticBalance(parts)
    const ink = union(groupRings(parts, 24).map(pointsBox))
    const [left, bottom, right, top] = ink
    const offset = (top - bottom) * 0.30
    const rows = [[left, bottom + offset, right, top], [left, bottom, right, top - offset]]
    return parts.map((part, i) => ({ ...part, target: mapped(part.target, ink, rows[i]), fixed: true }))
  }

  /** Normalized horizontal center of 乚's vertical stem inside its own bounding box. */
  yinStemShare(part, size = 48) {
    const [x0, y0, x1, y1] = part.box
    if (!(x1 > x0 && y1 > y0)) return 0.10
    const mask = fill(rings(part.contours, part.contours.map(c => c.light), 8), size, part.box)
    const centers = []
    for (let row = Math.floor(size * 0.25); row < Math.ceil(size * 0.55); row++) {
      let lo = -1, hi = -1
      for (let col = 0; col < size; col++) {
        if (mask[row * size + col]) {
          if (lo < 0) lo = col
          hi = col
        } else if (lo >= 0) {
          break
        }
      }
      if (lo >= 0) centers.push((lo + hi + 1) / (2 * size))
    }
    if (!centers.length) return 0.10
    centers.sort((a, b) => a - b)
    const mid = centers[Math.floor(centers.length / 2)]
    return Math.max(0.04, Math.min(0.30, mid))
  }

  /** Whether the face holds the own glyph of every character in `node`.
   *  @param {any} node @returns {boolean} */
  hasGlyphs(node) {
    return Array.isArray(node) ? node.slice(1).every(kid => this.hasGlyphs(kid)) : Boolean(this.glyph(node))
  }

  /** Whether `node` is 乚 through such a body, in either order. */
  isYinPierced(node) {
    if (!Array.isArray(node) || node[0] !== '⿻' || node.length !== 3 || node.note) return false
    return node[1] === '乚' ? this.isYinPierceBody(node[2]) : node[2] === '乚' && this.isYinPierceBody(node[1])
  }

  /** Whether `body` is a component, frame, or vertical stack pierced down the center by 乚. */
  isYinPierceBody(body) {
    if (typeof body === 'string') return yinPierceLeaf(body)
    if (!Array.isArray(body) || body.length < 3) return false
    const [op, ...kids] = body
    if (yinPierceHolds(body, false)) return false
    if (op === '⿱' || op === '⿳') return kids.some(k => yinPierceHolds(k, true))
    return YIN_PIERCE_ENCLOSURES.has(op) && yinPierceHolds(kids[0], true)
  }

  /** Whether `box` sits at the top of the middle column of 彳 and 攵 being drawn. */
  atHuiTop(box) {
    const column = this.huiColumn
    return Boolean(column) && Math.abs(box[3] - column[3]) < 1 && box[0] > column[0] - 1 && box[2] < column[2] + 1
  }

  /** Whether `box` sits at the bottom of a left-facing column (⿰ or ⿲ first operand). */
  atLeftColumnFoot(box) {
    const column = this.leftColumn
    if (!column) return false
    const h = Math.max(column[3] - column[1], 1)
    return box[1] <= column[1] + 0.15 * h && box[3] < column[3] - 0.15 * h
      && box[0] >= column[0] - 20 && box[2] <= column[2] + 20
  }

  /** 山 placed in `box` from the first of `HUI_KIN` whose glyph draws its 凵 as one outline in the
   *  top of its middle column, kept to its own proportions and at most its own size, or null. */
  kindredShan(box) {
    for (const ch of HUI_KIN) {
      if (this.excluded(ch)) continue
      const glyph = this.drawnGlyph(ch, true)
      if (!glyph) continue
      const [x0, y0, x1, y1] = glyph.box, w = x1 - x0, h = y1 - y0
      if (!(w > 0 && h > 0)) continue
      const base = glyph.contours.filter(c => {
        const b = pointsBox(c.light)
        return b[0] > x0 + 0.22 * w && b[2] < x0 + 0.70 * w && b[2] - b[0] > 0.2 * w && b[1] > y0 + 0.5 * h && b[3] > y0 + 0.9 * h
      })
      if (base.length !== 1) continue
      // A face may draw 山's middle upright apart from its 凵: any outline standing inside the 凵's
      // span and above its foot belongs to it.
      const [bx0, by0, bx1] = pointsBox(base[0].light), tol = 0.02 * w
      const shan = glyph.contours.filter(c => {
        if (c === base[0]) return true
        const b = pointsBox(c.light)
        return b[0] > bx0 - tol && b[2] < bx1 + tol && b[1] > by0 - tol && b[3] > y0 + 0.75 * h
      })
      const part = derived(glyph, shan)
      // One scale on both axes, never above the kin's own: a short, wide box (beside 亍) would
      // otherwise widen its uprights. It stays centred and seated on the part below.
      const [px0, py0, px1, py1] = part.box
      const scale = Math.min(1, (box[2] - box[0]) / (px1 - px0), (box[3] - box[1]) / (py1 - py0))
      const cx = (box[0] + box[2]) / 2, half = (px1 - px0) * scale / 2
      const room = [cx - half, box[1], cx + half, box[1] + (py1 - py0) * scale]
      return placed(part, part.box, room, this.ink('山'), `host ${ch}`)
    }
    return null
  }

  /**
   * Draw ⿲彳⿱山糸攵 (and ⿰彳⿰⿱山糸攵) from native 徽's own 彳, 山, 糸 and 攵, leaving out its 一.
   * Both side columns stay exactly where 徽 has them; 山 and 糸 grow into the bar's room until they meet.
   * Another left part (女 in 𪦩) is drawn as it is elsewhere into the room of 徽's 彳, and another
   * right part (力 in ⿲彳⿱山糸力) into the room of its 攵.
   */
  huiFrame(node, region) {
    if (!Array.isArray(node) || node.note || this.partial) return null
    const [side, end] = huiSides(node) ?? [null, null]
    if (!side && !end && !HUI_NO_BAR_KEYS.has(keyOf(node))) return null
    if (['徽', '山', '糸'].some(ch => this.excluded(ch))) return null
    if (['山', '糸'].some(ch => this.forced(ch))) return null
    if (!side && (this.excluded('彳') || this.forced('彳'))) return null
    if (!end && (this.excluded('攵') || this.forced('攵'))) return null
    const hui = this.drawnGlyph('徽', true)
    if (!hui) return null
    const groups = huiParts(hui, this.rec('徽')?.G)
    if (!groups) return null
    const [chi, shan, si, pu] = groups.map(contours => derived(hui, contours))
    const ink = this.ink('徽')
    const place = (part, box = part.box) => ({ ...placed(part, part.box, mapped(box, hui.box, region), ink, 'host 徽'), fixed: true })
    const shanBox = shan.box.slice(), siBox = si.box.slice()
    const close = Math.max(0, shanBox[1] - siBox[3])
    shanBox[1] -= close * 0.38
    siBox[3] += close * 0.62
    const parts = [place(chi), place(shan, shanBox), place(si, siBox), place(pu)]
    let left = null
    if (side) {
      // 徽's 糸 tucks under the narrow top of 彳, which a full-height part may reach into: it is
      // narrowed from the right, at its own height, until its ink no longer meets 山 or 糸.
      const room = mapped(chi.box, hui.box, region), step = 0.03 * (room[2] - room[0])
      const gap = 0.15 * this.stem0[0][0]
      for (let k = 0, right = room[2]; k < 8; k++, right -= step) {
        left = this.huiSidePart(side, room, right)
        if (!clashes(left, [parts[1], parts[2]], region, gap)) break
      }
    }
    let right = null
    if (end) {
      // 糸's last dot may reach under the top of 攵's room: the part there is narrowed from the
      // left until its ink no longer meets 山 or 糸.
      const room = mapped(pu.box, hui.box, region), step = 0.03 * (room[2] - room[0])
      const gap = 0.15 * this.stem0[0][0]
      const found = this.host('⿰', 1, end, ['彳'], room)
      const target = found && fitted(found.piece.box, room, this.C.STRETCH)
      // 攵 stands the full height of 徽: a cut that would leave much of that room empty (the short
      // top form of 夂), or one still meeting 山 or 糸 once narrowed, leaves the row to be laid out
      // as any other.
      if (!target || target[3] - target[1] < 0.8 * (room[3] - room[1])) return null
      for (let k = 0; k < 8 && !right; k++) {
        const at = [Math.max(target[0], room[0] + k * step), target[1], target[2], target[3]]
        const part = [placed(found.piece, found.piece.box, at, this.ink(found.record.h), `host ${found.record.h}`)]
        if (!clashes(part, [parts[1], parts[2]], region, gap)) right = part
      }
      if (!right) return null
    }
    // Growing taller thickens 山's and 糸's level strokes by the same factor. Weigh each back by
    // as much, solving for the weight at which the measured level stroke is back to its own.
    const reach = 3 * this.stem0[1][0]
    for (const part of [parts[1], parts[2]]) {
      const taller = scaleOf(part)[1] / scaleOf(parts[0])[1]
      if (!(taller > 1)) continue
      const at = weight => { part.weight = [0, weight]; return levelStroke(part, reach) - aim }
      const aim = levelStroke(part, reach) / taller
      // Secant steps from no weight and half the lightest, held within the weights a part may take.
      let [a, fa] = [0, at(0)], [b, fb] = [-0.5 * growthDirection(part), at(-0.5 * growthDirection(part))]
      for (let step = 0; step < 3 && fb !== fa && Math.abs(fb) > 0.5; step++) {
        const next = Math.max(-0.6, Math.min(0.6, b - fb * (b - a) / (fb - fa)))
        ;[a, fa, b, fb] = [b, fb, next, at(next)]
      }
      part.weight = [0, Math.abs(fb) < Math.abs(fa) ? b : a]
    }
    return [...(left ?? [parts[0]]), parts[1], parts[2], ...(right ?? [parts[3]])]
  }

  /** `side` in the room of 徽's 彳, ending at `right`: cut from a character that draws it on the
   *  left, else as it is drawn alone. */
  huiSidePart(side, room, right = room[2]) {
    const found = this.host('⿰', 0, side, ['攵'], room)
    if (!found) return this.node(side, [room[0], room[1], right, room[3]])
    const target = fitted(found.piece.box, room, this.C.STRETCH)
    target[2] = Math.min(target[2], right)
    return [placed(found.piece, found.piece.box, target, this.ink(found.record.h), `host ${found.record.h}`)]
  }

  /** Draw ⿴行个 and ⿲彳个亍 using 銜's 彳/亍 frame tightened for sparse 个, centering both
   *  the wide roof (~42% width) and 丨 stem on the visual midpoint between 彳 and 亍's uprights
   *  with a tight ~0.65-stem-width roof-to-stem gap (#616). */
  xingGe(node, region) {
    if (!Array.isArray(node) || node.note || this.partial) return null
    const op = node[0], children = node.slice(1)
    const isEnclose = op === '⿴' && children.length === 2 && children[0] === '行' && children[1] === '个'
    const isRow = op === '⿲' && children.length === 3 && children[0] === '彳' && children[1] === '个' && children[2] === '亍'
    if (!isEnclose && !isRow) return null
    if (this.excluded('銜') || this.forced('行') || this.forced('彳') || this.forced('亍') || this.forced('个')) return null
    const xian = this.drawnGlyph('銜', true)
    const xianRec = this.rec('銜')
    const ge = this.drawnGlyph('个', true)
    if (!xian || !ge || ge.contours.length !== 2) return null
    const [gx0, gy0, gx1, gy1] = xian.box, gw = gx1 - gx0, gh = gy1 - gy0
    if (!(gw > 0 && gh > 0)) return null
    const leftC = [], rightC = [], midTopC = []
    for (const c of xian.contours) {
      const b = pointsBox(c.light), cx = (b[0] + b[2]) / 2
      if (cx < gx0 + 0.30 * gw) leftC.push(c)
      else if (cx > gx0 + 0.72 * gw) rightC.push(c)
      else if (b[3] > gy1 - 0.15 * gh && b[1] > gy0 + 0.45 * gh) midTopC.push(c)
    }
    // Faces where 銜's 金 is one merged contour: slice its native 𠆢 roof by digest-pinned section.
    if (!midTopC.length && xianRec?.G?.p) {
      const xianSections = {
        // woodblock
        '04e96f87adb33ca9272c1450182414f8f381b4cb5afeaae1a28eae4c9247bca7': [3, 14, 24],
        // fangsong
        '664813ebe3534372213659cbf5555fe724415a1ca4aa87b964e8cc05a9aecd23': [0, 16, 39],
        // pen-writing
        '35012536b51b0ac2e38ae8e11fecdad1616ede4a8705849ed54f843dca769660': [1, 26, 39],
        // regular
        '8fd21fd081d695dd66290f506b3851fd298f64d153e8c8d4e5c9eaac7f5faba4': [0, 79, 122],
      }
      const sec = xianSections[outlineDigest(xianRec.G.p)]
      if (sec) midTopC.push(contourSections(xian.contours, sec))
    }
    if (!leftC.length || !rightC.length) return null
    const leftPart = derived(xian, leftC), rightPart = derived(xian, rightC)
    const xianInk = this.ink('銜'), geInk = this.ink('个')
    // Gently tighten 銜's wide outer frame (built for bulky 金) by ~2.5% per side so sparse 个
    // sits in balanced white channels rather than a hollow cavity.
    const pull = 0.025 * gw
    const lBox = [leftPart.box[0] + pull, leftPart.box[1], leftPart.box[2] + pull, leftPart.box[3]]
    const rBox = [rightPart.box[0] - pull, rightPart.box[1], rightPart.box[2] - pull, rightPart.box[3]]
    const leftPlaced = { ...placed(leftPart, leftPart.box, mapped(lBox, xian.box, region), xianInk, 'host 銜'), fixed: true }
    const rightPlaced = { ...placed(rightPart, rightPart.box, mapped(rBox, xian.box, region), xianInk, 'host 銜'), fixed: true }
    const outerParts = [leftPlaced, rightPlaced]

    // Measure the true visual midpoint between 彳's lower upright and 亍's lower upright so the
    // left and right lower white channels are equal across every face.
    const [rx0, ry0, rx1, ry1] = region, rw = rx1 - rx0, rh = ry1 - ry0
    const bandLo = ry0 + 0.18 * rh, bandHi = ry0 + 0.48 * rh
    let leftUprightR = -Infinity, rightUprightL = Infinity
    for (const ring of groupRings([leftPlaced])) {
      for (let i = 0; i < ring.length; i += 2) {
        if (ring[i + 1] >= bandLo && ring[i + 1] <= bandHi && ring[i] > leftUprightR) leftUprightR = ring[i]
      }
    }
    for (const ring of groupRings([rightPlaced])) {
      for (let i = 0; i < ring.length; i += 2) {
        if (ring[i + 1] >= bandLo && ring[i + 1] <= bandHi && ring[i] < rightUprightL) rightUprightL = ring[i]
      }
    }
    const midX = Number.isFinite(leftUprightR) && Number.isFinite(rightUprightL) && rightUprightL > leftUprightR
      ? (leftUprightR + rightUprightL) / 2
      : rx0 + 0.50 * rw

    const geBoxes = ge.contours.map(c => pointsBox(c.light))
    const roofIdx = (geBoxes[0][2] - geBoxes[0][0]) > (geBoxes[1][2] - geBoxes[1][0]) ? 0 : 1
    const stemIdx = 1 - roofIdx
    const geRoofPart = derived(ge, [ge.contours[roofIdx]])
    const geStemPart = derived(ge, [ge.contours[stemIdx]])
    const stemW = geBoxes[stemIdx][2] - geBoxes[stemIdx][0]
    const wantStemW = stemW * (rw / gw) * 0.96

    let roofPlaced
    if (midTopC.length) {
      // Sans and Serif: reuse 銜's native 𠆢 contours, centered on midX and shifted slightly if
      // needed to keep clean contour clearance from 彳 and 亍.
      const roofPart = derived(xian, midTopC)
      const natBox = mapped(roofPart.box, xian.box, region)
      const natW = natBox[2] - natBox[0], natH = natBox[3] - natBox[1]
      const topY = natBox[3] - 0.12 * natH
      let topMinX = Infinity, topMaxX = -Infinity
      for (const ring of groupRings([placed(roofPart, roofPart.box, natBox, xianInk, 'host 銜')])) {
        for (let i = 0; i < ring.length; i += 2) {
          if (ring[i + 1] >= topY) {
            if (ring[i] < topMinX) topMinX = ring[i]
            if (ring[i] > topMaxX) topMaxX = ring[i]
          }
        }
      }
      const natApexX = Number.isFinite(topMinX) ? (topMinX + topMaxX) / 2 : (natBox[0] + natBox[2]) / 2
      const baseShift = midX - natApexX
      for (const scale of [1.0, 0.96, 0.92, 0.88]) {
        const w = natW * scale
        const x0 = natBox[0] + baseShift + (natW - w) / 2
        const cand = { ...placed(roofPart, roofPart.box, [x0, natBox[1], x0 + w, natBox[3]], xianInk, 'host 銜'), fixed: true }
        roofPlaced = cand
        if (this.collide(outerParts, [cand], this.face, 256) === 0) break
      }
    } else {
      // Woodblock, Fangsong, Pen-writing, Regular: open 个's own 人 roof across ~42% width
      // centered on midX, narrowing slightly if needed for clean contour clearance.
      const roofH = 0.34 * rh
      for (const frac of [0.43, 0.41, 0.39, 0.37, 0.35]) {
        const w = frac * rw
        const box = [midX - w / 2, ry1 - roofH, midX + w / 2, ry1]
        const cand = { ...this.place(geRoofPart, box, geInk, 'glyph 个'), fixed: true }
        roofPlaced = cand
        if (this.collide(outerParts, [cand], this.face, 256) === 0) break
      }
    }

    // Tuck the 丨 stem up into the roof interior with a tight ~0.65-stem-width clearance below
    // the local roof underside, and end its foot slightly above 彳/亍 (~96% down).
    const rRings = groupRings([roofPlaced])
    const bandL = midX - wantStemW * 0.55, bandR = midX + wantStemW * 0.55
    let underY = ry1 - 0.16 * rh
    for (const ring of rRings) {
      for (let i = 0; i < ring.length; i += 2) {
        if (ring[i] >= bandL && ring[i] <= bandR && ring[i + 1] < underY) underY = ring[i + 1]
      }
    }
    const stemTop = underY - 0.65 * wantStemW
    const stemBottom = ry0 + 0.04 * rh
    const stemTarget = [midX - wantStemW / 2, stemBottom, midX + wantStemW / 2, stemTop]
    const stemPlaced = { ...this.place(geStemPart, stemTarget, geInk, 'glyph 个'), fixed: true }

    const groups = isEnclose
      ? [[leftPlaced, rightPlaced], [roofPlaced, stemPlaced]]
      : [[leftPlaced], [roofPlaced, stemPlaced], [rightPlaced]]
    return this.flatten(groups)
  }

  /** Target boxes for 丄 piercing 𬺣 (⿱口一) so the lower half forms 土 (口 + upper bar from 𬺣
   *  pierced by 丄's full-height vertical stem and wider bottom bar, as in zi.tools ⿱艹⿻丄𬺣). */
  shangPierceBoxes(children, region) {
    if (children.length !== 2) return null
    const shangIdx = children[0] === '丄' ? 0 : children[1] === '丄' ? 1 : -1
    if (shangIdx < 0) return null
    const body = children[1 - shangIdx]
    if (body !== '𬺣' && keyOf(body) !== '⿱口一') return null
    const shangNorm = [0.00, 0.00, 1.00, 1.00]
    const bodyNorm = [0.12, 0.20, 0.88, 0.85]
    const norms = shangIdx === 0 ? [shangNorm, bodyNorm] : [bodyNorm, shangNorm]
    return norms.map(norm => mapped(norm, [0, 0, 1, 1], region))
  }

  /** Draws ⿻丄𬺣 (and symmetric ⿻𬺣丄 / ⿻丄⿱口一) with 丄 piercing from top to bottom to form 土. */
  shangPierce(children, region) {
    const boxes = this.shangPierceBoxes(children, region)
    if (!boxes) return null
    const shangIdx = children[0] === '丄' ? 0 : 1
    const groups = children.map((child, i) => this.node(child, boxes[i]))
    // When 𬺣 expands to ⿱口一, narrow-host 口 (e.g. Fangsong 逞, Pen-writing 只) pinches the box
    // relative to 一 below it; widen 口 to match native 𬺣 proportions and centre it on 丄.
    const shangInk = inkBounds(groups[shangIdx])
    const body = groups[1 - shangIdx]
    if (body.length === 2 && shangInk.every(Number.isFinite)) {
      const topInk = inkBounds([body[0]]), barInk = inkBounds([body[1]])
      const barW = barInk[2] - barInk[0], topW = topInk[2] - topInk[0]
      const wantW = Math.max(topW, 0.84 * barW)
      const cx = (shangInk[0] + shangInk[2]) / 2
      if (barW > 0 && topW > 0 && (wantW > topW + 1 || Math.abs((topInk[0] + topInk[2]) / 2 - cx) > 2)) {
        const to = [cx - wantW / 2, topInk[1], cx + wantW / 2, topInk[3]]
        body[0].target = targetFor(body[0], mapped(drawnBox(body[0]), topInk, to))
      }
    }
    return this.flatten(groups)
  }

  /** Target boxes for ⿵冂⿱丄X (such as ⿵冂⿱丄乂) where 丄's vertical stem penetrates
   *  upward through 冂's top horizontal bar while 丄's crossbar and X sit inside 冂's cavity. */
  shangJiongPenetrateBoxes(children, region) {
    if (children.length !== 2 || children[0] !== '冂') return null
    const inner = children[1]
    if (!Array.isArray(inner) || inner[0] !== '⿱' || inner.length !== 3 || inner[1] !== '丄' || inner.note) return null
    const jiongBox = mapped([0.00, 0.00, 1.00, 0.85], [0, 0, 1, 1], region)
    let opening = mapped([0.18, 0.08, 0.82, 0.82], [0, 0, 1, 1], jiongBox)
    if (!this.excluded('冂') && this.glyph('冂')) {
      const outer = this.node('冂', jiongBox)
      opening = this.roomFromInk('⿵', outer, jiongBox) ?? opening
    }
    const [ox0, oy0, ox1, oy1] = opening
    const oh = Math.max(oy1 - oy0, 1)
    const midY = oy0 + 0.56 * oh
    let shangBox = [ox0, midY, ox1, region[3]]
    let shangBottom = midY
    if (!this.excluded('丄') && this.glyph('丄')) {
      const shang = this.node('丄', shangBox)
      const shangInk = inkBounds(shang)
      if (shangInk.every(Number.isFinite)) {
        const dy = shangInk[3] < region[3] - 1 ? region[3] - shangInk[3] : 0
        shangBox = [shangInk[0], shangInk[1] + dy, shangInk[2], shangInk[3] + dy]
        shangBottom = shangBox[1]
      }
    }
    const gap = Math.max(22, 0.036 * (region[3] - region[1]))
    const lowerTop = Math.max(oy0 + 0.20 * oh, shangBottom - gap)
    const lowerBox = [ox0, oy0 + 0.04 * oh, ox1, lowerTop]
    return [jiongBox, [shangBox, lowerBox]]
  }

  /** Draws ⿵冂⿱丄X (such as ⿵冂⿱丄乂) with 冂 in the lower 85% of `region`, 丄 penetrating
   *  upward through 冂's top bar into the top of `region`, and X seated in 冂's lower cavity. */
  shangJiongPenetrate(children, region) {
    const boxes = this.shangJiongPenetrateBoxes(children, region)
    if (!boxes) return null
    const [jiongBox, [shangInit, lowerInit]] = boxes
    const outer = this.node('冂', jiongBox)
    const opening = this.room('⿵', outer, jiongBox) ?? mapped([0.18, 0.08, 0.82, 0.82], [0, 0, 1, 1], jiongBox)
    const [ox0, oy0, ox1, oy1] = opening
    const oh = Math.max(oy1 - oy0, 1)
    const midY = oy0 + 0.56 * oh
    const shangBox = [ox0, midY, ox1, region[3]]
    const upper = this.node('丄', shangBox)
    const upperInk = inkBounds(upper)
    let shangBottom = shangInit[1]
    if (upperInk.every(Number.isFinite)) {
      const dy = upperInk[3] < region[3] - 1 ? region[3] - upperInk[3] : 0
      if (dy > 0) {
        for (const part of upper) {
          const t = part.target
          part.target = [t[0], t[1] + dy, t[2], t[3] + dy]
        }
      }
      shangBottom = upperInk[1] + dy
    }
    const gap = Math.max(22, 0.036 * (region[3] - region[1]))
    const lowerTop = Math.max(oy0 + 0.20 * oh, shangBottom - gap)
    const lowerBox = [ox0, oy0 + 0.04 * oh, ox1, Math.min(lowerTop, lowerInit[3] + gap)]
    const lower = this.node(children[1][2], lowerBox)
    return this.flatten([outer, upper, lower])
  }

  /** Target boxes for 久 piercing through the top bar of 冂 (⿻久冂 / ⿻冂久, the 肉 variant 𮌇):
   *  冂 sits in the lower 87% of the region while 久 spans from the top of the region into 冂's
   *  interior cavity so its first 撇 pierces above 冂's top bar and its ㇇/乀 stay inside 冂. */
  jiuJiongPierceBoxes(children, region) {
    if (children.length !== 2) return null
    const jiuIdx = children[0] === '久' && children[1] === '冂' ? 0
      : children[0] === '冂' && children[1] === '久' ? 1 : -1
    if (jiuIdx < 0) return null
    const jiongBox = mapped([0.00, 0.00, 1.00, 0.87], [0, 0, 1, 1], region)
    let jiuBox = mapped([0.16, 0.11, 0.84, 1.00], [0, 0, 1, 1], region)
    if (!this.excluded('冂') && this.glyph('冂')) {
      const outer = this.node('冂', jiongBox)
      const opening = this.roomFromInk('⿵', outer, jiongBox)
      if (opening) {
        const h = jiongBox[3] - jiongBox[1]
        jiuBox = [opening[0], Math.max(opening[1], jiongBox[1] + 0.11 * h), opening[2], region[3]]
      }
    }
    if (!this.excluded('久') && this.glyph('久')) {
      const inner = this.node('久', jiuBox)
      const innerInk = inkBounds(inner)
      if (innerInk.every(Number.isFinite)) {
        const dy = innerInk[3] < region[3] - 1 ? region[3] - innerInk[3] : 0
        jiuBox = [innerInk[0], innerInk[1] + dy, innerInk[2], innerInk[3] + dy]
      }
    }
    return jiuIdx === 0 ? [jiuBox, jiongBox] : [jiongBox, jiuBox]
  }

  /** Draws ⿻久冂 (and symmetric ⿻冂久) with 久 seated inside 冂's measured cavity and its first
   *  撇 piercing upward through 冂's top horizontal bar. */
  jiuJiongPierce(children, region) {
    const boxes = this.jiuJiongPierceBoxes(children, region)
    if (!boxes) return null
    const jiuIdx = children[0] === '久' ? 0 : 1
    const jiongBox = boxes[1 - jiuIdx]
    const outer = this.node('冂', jiongBox)
    const opening = this.room('⿵', outer, jiongBox)
    let jiuBox = boxes[jiuIdx]
    if (opening) {
      const h = jiongBox[3] - jiongBox[1]
      jiuBox = [opening[0], Math.max(opening[1], jiongBox[1] + 0.11 * h), opening[2], region[3]]
    }
    const inner = this.node('久', jiuBox)
    const innerInk = inkBounds(inner)
    if (innerInk.every(Number.isFinite) && innerInk[3] < region[3] - 1) {
      const dy = region[3] - innerInk[3]
      for (const part of inner) {
        const t = part.target
        part.target = [t[0], t[1] + dy, t[2], t[3] + dy]
      }
    }
    return this.flatten(jiuIdx === 0 ? [inner, outer] : [outer, inner])
  }

  /** Target boxes for 乚 piercing vertically through the center of a body (⿻乚口, ⿻口乚,
   *  ⿻日乚, ⿻臼乚, ⿻吕乚, ⿻乚昌, ⿻二乚, ⿻木乚, etc.), shared by `overlay` and `sketch`. */
  yinPierceBoxes(children, region) {
    if (children.length !== 2) return null
    const yinIdx = children[0] === '乚' ? 0 : children[1] === '乚' ? 1 : -1
    if (yinIdx < 0) return null
    const body = children[1 - yinIdx]
    if (!this.isYinPierceBody(body)) return null
    const keys = children.map(keyOf)
    if (this.overlayTeachers(children).some(t => t.written[0] === keys[0] && t.written[1] === keys[1])) return null
    const yinGlyph = !this.excluded('乚') ? this.glyph('乚') : null
    const stem = yinGlyph ? this.yinStemShare(yinGlyph) : 0.10
    const bars = body === '一' || body === '㇐' || body === '二' || body === '三'
    const bodyNorm = body === '口' ? [0.03, 0.26, 0.88, 0.78]
      : bars ? [0.00, 0.28, 1.00, 0.78]
      : [0.02, 0.22, 0.88, 0.82]
    // Bars run the full width and 乚 crosses them left of the middle, as in 七 and 毛.
    const cx = bars ? 0.42 : (bodyNorm[0] + bodyNorm[2]) / 2
    const yinLeft = Math.max(0.28, Math.min(0.48, (cx - stem) / (1 - stem)))
    const yinNorm = [yinLeft, 0.00, 1.00, 1.00]
    const norms = yinIdx === 0 ? [yinNorm, bodyNorm] : [bodyNorm, yinNorm]
    return norms.map(norm => mapped(norm, [0, 0, 1, 1], region))
  }

  /** Placed parts drawn on a `size` by `size` grid over `span`, its top row first.
   *  @param {any[]} parts @param {number[]} span @param {number} [size] */
  inkGrid(parts, span, size = 96) {
    const grid = new Uint8Array(size * size)
    const [gx0, gy0, gx1, gy1] = span
    if (!(gx1 > gx0 && gy1 > gy0)) return null
    for (const p of parts) {
      if (!p.part?.contours?.length) continue
      const [sx0, sy0, sx1, sy1] = p.source, [tx0, ty0, tx1, ty1] = p.target
      if (!(sx1 > sx0 && sy1 > sy0)) continue
      const mask = fill(rings(p.part.contours, p.part.contours.map(c => c.light), 8), size, p.source)
      for (let row = 0; row < size; row++) {
        const y = ty1 - (row + 0.5) / size * (ty1 - ty0)
        const gr = Math.floor((gy1 - y) / (gy1 - gy0) * size)
        if (gr < 0 || gr >= size) continue
        for (let col = 0; col < size; col++) {
          if (!mask[row * size + col]) continue
          const x = tx0 + (col + 0.5) / size * (tx1 - tx0)
          const gc0 = Math.floor((x - (tx1 - tx0) / (2 * size) - gx0) / (gx1 - gx0) * size)
          const gc1 = Math.floor((x + (tx1 - tx0) / (2 * size) - gx0) / (gx1 - gx0) * size)
          for (let gc = Math.max(0, gc0); gc <= Math.min(size - 1, gc1); gc++) grid[gr * size + gc] = 1
        }
      }
    }
    return grid
  }

  /** Columns of placed parts as shares of their ink height, over `size` columns of `span`.
   *  @param {any[]} parts @param {number[]} span @param {number} [size] */
  inkColumns(parts, span, size = 96, grid = this.inkGrid(parts, span, size)) {
    if (!grid) return null
    let top = size, bottom = -1
    const counts = Array.from({ length: size }, () => 0)
    for (let row = 0; row < size; row++) {
      for (let col = 0; col < size; col++) {
        if (!grid[row * size + col]) continue
        counts[col]++
        if (row < top) top = row
        if (row > bottom) bottom = row
      }
    }
    if (bottom < top) return null
    // A bar alone is as tall as its ink; measured against its width as well, it is no stem.
    const wide = counts.filter(n => n).length
    return counts.map(n => n / Math.max(bottom - top + 1, wide / 2))
  }

  /** The vertical line 乚 follows through a drawn body: the body's own stem where strokes cross it
   *  (木), or the gap between two stems (北, 日), whichever lies nearest the middle of its ink. A
   *  stem with ink on one side only (the 匕 of 比) would vanish under 乚, so it is followed only
   *  where there is no gap. `gap` is the clear width at that line, null on a stem. With `tight`,
   *  for a body whose gap has no room for 乚, any stem or the middle between two will do.
   *  @param {any[]} parts @param {number[]} span @param {boolean} [tight] @returns {{ at: number, gap: number | null } | null} */
  yinAxis(parts, span, tight = false) {
    // A mirrored part is not where its target says.
    if (parts.some(p => p.flips?.length)) return null
    const grid = this.inkGrid(parts, span), columns = grid && this.inkColumns(parts, span, 96, grid)
    if (!columns) return null
    const size = columns.length
    let lo = 0, hi = size - 1
    while (lo < size && !columns[lo]) lo++
    while (hi >= 0 && !columns[hi]) hi--
    if (hi <= lo) return null
    const stems = []
    for (let col = lo; col <= hi; col++) {
      if (columns[col] < 0.6) continue
      let end = col
      while (end < hi && columns[end + 1] >= 0.6) end++
      stems.push([col, end + 1])
      col = end
    }
    const middle = (lo + hi + 1) / 2
    const reach = Math.max(2, Math.round(0.08 * (hi + 1 - lo)))
    const crossed = ([from, to]) => {
      if (from - reach < 0 || to + reach > size) return false
      for (let row = 0; row < size; row++) {
        let col = from - reach
        while (col < to + reach && grid[row * size + col]) col++
        if (col === to + reach) return true
      }
      return false
    }
    const near = (x, y) => Math.abs(x.at - middle) <= Math.abs(y.at - middle) ? x : y
    const along = list => list.map(([from, to]) => ({ at: (from + to) / 2, gap: null }))
    const gaps = []
    for (let i = 1; i < stems.length; i++) {
      // The clear columns between the two stems: 比 has them beside the 匕, past the bars. Where
      // strokes reach over each other (林) none are clear, and the line runs midway.
      const from = stems[i - 1][1], to = stems[i][0]
      const runs = []
      for (let col = from; col < to; col++) {
        if (tight || columns[col] > 0.05) continue
        let end = col
        while (end + 1 < to && columns[end + 1] <= 0.05) end++
        runs.push({ at: (col + end + 1) / 2, gap: end + 1 - col })
        col = end
      }
      gaps.push(runs.length ? runs.reduce((x, y) => y.gap > x.gap ? y : x) : { at: (from + to) / 2, gap: 0 })
    }
    let lines = [...along(tight ? stems : stems.filter(crossed)), ...gaps]
    if (!lines.length) lines = along(stems)
    // Level bars alone (二) give no line to follow.
    if (!lines.length) return null
    let best = lines.reduce(near)
    if (Math.abs(best.at - middle) > 0.2 * (hi + 1 - lo)) best = { at: middle, gap: null }
    const unit = (span[2] - span[0]) / size
    return { at: span[0] + best.at * unit, gap: best.gap === null ? null : best.gap * unit }
  }

  /** Where the foot of 乚 runs level between its stem and its hook, as shares of its width.
   *  @param {any} hook @returns {number[] | null} */
  levelFoot(hook) {
    const columns = this.inkColumns([{ ...hook, target: hook.source }], hook.source)
    if (!columns) return null
    let foot = null
    for (let col = 0; col < columns.length; col++) {
      if (!(columns[col] > 0 && columns[col] < 0.35)) continue
      let end = col
      while (end < columns.length && columns[end] > 0 && columns[end] < 0.35) end++
      if (!foot || end - col > foot[1] - foot[0]) foot = [col, end]
      col = end
    }
    if (!foot || foot[1] - foot[0] < 3) return null
    // The column beside each upright may hold its edge.
    const [a, b] = [(foot[0] + 1) / columns.length, (foot[1] - 1) / columns.length]
    const from = Math.max(a, 0.4), to = Math.min(b, 0.7)
    return to - from > 0.1 ? [from, to] : [a, b]
  }

  /** 乚 placed wider than it is tall for its design, with the added width all in its level foot, so
   *  its stem and hook keep the thickness they have at its height. @param {any} hook */
  widenFoot(hook) {
    const [sx, sy] = scaleOf(hook), [x0, y0, x1, y1] = hook.source
    const foot = sx > sy && sy > 0 ? this.levelFoot(hook) : null
    if (!foot) return hook
    const width = x1 - x0, extra = width * (sx / sy - 1)
    const from = x0 + foot[0] * width, to = x0 + foot[1] * width
    const warp = points => points.map((x, i) => i % 2 ? x : x + extra * Math.max(0, Math.min(1, (x - from) / (to - from))))
    const box = [x0, y0, x1 + extra, y1]
    const part = derived(hook.part, hook.part.contours.map(c => ({ ...c, light: warp(c.light), heavy: warp(c.heavy) })), box)
    return { ...hook, part, source: box }
  }

  /** A body drawn in two halves beside the line at `axis`, set apart until `need` is clear between
   *  them over the width the body already has, with the middle of that gap. Null where there is room
   *  already, the body is too narrow or a contour runs across the line.
   *  @param {any} body @param {number} axis @param {number} gap @param {number} need
   *  @returns {{ body: any, at: number } | null} */
  openAt(body, axis, gap, need) {
    const [x0, y0, x1, y1] = body.source, width = x1 - x0, target = body.target[2] - body.target[0]
    if (!(gap < need) || need > YIN_GAP_MOST * target || body.flips?.length) return null
    const line = x0 + (axis - body.target[0]) / target * width
    const sides = body.part.contours.map(c => {
      const [left, , right] = pointsBox(c.light), past = (right - line) / Math.max(right - left, 1)
      return past > 0.75 ? 1 : past < 0.25 ? 0 : null
    })
    if (sides.includes(null) || !sides.includes(0) || !sides.includes(1)) return null
    const extra = (need * width - gap * width) / (target - need)
    const move = (points, side) => side ? points.map((v, i) => i % 2 ? v : v + extra) : points
    const box = [x0, y0, x1 + extra, y1]
    const part = derived(body.part, body.part.contours.map((c, i) => ({ ...c, light: move(c.light, sides[i]), heavy: move(c.heavy, sides[i]) })), box)
    // The contours keep their order, so the strokes they were read as still hold.
    if (body.part.strokes) part.strokes = body.part.strokes
    if (body.part.kv) kanjivgCut(part)
    const at = body.target[0] + (line - x0 + extra / 2) / (width + extra) * target
    return { body: { ...body, part, source: box }, at }
  }

  /** 乚 piercing vertically through the center of a body. */
  yinPierce(children, region) {
    const boxes = this.yinPierceBoxes(children, region)
    if (!boxes) return null
    let drawn
    try {
      drawn = children.map((child, j) => this.node(child, boxes[j]))
    } catch (error) {
      // An operand drawn only as a cut from an overlay teacher is left to the teachers.
      if (error instanceof LookupError) return null
      throw error
    }
    const yinIdx = children[0] === '乚' ? 0 : 1
    const yin = drawn[yinIdx]
    let body = drawn[1 - yinIdx]
    const hook = yin.length === 1 && !yin[0].flips?.length ? yin[0] : null
    // What a subtraction leaves is not read off its parts.
    const line = children.some(subtracts) ? null : this.yinAxis(body, region)
    let axis = line?.at ?? null
    if (line?.gap != null && hook && body.length === 1) {
      const stem = 2 * this.yinStemShare({ ...hook.part, box: hook.source }) * (hook.source[2] - hook.source[0]) * scaleOf(hook)[1]
      // Strokes drawn narrow are thickened back later, and the stems beside the gap grow into it.
      const [sx, sy] = scaleOf(body[0]), grown = stem * (1 + Math.max(0, 1 - Math.abs(sx / sy)))
      const need = grown + 2 * YIN_CLEAR * Math.max(region[2] - region[0], region[3] - region[1])
      const opened = this.openAt(body[0], line.at, line.gap, need)
      if (opened) {
        body = drawn[1 - yinIdx] = [opened.body]
        axis = opened.at
      } else if (line.gap < grown) axis = this.yinAxis(body, region, true)?.at ?? null
    }
    if (axis !== null && hook) {
      const [, y0, x1, y1] = hook.target, width = region[2] - region[0]
      const share = this.yinStemShare({ ...hook.part, box: hook.source })
      // The stem stands at its upright size from the left edge where `widenFoot` takes the rest of
      // the width into the foot, and at a share of the width where 乚 is narrowed whole.
      const natural = this.levelFoot(hook) ? (hook.source[2] - hook.source[0]) * scaleOf(hook)[1] : Infinity
      const widened = axis - share * natural
      // 乚 keeps its right edge and takes its stem to the line, between half and three quarters
      // of the width; the body moves to meet it over what is left.
      const left = Math.max(x1 - 0.75 * width, Math.min(x1 - 0.5 * width, x1 - widened > natural ? widened : (axis - share * x1) / (1 - share)))
      hook.target = [left, y0, x1, y1]
      const rest = left + share * Math.min(x1 - left, natural) - axis
      if (Math.abs(rest) > 1e-6) {
        const box = union(body.map(p => p.target))
        const moved = Math.max(region[0] - box[0], Math.min(region[2] - box[2], rest))
        for (const p of body) p.target = [p.target[0] + moved, p.target[1], p.target[2] + moved, p.target[3]]
      }
    }
    if (hook) drawn[yinIdx] = [this.widenFoot(hook)]
    return drawn.flat()
  }

  /** 黽-frame layout for ⿷⿹(⿻乚口 / ⿻口乚)<left><right> (e.g. ⿷⿹⿻乚口&X-00070;𫜹):
   *  口 spans the top, 乚 bisects it from its top bar down to the bottom hook, and <left> and
   *  <right> meet the stem from either side below, in the proportions of the faces' own 黽. */
  minFrameBoxes(node, region) {
    if (!Array.isArray(node) || node.length !== 3 || node[0] !== '⿷') return null
    const [, wrap, right] = node
    if (!Array.isArray(wrap) || wrap.length !== 3 || wrap[0] !== '⿹') return null
    const [, core, left] = wrap
    if (!Array.isArray(core) || core.length !== 3 || core[0] !== '⿻') return null
    const yinIdx = core[1] === '乚' && core[2] === '口' ? 0 : core[1] === '口' && core[2] === '乚' ? 1 : -1
    if (yinIdx < 0) return null
    const yinGlyph = !this.excluded('乚') ? this.glyph('乚') : null
    const stem = yinGlyph ? this.yinStemShare(yinGlyph) : 0.10
    const kouNorm = [0.06, 0.70, 0.87, 0.97]
    const cx = (kouNorm[0] + kouNorm[2]) / 2
    const yinLeft = Math.max(0.28, Math.min(0.48, (cx - stem) / (1 - stem)))
    const yinNorm = [yinLeft, 0.00, 1.00, 0.97]
    const leftNorm = [0.04, 0.08, cx - 0.05, 0.64]
    const rightNorm = [cx + 0.05, 0.18, 0.89, 0.64]
    const toBox = norm => mapped(norm, [0, 0, 1, 1], region)
    return [
      [core[1], toBox(yinIdx === 0 ? yinNorm : kouNorm)],
      [core[2], toBox(yinIdx === 0 ? kouNorm : yinNorm)],
      [left, toBox(leftNorm)],
      [right, toBox(rightNorm)],
    ]
  }

  /** Draws a 黽-frame ⿷⿹(⿻乚口 / ⿻口乚)<left><right> as four operands under a full-width top 口. */
  minFrame(node, region) {
    const entries = this.minFrameBoxes(node, region)
    if (!entries) return null
    return entries.flatMap(([child, box], i) => {
      if (i < 2 && child === '口' && !this.excluded('口')) {
        const kouGlyph = this.drawnGlyph('口', true)
        // The walls keep their full-width scale so they match the stem of 乚 they flank.
        if (kouGlyph) return [{ ...placed(kouGlyph, kouGlyph.box, box, this.ink('口'), 'glyph 口'), stemStretched: true }]
      }
      const drawn = this.node(child, box)
      return child === '乚' && drawn.length === 1 && !drawn[0].flips?.length ? [this.widenFoot(drawn[0])] : drawn
    })
  }

  /** Shared host carrying both 亻 (L) and a short vertically-inset 丨 (C) in a ⿲亻丨X character
   *  (攸, 修, 倏, 條, 絛, 脩, …), chosen to match the right operand's ink density. */
  renGunHost(right) {
    if (!this.hosted || this.fontStyle === 'small-seal' || this.excluded('亻') || this.excluded('丨')) return null
    const leftHosts = this.hostsOf('亻', 'L')
    const midHosts = this.hostsOf('丨', 'C')
    if (!leftHosts.length || !midHosts.length) return null
    const leftByHost = new Map()
    for (const r of leftHosts) {
      if (r.op === '⿲' && !r.d && !this.excluded(r.h) && r.fr) {
        const key = `${r.h}:${r.v}`
        if (!leftByHost.has(key)) leftByHost.set(key, r)
      }
    }
    const want = Math.max(this.ink(right), 1)
    let best = null
    for (const r1 of midHosts) {
      if (r1.op !== '⿲' || r1.d || this.excluded(r1.h) || !r1.fr) continue
      const r0 = leftByHost.get(`${r1.h}:${r1.v}`)
      if (!r0 || r0.v !== r1.v || r0.fr.some((edge, i) => edge !== r1.fr[i])) continue
      const cut0 = this.cutOf(r0), cut1 = this.cutOf(r1)
      if (!cut0 || !cut1) continue
      const fr = r1.fr, fw = fr[2] - fr[0], fh = fr[3] - fr[1]
      if (!(fw > 0 && fh > 0)) continue
      const b0 = cut0.box, b1 = cut1.box
      const bw1 = b1[2] - b1[0], bh1 = b1[3] - b1[1]
      // Keep only genuine short inset vertical 丨 cuts beside 亻 (cf. 攸, 修, 倏, 條).
      if (!(bw1 > 0 && bw1 <= 0.16 * fw && bh1 >= 0.35 * fh && bh1 <= 0.85 * fh)) continue
      if (b0[2] > fr[0] + 0.45 * fw || b1[2] > fr[0] + 0.48 * fw) continue
      const exact = r1.ok?.[0] === '亻' && r1.ok?.[1] === keyOf(right) || this.bySequence(`⿲亻丨${keyOf(right)}`) === r1.h
      const native = r1.v !== 0
      const score = Math.abs(Math.log(Math.max(r1.si || want, 1) / want))
      if (!best || native > best.native || native === best.native && (exact > best.exact || exact === best.exact && score < best.score))
        best = { r0, r1, cut0, cut1, fr, native, exact, score }
    }
    return best
  }

  /** Layout boxes for ⿲亻丨X: 亻 on the left, a short vertically-inset 丨 tucked beside 亻's stem
   *  (as in 攸, 修, 條, 倏), and X fitted into the remaining right side of `region`. */
  renGunBoxes(node, region) {
    if (!Array.isArray(node) || node.length !== 4 || node[0] !== '⿲' || node[1] !== '亻' || node[2] !== '丨' || node.note || this.fontStyle === 'small-seal') return null
    const right = node[3]
    const w = region[2] - region[0]
    const gap = 0.035 * w
    const host = this.renGunHost(right)
    if (host) {
      const renBox = mapped(host.cut0.box, host.fr, region)
      const gunBox = mapped(host.cut1.box, host.fr, region)
      const rightX0 = Math.min(gunBox[2] + gap, region[0] + 0.50 * w)
      let rightBox = [rightX0, region[1], region[2], region[3]]
      // Resolve the native third cut here so sketch and drawing share its placement.
      const native = (host.r1.ok?.[1] === keyOf(right) || this.bySequence(keyOf(node)) === host.r0.h) && !this.forced(right) && !this.excluded(keyOf(right))
        ? this.hostsOf(keyOf(right), 'R').find(r => r.h === host.r0.h && r.v === host.r0.v && r.op === '⿲' && !r.d) : null
      if (native) {
        const cut = this.cutOf(native)
        if (cut) return { host, native, boxes: [renBox, gunBox, mapped(cut.box, host.fr, region)] }
      }
      rightBox = this.renGunRightBox(right, rightBox)
      return { host, boxes: [renBox, gunBox, rightBox] }
    }
    const toBox = norm => mapped(norm, [0, 0, 1, 1], region)
    return {
      host: null,
      boxes: [
        toBox([0.00, 0.00, 0.30, 1.00]),
        toBox([0.30, 0.16, 0.38, 0.84]),
        this.renGunRightBox(right, toBox([0.42, 0.00, 1.00, 1.00])),
      ],
    }
  }

  /** A mouth keeps its counter proportions; other glyphs allow the usual component stretch. */
  renGunRightBox(right, box) {
    const glyph = typeof right === 'string' && !this.excluded(right) ? this.glyph(right) : null
    return glyph ? fitted(glyph.box, box, right === '口' ? 1 : this.C.STRETCH) : box
  }

  /** Draws ⿲亻丨X using a shared 攸/修-family host for 亻 and short inset 丨 so 丨 is never
   *  stretched into a full-height pillar and X keeps its right-side proportion. */
  renGunTriple(node, region) {
    const layout = this.renGunBoxes(node, region)
    if (!layout) return null
    const children = node.slice(1), right = children[2]
    const { host, native, boxes: [renBox, gunBox, rightBox] } = layout
    let renGroup, gunGroup
    if (host) {
      const renSource = this.pieceFor('亻', this.pieceOf(host.r0))
      const gunSource = this.pieceFor('丨', this.pieceOf(host.r1))
      renGroup = [placed(renSource, renSource.box, renBox, this.ink(host.r0.h), `host ${host.r0.h}`)]
      gunGroup = [placed(gunSource, gunSource.box, gunBox, this.ink(host.r1.h), `host ${host.r1.h}`)]
    } else {
      renGroup = this.row('亻', renBox, false, true, false)
      gunGroup = this.row('丨', gunBox, false, true, false)
    }
    let rightGroup
    const declared = typeof right === 'string' ? this.declaredParts(right, rightBox) : null
    if (native && !(this.separate && Array.isArray(right))) {
      const source = this.pieceFor(right, this.pieceOf(native))
      rightGroup = [placed(source, source.box, rightBox, this.ink(native.h), `host ${native.h}`)]
    } else if (declared) {
      rightGroup = declared
    } else {
      // A whole mouth supplies the aspect used above; a narrow donor would squeeze it again.
      const part = right === '口' && this.glyph(right) && !this.excluded(right) ? null
        : this.host('⿲', 2, right, ['亻', '丨'], rightBox)
      if (part) {
        const source = this.pieceFor(right, part.piece)
        rightGroup = [placed(source, source.box, fitted(source.box, rightBox, this.C.STRETCH), this.ink(part.record.h), `host ${part.record.h}`)]
      } else {
        rightGroup = this.row(right, rightBox, false, true, this.beside.has(children))
      }
    }
    const groups = [renGroup, gunGroup, rightGroup]
    // Treat the paired cuts as parts of one donor when weighting a narrow stroke.
    // Otherwise balance() treats 丨 as an isolated stem and changes its width.
    if (host) for (const part of [...renGroup, ...gunGroup]) part.balanceBox = host.fr
    // Only the seam against X needs clearance; the shared donor owns the 亻/丨 gap.
    if (!native) {
      const columns = [[...renGroup, ...gunGroup], rightGroup]
      this.space(0, columns)
      if (!this.partial && columnClearance[this.fontStyle]) this.columns.push(columns)
    }
    return this.flatten(groups)
  }

  /** What ㇯ leaves of a character, cut from its own glyph, and the box of what went; null where it is drawn another way. */
  remnant(node) {
    if (!Array.isArray(node) || node[0] !== SUBTRACT || node.note || typeof node[1] !== 'string' || this.excluded(node[1])) return null
    const base = node[1], glyph = this.glyph(base)
    if (!glyph) return null
    const before = this.pairing
    let drawn
    this.pairing = node
    try { drawn = this.subtracted(node, glyph.box) } finally { this.pairing = before }
    const gone = drawn.length === 1 && drawn[0].origin === `glyph ${base}` ? lostBox(glyph.contours, drawn[0].part.contours) : null
    return gone && { base, box: glyph.box, part: drawn[0].part, gone, leafSpan: drawn[0].leafSpan }
  }

  /** What is left of two characters, drawn across each other, where one has lost a component: it keeps the place it
   *  has in its own character, and the other stands in the gap, as the foot of 丈 does where 东 had its 小. One that
   *  has lost a bar is set with the place of it on the bar that crosses the gap. Null where neither lost as much. */
  remnants(children, region) {
    if (children.length !== 2 || !children.every(child => Array.isArray(child) && child[0] === SUBTRACT)) return null
    const back = this.drawingState(), out = this.remnantPair(children, region)
    if (!out) back()
    return out
  }

  remnantPair(children, region) {
    const first = this.remnant(children[0]), second = first && this.remnant(children[1])
    if (!second) return null
    const pair = [first, second]
    const share = pair.map(({ gone, box }) => area(gone) / area(box)), at = share[0] > share[1] ? 0 : 1
    const host = pair[at], guest = pair[1 - at], frame = fitted(host.box, region, this.C.STRETCH)
    if (share[at] < REMNANT_ROOM || share[1 - at] > share[at] / 2) return null
    let { part } = guest
    const from = tightBox(part), room = host.gone, y = (guest.gone[1] + guest.gone[3]) / 2
    const bar = guest.gone[2] - guest.gone[0] > 3 * (guest.gone[3] - guest.gone[1]) ? barThrough(host.part, room) : null
    if (bar !== null && y > from[1] && y < from[3]) {
      const seat = from[1] + (bar - room[1]) / (room[3] - room[1]) * (from[3] - from[1])
      const move = v => v < y ? from[1] + (v - from[1]) * (seat - from[1]) / (y - from[1]) : from[3] - (from[3] - v) * (from[3] - seat) / (from[3] - y)
      // The heavy outline moves with the light one, so that a stroke grows as much as before.
      part = derived(part, part.contours.map(c => ({ ...c, light: c.light.map((v, i) => i % 2 ? move(v) : v),
        heavy: c.heavy.map((v, i) => i % 2 ? v + move(c.light[i]) - c.light[i] : v) })), from)
    }
    const kept = { ...placed(host.part, host.box, frame, this.ink(host.base), `glyph ${host.base}`), leafSpan: host.leafSpan }
    const set = { ...placed(part, from, mapped(room, host.box, frame), this.ink(guest.base), `glyph ${guest.base}`), leafSpan: guest.leafSpan }
    return at === 0 ? [kept, set] : [set, kept]
  }

  /** Operands drawn across each other (⿻): whole from a character that draws them so
   *  (`overlayGroup`), else where characters overlaying like operands put them. */
  overlay(children, region, note = '') {
    // A matrix crossing every leg with every bar says of a lone 冂 what the plain overlay draws.
    const crossed = children[0] === '冂' && note === ({ 二: 'xx,xx', 三: 'xx,xx,xx' })[children[1]]
    if (crossed) {
      const barred = this.barredFrames(children, region)
      if (barred) return barred
    }
    if (note === HELD_NOTE && children[0] === '𦉫' && children[1] === '二') {
      const barred = this.barredFrames([BAR_HELD, '一'], region)
      if (barred) return barred
    }
    if (note) {
      const parameterized = parameterizedOverlay(this, children, note, region)
      if (parameterized) return parameterized
    }
    const nonTrivialNote = Boolean(note) && !isTrivialOverlayModifier(parseOverlayModifier(note))
    const corners = this.earthCorners(children, region)
    if (corners) return corners
    const remnants = nonTrivialNote ? null : this.remnants(children, region)
    if (remnants) return remnants
    const whole = nonTrivialNote ? null : this.overlayGroup(children, region)
    if (whole) return [whole]
    const pierced = nonTrivialNote ? null : (this.yinPierce(children, region) ?? this.shangPierce(children, region) ?? this.jiuJiongPierce(children, region))
    if (pierced) return pierced
    const barred = nonTrivialNote ? null : this.barredFrames(children, region) ?? this.stemsBetween(children, region)
    if (barred) return barred
    const seated = nonTrivialNote ? null : this.stemSeated(children, region)
    if (seated) return this.node(seated, region)
    const flanked = nonTrivialNote ? null : this.flankedPeopleOverlay(children, region)
    if (flanked) return flanked
    const fireBa = nonTrivialNote ? null : this.fireBaOverlay(children, region)
    if (fireBa) return fireBa
    const C = this.C, keys = children.map(keyOf), usable = this.overlayTeachers(children)
    if (!usable.length && children.length === 2) {
      const outer = this.node(children[0], region)
      const rooms = { '⿶': this.room('⿶', outer, region), '⿵': this.room('⿵', outer, region) }
      const share = Object.fromEntries(Object.entries(rooms).map(([op, r]) => [op, r ? area(r) / area(region) : 0]))
      for (const [op, other] of [['⿶', '⿵'], ['⿵', '⿶']]) {
        if (share[op] >= C.OPEN_ROOM && share[op] >= C.OPEN_ONE_SIDE * share[other]) {
          const cells = this.cells(op, outer, region, children[1])
          if (cells) return [...outer, ...cells]
          if (this.hosted && this.layout?.ops.includes(op)) {
            const boxes = this.predict(op, children), frame = union(boxes)
            return children.flatMap((child, j) => this.node(child, mapped(boxes[j], frame, region)))
          }
          return this.node([op, ...children], region)
        }
      }
    }
    if (!usable.length) {
      // With no matching cuts or enclosing room, retain the operands' shared em-square.
      return children.flatMap(child => {
        const glyph = typeof child === 'string' ? this.glyph(child) : null
        return this.node(child, glyph ? mapped(glyph.box, EM_BOX, region) : region)
      })
    }
    const chosen = usable.sort((a, b) => keys.filter((k, j) => k === b.written[j]).length - keys.filter((k, j) => k === a.written[j]).length).slice(0, C.TEACHERS_OVERLAY)
    const shares = [0, 1].map(j => [0, 1, 2, 3].map(k => chosen.reduce((s, t) => {
      const b = t.pieces[j].b, f = t.frame, w = Math.max(f[2] - f[0], 1), h = Math.max(f[3] - f[1], 1)
      return s + [(b[0] - f[0]) / w, (b[1] - f[1]) / h, (b[2] - f[0]) / w, (b[3] - f[1]) / h][k]
    }, 0) / chosen.length))
    return children.flatMap((child, j) => {
      const box = mapped(shares[j], [0, 0, 1, 1], region)
      const donor = chosen.find(t => t.written[j] === keys[j])
      // A separated drawing unfolds a sequence operand rather than taking a teacher's piece for it.
      if (donor && !containsComponentForm(keyOf(child), this.fontStyle) && !(this.separate && Array.isArray(child))) {
        const piece = this.pieceFor(keys[j], this.pieceOf(donor.pieces[j]))
        return [placed(piece, piece.box, box, this.ink(donor.ch), `overlay ${donor.ch}`)]
      }
      return this.node(child, box)
    })
  }

  /** Native X-00103 ({104} / U+ECF9 = ⿰夕⿺乀𰀪) for faces whose export lacks it: combines
   *  the face's own top-left arch-postured 夕 cut from 桀 (exact half-width scale and stroke
   *  weight) with the right half (⿺乀𰀪) cut from 癸, preserving native brushwork, calligraphic
   *  slant, and natural 癶 proportions. */
  x00103Parts(region, atRoot = false) {
    if (this.excluded('桀') || this.excluded('癸')) return null
    const jie = this.glyph('桀'), gui = this.glyph('癸')
    if (!jie || !gui || gui.contours.length < 3) return null
    const xiContours = jie.contours.filter(c => {
      const b = pointsBox(c.light)
      return b[0] < 380 && b[2] < 560 && b[1] > 180 && b[3] > 450
    })
    if (!xiContours.length) return null
    const xiPart = derived(jie, xiContours)
    const boxes = gui.contours.map(c => pointsBox(c.light))
    const guiBox = gui.box, guiH = Math.max(guiBox[3] - guiBox[1], 1)
    const minTopY = guiBox[1] + 0.30 * guiH
    const leftContours = [], rightContours = []
    for (let i = 0; i < gui.contours.length; i++) {
      const b = boxes[i]
      if (b[1] < minTopY) continue
      // Exclude 天's top horizontal bar (centered across x = 450..550 with wide horizontal span).
      if (b[0] < 400 && b[2] > 600) continue
      if (b[0] >= 460) rightContours.push(gui.contours[i])
      else if (b[2] <= 510) leftContours.push(gui.contours[i])
    }
    if (!leftContours.length || !rightContours.length) return null
    const leftBox = union(leftContours.map(c => pointsBox(c.light)))
    const rightPart = derived(gui, rightContours)
    const rightBox = rightPart.box
    const frame = union([leftBox, rightBox])
    let target = region
    if (atRoot) {
      // Keep native 癶 arch proportions when drawn standalone instead of stretching to the full em height.
      const fw = Math.max(frame[2] - frame[0], 1), fh = Math.max(frame[3] - frame[1], 1)
      const rw = region[2] - region[0], rh = region[3] - region[1]
      const h = Math.min(rh, rw * (fh / fw) * 1.15)
      const cy = (region[1] + region[3]) / 2
      target = [region[0], cy - h / 2, region[2], cy + h / 2]
    }
    const mappedLeft = mapped(leftBox, frame, target)
    const mappedRight = mapped(rightBox, frame, target)
    const leftPlaced = this.place(xiPart, mappedLeft, this.ink('桀'), 'cut 桀')
    const rightPlaced = this.place(rightPart, mappedRight, this.ink('癸'), 'cut 癸')
    return [leftPlaced, rightPlaced]
  }

  /** One frame of a barred row drawn to fill `box`. A face with no ⺆ draws 冂 for it, and one with
   *  no 𦉫 sets two stems (丨) in 冂. Null where the glyphs are excluded or missing. */
  barredFrame(ch, box) {
    const whole = (name, target) => {
      const glyph = this.excluded(name) ? null : this.glyph(name)
      return glyph && placed(glyph, glyph.box, target, this.ink(name), `glyph ${name}`)
    }
    const own = whole(ch, box)
    if (own) return [own]
    if (this.excluded(ch) || (ch !== '⺆' && ch !== '𦉫')) return null
    const frame = whole('冂', box)
    if (!frame || ch === '⺆') return frame && [frame]
    const h = box[3] - box[1]
    const press = Math.min(1, (box[2] - box[0]) / (frame.source[2] - frame.source[0]))
    const stems = this.innerStems(INNER_STEMS.at, this.between(frame, box), box[1] + INNER_STEMS.foot * h, this.hangFrom(frame), press)
    return stems && [this.clearHook(frame, stems[1]), ...stems]
  }

  /** `frame` with the hook of its right leg drawn in to stop short of the stem beside it, as in 冊. */
  clearHook(frame, stem) {
    const [sx0, sy0, sx1, sy1] = frame.source, [tx0, , tx1] = frame.target, h = sy1 - sy0
    const at = x => sx0 + (x - tx0) * (sx1 - sx0) / (tx1 - tx0)
    const lone = placed(frame.part, frame.source, frame.source, frame.native, frame.origin)
    const legs = inkAcross([lone], 1, sy0 + INNER_STEMS.legs * h)
    if (!legs) return frame
    const leg = legs[1] - this.strokeWidth('冂', 0), clear = at(stem.target[2]) + HOOK_CLEAR * (leg - at(stem.target[2]))
    const inHook = (light, i) => light[i + 1] < sy0 + 0.35 * h && light[i] < leg && light[i] > at((stem.target[0] + tx0) / 2)
    let tip = leg
    for (const c of frame.part.contours) c.light.forEach((x, i) => { if (i % 2 === 0 && inHook(c.light, i)) tip = Math.min(tip, x) })
    if (!(tip < clear) || !(clear < leg)) return frame
    const share = (leg - clear) / (leg - tip)
    const draw = (points, light) => points.map((v, i) => i % 2 === 0 && inHook(light, i) ? leg - (leg - v) * share : v)
    const part = derived(frame.part, frame.part.contours.map(c => ({ ...c, light: draw(c.light, c.light), heavy: draw(c.heavy, c.light) })), frame.part.box)
    return { ...frame, part }
  }

  /** How wide the face draws the uprights (`axis` 0) or the bars (1) of the glyph of `ch`. */
  strokeWidth(ch, axis) {
    const [base, slope] = this.C.STEM_CURVE[axis]
    return this.glyph(ch)?.contours[0]?.width?.[axis] ?? base + slope * this.ink(ch) / 1000
  }

  /** The height at which a stem at `x` hangs from the top bar of `frame`: inside the bar, whose top a brush
   *  draws rising to the right. */
  hangFrom(frame) {
    const [, y0, , y1] = frame.target, bar = this.strokeWidth('冂', 1) * (y1 - y0) / (frame.source[3] - frame.source[1])
    return x => (inkAcross([frame], 0, x)?.[1] ?? y1) - 0.6 * bar
  }

  /** `box` from the outer edge of one leg of `frame` to that of the other. */
  between(frame, box) {
    const [, y0, , y1] = frame.target, legs = inkAcross([frame], 1, y0 + INNER_STEMS.legs * (y1 - y0))
    return legs ? [legs[0], box[1], legs[1], box[3]] : box
  }

  /** Upright stems (丨) at `shares` of the width of `box`, from `foot` up to `top` (or `top(x)`), as heavy as the stems
   *  of the face's own 冊 at `press` of its width. Null where 丨 is excluded or missing. */
  innerStems(shares, box, foot, top, press) {
    const upright = this.excluded('丨') ? null : this.glyph('丨')
    if (!upright) return null
    // Drawn in beside a neighbour, a stem would bend; the row is spaced whole.
    const stem = { ...upright, rigid: true }
    // Weighting draws a part at a power of its scale, so the narrowing is what that power brings to 冊's stem.
    const C = this.C, kin = !this.excluded('冊') && this.glyph('冊')
    const lighter = kin ? Math.min(1, this.strokeWidth('冊', 0) / this.strokeWidth('丨', 0)) : 1
    const half = (stem.box[2] - stem.box[0]) * press * lighter ** (1 / (C.PART_STEMS?.[0] ?? 1)) / 2
    return shares.map(share => {
      const x = box[0] + share * (box[2] - box[0])
      const inner = placed(stem, stem.box, [x - half, foot, x + half, typeof top === 'number' ? top : top(x)], this.ink('丨'), 'glyph 丨')
      // A bare stem in a box of its own is brought to a freestanding one's width.
      inner.balanceBox = C.face
      return inner
    })
  }

  /** Whether a falling stroke over `child` is the short tick of 舟 and 鬼.
   *  @param {any} child @returns {boolean} */
  takesTick(child) {
    if (typeof child === 'string') return TICKED_FRAMES.has(child) || !['罒', '四'].includes(child) && this.sequenceOf(child)?.startsWith('⿴囗') === true
    if (child[0] === '⿵' || child[0] === '⿴') return this.takesTick(child[1])
    if (child[0] !== '⿻' || child.note) return false
    if (stemPair(child.slice(1))?.way === 'hung') return true
    const barred = barredFrameParts(child.slice(1))
    return Boolean(barred && barred.frames.length === 1 && barred.frames[0] !== '凵')
  }

  /** A falling stroke over a frame drawn as the short tick the face gives 舟, or null for any other node
   *  and where the face's 舟 has no cut or is excluded. */
  headTick(node, region) {
    const frame = !this.hosted ? null : tickedFrame(node, child => this.takesTick(child))
    if (!frame || [node[1], TICK_HOST].some(ch => this.excluded(ch)) || this.forced(node[1])) return null
    // A stack that is a character the face draws (囟) is that character's glyph, with its head as drawn.
    // One whose parts are kept apart, or that is being drawn from its parts, takes the tick.
    const written = keyOf(node), named = this.spelled.has(written) ? null : this.bySequence(written)
    if (named && !this.separate && !this.expanding.has(named) && this.drawnGlyph(named)) {
      this.fallen.add(node)
      return null
    }
    const tick = this.cutStroke(TICK), host = this.glyph(TICK_HOST)
    if (!tick || !host) return null
    let outer = frame
    while (outer[0] === '⿵' || outer[0] === '⿴') outer = outer[1]
    const barred = outer[0] === '⿻' || BARRED_CHARACTERS[outer] !== undefined
    const reach = barred ? BAR_REACH * (region[2] - region[0]) : 0
    return seatTick({ region, legs: [region[0] + reach, region[2] - reach], draw: box => this.node(frame, box), tick, host: host.box,
      ink: this.ink(TICK_HOST), bar: this.strokeWidth(TICK_HOST, 1) })
  }

  /** Two stems laid over a part whose legs they stand between (`stemPair`), which are otherwise
   *  spread over its full width and land on the legs. */
  stemsBetween(children, region) {
    const found = stemPair(children)
    if (!found || this.excluded(found.host)) return null
    const [x0, y0, x1, y1] = region, w = x1 - x0, h = y1 - y0
    // Each operand is one leaf in several strokes, but for a pair written ⿰: two leaves, sharing its strokes.
    const laid = (own, across) => {
      const groups = found.first ? [own, across] : [across, own]
      if (this.separate) groups.forEach((group, i) => {
        const each = Array.isArray(children[i]) ? group.length / 2 : group.length
        group.forEach((part, k) => { if (k % each) part.sameLeaf = true })
      })
      return groups.flat()
    }
    if (found.way === 'legs') {
      // Four in a row, crossed by one bar; the first of 廾's legs sweeps left (㇓).
      const bar = this.excluded('一') ? null : this.glyph('一')
      const press = bar && Math.min(1, w / (bar.box[2] - bar.box[0]))
      const short = this.fontStyle === 'sans' || this.fontStyle === 'serif' ? 0 : h
      const outer = bar && this.innerStems([FOUR_LEGS[0], FOUR_LEGS[3]], region, y0, y1, press)
      const inner = bar && this.innerStems(FOUR_LEGS.slice(1, 3), region, y0 + INNER_SHORT.foot * short, y1 - INNER_SHORT.head * short, press)
      if (!outer || !inner) return null
      const row = [outer[0], ...inner, outer[1]]
      if (found.host === '廾') {
        // A face with no ㇓ has the same stroke as ㇒.
        const stroke = ['㇓', '㇒'].find(ch => !this.excluded(ch) && this.glyph(ch))
        if (!stroke) return null
        const sweep = this.glyph(stroke)
        const right = row[0].target[2]
        row[0] = placed(sweep, sweep.box, [x0, y0, right, y1], this.ink(stroke), `glyph ${stroke}`)
      }
      const half = (bar.box[3] - bar.box[1]) / 2, cy = y0 + FOUR_LEGS_BAR * h
      const crossing = placed(bar, bar.box, [x0, cy - half, x1, cy + half], this.ink('一'), 'glyph 一')
      // Written ⿰〢〢 and 一, the bar alone is the other operand.
      return children.includes('一') ? laid(row, [crossing]) : laid([row[0], row[3], crossing], [row[1], row[2]])
    }
    const through = found.way === 'through'
    const under = [x0, y0, x1, through ? y1 - STEM_RISE * h : y1]
    const host = this.barredFrames(through ? ['冂', '二'] : [found.host, '一'], under)
    if (!host) return null
    const frame = [x0 + BAR_REACH * w, y0, x1 - BAR_REACH * w, y1]
    const press = Math.min(1, (frame[2] - frame[0]) / (host[0].source[2] - host[0].source[0]))
    const stems = this.innerStems(INNER_STEMS.at, this.between(host[0], frame), y0 + INNER_STEMS.foot * h, through ? y1 : this.hangFrom(host[0]), press)
    // The bar across ⺆ belongs to 卄, those of 冄 to 冄.
    if (stems) host[0] = this.clearHook(host[0], stems[1])
    return stems && (through ? laid(host, stems) : laid(host.slice(0, -1), [...host.slice(-1), ...stems]))
  }

  /** Frames open to one side, crossed by horizontal bars (⿻⿰冂冂𠄠, the left of 𠛹): the frames stand
   *  level in equal cells, and each bar runs through every leg and past the outer two, as in 册 and
   *  冄. A character that is such frames and bars already takes the new bars among its own (⿻册一). */
  barredFrames(children, region, found = barredFrameParts(children)) {
    if (!found || this.excluded('一') || (found.whole && this.excluded(found.whole))) return null
    const bar = this.glyph('一')
    if (!bar) return null
    const [x0, y0, x1, y1] = region, w = x1 - x0, h = y1 - y0, n = found.frames.length
    const left = x0 + BAR_REACH * w, cell = w * (1 - 2 * BAR_REACH) / (n + FRAME_GAP * (n - 1))
    const drawn = found.frames.map((ch, i) => {
      const at = left + i * cell * (1 + FRAME_GAP)
      return this.barredFrame(ch, [at, y0, at + cell, y1])
    })
    if (!drawn.every(Boolean)) return null
    const frames = drawn.flat()
    const [bx0, by0, bx1, by1] = bar.box, sx = w / Math.max(bx1 - bx0, 1), sy = Math.min(1, Math.sqrt(sx))
    const heights = (found.frames[0] === '凵' ? BAR_HEIGHTS_OPEN_ABOVE : BAR_HEIGHTS)[found.bars]
    const wide = [x0, sx]
    // A held bar runs from the middle of one outer leg to the middle of the other.
    const leg = this.glyph('丨')?.box, legWidth = leg ? (leg[2] - leg[0]) * Math.min(1, sx) : 0, inset = legWidth * HELD_INSET
    const heldFrom = left + inset, heldWidth = x1 - BAR_REACH * w - legWidth * HELD_INSET_RIGHT - heldFrom
    const contours = heights.flatMap((share, k) => {
      const cy = y0 + share * h
      const [from, sx] = found.held && k === 0 ? [heldFrom, heldWidth / Math.max(bx1 - bx0, 1)] : wide
      const move = points => points.map((v, i) => i % 2 ? cy + (v - (by0 + by1) / 2) * sy : from + (v - bx0) * sx)
      return bar.contours.map(c => {
        const baked = c.scaled ?? [1, 1]
        return { ...c, light: move(c.light), heavy: move(c.heavy), scaled: [baked[0] * sx, baked[1] * sy],
          ...(c.width ? { width: [c.width[0] * sx, c.width[1] * sy] } : {}) }
      })
    })
    const bars = derived(bar, contours)
    const crossing = placed(bars, bars.box, bars.box.slice(), this.ink('一'), 'glyph 一')
    // Bars in a narrow box keep their length, which reaches both legs.
    crossing.balanceBox = [bx0, bars.box[1], bx1, bars.box[3]]
    crossing.lengthOnly = true
    // The frames of one character (册) are one leaf, and so are the strokes that draw one frame.
    if (this.separate) drawn.forEach((parts, i) => parts.forEach((part, k) => { if (k || (i && found.whole)) part.sameLeaf = true }))
    return found.barsFirst ? [crossing, ...frames] : [...frames, crossing]
  }

  /** 𠕁 for a face without it: two stems hung in a frame whose one bar ends at the legs, which fill `region`. */
  heldFrame(region) {
    const [frames, bars] = BARRED_CHARACTERS[BAR_HELD], out = BAR_REACH / (1 - 2 * BAR_REACH) * (region[2] - region[0])
    return this.barredFrames([], [region[0] - out, region[1], region[2] + out, region[3]],
      { frames, bars, barsFirst: false, whole: BAR_HELD, held: true })
  }

  /** ⿻火丷 / ⿻丷火 (癶-like variant in 𧔶, ⿱⿻火丷豆, ⿱⿻火丷目): central 人 arch flanked by
   *  two stacked dots along the left sweep and two stacked ticks along the right sweep, drawn from
   *  each face's own 人 and 丷 contours so the four dots never pile on top of each other. */
  fireBaOverlay(children, region) {
    if (children.length !== 2) return null
    const keys = children.map(keyOf)
    const fireIdx = keys.indexOf('火'), baIdx = keys.indexOf('丷')
    if (fireIdx < 0 || baIdx < 0) return null
    if (this.excluded('人') || this.excluded('丷')) return null
    const ren = this.glyph('人'), ba = this.glyph('丷')
    if (!ren || !ba || ba.contours.length < 2) return null
    const sorted = [...ba.contours].sort((a, b) => {
      const baBox = pointsBox(a.light), bbBox = pointsBox(b.light)
      return (baBox[0] + baBox[2]) - (bbBox[0] + bbBox[2])
    })
    const leftDot = derived(ba, [sorted[0]]), rightTick = derived(ba, [sorted[sorted.length - 1]])
    const [rx0, ry0, rx1, ry1] = region, rw = rx1 - rx0, rh = ry1 - ry0
    // In Regular, 人's apex and upper body sit ~7% left of its bounding-box center (long right sweep);
    // nudge 人 slightly right and pull the flanking dots left to center both symmetrically.
    const isRegular = this.fontStyle === 'regular'
    const renShift = isRegular ? 0.04 * rw : 0
    const leftShift = isRegular ? -0.015 * rw : 0
    const rightShift = isRegular ? -0.055 * rw : 0
    const renBox = [rx0 + renShift, ry0, rx1 + renShift, ry1]
    const placeStroke = (piece, cx, cy, hFrac) => {
      const [bx0, by0, bx1, by1] = piece.box
      const bw = Math.max(bx1 - bx0, 1), bh = Math.max(by1 - by0, 1)
      // In wide top-arch bands (rh < rw), keep the flanking dots substantial rather than hairlines.
      const flatBoost = rw > rh * 1.25 ? Math.min(1.22, Math.sqrt(rw / rh)) : 1
      let th = rh * hFrac * flatBoost
      let tw = th * (bw / bh)
      const maxW = rw * 0.20
      if (tw > maxW) { tw = maxW; th = tw * (bh / bw) }
      const target = [cx - tw / 2, cy - th / 2, cx + tw / 2, cy + th / 2]
      return this.place(piece, target, this.ink('丷'), 'overlay 丷')
    }
    const renPart = this.place(ren, renBox, this.ink('人'), 'overlay 人')
    // Lower pair (火's own flanking dots) and upper pair (丷's extra pair) follow 人's sweeps.
    const lowLeft = placeStroke(leftDot, rx0 + 0.14 * rw + leftShift, ry0 + 0.42 * rh, 0.27)
    const lowRight = placeStroke(rightTick, rx0 + 0.85 * rw + rightShift, ry0 + 0.42 * rh, 0.27)
    const highLeft = placeStroke(leftDot, rx0 + 0.25 * rw + leftShift, ry0 + 0.73 * rh, 0.26)
    const highRight = placeStroke(rightTick, rx0 + 0.74 * rw + rightShift, ry0 + 0.73 * rh, 0.26)
    const fireParts = [renPart, lowLeft, lowRight]
    const baParts = [highLeft, highRight]
    if (this.separate) {
      fireParts.forEach(p => { p.leaf = fireIdx })
      baParts.forEach(p => { p.leaf = baIdx })
    }
    return fireIdx < baIdx ? [...fireParts, ...baParts] : [...baParts, ...fireParts]
  }

  /** A side-by-side pair drawn across a part with one stem down its middle (⿻丅⿰ab), spelled as
   *  its halves seated either side of the stem: under a T's bar (⿸⿹丅ab), over a ⊥'s (⿺⿽丄ab),
   *  or beside a bare stem (⿲a丨b), so that both spellings are drawn alike. Null for any other
   *  overlay. */
  stemSeated(children, region) {
    if (children.length !== 2) return null
    for (const i of [0, 1]) {
      const stem = children[i], pair = children[1 - i]
      if (!Array.isArray(pair) || pair[0] !== '⿰' || pair.length !== 3 || pair.note) continue
      const shape = this.stemRooms(stem, region)?.shape
      if (shape === 'T') return ['⿸', ['⿹', stem, pair[1]], pair[2]]
      if (shape === '⊥') return ['⿺', ['⿽', stem, pair[1]], pair[2]]
      if (shape === '|') return ['⿲', pair[1], stem, pair[2]]
    }
    return null
  }

  /** Four flanking 人 around a smooth native frame. 𠁊 supplies its own four people;
   *  faces without it use the two compact people in 夾 and the unwarped curves of 夫.
   *  Bars and rows stay with the leaves that write them, including separate drawings. */
  flankedPeopleOverlay(children, region) {
    if (children.length !== 2) return null
    const frameIdx = children.findIndex(c => ['人', '大', '夫'].includes(c))
    if (frameIdx < 0) return null
    const frame = children[frameIdx], grid = children[1 - frameIdx]
    const isCongPair = Array.isArray(grid) && !grid.note && grid[0] === '⿱' && grid.length === 3
      && grid[1] === '从' && (grid[2] === '丛' || grid[2] === '从')
    const isFour = grid === '𠈌'
    if (!isCongPair && !isFour) return null
    const hasBottomBar = isCongPair && grid[2] === '丛'
    const [x0, y0, x1, y1] = region
    const w = x1 - x0, h = y1 - y0
    const box = (l, b, r, t) => [x0 + l * w, y0 + b * h, x0 + r * w, y0 + t * h]

    // Sections follow the native outlines through their bar intersections. Only the
    // bar branches are omitted; every curved segment of the two legs stays intact.
    const nativeCuts = {
      regular: { index: 0, hash: '98039a1655748a82a5380d50b27f6b2c678f0a29f024224f47371ae0d6428171', stem: [[4, 6], [12, 28], [34, 36], [42, 49]], bar: [[6, 12], [28, 34]], rows: [[1, 3], [2, 4]] },
      serif: { index: 4, hash: 'f4eec2cfab614ba27aa6865cedeb04637a3722c8f55861eb60641e9cfad4c568', stem: [[8, 10], [16, 24], [27, 29], [32, 33], [0, 2]], bar: [[10, 16], [24, 27]], rows: [[0, 2], [1, 3]] },
      sans: { index: 2, hash: 'a1851fa34ea201630b38b36fcf4625bbf3cd05c516f64f2d186f635701689daf', stem: [[8, 10], [13, 22], [25, 27], [2, 5]], bar: [[10, 13], [22, 25]], rows: [[1, 4], [0, 3]] },
    }
    const fuCuts = {
      'pen-writing': {
        hash: '928b1f70f883b05f4c532eb6e2e53b8d913db0fd2e344f1b9fc0395a9749ea76',
        shaft: [[6, 7], [13, 21], [30, 31]], top: [[7, 13], [21, 30]],
        yiIdx: 3, yiHash: '08e3b762f7733960d982b7a05ec3e847000ddb6ee563c79eae813ada78c1851d',
        yiLegs: [[20, 28]], yiBar: [[0, 6], [12, 20]],
      },
      woodblock: {
        hash: '8e07690cf585150697cdd93d4eb25d37bb0d20a5d2141b81cbae706c21eb963a',
        shaft: [[8, 9], [13, 17], [21, 22]], top: [[9, 13], [17, 21]],
        yiIdx: 0, yiHash: '0b328f18f2e465d462a02eb5b4abdb6f05773e324c11bf629e78b0968b945cc6',
        yiLegs: [[0, 5], [16, 19]], yiBar: [[5, 9], [12, 16]],
      },
      fangsong: {
        hash: '8ce748c27b99b49263d57a653faf628f74d4942c04e638aa14bace11e9f1b4b6',
        shaft: [[13, 14], [19, 32], [42, 44]], top: [[14, 19], [32, 42]],
        yiIdx: 1, yiHash: '91dc180ddb20cabd44381125332adfc724c52c3fde4c6b963776a6f72eeed73f',
        yiLegs: [[26, 47], [0, 4]], yiBar: [[4, 11], [16, 26]],
      },
    }
    const nativeSpec = nativeCuts[this.fontStyle]
    const native = nativeSpec && !this.excluded('𠁊') && this.glyph('𠁊')
    const spec = native ? nativeSpec : fuCuts[this.fontStyle]
    const donor = native ? '𠁊' : '夫'
    const glyph = native || (!this.excluded(donor) && this.own(donor) && this.glyph(donor))
    const index = native ? spec.index : 0
    if (!glyph || !spec || outlineDigest(this.glyphRecord(donor).p) !== spec.hash) return null
    const section = (g, idx, spans) => derived(g, [contourSections(g.contours, ...spans.map(([a, b]) => [idx, a, b]))])
    const place = (part, target, origin = donor) => placed(part, part.box, target, partInk(part), `flanked ${origin}`)
    let frameParts, upper, lower

    if (native && frame === '夫' && !hasBottomBar) {
      // Preserve the native 𠁊 geometry exactly, even when its two operands are separate.
      const target = fitted(glyph.box, region, this.C.STRETCH)
      const atNative = part => placed(part, part.box, mapped(part.box, glyph.box, target), partInk(glyph), `flanked ${donor}`)
      frameParts = [atNative(derived(glyph, [glyph.contours[index]]))]
      upper = spec.rows[0].map(i => atNative(derived(glyph, [glyph.contours[i]])))
      lower = spec.rows[1].map(i => atNative(derived(glyph, [glyph.contours[i]])))
    } else {
      const frameBox = box(0.04, 0, 0.96, 0.98)
      const floor = 0.35
      let seatedBar
      if (native) {
        const stem = section(glyph, index, spec.stem), bar = section(glyph, index, spec.bar)
        frameParts = [place(stem, mapped(stem.box, glyph.box, frameBox))]
        seatedBar = () => place(bar, mapped(bar.box, [bar.box[0], stem.box[1], bar.box[2], stem.box[3]], frameBox))
      } else {
        const yi = !this.excluded('奕') && this.own('奕') && this.glyph('奕')
        if (!yi || outlineDigest(this.glyphRecord('奕').p) !== spec.yiHash) return null
        // Combine 奕's unwarped low-fork 大 (bar at ~0.34, matching 𠁊) with 夫's straight upper shaft.
        const yiLegs = section(yi, spec.yiIdx, spec.yiLegs)
        const yiBar = section(yi, spec.yiIdx, spec.yiBar)
        const shaft = section(glyph, 0, spec.shaft)
        const yiFrame = [yiLegs.box[0], yiLegs.box[1], yiLegs.box[2], yi.box[3]]
        const legsTarget = mapped(yiLegs.box, yiFrame, frameBox)
        const barTarget = mapped(yiBar.box, yiFrame, frameBox)
        // Align the bottom of 夫's vertical shaft directly to the top intersection of 奕's legs
        // (ignoring the flared top brush head of 夫's shaft so the join is pixel-accurate).
        const topY = yiLegs.box[3] - 20
        const stubXs = []
        for (const c of yiLegs.contours) {
          for (let i = 0; i < c.light.length; i += 2) {
            if (c.light[i + 1] >= topY) stubXs.push(c.light[i])
          }
        }
        const stubMidX = (Math.min(...stubXs) + Math.max(...stubXs)) / 2
        const joinX = frameBox[0] + (stubMidX - yiFrame[0]) / (yiFrame[2] - yiFrame[0]) * (frameBox[2] - frameBox[0])
        const shaftBotY = shaft.box[1] + (shaft.box[3] - shaft.box[1]) * 0.25
        const shaftBotXs = []
        for (const c of shaft.contours) {
          for (let i = 0; i < c.light.length; i += 2) {
            if (c.light[i + 1] <= shaftBotY) shaftBotXs.push(c.light[i])
          }
        }
        const shaftBotMid = (Math.min(...shaftBotXs) + Math.max(...shaftBotXs)) / 2
        const scaleX = (frameBox[2] - frameBox[0]) / (yiFrame[2] - yiFrame[0])
        const shaftLeft = joinX - (shaftBotMid - shaft.box[0]) * scaleX
        const shaftRight = joinX + (shaft.box[2] - shaftBotMid) * scaleX
        const shaftBox = [shaftLeft, legsTarget[3] - 0.025 * h, shaftRight, frame === '人' ? frameBox[3] - 0.02 * h : frameBox[3]]
        frameParts = [place(yiLegs, legsTarget, '奕'), place(shaft, shaftBox, '夫')]
        seatedBar = () => place(yiBar, barTarget, '奕')
      }
      if (frame === '夫') frameParts.push(seatedBar())
      if (frame !== '人') {
        const top = native ? null : section(glyph, 0, spec.top)
        frameParts.push(...(top ? [place(top, box(0.12, 0.84, 0.88, 0.92))] : this.node('一', box(0.12, 0.84, 0.88, 0.92))))
      }
      let rows
      if (native) rows = spec.rows.map(row => row.map(i => derived(glyph, [glyph.contours[i]])))
      else {
        if (this.excluded('夾') || !this.own('夾')) return null
        const pair = this.node(['㇯', '夾', '大'], region)[0]?.part
        if (!pair) return null
        const mid = (pair.box[0] + pair.box[2]) / 2
        const halves = [[], []]
        for (const c of pair.contours) {
          const b = pointsBox(c.light)
          halves[Number((b[0] + b[2]) / 2 >= mid)].push(c)
        }
        if (halves.some(cs => !cs.length)) return null
        rows = [halves.map(cs => derived(pair, cs)), halves.map(cs => derived(pair, cs))]
      }
      const ceiling = frame === '人' ? 0.97 : 0.82
      const mid = (ceiling + floor) / 2
      // For non-native faces, center the flanking 人 columns symmetrically around the shaft's
      // actual mid-height stem so left and right flanks have equal spacing from the vertical stem.
      let leftX0 = x0 + 0.07 * w, leftX1 = x0 + 0.43 * w, rightX0 = x0 + 0.56 * w, rightX1 = x0 + 0.92 * w
      if (!native) {
        const shaftPart = frameParts[1]
        const sb = shaftPart.part.box
        const midLo = sb[1] + (sb[3] - sb[1]) * 0.40, midHi = sb[1] + (sb[3] - sb[1]) * 0.60
        const midXs = []
        for (const c of shaftPart.part.contours) {
          for (let i = 0; i < c.light.length; i += 2) {
            if (c.light[i + 1] >= midLo && c.light[i + 1] <= midHi) midXs.push(c.light[i])
          }
        }
        const t = shaftPart.target, s = shaftPart.source
        const stemLo = t[0] + (Math.min(...midXs) - s[0]) / (s[2] - s[0]) * (t[2] - t[0])
        const stemHi = t[0] + (Math.max(...midXs) - s[0]) / (s[2] - s[0]) * (t[2] - t[0])
        const gap = 0.032 * w, flankW = 0.315 * w
        const rightNudge = this.fontStyle === 'woodblock' ? -0.045 * w : 0
        leftX1 = stemLo - gap
        leftX0 = Math.max(x0 + 0.09 * w, leftX1 - flankW)
        rightX0 = stemHi + gap + rightNudge
        rightX1 = Math.min(x1 - 0.11 * w, rightX0 + flankW)
      }
      // Calligraphic/carved faces slant horizontal strokes upward left-to-right (bottom-left to
      // top-right), so the right flanking pair sits higher than the left pair to stay parallel to
      // the bars (matching native Regular 𠁊, where right 人 sits ~3% higher than left 人).
      const slantByStyle = { regular: 0.030, 'pen-writing': 0.036, woodblock: 0.024, fangsong: 0.044 }
      const halfSlant = (slantByStyle[this.fontStyle] ?? 0) / 2
      const row = (parts, bottom, top) => parts.map((part, i) => {
        const dy = i === 0 ? -halfSlant : halfSlant
        return place(part, i === 0
          ? [leftX0, y0 + (bottom + dy) * h, leftX1, y0 + (top + dy) * h]
          : [rightX0, y0 + (bottom + dy) * h, rightX1, y0 + (top + dy) * h], native ? donor : '夾')
      })
      upper = row(rows[0], mid + 0.005, ceiling)
      lower = row(rows[1], floor + 0.015, mid - 0.005)
      if (hasBottomBar) lower.push(seatedBar())
    }
    for (const p of frameParts.slice(1)) p.sameLeaf = true
    for (const p of upper.slice(1)) p.sameLeaf = true
    for (const p of lower.slice(isFour ? 0 : 1)) p.sameLeaf = true
    const gridParts = [...upper, ...lower]
    return frameIdx === 0 ? [...frameParts, ...gridParts] : [...gridParts, ...frameParts]
  }

  /** How the space beside a part's middle stem opens (Python's `_stem_rooms`): `shape` "T" below a bar the
   *  stem hangs from, "⊥" above one it stands on, "|" all along a bare stem; the part drawn in
   *  `region`; and the rooms left and right of the stem. Null where the stem is closed in, off
   *  centre or absent. A cross (十) opens both ways and takes the larger side. */
  stemRooms(stem, region) {
    const outer = this.node(stem, region)
    if (!outer.length) return null
    const ink = bounds(outer), width = ink[2] - ink[0], height = ink[3] - ink[1]
    const mid = (ink[0] + ink[2]) / 2, reach = STEM_REACH * (region[2] - region[0])
    if (width <= STEM_ASPECT * height) {
      return Math.abs(mid - (region[0] + region[2]) / 2) <= reach ? { shape: '|', outer, rooms: null } : null
    }
    const left = [region[0], region[1], mid, region[3]], right = [mid, region[1], region[2], region[3]]
    const least = this.C.CELL_ROOM * area(region)
    let best = null
    for (const [shape, ops] of [['T', ['⿹', '⿸']], ['⊥', ['⿽', '⿺']]]) {
      const rooms = [this.room(ops[0], outer, left), this.room(ops[1], outer, right)]
      if (rooms.some(r => !r || area(r) < least || r[3] - r[1] < STEM_ROOM * height)) continue
      // Each room runs from the stem out past the part's own edge on its side.
      if (rooms[0][2] < mid - reach || rooms[1][0] > mid + reach || rooms[0][0] > ink[0] + reach || rooms[1][2] < ink[2] - reach) continue
      const size = area(rooms[0]) + area(rooms[1])
      if (!best || size > best.size) best = { size, shape, rooms }
    }
    return best && { shape: best.shape, outer, rooms: best.rooms }
  }

  /** A side-by-side pair in the two cells a stroke down the middle of an opening makes (山's in 幽). */
  cells(op, outer, region, inner) {
    if (isComponentForm(keyOf(inner), this.fontStyle)) return null
    const C = this.C
    let tree = Array.isArray(inner) ? inner : null
    if (!tree && this.sequenceOf(inner)) { try { tree = this.parse(this.sequenceOf(inner)) } catch { tree = null } }
    if (!Array.isArray(tree) || tree[0] !== '⿰' || tree.length !== 3) return null
    const middle = (region[0] + region[2]) / 2
    const halves = [[region[0], region[1], middle, region[3]], [middle, region[1], region[2], region[3]]]
    const rooms = halves.map(half => this.room(op, outer, half))
    if (rooms.some(r => !r || area(r) < C.CELL_ROOM * area(region))) return null
    const grow = C.ROOM_MARGIN * this.stem0[0][0]
    return tree.slice(1).flatMap((child, i) => {
      const room = [rooms[i][0] - grow, rooms[i][1], rooms[i][2] + grow, rooms[i][3]]
      const found = this.host('⿰', i, child, [tree[2 - i]], room)
      if (!found) return this.node(child, room)
      return [placed(found.piece, found.piece.box, fitted(found.piece.box, room, C.CELL_STRETCH), this.ink(found.record.h), `host ${found.record.h}`)]
    })
  }

  // ---------------------------------------------------------------- operators beyond the composer
  /** ⿾ its operand mirrored left to right, ⿿ turned half round, about the region's centre. */
  flipped(op, child, region, atRoot) {
    this.approximate.add(op)
    const out = this.node(child, region, atRoot)
    this.standOnYen(child, out)
    const about = [(region[0] + region[2]) / 2, (region[1] + region[3]) / 2]
    for (const p of out) p.flips = [...p.flips ?? [], { x: true, y: op === ROTATE, about }]
    return out
  }

  /** ⿿ with an angle: its operand composed in a room that fills the region once turned, then turned.
   *  @param {number} angle @param {string | any[]} child @param {number[]} region @param {boolean} atRoot */
  turnedPart(angle, child, region, atRoot) {
    this.approximate.add(ROTATE)
    const out = this.node(child, turnedRoom(region, angle), atRoot)
    this.standOnYen(child, out)
    if (!angle) return out
    turnParts(out, region, angle)
    this.spaced = turnedSpacing(this.spaced, out, angle)
    return out
  }

  /** ㇯ a character less a component or a stroke KanjiVG names in it (鹿 less 比, 兵 less 丶): its
   *  own glyph without the outlines the export lists for that name (`G.ls`, written by
   *  `kanjivg_cuts.Cutter.taken`), or a precomputed overlapping-stroke cut (`G.lo`, written by
   *  `kanjivg_cuts.Cutter.taken_overlap`, including 1-based indexed cuts `name@k`), fitted to the
   *  region inside the host glyph's box. Null where the export lists none. Part by part, the
   *  drawing is the one part that is left, as it is for a remainder.
   *  @param {(string | any[])[]} children @param {number[]} region @param {number} [index] */
  less(children, region, index = 0) {
    const [first, taken] = children
    if (!this.hosted || typeof taken !== 'string' || Number.isNaN(index) || index < 0) return null
    const base = typeof first === 'string' ? first : this.spelled.has(keyOf(first)) ? null : this.bySequence(keyOf(first))
    if (!base || this.excluded(base)) return null
    const glyph = this.glyph(base), record = this.glyphRecord(base)
    if (!glyph || !record) return null
    const kept = this.keptWithout(base, taken, index)
    return kept && [placed(derived(glyph, kept, glyph.box), glyph.box, fitted(glyph.box, region, this.C.STRETCH), this.ink(base), `glyph ${base}`)]
  }

  /** The `ls` outline indices for `taken` on `record`, preferring the canonical KanjiVG stroke key
   *  for single strokes whose ideograph key was radical-variant aliased in pre-fix exports.
   *  @param {any} record @param {string} taken @returns {number[] | null} */
  listedOutlines(record, taken) {
    const ls = record?.ls
    if (!ls) return null
    const alias = STROKE_RECORD_KEY[taken]
    if (!alias) return ls[taken] ?? null
    const [canonical, radical] = alias
    if (ls[canonical]) return ls[canonical]
    const raw = ls[taken], poisoned = ls[radical]
    if (!raw) return null
    // Ignore pre-fix export entries where `ls[taken]` was copied from the radical-variant group (e.g. 千/册: ls['乀'] === ls['丿']).
    if (poisoned && raw.length === poisoned.length && raw.every((v, i) => v === poisoned[i])) return null
    return raw
  }

  /** The outlines a character keeps without `taken`, as the export names the part in it: all but the
   *  part's own (`ls`), or those of the glyph cut where the part joins them (`lo`). Null where it names none.
   *  @param {string} base @param {string} taken @param {number} [index] */
  keptWithout(base, taken, index = 0) {
    const glyph = this.glyph(base), record = this.glyphRecord(base)
    const gone = index === 0 ? this.listedOutlines(record, taken) : null
    if (gone) {
      const kept = glyph.contours.filter((_, k) => !gone.includes(k))
      return kept.length ? kept : null
    }
    const lo = record?.lo
    const key = STROKE_RECORD_KEY[taken]?.[0] ?? taken
    let cut = lo?.[index > 0 ? `${key}@${index}` : key] ?? (key !== taken ? lo?.[index > 0 ? `${taken}@${index}` : taken] : undefined)
    if (typeof cut === 'string') cut = lo[cut]
    if (!cut || typeof cut !== 'object') return null
    const kept = []
    if (Array.isArray(cut.u)) {
      for (const k of cut.u) if (glyph.contours[k]) kept.push(glyph.contours[k])
    }
    if (Array.isArray(cut.p)) kept.push(...partOf(cut).contours)
    return kept.length ? kept : null
  }

  /** ㇯ where nothing names the second operand's strokes in the character (KanjiVG has no 乌 or 鸟):
   *  the character's glyph without the one piece of it that touches no other and is shaped as the
   *  second operand's glyph is (the 一 of 乌), or without its one 艹 (`withoutGrass`). Null where no piece is, or more than one, and where
   *  the character's description lists its parts: 汨 is 氵 and 日, so no 口 is taken out of it.
   *  @param {(string | any[])[]} children @param {number[]} region */
  lessFree([base, taken], region) {
    if (this.partial || typeof base !== 'string' || typeof taken !== 'string' || this.excluded(base) || this.excluded(taken)) return null
    // Outlines named for the part that `less` would not take out are not looked for again.
    if (this.listedOutlines(this.glyphRecord(base), taken)) return null
    const sequence = this.sequenceOf(base)
    if (sequence && !sequence.startsWith(SUBTRACT)) return null
    const glyph = this.glyph(base), part = this.glyph(taken)
    if (!glyph) return null
    let kept = null
    // ⺿ is the 艹 of four strokes; the base holds one or the other, whichever its font draws.
    if (taken === '艹' || taken === '⺿') {
      const grass = withoutGrass(glyph, this.mayHoldGrass(base))
      if (grass?.length === 0) return null
      kept = grass
    }
    if (!kept && part) {
      const pieces = freePieces(glyph).map(piece => ({ piece, drawn: derived(glyph, piece.map(k => glyph.contours[k])) }))
      const like = test => pieces.filter(({ drawn }) => test(drawn)).map(({ piece }) => piece)
      let alike = like(drawn => resembles(drawn, part))
      if (!alike.length) alike = like(drawn => isBar(drawn) && isBar(part) && resembles(drawn, part, ALIKE_BARS))
      if (alike.length === 1) kept = glyph.contours.filter((_, k) => !alike[0].includes(k))
    }
    if (!kept?.length) return null
    return [placed(derived(glyph, kept, glyph.box), glyph.box, fitted(glyph.box, region, this.C.STRETCH), this.ink(base), `glyph ${base}`)]
  }

  /** Whether a character may hold a 艹: its description leads to one, it has none, or one
   *  of its parts has no record loaded. 甘 and 冓 lead to 卄 and 𠀎, which a cut at the necks would take a 艹 out of.
   *  @param {string} ch @param {Set<string>} [seen] */
  mayHoldGrass(ch, seen = new Set()) {
    if (GRASS.has(ch)) return true
    if (seen.has(ch)) return false
    seen.add(ch)
    const sequence = this.sequenceOf(ch)
    if (!sequence) return seen.size === 1 ? !this.atomic(ch) : !this.rec(ch, false)
    if (sequence === ch) return false
    let tree
    try { tree = this.parse(sequence) } catch { return true }
    return leafTexts(tree).some(leaf => leaf !== EMPTY && this.mayHoldGrass(leaf, seen))
  }

  /** The middle left-falling stroke of 豕 branches from a single contour. Follow its outline
   *  from one junction on the curved spine to the other; the closing segment restores the spine. */
  pigStroke(region) {
    if (this.excluded('豕') || this.excluded('㇒') || !['fangsong', 'regular', 'pen-writing', 'woodblock'].includes(this.fontStyle)) return null
    const record = this.glyphRecord('豕')
    if (!record) return null
    const range = {
      '2e8d4b61d8889cede37fbe0bef05400c5a8cb558c44b335cf5ec4808da22b908': [17, 23],
      '8f0596f65d2bcfc3ae019ded11f9c82857addc2904915e5f29c439c3e3149fcc': [102, 119],
      '4f2e166995a6f999dd84103ce7e698d80e5fd3a0e2e6bc84ebad7ae115bd3814': [21, 24],
      'e9f4554c4a816a4705c851b8bd6d3ad464f230a3165710fa0c527d32dc96120b': [18, 20],
    }[outlineDigest(record.p)]
    if (!range) return null
    const glyph = partOf(record), contour = glyph.contours[0]
    const [first, last] = range, ops = contour.ops
    const length = commands => commands.reduce((n, op) => n + 2 * op[1], 0)
    const start = length(ops.slice(0, first)), end = length(ops.slice(0, last + 1))
    const kept = points => Float64Array.from([...points.slice(0, start), ...points.slice(end - 2)])
    const body = derived(glyph, [{ ...contour, ops: [...ops.slice(0, first), ['L', 1], ...ops.slice(last + 1)],
      light: kept(contour.light), heavy: kept(contour.heavy) }, ...glyph.contours.slice(1)])
    const target = fitted(glyph.box, region, this.C.STRETCH)
    const result = placed(body, glyph.box, target, this.ink('豕'), 'glyph 豕 minus ㇒')
    if (!this.separate) return [result]
    const stroke = derived(glyph, [{ ...contour, ops: [['M', 1], ...ops.slice(first, last + 1)],
      light: contour.light.slice(start - 2, end), heavy: contour.heavy.slice(start - 2, end) }])
    return [result, { ...placed(stroke, glyph.box, target, this.ink('豕'), 'stroke of 豕'), cut: true }]
  }

  /** ㇯ the first operand less the second: its own outlines where the export cut them, else the
   *  glyph without what KanjiVG names so (`less`, including precomputed overlapping cuts `G.lo`
   *  and 1-based indexed occurrences), else what is left of its description, else the glyph
   *  without the strokes most like it (`erased`). */
  subtracted(node, region, atRoot) {
    const children = node.slice(1)
    const index = takenIndex(node)
    if (children[0] === '豕' && children[1] === '㇒' && index === 0) {
      // The left-falling stroke of 𧰧, which every face leaves out alike.
      const native = this.pigStroke(region) ?? this.less(children, region, 2)
      if (native) return native
    }
    // A stroke named once in the character goes from its own outlines, and the rest keeps its shape.
    const own = index === 0 && typeof children[1] === 'string' && strokesOf(children[1])?.length === 1 ? this.less(children, region, 0) : null
    const left = own ?? this.toldAs(node, () => this.remainder(node, region, atRoot)) ?? (!Number.isNaN(index) ? this.less(children, region, index) : null)
      ?? (index === 0 ? this.lessFree(children, region) : null)
    if (left) {
      // One part stands for every leaf of the subtraction. Of several, which leaf each draws is not
      // known, and a span of none keeps them from being counted as a leaf apiece.
      for (const p of left) p.leafSpan = left.length === 1 ? leafTexts(node).length : 0
      return left
    }
    if (leafTexts(node).some(isEmpty)) {
      // A description still being written shows the slot left to fill.
      this.approximate.add(SUBTRACT)
      return [...this.node(children[0], region, atRoot), ...this.node(children[1], region).filter(p => p.empty !== undefined)]
    }
    const out = this.toldAs(node, () => this.erased(node, region, atRoot))
    for (const p of out) p.leafSpan = out.length === 1 ? leafTexts(node).length : 0
    return out
  }

  /** What has been noted of the drawing so far; calling the result forgets what a drawing given up noted since. */
  drawingState() {
    const lists = ['columns', 'spaced', 'interlocked', 'joints', 'sweeps'].map(name => [name, [...this[name]]])
    const sets = ['approximate', 'missingGlyphs', 'nativeEnclosures'].map(name => [name, new Set(this[name])])
    const maps = ['subtractions', 'resolutions'].map(name => [name, new Map(this[name])])
    return () => { for (const [name, held] of [...lists, ...sets, ...maps]) this[name] = held }
  }

  /** `draw` with what it took out of the parts of `node` told of `node` itself, unless they were written so. */
  toldAs(node, draw) {
    const before = new Map(this.subtractions), out = draw()
    const inner = [...this.subtractions.values()].filter(at => !before.has(at.sequence) && !this.writtenKey.includes(at.sequence))
    if (!inner.length) return out
    for (const at of inner) this.subtractions.delete(at.sequence)
    const own = this.writtenKey.includes(keyOf(node)) && this.subtractions.has(keyOf(node))
    if (!own) this.tookOut(node, ['none', 'cut', 'similar', 'exact'].find(how => inner.some(at => at.how === how)), inner.map(at => at.took).join(''))
    return out
  }

  /** Tell what a subtraction took out where it is not the part as written: `how` is `similar` for a
   *  stroke or part like it, `cut` for a place in the ink where it would sit, `none` where nothing went. */
  tookOut(node, how, took) {
    // A character written out while drawing (𧰧 as ㇯豕㇒) is told as it was written.
    const encoded = at => {
      if (!Array.isArray(at)) return at
      const name = this.spelled.has(keyOf(at)) ? null : this.bySequence(keyOf(at))
      return name ?? mapOperands(at, encoded)
    }
    const own = keyOf(node), sequence = this.writtenKey.includes(own) ? own : keyOf(mapOperands(node, encoded))
    this.subtractions.set(sequence, { sequence, how, took })
    if (how !== 'exact') this.approximate.add(SUBTRACT)
  }

  /**
   * ㇯ where the character's record does not name the part once and for all. Its strokes are looked for in the
   * character, then in each component of its description, down to their strokes: first by name, then by
   * the shape of the contours, then in the ink. Only a part that is no few strokes, or that is
   * nowhere in the ink, is cut out where its own outline sits best.
   * @param {any[]} node @param {number[]} region @param {boolean} [atRoot] @returns {any[]}
   */
  erased(node, region, atRoot = false) {
    const taken = [], indices = []
    let base = node
    while (Array.isArray(base) && base[0] === SUBTRACT) { taken.push(base[2]); indices.push(takenIndex(base) || 0); base = base[1] }
    const indexed = indices.some(Boolean)
    const char = typeof base === 'string' ? base : this.spelled.has(keyOf(base)) ? null : this.bySequence(keyOf(base))
    const wanted = taken.map(part => strokesOf(part) ?? this.strokesIn(part))
    const strokes = wanted.every(Boolean) ? wanted.flat() : null
    const glyph = char && !this.excluded(char) ? this.glyph(char) : null
    const grass = glyph && taken.length === 1 && GRASS.has(taken[0]) ? withoutGrass(glyph, true) : null
    if (grass?.length) return [placed(derived(glyph, grass, glyph.box), glyph.box, fitted(glyph.box, region, this.C.STRETCH), this.ink(char), `glyph ${char}`)]
    if (glyph && indexed && strokes?.length === 1) {
      const named = namedStrokes(listing(this.glyphRecord(char), glyph.contours.length, cut => partOf(cut).contours), strokes, glyph.contours, { index: indices[0] })
      const part = this.hosted && named && withoutNamed(glyph, named, this.stem0[1][0] * 0.4)
      if (part) return [placed(part, glyph.box, fitted(glyph.box, region, this.C.STRETCH), this.ink(char), `glyph ${char}`)]
    }
    if (glyph && strokes && !indexed) for (const by of ['name', 'shape', 'ink']) {
      const left = this.erase(char, strokes, by)
      if (!left) continue
      this.tookOut(node, left.how, left.took)
      return [placed(left.part, glyph.box, fitted(glyph.box, region, this.C.STRETCH), this.ink(char), `glyph ${char}`)]
    }
    // A character the face draws from its description (Fangsong 帀 as ⿱一巾) gives the part up there.
    const sequence = !glyph && typeof base === 'string' && !this.excluded(base) ? this.sequenceOf(base) : null
    let tree = Array.isArray(base) ? base : null
    if (sequence && sequence !== base) try { tree = this.parse(sequence) } catch { /* drawn some other way */ }
    if (Array.isArray(tree) && tree[0] !== SUBTRACT) {
      let rest = tree, held = true
      for (let k = taken.length - 1; k >= 0 && held; k--) [rest, held] = this.without(rest, keyOf(taken[k]), taken[k], indices[k])
      if (held && rest !== null && leafTexts(rest).some(leaf => leaf !== EMPTY)) return this.opened(rest, region, atRoot)
    }
    if (Array.isArray(base)) {
      // Written out: the last operand that holds the part gives it.
      const lent = !indexed && strokes && this.lentStroke(base, strokes)
      if (lent) { this.tookOut(node, lent.how, lent.took); return this.node(lent.tree, region, atRoot) }
    }
    // Of several strokes, each goes from the last operand that has it (the hook of 𡨴 is 亅, its bar the foot of 皿).
    const peeled = !indexed && strokes && strokes.length > 1 && Array.isArray(tree) && tree[0] !== SUBTRACT ? this.peeled(tree, strokes) : null
    if (peeled) { this.tookOut(node, peeled.how, peeled.took); return this.node(peeled.tree, region, atRoot) }
    const whole = glyph ? [placed(glyph, glyph.box, fitted(glyph.box, region, this.C.STRETCH), this.ink(char), `glyph ${char}`)] : this.node(base, region, atRoot).map(p => ({ ...p }))
    const thin = this.stem0[1][0] * 0.4
    // A character drawn as another less a stroke (𧰧 is ㇯豕㇒), or written as an entity: its ink is looked through all the same.
    if (!glyph && !indexed && strokes) {
      const at = whole.reduce((best, p) => !p.cut && p.part?.contours.length > (best?.part?.contours.length ?? 0) ? p : best, null)
      const found = at && (shapedStrokes(at.part, strokes) ?? inkStrokes(at.part, strokes, this.stem0[0][0]))
      const part = found && (found.some(f => f.gone) ? carve(at.part, joined(found.map(f => f.gone)), thin) : withoutNamed(at.part, [{ touches: found.map(f => f.at), cut: null }], thin))
      if (part) {
        this.tookOut(node, found[0].how, found.map(f => f.took).join(''))
        const left = whole.filter(p => !p.cut).map(p => p === at ? { ...p, part } : p)
        if (!atRoot || typeof base !== 'string' || !isComponentForm(base, this.fontStyle)) return left
        // A form cut from a character stands where that one writes it (half of an em to the right); what is left of it stands alone, in the middle.
        const target = union(left.map(p => p.target)), by = (region[0] + region[2] - target[0] - target[2]) / 2
        return left.map(p => ({ ...p, target: [p.target[0] + by, p.target[1], p.target[2] + by, p.target[3]] }))
      }
    }
    let gone = '', rough = false
    for (const [k, part] of taken.entries()) {
      // An index past every like part names nothing to take.
      if (indices[k]) continue
      const back = this.drawingState()
      let own
      try { own = this.node(part, this.face).filter(p => p.empty === undefined && p.part?.contours.length) } finally { back() }
      if (!own.length || !whole.length) continue
      const drawn = partIn(own), at = whole.reduce((best, p) => p.part?.contours.length > (best.part?.contours.length ?? 0) ? p : best)
      const alike = likeContours(at.part, drawn), left = alike ? withoutNamed(at.part, [{ touches: alike, cut: null }], thin) : carve(at.part, seated(at.part, drawn), thin)
      if (left) { at.part = left; gone += keyOf(part); if (!alike) rough = true }
    }
    this.tookOut(node, !gone ? 'none' : rough ? 'cut' : 'similar', gone)
    return whole
  }

  /** The plain strokes a character's description leads to, last first, or null. @param {any} part @returns {string[] | null} */
  strokesIn(part, depth = SUBTRACT_DEPTH) {
    const known = strokesOf(part)
    if (known || depth === 0) return known
    let tree = part
    if (typeof part === 'string') {
      const sequence = this.sequenceOf(part)
      if (!sequence || sequence === part) return null
      try { tree = this.parse(sequence) } catch { return null }
    }
    if (!Array.isArray(tree) || tree[0] === SUBTRACT) return null
    const each = tree.slice(1).map(child => this.strokesIn(child, depth - 1))
    return each.every(Boolean) ? each.reverse().flat() : null
  }

  /**
   * A character's glyph without `strokes`, looked for `by` name, shape or ink in the character itself
   * and then in the components of its description, last written first; the component is drawn from
   * its own glyph in its place, the rest from the character's outlines.
   * @param {string} char @param {string[]} strokes @param {string} by @param {number} [depth] @param {boolean} [first] Whether the first of several alike goes, as a description counts them.
   * @returns {{ part: any, how: string, took: string } | null}
   */
  erase(char, strokes, by, depth = SUBTRACT_DEPTH, first = false) {
    const glyph = this.excluded(char) ? null : this.glyph(char)
    if (!glyph) return null
    const thin = this.stem0[1][0] * 0.4
    const own = () => {
      if (by === 'name') {
        const found = this.hosted && namedStrokes(listing(this.glyphRecord(char), glyph.contours.length, cut => partOf(cut).contours), strokes, glyph.contours, { first })
        const part = found && withoutNamed(glyph, found, thin)
        return part ? { part, how: found.every(at => at.how === 'exact') ? 'exact' : 'similar', near: found.some(at => at.near), took: found.map(at => at.name.replace(/@(\d+)$/, '[$1]')).join('') } : null
      }
      const found = by === 'shape' ? shapedStrokes(glyph, strokes, first) : inkStrokes(glyph, strokes, this.stem0[0][0], first)
      const whole = found?.flatMap(at => at.at ?? [])
      const part = !found ? null : whole.length ? withoutNamed(glyph, [{ touches: whole, cut: null }], thin) : carve(glyph, joined(found.map(at => at.gone)), thin)
      return part ? { part, how: found[0].how, near: true, took: found.map(at => at.took).join('') } : null
    }
    return own() ?? (depth > 0 ? this.eraseWithin(char, glyph, strokes, by, depth) : null)
  }

  /** A character's glyph without the strokes of `taken` looked for together (`groupedStrokes`): 小 in 东.
   *  The one drawn as one contour with other strokes is cut out of it where the others say it stands.
   *  @param {string} base @param {any} taken */
  withoutGroup(base, taken) {
    if (typeof taken !== 'string' || this.excluded(base) || this.excluded(taken) || strokesOf(taken)?.length === 1) return null
    const glyph = this.glyph(base), part = this.glyph(taken), found = glyph && part && groupedStrokes(glyph, part)
    if (!found) return null
    const rest = derived(glyph, glyph.contours.filter((_, k) => !found.at.includes(k)), glyph.box)
    if (found.missing === null || !found.room) return rest.contours.length ? rest : null
    const named = Object.entries(this.glyphRecord(taken)?.ls ?? {}).find(([name, at]) => at.length === 1 && at[0] === found.missing && strokesOf(name)?.length === 1)
    if (!named) return null
    const em = glyph.box[3] - glyph.box[1], { room } = found, size = [0, 1].map(axis => room[axis + 2] - room[axis]), upright = size[1] > size[0] * 2
    // A stem heavier than the face's usual one is found with a wider line. What goes stands where the
    // others say, and is about as long.
    for (const wide of [1, 1.4, 1.8, 2.2]) {
      const cut = inkStrokes(rest, [named[0]], this.stem0[0][0] * wide)
      const left = cut && carve(rest, upright ? besideBars(rest, joined(cut.map(at => at.gone ?? []))) : joined(cut.map(at => at.gone ?? [])), this.stem0[1][0] * 0.4)
      const gone = left && lostBox(rest.contours, left.contours), along = size[0] > size[1] ? 0 : 1
      if (gone && [0, 1].every(axis => Math.abs(gone[axis] + gone[axis + 2] - room[axis] - room[axis + 2]) / 2 < em * (axis === along ? 0.2 : 0.1))
        && gone[along + 2] - gone[along] > size[along] * 0.75) return left
    }
    return null
  }

  /** `erase` in the components of a character. */
  eraseWithin(char, glyph, strokes, by, depth) {
    const sequence = this.sequenceOf(char)
    if (!sequence || sequence.startsWith(SUBTRACT)) return null
    let tree
    try { tree = this.parse(sequence) } catch { return null }
    if (!Array.isArray(tree)) return null
    for (let i = tree.length - 1; i > 0; i--) {
      const child = tree[i], name = typeof child === 'string' ? child : this.bySequence(keyOf(child))
      if (!name || name === char || strokesOf(name)) continue
      const entry = this.hostsOf(keyOf(child), this.slot(tree[0], i - 1), true).find(h => h.h === char && h.k)
      if (!entry) continue
      const left = this.erase(name, strokes, by, depth - 1)
      if (!left) continue
      const from = this.glyph(name).box, piece = this.pieceOf(entry), room = tightBox(piece)
      const part = derived(glyph, [...glyph.contours.filter((_, k) => !entry.k.includes(k)), ...carried(left.part, from, room, Boolean(glyph.reverse))], glyph.box)
      return { ...left, part, took: `${name}${left.took}` }
    }
    return null
  }

  /** A description with each of `strokes` taken out of the last operand that is it or holds it, or null.
   *  @returns {{ tree: any, how: string, took: string } | null} */
  peeled(tree, strokes) {
    let rest = tree, how = 'exact', took = ''
    const take = (at, stroke, depth = SUBTRACT_DEPTH) => {
      if (typeof at === 'string') {
        if (isEmpty(at)) return null
        const known = strokesOf(at)
        if (known) return known.length === 1 && sameStroke(known[0], stroke) ? { tree: null, how: 'exact', took: at } : null
        for (const by of ['name', 'shape', 'ink']) {
          const left = this.erase(at, [stroke], by)
          if (left) return { ...left, tree: [SUBTRACT, at, stroke] }
        }
        // A component the face has no glyph for is looked into where it is drawn from its own description.
        const sequence = depth > 0 && !this.excluded(at) && !this.glyph(at) ? this.sequenceOf(at) : null
        if (!sequence || sequence === at) return null
        try { at = this.parse(sequence) } catch { return null }
        if (!Array.isArray(at)) return null
        depth--
      }
      if (at[0] === SUBTRACT && !at.note) {
        // Another stroke of an operand that has given one: they are looked for together.
        const gone = [stroke]
        let from = at
        for (; Array.isArray(from) && from[0] === SUBTRACT && !from.note; from = from[1]) gone.unshift(from[2])
        if (typeof from !== 'string' || !gone.every(part => strokesOf(part)?.length === 1)) return null
        for (const by of ['name', 'shape', 'ink']) {
          const left = this.erase(from, gone, by)
          if (left) return { ...left, took: stroke, tree: [SUBTRACT, at, stroke] }
        }
        return null
      }
      // Mirrored or turned, an operand's strokes are others.
      if (at[0] === SUBTRACT || at.note || at.length === 2) return null
      for (let i = at.length - 1; i > 0; i--) {
        const left = take(at[i], stroke, depth)
        if (!left) continue
        const kept = [...at.slice(1, i), ...(left.tree === null ? [] : [left.tree]), ...at.slice(i + 1)]
        if (kept.length === at.length - 1) return { ...left, tree: [at[0], ...kept] }
        // One operand fewer: a row or stack of three goes on as one of two.
        const op = kept.length === 2 ? { '⿲': '⿰', '⿳': '⿱' }[at[0]] : null
        return kept.length === 1 ? { ...left, tree: kept[0] } : op ? { ...left, tree: [op, ...kept] } : null
      }
      return null
    }
    for (const stroke of strokes) {
      const left = Array.isArray(rest) ? take(rest, stroke) : null
      if (!left || left.tree === null) return null
      rest = left.tree
      took += left.took
      how = ['cut', 'similar', 'exact'].find(name => name === how || name === left.how)
    }
    return { tree: rest, how, took }
  }

  /** A description with the strokes taken out of the last operand that names them, else of the last
   *  that draws them, or null. @returns {{ tree: any[], how: string, took: string } | null} */
  lentStroke(tree, strokes) {
    for (const by of ['name', 'shape', 'ink']) {
      const search = at => {
        if (typeof at === 'string') {
          const left = isEmpty(at) || strokesOf(at) ? null : this.erase(at, strokes, by)
          return left && { ...left, tree: strokes.reduce((rest, stroke) => [SUBTRACT, rest, stroke], at) }
        }
        if (at[0] === SUBTRACT) return null
        for (let i = at.length - 1; i > 0; i--) {
          const left = search(at[i])
          if (left) return { ...left, tree: Object.assign([...at.slice(0, i), left.tree, ...at.slice(i + 1)], at.note ? { note: at.note } : {}) }
        }
        return null
      }
      const found = search(tree)
      if (found) return found
    }
    return null
  }

  /**
   * A description whose operands hold a subtraction, where a character is written the same without it
   * (愼 for ⿰忄㇯眞丶): that character's own outlines, the strokes gone from the operand they are taken
   * out of. Null where the character's record does not name them inside that operand.
   * @param {any} node @param {number[]} region
   */
  lessNative(node, region) {
    if (!this.hosted || !Array.isArray(node) || node.note || node[0] === SUBTRACT || !node.slice(1).some(child => Array.isArray(child) && child[0] === SUBTRACT)) return null
    const baseOf = child => { while (Array.isArray(child) && child[0] === SUBTRACT) child = child[1]; return child }
    const plain = [node[0], ...node.slice(1).map(baseOf)], char = this.spelled.has(keyOf(plain)) ? null : this.bySequence(keyOf(plain))
    if (!char || this.excluded(char) || subtracts(plain)) return null
    const glyph = this.glyph(char), record = this.glyphRecord(char)
    if (!glyph || !record || !this.own(char)) return null
    const names = listing(record, glyph.contours.length, cut => partOf(cut).contours), frame = fitted(glyph.box, region, this.C.STRETCH), out = [], told = []
    for (let i = 1; i < node.length; i++) {
      const entry = this.hostsOf(keyOf(plain[i]), this.slot(node[0], i - 1), true).find(h => h.h === char && h.k)
      if (!entry) return null
      const piece = this.pieceOf(entry)
      let part = piece
      if (node[i] !== plain[i]) {
        const taken = []
        let at = node[i]
        for (; Array.isArray(at) && at[0] === SUBTRACT; at = at[1]) { if (at.note) return null; taken.push(at[2]) }
        const strokes = taken.map(strokesOf)
        if (!strokes.every(Boolean)) return null
        // Of several alike the one goes that goes where the operand stands alone.
        const first = typeof plain[i] === 'string' && taken.every(part => this.count(plain[i], keyOf(part)) > 0)
        const found = namedStrokes(names, strokes.flat(), glyph.contours, { allowed: touches => touches.every(k => entry.k.includes(k)), first })
        const inside = derived(glyph, entry.k.map(k => glyph.contours[k]), piece.box)
        part = found && withoutNamed(inside, found.map(at => ({ ...at, touches: at.touches.map(k => entry.k.indexOf(k)) })), this.stem0[1][0] * 0.4)
        if (!part) return null
        part = derived(glyph, part.contours, piece.box)
        if (!first || found.some(at => at.near)) told.push([node[i], found])
      }
      out.push(Object.assign(placed(part, piece.box, mapped(piece.box, glyph.box, frame), this.ink(char), `host ${char}`),
        node[i] === plain[i] ? {} : { leafSpan: leafTexts(node[i]).length }))
    }
    for (const [at, found] of told) this.tookOut(at, found.every(f => f.how === 'exact') ? 'exact' : 'similar', found.map(f => f.stroke).join(''))
    return out
  }

  /**
   * A row or stack whose operands hold a subtraction, laid out as it is with those operands whole
   * (⿰忄眞 for ⿰忄㇯眞丶), so that what stands beside keeps its form. Null where an operand is not one
   * part of its own glyph there.
   * @param {any} node @param {number[]} region @param {boolean} [atRoot]
   */
  lessSeated(node, region, atRoot = false) {
    if (!this.hosted || !Array.isArray(node) || node.note || !'⿰⿱⿲⿳'.includes(node[0])) return null
    const less = child => Array.isArray(child) && child[0] === SUBTRACT
    if (!node.slice(1).some(less) || leafTexts(node).some(isEmpty)) return null
    const plain = [node[0], ...node.slice(1).map(child => { while (less(child)) child = child[1]; return child })]
    if (plain.slice(1).some((child, i) => less(node[i + 1]) && typeof child !== 'string')) return null
    const back = this.drawingState()
    const seated = () => {
      const parts = this.node(plain, region, atRoot)
      if (parts.length !== plain.length - 1) return null
      const out = []
      for (const [i, part] of parts.entries()) {
        const child = node[i + 1]
        if (!less(child)) { out.push(part); continue }
        const left = part.origin === `glyph ${plain[i + 1]}` ? this.subtracted(child, part.target, false) : null
        if (left?.length !== 1 || left[0].origin !== part.origin || left[0].source.some((v, k) => Math.abs(v - part.source[k]) > 1)) return null
        out.push({ ...part, part: left[0].part, leafSpan: leafTexts(child).length })
      }
      return out
    }
    let out = null
    try { out = seated() } catch (error) { if (!(error instanceof LookupError)) throw error }
    if (!out) back()
    return out
  }

  /**
   * What is left of a character when parts are taken out of it (㇯馬灬, ㇯㇯卿𠂎卩, ㇯[1]王一), drawn from the
   * character's own outlines: each part that stays is the cut the export made of it in that
   * character, set where it lies there. A part that lies inside one of the character's operands
   * is taken out of that operand in the same way, in the operand's place. Where the export has no
   * cut of a part that stays, the glyph without what KanjiVG names so is drawn (`less`), and
   * failing that what is left of the description is composed, the place of each part taken out
   * left empty. Null where the character has no description or does not hold
   * the part.
   * @param {any[]} node @param {number[]} region @param {boolean} [atRoot]
   * @returns {any[] | null}
   */
  remainder(node, region, atRoot = false) {
    const taken = []
    let base = node
    while (Array.isArray(base) && base[0] === SUBTRACT) { taken.unshift([base[2], takenIndex(base)]); base = base[1] }
    if (typeof base !== 'string' || this.excluded(base) || taken.some(([, index]) => Number.isNaN(index))) return null
    const sequence = this.sequenceOf(base), glyph = this.glyph(base)
    if (!sequence || !glyph) return null
    let tree
    try { tree = this.parse(sequence) } catch { return null }
    if (!Array.isArray(tree)) return null
    // Where a part stands at the same place more than once (the two 𥃭 of 㒹), the export lists
    // the character's cuts of it in reading order, a cut or none for each: every part of the
    // description is numbered among its likes before any is taken out.
    const order = new Map(), seen = new Map()
    /** @param {any} at @param {string} op @param {number} index @param {string} path */
    const number = (at, op, index, path) => {
      const like = `${this.slot(op, index)}\t${keyOf(at)}`
      order.set(path, seen.get(like) ?? 0)
      seen.set(like, (seen.get(like) ?? 0) + 1)
      if (Array.isArray(at)) at.slice(1).forEach((child, i) => number(child, at[0], i, `${path}.${i}`))
    }
    tree.slice(1).forEach((child, i) => number(child, tree[0], i, `${i}`))
    for (const [part, index] of taken) {
      const [next, found] = this.without(tree, keyOf(part), part, index)
      if (!found) return null
      tree = next
    }
    // The character whole is set in the region as its glyph is; each part keeps its place in that.
    const frame = fitted(glyph.box, region ?? this.face, this.C.STRETCH)
    const out = []
    /** @param {any} at @param {string} op @param {number} index @param {string} path @returns {boolean} */
    const draw = (at, op, index, path) => {
      if (at === null) return true
      const inner = Array.isArray(at) && at[0] === SUBTRACT
      if (Array.isArray(at) && !inner && lacks(at)) return at.slice(1).every((child, i) => draw(child, at[0], i, `${path}.${i}`))
      let whole = at
      while (Array.isArray(whole) && whole[0] === SUBTRACT) whole = whole[1]
      const entry = this.hostsOf(keyOf(whole), this.slot(op, index), true).filter(h => h.h === base)[order.get(path)]
      if (!entry || !this.cutOf(entry) || !this.hostErAgrees(entry, at) || !this.hostXiaoAgrees(entry, at) || !this.hostYenAgrees(entry, at)) return false
      const piece = this.pieceOf(entry), target = mapped(piece.box, glyph.box, frame)
      if (!inner) { out.push(placed(piece, piece.box, target, this.ink(base), `host ${base}`)); return true }
      const rest = this.remainder(at, target)
      if (rest) out.push(...rest)
      return Boolean(rest)
    }
    if (tree.slice(1).every((child, i) => draw(child, tree[0], i, `${i}`))) return out
    // The character's own glyph without what KanjiVG names so comes before a drawing of what is
    // left of its description, as `Composer._without` has it.
    const named = taken.length === 1 ? this.less([base, taken[0][0]], region ?? this.face, taken[0][1]) : null
    if (named) return named
    // A stroke of the character's own goes from its outlines, and the rest keeps its shape.
    const strokes = taken.map(([part, index]) => index === 0 ? strokesOf(part) : null)
    if (strokes.every(Boolean)) for (const by of ['name', 'shape']) {
      const left = this.erase(base, strokes.reverse().flat(), by, 0, true)
      // Of strokes named alike the first is the one a description without an index means.
      if (left?.near) this.tookOut(node, left.how, left.took)
      if (left) return [placed(left.part, glyph.box, frame, this.ink(base), `glyph ${base}`)]
    }
    // A part of several strokes goes from the character's outlines where they are drawn as the part is. The match is by
    // likeness alone, so it is asked only where another remnant is to stand in the gap.
    const grouped = this.pairing === node && taken.length === 1 && taken[0][1] === 0 ? this.withoutGroup(base, taken[0][0]) : null
    if (grouped) this.tookOut(node, 'similar', taken[0][0])
    if (grouped) return [placed(grouped, glyph.box, frame, this.ink(base), `glyph ${base}`)]
    return this.opened(tree, region, atRoot)
  }

  /** What is left of a description, the place of each part taken out (null) left empty. */
  opened(tree, region, atRoot) {
    /** @param {any} at @returns {any} */
    const open = at => at === null ? GONE : Array.isArray(at) ? mapOperands(at, open) : at
    return this.node(open(tree), region, atRoot).filter(part => !Number.isNaN(part.empty))
  }

  /**
   * A description with a part written `key` taken out, as [description, whether it was found, how
   * many more to pass]: the parts written `key` are counted in reading order, into the characters
   * that hold one, and the one `skip` of them passes is taken. Its place is left null, and a
   * character that holds it in its own description becomes that character less the part, the
   * index counted inside it.
   * @param {any} tree @param {string} key @param {any} part @param {number} [skip]
   * @returns {[any, boolean, number]}
   */
  without(tree, key, part, skip = 0) {
    if (tree === null) return [tree, false, skip]
    if (typeof tree === 'string' || tree[0] === SUBTRACT) {
      if (tree === key) return skip === 0 ? [null, true, 0] : [tree, false, skip - 1]
      let whole = tree, gone = 0
      while (Array.isArray(whole)) { if (keyOf(whole[2]) === key) gone++; whole = whole[1] }
      const held = Math.max(this.count(whole, key) - gone, 0)
      return skip < held ? [subtraction(tree, part, skip), true, 0] : [tree, false, skip - held]
    }
    if (!lacks(tree) && keyOf(tree) === key) return skip === 0 ? [null, true, 0] : [tree, false, skip - 1]
    const out = Object.assign([tree[0]], tree.note ? { note: tree.note } : {})
    let found = false
    for (const child of tree.slice(1)) {
      if (found) { out.push(child); continue }
      const [next, hit, rest] = this.without(child, key, part, skip)
      out.push(next)
      found = hit
      skip = rest
    }
    return [found ? out : tree, found, skip]
  }

  /** How many parts written `key` a character's description holds, in itself or in an operand's,
   *  a part that is `key` counted once and not looked into. */
  count(ch, key, depth = SUBTRACT_DEPTH) {
    const sequence = depth > 0 && !this.excluded(ch) ? this.sequenceOf(ch) : null
    if (!sequence) return 0
    let tree
    try { tree = this.parse(sequence) } catch { return 0 }
    /** @param {any} node @returns {number} */
    const inside = node => keyOf(node) === key ? 1
      : Array.isArray(node) ? node.slice(1).reduce((n, child) => n + inside(child), 0)
        : node !== ch ? this.count(node, key, depth - 1) : 0
    return Array.isArray(tree) ? tree.slice(1).reduce((n, child) => n + inside(child), 0) : 0
  }

  // ---------------------------------------------------------------- fitting
  // While a drawing meets data not loaded yet it is drawn again once that has loaded, so until then the
  // mask-based fitting is skipped: the pass only has to find out what else the drawing needs.
  get partial() { return (this.data.missing?.size ?? 0) > 0 }
  fit(outer, inner, region, stem, C, options) {
    if (this.partial) return false
    if (options?.room && !options.bounds) {
      const r = options.room
      const padX = 0.1 * (r[2] - r[0]), padY = 0.1 * (r[3] - r[1])
      const bounds = [
        Math.max(region[0], r[0] - padX),
        Math.max(region[1], r[1] - padY),
        Math.min(region[2], r[2] + padX),
        Math.min(region[3], r[3] + padY),
      ]
      if (fitInside(outer, inner, region, stem, C, { ...options, bounds })) return true
    }
    return fitInside(outer, inner, region, stem, C, options)
  }
  collide(outer, inner, region, size) { return this.partial ? 0 : collision(outer, inner, region, size) }

  // The two mouths of 吅 flank 尤 below the bar. In corner notation
  // the right mouth (over the hook) precedes the left one.
  youOverlay(node) {
    return isYouOverlay(node) && this.ruleOn('corner-enclosures') && !this.excluded('口') && !this.excluded('尤') && !this.excluded('吅') &&
      this.glyph('口') && this.glyph('尤') ? youCorners() : null
  }

  /** Join 乚 to the falling stroke of ㇇ before seating the upper-right operand.
   *  The two strokes remain separate leaves. Proportions follow the reference in #685. */
  hookedStrokeFrame(run, region, foot) {
    if (this.excluded(foot.child) || this.forced(foot.child)) return null
    const glyph = this.drawnGlyph(run.base)
    let hook = this.drawnGlyph(foot.child)
    if (!glyph || !hook) return null
    const head = cornerHead(glyph, this.fontStyle === 'fangsong')
    if (this.fontStyle === 'fangsong') {
      // Widen the floor of the narrow 乚 without doubling its stem weight.
      const [x0, , x1] = tightBox(hook)
      const taper = points => points.map((v, i) => i % 2 ? v : v - 0.46 * Math.min(v - x0, (x1 - v) * 0.65))
      hook = derived(hook, hook.contours.map(c => ({ ...c, light: taper(c.light), heavy: taper(c.heavy) })))
    }
    const headBox = tightBox(head), hookBox = tightBox(hook)
    const headWidth = 0.37, headHeight = 0.91, hookHeight = 0.64, depth = 0.10
    // The outlines separate a tenth of the way down 乚. Align their facing edges
    // there and keep the brush cap inside the outer edge of the falling stroke.
    const { edges } = strokeProfile(head, headBox)
    const footProfile = strokeProfile(hook, hookBox)
    const cap = edges((1 - hookHeight) / headHeight)
    const slope = edges((1 - hookHeight * (1 - depth)) / headHeight)
    const stem = footProfile.edges(depth)
    if (!cap || !slope || !stem || stem[0] >= headWidth * slope[1]) return null
    const left = Math.max(headWidth * cap[0], (headWidth * slope[1] - stem[0]) / (1 - stem[0]))
    const seat = box => mapped(box, [0, 0, 1, 1], region)
    const frame = placed(head, headBox, seat([0, 1 - headHeight, headWidth, 1]), this.ink(run.base), `glyph ${run.base}`)
    frame.sharedFrame = 'hooked-stroke-frame'
    foot.room = seat([left, 0, 1, hookHeight])
    foot.part = placed(hook, hookBox, foot.room, this.ink(foot.child), `glyph ${foot.child}`)
    frame.fixed = foot.part.fixed = true
    const floor = Math.max(0.20, hookHeight * footProfile.tipHeight() + 0.04)
    run.slots.find(s => s.op === '⿺').room = seat([0.425, floor, 0.94, 0.975])
    return { ...run, frame }
  }

  /** Measure every opening against the bare frame before drawing any contents.
   * Otherwise the counter of a placed 口 can become the next operand's room. */
  sharedRooms(node, region) {
    if (!this.separate && Array.isArray(node) && isComponentForm(keyOf(node[1]), this.fontStyle)) return null
    const run = enclosureRun(node)
    if (!run || this.excluded(run.base) || this.forced(run.base)) return null
    // A frame that its own strokes fill has no openings to share: `filledFrame` makes the room.
    if (FILLED_FRAMES.has(run.base) && run.slots[0].op === '⿵' && run.slots[0].index === null) return null
    const lower = yuLowerCorner(run)
    if (lower && this.ruleOn('yu-stroke-frame')) {
      const joined = jyuCorners(this, run, region, lower)
      if (joined) {
        // A vacant slot contributes no left edge to the visible bounds.
        if (isEmpty(lower.child)) lower.room[0] = joined.frame.target[0]
        return joined
      }
    }
    const foot = hookedCorner(run)
    if (foot && this.ruleOn('hooked-stroke-frame')) {
      const joined = this.hookedStrokeFrame(run, region, foot)
      if (joined) return joined
    }
    const { base, slots } = run
    const ops = new Set(slots.map(slot => slot.op))
    const distinctCorners = ops.size === slots.length && slots.every(slot => corners.has(slot.op))
    const rule = distinctCorners ? 'corner-enclosures' : 'multiple-openings'
    if (!this.ruleOn(rule)) return null
    const glyph = this.drawnGlyph(base)
    if (!glyph) return null
    const frame = this.place(glyph, region, this.ink(base), `glyph ${base}`)
    const openings = new Map()
    for (const op of ops) {
      if (distinctCorners) {
        // Opposite corners can share a vertical band (尤).
        const sides = this.ENCLOSE[op]
        const adjacent = slots.some(other => other.op !== op && [...sides].some(side => this.ENCLOSE[other.op].includes(side)))
        const room = this.roomFromInk(op, [frame], frame.target, 80, adjacent ? 'quadrant' : 'side')
        if (!room) return null
        openings.set(op, [room])
      } else {
        const group = slots.filter(slot => slot.op === op)
        const numbered = group.some(slot => slot.index !== null)
        const rooms = indexedEnclosureRooms(this, op, [frame], frame.target, numbered ? 48 : 80, !numbered)
        openings.set(op, numbered ? rooms : inferredOpenings(op, rooms, frame.target, group.length))
      }
    }
    if (!assignOpenings(slots, openings)) return null
    for (const slot of slots) slot.room = shrunk(slot.room, this.C.OPENING_SHARE)
    // Level repeated operands where their openings have a common band.
    if (slots.length === 2 && slots[0].child === slots[1].child) {
      const [a, b] = slots.map(slot => slot.room)
      const low = Math.max(a[1], b[1]), high = Math.min(a[3], b[3])
      if (high - low >= 0.75 * Math.min(a[3] - a[1], b[3] - b[1])) {
        a[1] = b[1] = low
        a[3] = b[3] = high
      }
    }
    frame.sharedFrame = rule
    return { base, frame, slots }
  }

  /** A cross or T keeps its full glyph while the operand fits proportionally in its open quadrant.
   * Enclosure teachers and swept feet describe frames; two crossing bars use their actual opening.
   */
  quadrantSurround(op, children, region) {
    if (!['⿸', '⿹', '⿺', '⿽'].includes(op) || typeof children[0] !== 'string') return null
    if (this.excluded(children[0]) || this.enclosureForm(op, children[0]) || this.forced(children[0])) return null
    const glyph = this.drawnGlyph(children[0])
    if (!glyph || this.partial) return null
    const outer = [this.place(glyph, region, this.ink(children[0]), `glyph ${children[0]}`)]
    const size = 64, ink = fill(groupRings(outer), size, drawnBox(outer[0]))
    const rows = [], cols = []
    for (let i = 0; i < size; i++) {
      let row = 0, col = 0
      for (let j = 0; j < size; j++) { row += ink[i * size + j]; col += ink[j * size + i] }
      if (row >= 0.65 * size) rows.push(i)
      if (col >= 0.65 * size) cols.push(i)
    }
    if (!rows.length || !cols.length) return null
    const r0 = rows[0], r1 = rows[rows.length - 1], c0 = cols[0], c1 = cols[cols.length - 1]
    if (r1 - r0 >= 16 || c1 - c0 >= 16) return null
    // A junction on both edges is an ordinary corner, such as 厂 or 广.
    if (![(r0 + r1) / 2, (c0 + c1) / 2].some(mid => mid >= 16 && mid <= 48)) return null
    let total = 0, rest = 0
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
      total += ink[r * size + c]
      // Allow the lean and terminals of brush and serif bars.
      if ((r < r0 - 4 || r > r1 + 4) && (c < c0 - 4 || c > c1 + 4)) rest += ink[r * size + c]
    }
    if (rest > 0.12 * total) return null
    const opening = this.room(op, outer, region)
    if (!opening) return null
    const room = shrunk(opening, this.C.OPENING_SHARE)
    const own = typeof children[1] === 'string' && !this.excluded(children[1]) ? this.drawnGlyph(children[1]) : null
    const inner = this.node(children[1], own ? own.box : this.face)
    const source = bounds(inner), target = fitted(source, room, 1)
    for (const part of inner) part.target = targetFor(part, mapped(drawnBox(part), source, target))
    for (const part of [...outer, ...inner]) part.fixed = true
    return [...outer, ...inner]
  }

  /** The largest inscribed rectangle inside the sole closed counter of `outer`, clear of its ink.
   *  Returns null when `outer` has zero or multiple closed counters (ambiguous for ⿴). */
  singleClosedCavity(outer, region, size = 96) {
    if (this.partial) return null
    const ink = fill(groupRings(outer), size, region)
    const total = size * size
    const visited = new Uint8Array(total)
    const queue = new Int32Array(total)
    let head = 0, tail = 0
    for (let i = 0; i < size; i++) {
      for (const idx of [i, (size - 1) * size + i, i * size, i * size + size - 1]) {
        if (!ink[idx] && !visited[idx]) { visited[idx] = 1; queue[tail++] = idx }
      }
    }
    while (head < tail) {
      const idx = queue[head++], r = (idx / size) | 0, c = idx % size
      if (r > 0) { const ni = idx - size; if (!ink[ni] && !visited[ni]) { visited[ni] = 1; queue[tail++] = ni } }
      if (r + 1 < size) { const ni = idx + size; if (!ink[ni] && !visited[ni]) { visited[ni] = 1; queue[tail++] = ni } }
      if (c > 0) { const ni = idx - 1; if (!ink[ni] && !visited[ni]) { visited[ni] = 1; queue[tail++] = ni } }
      if (c + 1 < size) { const ni = idx + 1; if (!ink[ni] && !visited[ni]) { visited[ni] = 1; queue[tail++] = ni } }
    }
    const minPixels = Math.max(12, Math.round(total * 0.0018))
    let holeCount = 0, soleHole = null
    for (let i = 0; i < total; i++) {
      if (ink[i] || visited[i]) continue
      let hHead = 0, hTail = 0
      const comp = []
      visited[i] = 1
      comp.push(i); hTail++
      while (hHead < hTail) {
        const idx = comp[hHead++], r = (idx / size) | 0, c = idx % size
        if (r > 0) { const ni = idx - size; if (!ink[ni] && !visited[ni]) { visited[ni] = 1; comp.push(ni); hTail++ } }
        if (r + 1 < size) { const ni = idx + size; if (!ink[ni] && !visited[ni]) { visited[ni] = 1; comp.push(ni); hTail++ } }
        if (c > 0) { const ni = idx - 1; if (!ink[ni] && !visited[ni]) { visited[ni] = 1; comp.push(ni); hTail++ } }
        if (c + 1 < size) { const ni = idx + 1; if (!ink[ni] && !visited[ni]) { visited[ni] = 1; comp.push(ni); hTail++ } }
      }
      if (comp.length >= minPixels) {
        holeCount++
        if (holeCount > 1) return null
        soleHole = comp
      }
    }
    if (!soleHole) return null
    const hole = new Uint8Array(total)
    for (let i = 0; i < soleHole.length; i++) hole[soleHole[i]] = 1
    let best = null
    const heights = new Int32Array(size)
    for (let row = 0; row < size; row++) {
      for (let c = 0; c < size; c++) heights[c] = hole[row * size + c] ? heights[c] + 1 : 0
      const stack = []
      for (let col = 0; col <= size; col++) {
        const h = col < size ? heights[col] : 0
        while (stack.length && heights[stack.at(-1)] >= h) {
          const top = stack.pop()
          const height = heights[top], left = stack.length ? stack.at(-1) + 1 : 0, width = col - left
          if (!height || !width) continue
          const areaPx = height * width
          if (!best || areaPx > best[0]) best = [areaPx, row - height + 1, row + 1, left, col]
        }
        stack.push(col)
      }
    }
    if (!best) return null
    const [, r0, r1, c0, c1] = best
    const w = (region[2] - region[0]) / size, h = (region[3] - region[1]) / size
    const marginX = this.C.ROOM_MARGIN * this.stem0[0][0] / Math.max(w, 1e-6)
    const marginY = this.C.ROOM_MARGIN * this.stem0[0][0] / Math.max(h, 1e-6)
    const padX = Math.min(marginX, (c1 - c0) * 0.2)
    const padY = Math.min(marginY, (r1 - r0) * 0.2)
    return [
      region[0] + (c0 + padX) * w,
      region[3] - (r1 - padY) * h,
      region[0] + (c1 - padX) * w,
      region[3] - (r0 + padY) * h,
    ]
  }

  /** The largest empty box inside `region` the placed enclosing part closes on its closed sides,
   *  `ROOM_MARGIN` stroke widths clear of its ink (`_room`). On an open side the box stops at the
   *  part's own ink, so an enclosed part sits between the arms (凵, 門) rather than over their tips. */
  room(op, outer, region, size = 48) {
    return this.partial ? null : this.roomFromInk(op, outer, region, size)
  }

  // A verified donor already supplies every contour needed for this scan,
  // even when a sketch is still waiting for an unrelated sibling's record.
  roomFromInk(op, outer, region, size = 48, corner = null) {
    const C = this.C
    const ink = fill(groupRings(outer), size, region)
    const margin = Math.max(1, pyRound(C.ROOM_MARGIN * this.stem0[0][0] / ((region[2] - region[0]) / size)))
    const blocked = grown(ink, size, margin)
    // Each closed side must have ink between the room and the region's edge: prefix counts make
    // that a lookup.
    const pre = new Int32Array((size + 1) * (size + 1))
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++)
      pre[(r + 1) * (size + 1) + c + 1] = ink[r * size + c] + pre[r * (size + 1) + c + 1] + pre[(r + 1) * (size + 1) + c] - pre[r * (size + 1) + c]
    const sum = (r0, r1, c0, c1) => r1 <= r0 || c1 <= c0 ? 0
      : pre[r1 * (size + 1) + c1] - pre[r0 * (size + 1) + c1] - pre[r1 * (size + 1) + c0] + pre[r0 * (size + 1) + c0]
    const sides = this.ENCLOSE[op]
    let inkTop = size, inkBottom = -1, inkLeft = size, inkRight = -1
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
      if (!ink[r * size + c]) continue
      if (r < inkTop) inkTop = r
      if (r > inkBottom) inkBottom = r
      if (c < inkLeft) inkLeft = c
      if (c > inkRight) inkRight = c
    }
    const rows = [sides.includes('T') ? 0 : inkTop, sides.includes('B') ? size : inkBottom + 1]
    const cols = [sides.includes('L') ? 0 : inkLeft, sides.includes('R') ? size : inkRight + 1]
    let best = null, bestOpen = null
    const heights = new Int32Array(size)
    for (let row = rows[0]; row < rows[1]; row++) {
      for (let c = 0; c < size; c++) heights[c] = blocked[row * size + c] ? 0 : heights[c] + 1
      const stack = []
      for (let col = cols[0]; col <= cols[1]; col++) {
        const h = col < cols[1] ? heights[col] : 0
        while (stack.length && heights[stack.at(-1)] >= h) {
          const top = stack.pop()
          const height = heights[top], left = stack.length ? stack.at(-1) + 1 : cols[0], width = col - left
          if (!height || !width) continue
          const r0 = row - height + 1, r1 = row + 1, c0 = left, c1 = col
          if (corner) {
            if (Math.min(width, height) < size * 0.14) continue
            if (sides.includes('L') ? c0 + c1 <= size : c0 + c1 >= size) continue
            if (corner === 'quadrant' && (sides.includes('T') ? r0 + r1 <= size : r0 + r1 >= size)) continue
          }
          const closed = { L: sum(r0, r1, 0, c0), R: sum(r0, r1, c1, size), T: sum(0, r0, c0, c1), B: sum(r1, size, c0, c1) }
          if ([...sides].every(s => closed[s] > 0)) {
            const area = height * width
            if (!best || area > best[0]) best = [area, r0, r1, c0, c1]
            // A lower-right enclosure (⿽) opens above and to the left: prefer a room
            // whose open sides have no enclosing ink (above 弋/戈's bar, not under it).
            if (op === '⿽' && closed.T === 0 && closed.L === 0 && (!bestOpen || area > bestOpen[0])) {
              bestOpen = [area, r0, r1, c0, c1]
            }
          }
        }
        stack.push(col)
      }
    }
    if (bestOpen) best = bestOpen
    if (!best) return null
    const [, r0, r1, c0, c1] = best, w = (region[2] - region[0]) / size, h = (region[3] - region[1]) / size
    return [region[0] + c0 * w, region[3] - r1 * h, region[0] + c1 * w, region[3] - r0 * h]
  }

  /** `room` opened out over the sides `op` closes, where it is short of `FIT_FLOOR` of the region: a
   *  part centred in the room alone would sit away from a short arm. */
  held(room, op, region, size = 48) {
    const sides = this.ENCLOSE[op], C = this.C
    const w = (region[2] - region[0]) / size, h = (region[3] - region[1]) / size
    const room2 = Math.round(size * C.OPEN_ROOM)
    const give = cells => Math.max(0, Math.min(room2, Math.round(size * FIT_FLOOR) - cells))
    const across = give((room[2] - room[0]) / w), along = give((room[3] - room[1]) / h)
    return [sides.includes('L') ? Math.max(region[0], room[0] - across * w) : room[0],
      sides.includes('T') ? Math.max(region[1], room[1] - along * h) : room[1],
      sides.includes('R') ? Math.min(region[2], room[2] + across * w) : room[2],
      sides.includes('B') ? Math.min(region[3], room[3] + along * h) : room[3]]
  }

  /** Whether `ch` is a chevron roof in a ⿵ rather than an enclosing frame: 入, 人, 𠆢 and 八
   *  have no enclosing walls, so the operand below hangs under them as a stack rather than sitting
   *  between their legs. Other ⿵ outers (such as 戊, 戌, 几, 齊, 齐, 网, 乃, 内, 冇, 冈, 夙) are
   *  enclosing frames even when their standalone glyph has a narrow pocket or no host cuts. */
  roof(ch) {
    return typeof ch === 'string' && ROOF_OUTERS.has(ch)
  }

  /** A stack's neighbouring operands, remembered so their ink can be settled after weighting. */
  recordJoints(op, groups) {
    if (this.AXIS[op] !== 1 || groups.length < 2) return
    for (let k = 1; k < groups.length; k++) this.joints.push([groups[k - 1], groups[k]])
  }

  /** Two stacked operands whose bands share an edge but whose ink, lightened by `balance`, leaves a
   *  seam: raise the lower one until its ink meets the upper's. A gap wider than `FACING` down the
   *  stack is the layout's own, and stays. */
  settleJoints() {
    if (this.partial) return
    const C = this.C
    for (const [above, below] of this.joints) {
      if (!above.length || !below.length) continue
      // The upright of a shared frame can reach into the row above after
      // weighting. Keep the style's minimum gap at the nearest stroke.
      if (below.some(p => p.sharedFrame)) {
        const gap = facing(above, below, 1)
        const least = Math.max(this.facingLeast(1), C.ROOM_MARGIN * this.stem0[1][0]) * this.carried
        if (gap && gap.min < least) apart(above, below, 1, least - gap.min, C.SQUEEZE)
        continue
      }
      const box = bounds(below), aboveBox = bounds(above)
      if (Math.abs(aboveBox[1] - box[3]) > 1) continue
      const gap = inkBounds(above)[1] - inkBounds(below)[3]
      // The layout's own gap is measured at the size the character was laid out in.
      if (!(gap > 0) || gap >= C.FACING[1] * this.carried) continue
      const to = [box[0], box[1], box[2], box[3] + gap]
      if (stretchOf(box, to) > C.STRETCH) continue
      for (const part of below) part.target = targetFor(part, mapped(drawnBox(part), box, to))
    }
  }

  /** A part held over a swept foot is fitted before the drawing is weighted. In a small cell
   *  `balance` thickens both and the clearance closes: where the part's ink then comes within
   *  `ROOM_MARGIN` of a stroke of the swept glyph's, or `SWEEP_CLEAR` of a foot drawn out under it, the part is fitted again, no larger than it
   *  stood and inside the box its ink stood in. Returns whether a part was made smaller, so that the
   *  caller can weight it again at its new size. Runs before `settleJoints`, which closes a stack
   *  on the ink this leaves. */
  settleSweeps() {
    let resized = false
    // The pair is kept `ROOM_MARGIN` of the stroke the drawing is weighted to apart. `fitInside`
    // clears half of `ROOM_MARGIN` of the width it is given, to the nearest cell, so it is given two
    // strokes and what keeps the rounding from closing the gap. It counts its cells along rows and
    // columns, which is √2 short of the way to a slanted foot.
    const C = this.C, stroke = this.stroke[0]
    const plain = p => ({ ...p, flips: undefined })
    for (const [outer, inner] of this.sweeps) {
      if (!outer?.length || !inner?.length) continue
      // A mirror over the whole pair leaves its parts where they stand to each other, and
      // `fitInside` moves targets, which are the unmirrored boxes: fit the pair without it. A pair
      // whose parts are mirrored apart is left as it is.
      const flips = JSON.stringify(outer[0].flips ?? [])
      if ([...outer, ...inner].some(p => JSON.stringify(p.flips ?? []) !== flips)) continue
      const frame = outer.map(plain), held = inner.map(plain)
      const foot = outer.some(p => p.origin?.startsWith('swept')) ? inkBounds(frame) : null
      const margin = Math.max(C.ROOM_MARGIN * stroke, foot ? SWEEP_CLEAR * Math.min(foot[2] - foot[0], foot[3] - foot[1]) : 0)
      const [bx0, by0, bx1, by1] = bounds(held), width = bx1 - bx0, height = by1 - by0
      // The raster covers the part and twice the margin round it, square so that its cells are:
      // ink further off cannot come within the margin of a part that stays inside its box.
      const stood = inkBounds(held), side = Math.max(stood[2] - stood[0], stood[3] - stood[1]) + 4 * margin
      const cx = (stood[0] + stood[2]) / 2, cy = (stood[1] + stood[3]) / 2, cell = side / SETTLE_SIZE
      const region = [cx - side / 2, cy - side / 2, cx + side / 2, cy + side / 2]
      if (!near(frame, held, region, margin, SETTLE_SIZE)) continue
      // A cell of slack lets a part that is clear where it stands pass at its own size.
      const limit = [stood[0] - cell, stood[1] - cell, stood[2] + cell, stood[3] + cell]
      if (!fitInside(frame, held, region, (2 * margin * (foot ? Math.SQRT2 : 1) + cell) / C.ROOM_MARGIN, C, { size: SETTLE_SIZE, room: bounds(held), bounds: limit })) continue
      // A placement under a cell from where the part stood is the raster's rounding, not a move.
      const shift = Math.max(...held.flatMap((p, i) => p.target.map((edge, k) => Math.abs(edge - inner[i].target[k]))))
      if (shift < cell) continue
      held.forEach((p, i) => { inner[i].target = p.target })
      const [x0, y0, x1, y1] = bounds(held)
      if (x1 - x0 < 0.98 * width || y1 - y0 < 0.98 * height) resized = true
    }
    return resized
  }

  /** The height a cut keeps in a stack band the layout has no usual box for: the height its own
   *  proportion gives at the band's width, where the band is taller than `HOST_EXTENT` times that;
   *  zero where the band already fits it. */
  cutBand(box, source) {
    const width = box[2] - box[0], aspect = (source[3] - source[1]) / Math.max(source[2] - source[0], 1)
    if (!(width > 0 && aspect > 0)) return 0
    return (box[3] - box[1]) / width > this.C.HOST_EXTENT * aspect ? aspect * width : 0
  }
  /** Neighbouring parts moved apart where they face each other closer than `FACING` (`_space`), or,
   *  down a stack, closed on each other where the donor drew them into each other: two cuts from
   *  different glyphs meet where the layout put their boxes, which leaves the seam 芙 has no 夫 for
   *  and the gap below the 一 of ⿱一𧘇. The gap the donor itself drew says which stacks the designer
   *  closed, and the pair is settled one way or the other, never squeezed apart and then drawn back.
   *  A median gap can look clear while one stroke reaches into the other (𠂊's hook into 巾's bar);
   *  the closest strokes keep the style's least gap as well, and an export without one settles
   *  overlapping ink by the overlap. */
  /** Per-style least gap at the closest facing strokes (`Style.facing_least` in `compose.py`),
   *  resolved per axis when an export omits or partially specifies `FACING_LEAST`. */
  facingLeast(axis) {
    const fallback = STYLE_FACING_LEAST[this.fontStyle] ?? DEFAULT_FACING_LEAST
    return this.C.FACING_LEAST?.[axis] ?? fallback[axis]
  }

  /** When stacked operands place sparse vertical stem bottoms (丨, e.g. 𦥑+同 in 興, 𠔿 in 㒷,
   *  𦥑+車 in 輿) directly over a wide flat horizontal bar (一), extend the upper group's bottom
   *  to plug cleanly into the bar instead of pushing them apart with a floating air gap. */
  connectStemsToBar(a, b) {
    if (b.length !== 1) return false
    const bar = b[0].target
    const faceH = Math.max(this.face[3] - this.face[1], 1)
    const barH = bar[3] - bar[1], barW = bar[2] - bar[0]
    if (!(barH > 0 && barH < 0.14 * faceH && barW > 3 * barH)) return false
    const boxA = union(a.map(p => p.target))
    const aH = boxA[3] - boxA[1], aW = boxA[2] - boxA[0]
    if (!(aH > 120 && aW > 80)) return false
    const gap = boxA[1] - bar[3]
    if (gap < -0.5 * barH || gap > 0.14 * faceH) return false
    const ringsA = groupRings(a)
    if (!ringsA.length) return false
    const N = 64
    const mask = fill(ringsA, N, boxA)
    let botCols = 0, stemCols = 0, minC = N, maxC = -1
    for (let c = 0; c < N; c++) {
      let bot = false, mid = false, high = false
      for (let r = N - 5; r < N; r++) if (mask[r * N + c]) { bot = true; break }
      if (!bot) continue
      botCols++
      if (c < minC) minC = c
      if (c > maxC) maxC = c
      for (let r = N - 11; r < N - 5; r++) if (mask[r * N + c]) { mid = true; break }
      for (let r = N - 18; r < N - 12; r++) if (mask[r * N + c]) { high = true; break }
      if (mid && high) stemCols++
    }
    if (!botCols || botCols / N >= 0.45 || stemCols / botCols < 0.65) return false
    const stemX0 = boxA[0] + (minC / N) * aW
    const stemX1 = boxA[0] + ((maxC + 1) / N) * aW
    if (bar[0] > stemX0 + 0.05 * barW || bar[2] < stemX1 - 0.05 * barW) return false
    const wantBot = bar[3] - 0.35 * barH
    if (boxA[1] <= wantBot) return true
    const to = [boxA[0], wantBot, boxA[2], boxA[3]]
    for (const part of a) part.target = mapped(part.target, boxA, to)
    return true
  }

  space(axis, groups, nested = false, yieldEnabled = true, children = []) {
    if (this.partial) return
    const C = this.C
    const least = this.facingLeast(axis)
    for (let k = 0; k + 1 < groups.length; k++) {
      const a = groups[k], b = groups[k + 1]
      if (axis === 1 && a?.length && b?.length && this.connectStemsToBar(a, b)) continue
      const closed = axis === 1 && a?.length && b?.length && this.closed(b, a, nested ? CLOSED_NESTED : 1)
      if (axis === 1 && yieldEnabled
          && isInterlockedVerticalPair(a, b, { facingY: C.FACING[1], stem: this.stem0[0][0] })) {
        const stem = this.stem0[0][0], laid = b.map(p => [p.part, p.target])
        const held = this.staticFace && k === 0 && children.length === 2 && HOLDING_ARCHES.has(keyOf(children[0]))
        // What an arch holds whose top could only be drawn in by bending a stroke it runs on into, or, in a
        // face that weights its parts, by cutting a bar back past the wall it caps, stands whole where the
        // arch can be drawn shorter over it, as Pen and Sans keep the bar of 石 whole under 殳 in 磬; the
        // pair is then kept apart as it stands.
        const raised = k === 0 && children.length === 2 && RAISED_ARCHES.has(children[0])
        // A face that weights its parts draws in every bar end; the arch is only raised where the bar reaches
        // a stem past what lies below it, not for the short serif end of a box such as 日 in 春.
        const joined = raised && (held ? drawsInJoined(a, b) : drawsInJoined(a, b, { reach: stem }))
        if (raised && (joined || (!held && cutsWall(a, b, stem)))) {
          const fit = archOver(a, b, stem)
          if (fit) {
            this.interlocked.push([a, b, 0, false])
            continue
          }
        }
        if (held) fitUnderArch(a, b, { stem })
        else resolveInterlockCollision(a, b, { stem })
        let overlap = inkOverlap(a, b)
        if (overlap > INTERLOCK_WELD) {
          const fitted = b.map(p => [p.part, p.target])
          b.forEach((p, i) => { [p.part, p.target] = laid[i] })
          if (trimFirstStroke(a, b)) resolveInterlockCollision(a, b, { stem, centred: held })
          const trimmed = inkOverlap(a, b)
          if (trimmed < overlap) overlap = trimmed
          else b.forEach((p, i) => { [p.part, p.target] = fitted[i] })
        }
        if (held && this.centreUnderArch(a, b)) {
          if (resolveInterlockCollision(a, b, { stem, centred: true })) this.centreUnderArch(a, b)
          overlap = inkOverlap(a, b)
        }
        this.interlocked.push([a, b, overlap, held])
        continue
      }
      if (closed) continue
      let gaps = facing(a, b, axis)
      if (!gaps) continue
      this.spaced.push([axis, a, b])
      if (axis === 0 && gaps.min < least && gaps.median - gaps.min >= 25
          && yieldFacingProtrusions(a, b, { least, stem: this.stem0[0][0] })) {
        gaps = facing(a, b, axis) ?? gaps
      }
      const short = Math.max(C.FACING[axis] - gaps.median, least - gaps.min)
      if (short <= 0) continue
      apart(a, b, axis, short, C.SQUEEZE)
    }
  }

  /** The style's least gap kept between neighbouring parts once they carry their weights (`_clear`):
   *  `space` measures them as laid out, and a part weighted afterwards grows into the gap. */
  clear(out) {
    const drawn = new Set(out)
    for (const [axis, a, b] of this.spaced) {
      const parts = [...a, ...b]
      if (!parts.every(p => drawn.has(p) && !p.fixed && !p.cut)) continue
      if (!parts.some(isWeighted)) continue
      const gaps = facing(a, b, axis)
      const least = this.facingLeast(axis)
      if (gaps && least > gaps.min) apart(a, b, axis, least - gaps.min, this.C.SQUEEZE)
    }
  }

  /** Stand what an arch holds as clear of one sweep as of the other.
   *  @param {any[]} a @param {any[]} b @returns {boolean} Whether `b` moved. */
  centreUnderArch(a, b) {
    const [x0, , x1] = union(a.map(p => p.target))
    return balanceUnderArch(a, b, ARCH_BALANCE_MOST * (x1 - x0))
  }

  /** An arch and what it holds are fitted as laid out; heavier strokes can bring them back together.
   *  A static face draws its parts only as heavy as its own strokes, so any contact there is a new one,
   *  and the strokes are then parted until a gap shows between them, the held part staying between the sweeps. */
  clearInterlocks(out) {
    const drawn = new Set(out), stem = this.stem0[0][0], slack = this.staticFace ? 0.0005 : 0.005
    for (const [a, b, overlap, held] of this.interlocked) {
      const parts = [...a, ...b]
      if (!parts.every(p => drawn.has(p))) continue
      if (parts.some(p => !p.fixed && p.weight?.some(Boolean)) && inkOverlap(a, b) > overlap + slack) {
        if (resolveInterlockCollision(a, b, { stem, centred: held }) && held) this.centreUnderArch(a, b)
      }
      // One pass moves a part only so far; a deep contact takes a second.
      for (let pass = 0; this.staticFace && pass < 2; pass++) {
        if (!resolveInterlockCollision(a, b, { stem, tol: STATIC_INTERLOCK_TOL, centred: held })) break
        if (held) this.centreUnderArch(a, b)
      }
    }
  }

  /** The shallow 𦉪十 under 羔口. In the single-outline faces the frame's two legs
   *  share the lintel and the 十 occupies the full opening below. */
  gaoMouthFoot(box, style) {
    if (this.separate || ['sans', 'serif', 'woodblock'].includes(this.fontStyle) || this.excluded('𦉪')) return null
    const joined = !this.excluded('冂') && !this.excluded('儿') && this.designedCut('𦉪', GAO_MOUTH_CUTS)
    // 裔 supplies the roof and both legs in one contour in Kureedo and TW-Kai.
    // Fangsong uses its own 冂 and the short lower strokes of 兜.
    const pieces = joined ? [['𦉪', [0, 0, 1, 1]]] : [
      ['冂', [0, 0, 1, 1]],
      ['儿', [0.16, 0.56, 0.82, this.fontStyle === 'fangsong' ? 0.915 : 0.928]],
    ]
    pieces.push(['十', [0.23, 0, 0.76, 0.61]])
    const parts = []
    for (const [ch, slot] of pieces) {
      if (this.excluded(ch)) return null
      const target = mapped(slot, [0, 0, 1, 1], box)
      let cut = joined
      if (ch === '十') cut = this.host('⿱', 1, ch, ['儿'], target)
      else if (!joined) cut = this.designedCut(ch, GAO_MOUTH_CUTS)
      let source = cut?.piece ?? this.glyph(ch)
      if (!source) return null
      if (joined && ch === '𦉪' && style === 'pen-writing') source = fitGaoUprights(source, target)
      const ink = source.box
      const host = cut?.record.h ?? ch
      parts.push(placed(source, ink, target, this.ink(host), cut ? `host ${host}` : `glyph ${ch}`))
    }
    return this.flatten([parts.slice(0, -1), parts.at(-1)])
  }

  /** The parts of each operand, flattened, each part remembering the operand it came from in
   *  `branch`: the index within this node first, then the indices of the nodes below it. A caller
   *  that needs a node's own operands reads `branch[0]` before this runs on the node above. */
  flatten(groups) {
    groups.forEach((group, index) => {
      for (const part of [group].flat()) (part.branch ??= []).unshift(index)
    })
    return groups.flat()
  }

  /** The cover root a component ends in (one of `COVER_ROOTS`), or `null` if it is not a cover. */
  coverRoot(ch, seen = new Set()) {
    if (typeof ch !== 'string') return null
    if (COVER_ROOTS.has(ch)) return ch
    if (this.coverCache.has(ch)) return this.coverCache.get(ch)
    if (seen.has(ch)) return null
    seen.add(ch)
    let out = null
    const sequence = this.sequenceOf(ch)
    if (sequence) {
      try {
        const tree = this.parse(sequence)
        if (Array.isArray(tree) && tree[0] === '⿱' && typeof tree[2] === 'string') out = this.coverRoot(tree[2], seen)
      } catch { /* unreadable: not a cover */ }
    }
    this.coverCache.set(ch, out)
    return out
  }

  /** Whether a component is 冖-shaped: a root, or a sequence ending in one. */
  isCover(ch, seen = new Set()) {
    return this.coverRoot(ch, seen) !== null
  }

  /** A roof below a stacked part (冖, 雨) sits on it: the roof's bar is its upper edge, and the part
   *  above rests on the bar, as 學 and 覺 set the 冖 on the 𦥑. Raise the roof where the layout left
   *  a seam narrower than `FACING`; a wider gap is the layout's own. */
  closeUnderCover(op, children, groups) {
    if (this.partial || op !== '⿱' || children.length !== 2) return
    if (!(typeof children[1] === 'string' && CLOSING_COVERS.has(children[1]))) return
    const above = groups[0], below = groups[1]
    if (!above?.length || !below?.length) return
    const aboveInk = inkBounds(above), belowInk = inkBounds(below)
    if (children[1] === '冖' && keyOf(children[0]) === '㇯业一') {
      // Measure 冖's horizontal bar directly across its middle x-band (excluding the side hooks)
      // so both vertical stems of ㇯业一 seat into the bar on flat and slanted faces alike.
      const cx = (belowInk[0] + belowInk[2]) / 2, band = 0.20 * (belowInk[2] - belowInk[0])
      let barLo = Infinity, barHi = -Infinity
      for (const part of below) for (const pts of drawnContours(part)) {
        for (let k = 0; k < pts.length; k += 2) {
          if (Math.abs(pts[k] - cx) <= band) {
            if (pts[k + 1] < barLo) barLo = pts[k + 1]
            if (pts[k + 1] > barHi) barHi = pts[k + 1]
          }
        }
      }
      const barJoin = Number.isFinite(barLo) ? barLo + 0.30 * Math.max(barHi - barLo, 0)
        : belowInk[3] - 0.35 * (belowInk[3] - belowInk[1])
      const shift = aboveInk[1] - barJoin
      if (shift > 0 && shift < this.C.FACING[1] + 0.60 * (belowInk[3] - belowInk[1])) {
        const box = bounds(below)
        const to = [box[0], box[1] + shift, box[2], box[3] + shift]
        for (const part of below) part.target = targetFor(part, mapped(drawnBox(part), box, to))
      }
      return
    }
    const gap = aboveInk[1] - belowInk[3]
    if (!(gap > 0 && gap < this.C.FACING[1])) return
    const box = bounds(below)
    const to = [box[0], box[1] + gap, box[2], box[3] + gap]
    for (const part of below) part.target = targetFor(part, mapped(drawnBox(part), box, to))
  }

  /** Seat unfamiliar operands against the native diagonal, using 者's lower ink as a ruler. */
  fitUnderLao(groups, lower, cover, region) {
    const [top, bot] = groups
    if (top.length !== 1 || this.excluded(cover) || this.forced(cover)) return
    const seatDonor = this.laoDonor('者'), openDonor = this.laoCover()
    if (!seatDonor || !openDonor) return
    const topInk = inkBounds(top), botInk = inkBounds(bot)
    const frame = union([topInk, botInk])
    let W = frame[2] - frame[0]
    const H = frame[3] - frame[1], botW = botInk[2] - botInk[0], botH = botInk[3] - botInk[1]
    if (!frame.every(Number.isFinite) || Math.min(W, H, botW, botH) <= 0) return
    const single = bot.length === 1 && bot[0].part.contours.length === 1
    const sourceBox = bot.length === 1 ? bot[0].source : botInk
    const aspect = (sourceBox[2] - sourceBox[0]) / Math.max(sourceBox[3] - sourceBox[1], 1)
    const flat = single && aspect > 3
    const upright = single && botW < 0.22 * W
    const load = this.ink(lower) / Math.max(this.ink('耂'), 1)
    const counter = bot.length === 1 && load <= 2 ? inkCounterSpan(bot, botInk) : null
    // Only box-dominant forms (口, 白, 目, 田) use the narrow 者 seat; forms with wide
    // shoulders or top bars above a subordinate counter (甘, 石, 言) need full-width seating.
    const closed = counter !== null && counter.w >= 0.58 && counter.h >= 0.44
    const dense = load > 2
    const compound = bot.length > 1
    const dot = single && !flat && !upright && load < 0.4
    const donor = openDonor
    // Thin strokes must not collapse the cover's horizontal allocation.
    if (upright || flat) {
      const glyph = donor.glyph.box, cell = region ?? this.face
      const width = Math.max(W, Math.min(cell[2] - cell[0], H * (glyph[2] - glyph[0]) / (glyph[3] - glyph[1])))
      const cx = (frame[0] + frame[2]) / 2
      frame[0] = cx - width / 2; frame[2] = cx + width / 2
      W = width
    }
    top[0].finishOutline = () => {
      // Weighting and nesting can close a seam. Settle in the shared, unmirrored frame.
      const flips = JSON.stringify(top[0].flips ?? [])
      if ([...top, ...bot].some(p => JSON.stringify(p.flips ?? []) !== flips)) return {}
      const plain = group => group.map(p => ({ ...p, flips: undefined }))
      const outer = plain(top), inner = plain(bot)
      this.clearLaoSeat(outer, inner, union([inkBounds(outer), inkBounds(inner)]), upright || flat)
      inner.forEach((p, i) => { bot[i].target = p.target })
      return {}
    }
    if (dense || compound) {
      // Dense bodies retain their allocated height. Give the cover the full cell span.
      Object.assign(top[0], placed(donor.upper, donor.upper.box,
        [frame[0], compound ? frame[3] - 0.54 * H : topInk[1], frame[2], topInk[3]], this.ink(donor.char), `host ${donor.char}`), { fixed: true })
      this.clearLaoSeat(top, bot, frame, false)
      return
    }
    const target = mapped(donor.upper.box, donor.glyph.box, frame)
    Object.assign(top[0], placed(donor.upper, donor.upper.box, target, this.ink(donor.char), `host ${donor.char}`), { fixed: true })
    const seat = mapped(seatDonor.lower.box, seatDonor.glyph.box, frame)
    const seatW = seat[2] - seat[0], seatH = seat[3] - seat[1]
    let width, height, cx, floor = frame[1]
    if (closed) {
      // Allocate from the native seat, even when the selected donor is a shallow mouth.
      height = seatH * Math.max(0.92, Math.min(1.12, Math.sqrt(load)))
      width = Math.max(seatW, 0.46 * W)
      if (load < 1) height = Math.min(height, 0.92 * width)
      cx = (seat[0] + seat[2]) / 2
    } else if (upright) {
      height = seatH * 0.94; width = Math.min(botW, 0.18 * height)
      cx = (seat[0] + seat[2]) / 2
    } else if (dot) {
      height = Math.min(botH, 0.22 * H)
      width = Math.min(botW, height * aspect)
      cx = (seat[0] + seat[2]) / 2
    } else if (flat) {
      width = Math.min(botW, 0.83 * W); height = Math.min(botH, width / aspect, 0.12 * H)
      cx = (frame[0] + frame[2]) / 2
      floor += 0.14 * H
    } else {
      width = Math.min(0.88 * W, Math.max(botW, 0.76 * W))
      height = Math.max(botH, Math.min(0.52 * H, seatH))
      cx = laoStemAxis(top, inkBounds(top)) - (laoStemAxis(bot, botInk) - (botInk[0] + botInk[2]) / 2) * width / botW
    }
    width = Math.min(width, 2 * Math.min(cx - frame[0], frame[2] - cx))
    const to = [cx - width / 2, floor, cx + width / 2, floor + height]
    for (const p of bot) {
      p.target = targetFor(p, mapped(drawnBox(p), botInk, to))
      if (flat) p.fixed = true
    }
    // A small amount of headroom can relieve a broad or tall lower body without flattening the sweep.
    if (!upright && !flat && !dot && this.collide(top, bot, frame, 256)) {
      const box = inkBounds(top), t = top[0].target, scale = closed ? 0.94 : 0.92
      top[0].target = [t[0], box[3] + scale * (t[1] - box[3]), t[2], box[3] + scale * (t[3] - box[3])]
    }
    this.clearLaoSeat(top, bot, frame, upright || flat)
  }

  /** Clear the diagonal by yielding height, retaining the lower form's width and baseline. */
  clearLaoSeat(top, bot, frame, narrow) {
    const box = inkBounds(bot), original = bot.map(p => p.target.slice())
    const masks = [frame, this.face].map(region => {
      const mask = fill(groupRings(top), 256, region), padded = mask.slice()
      for (let y = 1; y < 255; y++) for (let x = 1; x < 255; x++) if (mask[y * 256 + x]) {
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) padded[(y + dy) * 256 + x + dx] = 1
      }
      return { region, mask: padded }
    })
    for (let step = 0; step <= 40; step++) {
      const sy = 1 - step * 0.015
      const sx = narrow ? 1 : Math.max(0.88, 1 - step * 0.005)
      const cx = (box[0] + box[2]) / 2
      bot.forEach((p, i) => {
        const t = original[i]
        p.target = [cx + (t[0] - cx) * sx, box[1] + (t[1] - box[1]) * sy,
          cx + (t[2] - cx) * sx, box[1] + (t[3] - box[1]) * sy]
      })
      const rings = groupRings(bot)
      if (masks.every(({ region, mask }) => !fill(rings, 256, region).some((v, i) => v && mask[i]))) break
    }
  }

  /** A lying bent stroke over `groups[1]`: as wide as the top bar under it and no higher than a
   *  written one, the part below growing into the room it leaves. Its last leg, where it falls, comes
   *  down on the right end of that bar, as the wave over 平 is printed (吳德壽 1997, p. 111). */
  fitUnderWave(groups, head) {
    const bent = bentStroke(head), wave = groups[0][0], lower = groups[1]
    const base = inkBounds(lower), frame = union([inkBounds(groups[0]), base])
    if (!bent || !frame.every(Number.isFinite) || base[3] <= base[1]) return
    let bar = topBar(lower) ?? base
    // As wide as the bar, or as a bar of common length where a brush writes it short.
    const spread = Math.min(1.35, (frame[2] - frame[0]) / (base[2] - base[0]))
    let wide = spread * Math.max(bar[2] - bar[0], WAVE_WIDTH * (base[2] - base[0]))
    const room = bentRoom(bent, [0, frame[1], wide, frame[3]])
    const high = Math.min(room[3] - room[1], 0.3 * (frame[3] - frame[1])), gap = this.stem0[0][0] * WAVE_GAP
    const top = frame[3] - high - gap
    if (top <= base[1]) return
    const share = Math.min((top - base[1]) / (base[3] - base[1]), WAVE_GROWTH)
    // The part grows into the room both ways about its own middle, inside the frame.
    const across = Math.max(1, Math.min(spread, share)), middle = (base[0] + base[2]) / 2
    const goal = Math.max(frame[0], Math.min(middle - (base[2] - base[0]) * across / 2, frame[2] - (base[2] - base[0]) * across))
    const spreadX = (/** @type {number} */ x) => goal + (x - base[0]) * across
    const raised = (/** @type {number} */ y) => base[1] + (y - base[1]) * share
    for (const p of lower) {
      const [x0, y0, x1, y1] = p.target
      p.target = [spreadX(x0), raised(y0), spreadX(x1), raised(y1)]
      if (p.flips) p.flips = p.flips.map(flip => ({ ...flip, about: [spreadX(flip.about[0]), raised(flip.about[1])] }))
    }
    bar = topBar(lower) ?? inkBounds(lower)
    const grown = inkBounds(lower), foot = grown[3] + gap
    wide = Math.max(bar[2] - bar[0], WAVE_WIDTH * (grown[2] - grown[0]))
    // Its right end stays over the end of the bar, for the last leg to come down there.
    // Share the extra span of a short calligraphic bar across both sides.
    const middleX = (grown[0] + grown[2]) / 2
    const left = Math.min(bar[2] + 0.02 * (grown[2] - grown[0]) - wide / 2, middleX) - wide / 2
    const start = Math.max(grown[0], left)
    const box = [start, foot, start + wide, foot + high]
    // The fall lands on a bar that is the top of its part. Over a dot or a stem (康, 華) the wave stands clear.
    const clear = bar.length > 4 && bar[5] < WAVE_LEVEL * this.stem0[1][0]
    const lands = endsLow(bent) && clear
    const part = bentPart(bent, this.fontStyle, box, this.stem0[0], lands ? [bar[2] - 0.65 * this.stem0[0][0], bar[4] - WAVE_REACH * this.stem0[0][0]] : undefined)
    groups[0][0] = { ...wave, part, source: part.box, target: part.box, native: partInk(part) }
    // The two are written touching, so `clear` keeps no gap between them.
    const kept = lands ? this.spaced?.findIndex(([, a, b]) => a === groups[0] && b === lower) ?? -1 : -1
    if (kept >= 0) this.spaced.splice(kept, 1)
  }

  /** An upright bent stroke beside a part: as high as that part's ink. */
  fitBesideBent(children, groups) {
    const i = children.findIndex(child => bentStroke(child)?.kind === 'up'), own = groups[i], beside = groups[1 - i]
    if (i < 0 || own?.length !== 1 || !own[0].origin.endsWith(', pen') || !beside?.length || bentStroke(children[1 - i])) return
    const box = inkBounds(own), [, low, , high] = inkBounds(beside)
    if (!Number.isFinite(low) || high - low < 0.5 * (box[3] - box[1])) return
    const part = bentPart(/** @type {any} */ (bentStroke(children[i])), this.fontStyle, [box[0], low, box[2], high], this.stem0[0])
    own[0] = { ...own[0], part, source: part.box, target: part.box, native: partInk(part) }
  }

  fitUnderCover(op, children, groups, region) {
    if (this?.partial) return
    if (!this.measuringBends && op === '⿰' && children.length === 2) this.fitBesideBent(children, groups)
    // A sparse marked cover still needs a diagonal, even after its parent allocates the stack.
    const head = children[0]
    if (op === '⿱' && groups.length === 2 && groups[0]?.length === 1 && groups[1]?.length && !this.measuringBends && bentStroke(head)?.kind === 'lie') {
      this.fitUnderWave(groups, head)
      return
    }
    if (op === '⿱' && Array.isArray(head) && ['⿱', '⿸'].includes(head[0])
      && typeof head[1] === 'string' && partKey(head[1]) === '耂' && groups[0]?.length === 2
      && groups[1]?.length && this.ink(head[2]) < 0.4 * this.ink(head[1])
      && groups[0][0].origin === 'host 考' && groups[0][1].part.contours.length === 1) {
      const [roof, mark] = groups[0], base = inkBounds(groups[1])
      const frame = union([inkBounds(groups[0]), base]), box = inkBounds([roof])
      const W = frame[2] - frame[0], H = frame[3] - frame[1]
      const aspect = (roof.source[3] - roof.source[1]) / (roof.source[2] - roof.source[0])
      const height = Math.max(box[3] - box[1], Math.min(0.56 * H, 0.76 * aspect * (box[2] - box[0])))
      roof.target = targetFor(roof, [box[0], box[3] - height, box[2], box[3]])
      const dot = inkBounds([mark]), width = Math.min(dot[2] - dot[0], 0.20 * W)
      const dotH = Math.min(dot[3] - dot[1], 0.14 * H), cx = frame[0] + 0.68 * W
      mark.target = targetFor(mark, [cx - width / 2, base[3] + 0.025 * H, cx + width / 2, base[3] + 0.025 * H + dotH])
      this.clearLaoSeat([roof], [mark], frame, true)
      return
    }
    if (op === '⿱' && Array.isArray(children[0]) && keyOf(children[0]) === '⿱⺊冖' && groups[0].length === 2 && KRM_TOP[this.fontStyle]) {
      const { bar, height } = KRM_TOP[this.fontStyle]
      const ink = inkBounds(groups[0]), lower = inkBounds(groups[1])
      if (!ink.every(Number.isFinite) || !lower.every(Number.isFinite) || ink[3] <= ink[1] || lower[3] <= lower[1]) return
      const whole = ink[3] - lower[1]
      if (height) {
        const bottom = ink[3] - height * whole
        const lengthen = y => ink[3] + (y - ink[3]) * (ink[3] - bottom) / (ink[3] - ink[1])
        for (const p of groups[0]) p.target = [p.target[0], lengthen(p.target[1]), p.target[2], lengthen(p.target[3])]
      }
      const roof = inkBounds([groups[0][1]])
      const top = roof[3] - bar * (roof[3] - roof[1]) - KRM_GAP * whole
      if (top > lower[3] || height) {
        const raise = y => lower[1] + (y - lower[1]) * (top - lower[1]) / (lower[3] - lower[1])
        for (const p of groups[1]) p.target = [p.target[0], raise(p.target[1]), p.target[2], raise(p.target[3])]
      }
      return
    }
    if (op === '⿱' && typeof children[0] === 'string' && partKey(children[0]) === '耂' && groups[0]?.length && groups[1]?.length) {
      this.fitUnderLao(groups, children[1], children[0], region)
      return
    }
    if (op === '⿱' && (children[0] === '&X-00004;' || children[0] === '{4}') && groups[0]?.length && groups[1]?.length) {
      // Keep the &X-00004; cover in the upper ~40% band (matching 䝉 across faces) and seat the
      // child cleanly inside its 冖 pocket (~18% of cover height) below the horizontal bar.
      let coverInk = inkBounds(groups[0])
      const lowerInk = inkBounds(groups[1])
      const wholeH = coverInk[3] - lowerInk[1]
      if (wholeH > 0 && (coverInk[3] - coverInk[1]) > 0.44 * wholeH) {
        const wantCoverH = 0.40 * wholeH
        const scaleTop = wantCoverH / (coverInk[3] - coverInk[1])
        const top = coverInk[3]
        const fitTop = y => top - (top - y) * scaleTop
        for (const p of groups[0]) p.target = [p.target[0], fitTop(p.target[1]), p.target[2], fitTop(p.target[3])]
        coverInk = inkBounds(groups[0])
      }
      const coverH = coverInk[3] - coverInk[1], lowerH = lowerInk[3] - lowerInk[1]
      if (coverH > 0 && lowerH > 0) {
        const overlap = (lowerInk[3] - coverInk[1]) / coverH
        if (overlap < 0.14 || overlap > 0.24) {
          const wantTop = coverInk[1] + 0.18 * coverH
          const scaleY = (wantTop - lowerInk[1]) / lowerH
          if (scaleY > 0.5 && scaleY < 1.8) {
            const fit = y => lowerInk[1] + (y - lowerInk[1]) * scaleY
            for (const p of groups[1]) p.target = [p.target[0], fit(p.target[1]), p.target[2], fit(p.target[3])]
          }
        }
      }
    }
    // 雨 is a filled rectangular crown rather than an open canopy: native glyphs with 雨 over
    // a bar (雫, 雼, 需), box head (霬, 𩄇, 𮦭), or three-band stack keep full width and clear
    // separation beneath 雨.
    const isRainCover = ch => ch === '雨' || this?.coverRoot?.(ch) === '雨'
    const cover = ch => !isRainCover(ch) && (COVER_ROOTS.has(ch) || COVERS.has(ch) || Boolean(this?.isCover?.(ch)))
    const pairs = op === '⿱' ? (cover(children[0]) ? [[0, 1]] : [])
      : op === '⿳' ? [0, 1].filter(i => i + 1 < children.length && cover(children[i])).map(i => [i, i + 1]) : []
    // A cover on top of a three-band stack sets the bands: the roof, a taller middle that overlaps it
    // and a shorter, narrower bottom over the middle (害, 宴, and the 宀 over ㇒𰀁口 of C059). A roof
    // between the cover and a base (𠆢 over 又 in ⿳穴𠆢又, as 叜) is the body's head, not a block:
    // the base occupies the opening between the roof's legs and reaches the cell's foot.
    if (op === '⿳' && groups.length >= 3 && typeof children[0] === 'string' && cover(children[0])) {
      const coverBox = bounds(groups[0])
      const H = this.face[3] - this.face[1]
      const coverBottom = coverBox[3] - 0.30 * H
      const middleTop = coverBottom + 0.11 * H
      const middleBottom = middleTop - 0.43 * H
      const roofed = typeof children[1] === 'string' && ROOF_BODIES.has(children[1])
      const bottomTop = roofed ? middleTop - 0.32 * H : middleBottom - 0.065 * H
      const bottomBottom = roofed ? this.face[1] : bottomTop - 0.31 * H
      const width = coverBox[2] - coverBox[0], bottomWidth = roofed ? width * 0.64 : width * 0.66, centre = (coverBox[0] + coverBox[2]) / 2
      const middleWidth = roofed ? width * 0.90 : width
      const boxes = [
        [coverBox[0], coverBottom, coverBox[2], coverBox[3]],
        [centre - middleWidth / 2, middleBottom, centre + middleWidth / 2, middleTop],
        [centre - bottomWidth / 2, bottomBottom, centre + bottomWidth / 2, bottomTop],
      ]
      groups.forEach((group, i) => {
        const old = bounds(group)
        for (const p of group) p.target = targetFor(p, mapped(drawnBox(p), old, boxes[i]))
      })
    }
    for (const [above, below] of pairs) {
      const cover = groups[above] ?? [], lower = groups[below] ?? []
      if (!cover.length || !lower.length) continue
      const coverBox = bounds(cover), lowerBox = bounds(lower)
      const width = lowerBox[2] - lowerBox[0], height = lowerBox[3] - lowerBox[1]
      if (width <= 0 || height <= 0) continue
      for (const p of lower) {
        const boxes = drawnContours(p).map(pointsBox)
        const within = (a, b) => a[0] > b[0] && a[1] > b[1] && a[2] < b[2] && a[3] < b[3]
        const flat = boxes.map(([x0, y0, x1, y1]) => x1 - x0 >= 0.5 * width && y1 - y0 <= 0.2 * width && y1 >= lowerBox[3] - 0.3 * height)
        // A flat contour with another inside it is the frame of a squashed box head (罒 over 維
        // in 羅): neither it nor its counters make a bar, and narrowing one alone parts them.
        const frames = boxes.filter((box, i) => flat[i] && boxes.some((o, j) => j !== i && within(o, box)))
        let best = null
        boxes.forEach((box, index) => {
          if (!flat[index] || frames.some(frame => frame === box || within(box, frame))) return
          const w = box[2] - box[0]
          if (!best || w > best.w) best = { w, index, centre: (box[0] + box[2]) / 2 }
        })
        if (!best) continue
        const coverWidth = coverBox[2] - coverBox[0], want = COVER_BAR * coverWidth
        if (coverWidth <= 0 || best.w <= 0 || want >= best.w) continue
        const contours = p.part.contours.slice(), original = contours[best.index]
        const c = { ...original, light: original.light.slice(), heavy: original.heavy.slice() }
        contours[best.index] = c
        let minX = Infinity, maxX = -Infinity
        for (let k = 0; k < c.light.length; k += 2) {
          minX = Math.min(minX, c.light[k]); maxX = Math.max(maxX, c.light[k])
        }
        const centre = (minX + maxX) / 2, factor = want / best.w
        const shift = ((coverBox[0] + coverBox[2]) / 2 - best.centre) / scaleOf(p)[0]
        for (let k = 0; k < c.light.length; k += 2) {
          c.light[k] = centre + shift + (c.light[k] - centre) * factor
          c.heavy[k] = centre + shift + (c.heavy[k] - centre) * factor
        }
        p.part = derived(p.part, contours)
        break
      }
    }
    if (op === '⿳' && groups.length >= 3 && typeof children[0] === 'string' && children[1] === '冖') {
      const a = inkBounds(groups[0]), b = inkBounds(groups[1]), gap = a[1] - b[3]
      if (b[2] - b[0] >= 0.9 * (a[2] - a[0]) && a[2] - a[0] >= COVER_CLOSE_SHARE * (b[2] - b[0]) && gap > COVER_GAP) {
        const shift = Math.min(gap - COVER_GAP, 0.25 * (b[3] - b[1]))
        if (shift > 0) for (const group of groups.slice(1)) for (const p of group)
          p.target = [p.target[0], p.target[1] + shift, p.target[2], p.target[3] + shift]
      }
    }
    for (const [above, below] of pairs) {
      const cover = groups[above] ?? [], lower = groups[below] ?? []
      if (!cover.length || !lower.length) continue
      const coverInk = inkBounds(cover), lowerInk = inkBounds(lower), gap = coverInk[1] - lowerInk[3]
      if (op === '⿳' && children[1] === '冖' && lowerInk[2] - lowerInk[0] >= 0.9 * (coverInk[2] - coverInk[0]) && gap > COVER_GAP) {
        const shift = Math.min(gap - COVER_GAP, 0.25 * (lowerInk[3] - lowerInk[1]))
        for (const p of lower) p.target = [p.target[0], p.target[1] + shift, p.target[2], p.target[3] + shift]
      }
    }
    if (op === '⿱' && groups.length >= 2 && typeof children[0] === 'string' && cover(children[0])) {
      let topBox = null
      try {
        // The lower part written out, or named by a character whose sequence reads the same.
        // A written lower part drawn as one whole glyph keeps that glyph's own proportions.
        const tree = typeof children[1] === 'string' ? this.parse(this.sequenceOf(children[1]) ?? '')
          : groups[1].length > 1 ? children[1] : null
        if (Array.isArray(tree) && tree[0] === '⿱' && ['日', '曰', '田', '罒', '目', '四'].includes(tree[1])) topBox = tree[1]
      } catch { /* not a box-headed sequence */ }
      if (topBox) {
        const coverBox = bounds(groups[0]), lowerInk = inkBounds(groups[1]), height = lowerInk[3] - lowerInk[1]
        const split = lowerInk[3] - 0.45 * height
        const centre = (coverBox[0] + coverBox[2]) / 2
        // One map for the whole head: a box may be several contours (its counters, or a brush face's
        // separate strokes), and each must keep its place in it.
        // When the head is a closed hollow frame at the top (罒 in 羅/罷/置, 日 in 晨, 目 in 見/貝),
        // take the frame and its counters directly so upper strokes of the body below (e.g. 糹/隹 in
        // 羅) are never pulled into the head by the 45% height split.
        const boxes = groups[1].flatMap(p => drawnContours(p).map(pointsBox))
        const strictlyInside = (a, b) => a[0] > b[0] && a[1] > b[1] && a[2] < b[2] && a[3] < b[3]
        const insideOrSame = (a, b) => a[0] >= b[0] && a[1] >= b[1] && a[2] <= b[2] && a[3] <= b[3]
        const topFrames = boxes.filter((b, i) =>
          b[3] >= lowerInk[3] - 0.1 * height && b[1] >= lowerInk[1] + 0.15 * height
          && boxes.some((o, j) => j !== i && strictlyInside(o, b))
          && !boxes.some((o, j) => j !== i && !insideOrSame(o, b) && (o[1] + o[3]) / 2 >= b[1]))
        const headFrame = topFrames.length
          ? topFrames.reduce((a, b) => ((b[2] - b[0]) * (b[3] - b[1]) > (a[2] - a[0]) * (a[3] - a[1]) ? b : a))
          : null
        const above = b => (b[1] + b[3]) / 2 >= split
        const below = boxes.filter(b => !above(b))
        const inHead = headFrame
          ? b => insideOrSame(b, headFrame)
          : b => above(b) && !below.some(o => o[0] <= b[0] && o[1] <= b[1] && o[2] >= b[2] && o[3] >= b[3])
        // A lower part written out names its head: the first operand's part, whatever its height.
        const named = Array.isArray(children[1]) && groups[1].length > 1 ? groups[1][0] : null
        const headBoxes = named ? drawnContours(named).map(pointsBox) : boxes.filter(inHead)
        const headLeft = Math.min(...headBoxes.map(b => b[0])), headRight = Math.max(...headBoxes.map(b => b[2]))
        const head = (headLeft + headRight) / 2
        // A head already that narrow keeps its width.
        const factor = Math.min(BOX_HEAD * (coverBox[2] - coverBox[0]) / Math.max(headRight - headLeft, 1), 1)
        // What stands below takes one map of its own: left at its width, it outweighs the narrowed head.
        const isHead = (p, b) => named ? p === named : inHead(b)
        const bodyBoxes = groups[1].flatMap(p => drawnContours(p).map(pointsBox).filter(b => !isHead(p, b)))
        const bodyLeft = Math.min(...bodyBoxes.map(b => b[0])), bodyRight = Math.max(...bodyBoxes.map(b => b[2]))
        const body = (bodyLeft + bodyRight) / 2
        const bodyFactor = Math.min(BOX_BODY * (coverBox[2] - coverBox[0]) / Math.max(bodyRight - bodyLeft, 1), 1)
        for (const p of groups[1]) {
          const contours = p.part.contours.slice()
          let changed = false
          drawnContours(p).forEach((points, index) => {
            const b = pointsBox(points)
            const [from, by] = isHead(p, b) ? [head, factor] : [body, bodyFactor]
            const c = { ...contours[index] }
            let lo = Infinity, hi = -Infinity
            for (let k = 0; k < c.light.length; k += 2) { lo = Math.min(lo, c.light[k]); hi = Math.max(hi, c.light[k]) }
            const mid = (lo + hi) / 2, scale = (p.target[2] - p.target[0]) / Math.max(p.source[2] - p.source[0], 1)
            const middle = (b[0] + b[2]) / 2
            // A part mirrored across x moves the other way on the page than in its own coordinates.
            const side = (p.flips ?? []).reduce((sign, f) => f.x ? -sign : sign, 1)
            const shift = side * (centre + (middle - from) * by - middle) / scale
            const move = points => { const out = new Float64Array(points.length); for (let k = 0; k < points.length; k += 2) { out[k] = mid + shift + (points[k] - mid) * by; out[k + 1] = points[k + 1] } return out }
            c.light = move(c.light); c.heavy = move(c.heavy); contours[index] = c; changed = true
          })
          if (changed) p.part = derived(p.part, contours)
        }
      }
    }
  }

  /** The parts of the child's topmost operand, when the child is a vertical stack drawn as more
   *  than one operand. A child drawn as one piece has no operand to read, and a row (⿰, ⿲) has no
   *  single top. */
  topOperand(child, parts) {
    if (!isStack(child)) return null
    const top = parts.filter(part => part.branch?.[0] === 0)
    return top.length && top.length < parts.length ? top : null
  }

  /** Under a cover (宀, 冖) the component the child leads with carries the cover's width, the way
   *  the net 罒 does under the roof of 𡩲 and the block 旧 under the roof of 𭓿: a leading component
   *  with a wide flat top is drawn at `COVER_BAR` of the cover's width, centred on it, keeping the
   *  proportions it was drawn with: it loses as much height as width and stays against the cover.
   *  The rest of the child grows up into the room it gives up, from the child's own foot, so the
   *  stack reaches the cover as it does in the glyph and nothing passes below the child. 穴 and 雨
   *  hang a middle stroke where a component meeting it is drawn as it is. */
  clearUnderCover(op, children, groups) {
    if (this.partial || op !== '⿱' || children.length !== 2 || !SIDE_COVERS.has(children[0])) return
    const cover = groups[0], lower = groups[1]
    if (!cover?.length || !lower?.length) return
    const head = this.topOperand(children[1], lower)
    if (!head) return
    const coverBox = bounds(cover), want = COVER_BAR * (coverBox[2] - coverBox[0])
    const headBox = bounds(head)
    if (want <= 0 || headBox[2] - headBox[0] <= want || !flatTopped(head, headBox)) return
    const middle = (coverBox[0] + coverBox[2]) / 2, factor = want / (headBox[2] - headBox[0])
    const foot = headBox[3] - factor * (headBox[3] - headBox[1])
    const to = [middle - want / 2, foot, middle + want / 2, headBox[3]]
    for (const part of head) part.target = targetFor(part, mapped(drawnBox(part), headBox, to))
    const rest = lower.filter(part => !head.includes(part))
    if (!rest.length) return
    // Only into the room the component gave up: an operand already drawn against it stays put
    // rather than climbing over it.
    const restBox = bounds(rest), rise = Math.max(0, Math.min(foot - headBox[1], foot - restBox[3]))
    const risen = [restBox[0], restBox[1], restBox[2], restBox[3] + rise]
    if (rise && risen[3] > risen[1])
      for (const part of rest) part.target = targetFor(part, mapped(drawnBox(part), restBox, risen))
    this.hang(rest)
  }

  /** The last operand of the child under a cover closed on to the one above it, where it tapers to
   *  a point at the top, so it tucks under what it meets rather than running into it. The operand is
   *  the one cut the stack placed itself, read from its own stack's gap. */
  hang(rest) {
    const held = rest.filter(part => Number.isInteger(part.branch?.[0]))
    const operands = [...new Set(held.map(part => part.branch[0]))].sort((a, b) => a - b)
    if (held.length < rest.length || operands.length < 2) return
    const last = held.filter(part => part.branch[0] === operands.at(-1))
    const above = held.filter(part => part.branch[0] === operands.at(-2))
    if (last.length === 1) this.closed(last, above)
  }

  /** `below` raised until its top reaches the bottom of `above` by the overlap the donor drew, where
   *  it is a single cut a designer drew overlapping the component above it (`gap` below zero: 夫 as
   *  芙 cuts it, the lower half of 衣 as 袁 does). The overlap a donor records comes from either side,
   *  so a flat-topped operand stays where it is: there the gap is as likely to be a 艹 or a 亠
   *  hanging into the component below it, and raising a bar on to the bar above it welds the two. It
   *  grows no further than `STRETCH` allows: a wide gap is a sign the stack is not the one the donor
   *  drew. Two cuts whose boxes already meet still take the overlap, so a peak that merely touches a
   *  bar above it tucks under it. Letters above are no component the donor joined, so a 魚 stays clear
   *  of the 0.9 over it. Answers whether the pair is settled. */
  closed(below, above, share = 1) {
    if (below.length !== 1 || !(below[0].gap < 0) || lettersOnly(above)) return false
    const box = bounds(below), aboveBottom = bounds(above)[1]
    if (box[3] <= box[1] || topSpan(below, box) >= CLOSED_SPAN) return false
    // The overlap is measured in the donor's units, so it scales with the cut: the peak of ⿱一𧘇
    // reaches the 一's band but leaves a seam under the bar, which the 衣's own overlap closes.
    const reach = -below[0].gap * scaleOf(below[0])[1] * share
    if (reach < CLOSED_SHARE * Math.max(0, aboveBottom - box[3])) return false
    let meet = aboveBottom + reach
    // A donor that nests the cut inside a roof (大 in 突, 王 in 全) overlaps it without touching. A part
    // that ends in a bar has no such hollow: the same overlap runs a peak out through the bar (⿱一大
    // read as 夫) and lays a bar over it. The peak ends inside the bar, and a part led by a bar stays below.
    // Under a slanted last stroke (彡) it ends where the stroke passes over it.
    const bar = barOver(above, peakOf(below))
    if (bar?.slanted) {
      meet = Math.min(meet, bar[0])
      if (meet <= box[3]) return false
    } else if (bar && meet > bar[1]) {
      if (topSpan(below, box, BAR_LED_HEAD) >= BAR_LED_SPAN) return false
      meet = (bar[0] + bar[1]) / 2
      if (meet <= box[3]) return false
    }
    // If the layout already overlapped the pair by virtually all of `reach` (e.g. a peaked 金 under
    // a drooping-tail 鹿 or 麻), there is no seam left to close and `space()` must check clearance.
    if (meet - box[3] <= CLOSED_SHARE * reach) return false
    if (stretchOf(box, [box[0], box[1], box[2], meet]) > this.C.STRETCH) return false
    // The donor's overlap may lie in a hollow this `above` has not (是 under 宀, now under 山): the part
    // rises only as far as the ink lets it, and a pair whose ink meets where it stands is spaced instead.
    const laid = below.map(part => part.target)
    // Under a level bar the two are joined, and a foot that stands in the bar already stays in it.
    const weld = bar && !bar.slanted && !bar.steep ? inkOverlap(above, below) + INTERLOCK_WELD : 0
    for (let step = 0; step < CLOSED_STEPS; step++) {
      const to = [box[0], box[1], box[2], meet - (meet - box[3]) * step / CLOSED_STEPS]
      below.forEach((part, i) => {
        part.target = laid[i]
        part.target = targetFor(part, mapped(drawnBox(part), box, to))
      })
      if (inkOverlap(above, below) <= weld) return true
    }
    below.forEach((part, i) => { part.target = laid[i] })
    return false
  }

  /** A cover shortens what it covers, and the designer's own drawing leaves a band of white between
   *  the operands of the stack it holds: the 心 of 𡩬 stands clear of the 皿 under it. A pair drawn
   *  with less than `COVER_CLEAR` of the stack's height between them is drawn back until the band
   *  opens, each operand giving up no more than `COVER_TRIM` of its own height however many of its
   *  neighbours ask. The stack keeps the top and bottom the layout gave it, so only the crowding
   *  goes. Three kinds of pair are left alone: one whose boxes already cross, where there is no
   *  band to open and drawing back would only shrink both; one whose lower operand tapers to a
   *  point — the 八 of 㝙 — which stands clear of the bar above it already; and the pair the join
   *  is about to close. */
  openUnderCover(op, children, groups) {
    if (this.partial) return
    for (const [, below] of coverPairs(op, children, SIDE_COVERS)) {
      const parts = groups[below] ?? []
      const bands = operandBands(children[below], parts)
      if (!bands) continue
      const boxes = bands.map(bounds)
      const height = bounds(parts)[3] - bounds(parts)[1]
      if (height <= 0) continue
      const want = COVER_CLEAR * height, joined = joinedPair(bands, boxes)
      // `lift` raises an operand's foot, `drop` lowers its head; the composer's y points up, so
      // operand k stands above operand k + 1 and the band between them is k's foot less k + 1's head.
      const lift = bands.map(() => 0), drop = bands.map(() => 0)
      const left = boxes.map(box => COVER_TRIM * (box[3] - box[1]))
      for (let k = 0; k + 1 < bands.length; k++) {
        const band = boxes[k][1] - boxes[k + 1][3]
        if (band < 0 || band >= want || k === joined) continue
        if (topSpan(bands[k + 1], boxes[k + 1]) < COVER_BROAD) continue
        const give = Math.min((want - band) / 2, left[k], left[k + 1])
        if (give <= 0) continue
        lift[k] += give; left[k] -= give
        drop[k + 1] += give; left[k + 1] -= give
      }
      bands.forEach((band, k) => {
        const box = boxes[k]
        if (lift[k] + drop[k] <= 0 || box[3] - box[1] <= lift[k] + drop[k]) return
        const to = [box[0], box[1] + lift[k], box[2], box[3] - drop[k]]
        for (const part of band) part.target = targetFor(part, mapped(drawnBox(part), box, to))
      })
    }
  }

  /** A cover's side strokes mark how far what it covers may reach beside them: where the child
   *  rises alongside them — the 爿 of 㝲, the 爪 of 𭓹 — it stays within the cover's own ink. Only
   *  ink that high is measured, so the splayed foot of 木 in 宋 asks for nothing and that drawing
   *  stands; where a child does ask, the whole of it narrows about the cover's middle, foot
   *  included, rather than shearing at the line the measurement was taken on. Covers lower in a
   *  stack hold their children the same way. */
  containUnderCover(op, children, groups) {
    if (this.partial) return
    for (const [above, below] of coverPairs(op, children, SIDE_COVERS)) {
      const cover = groups[above] ?? [], lower = groups[below] ?? []
      if (!cover.length || !lower.length) continue
      const coverBox = bounds(cover), lowerBox = bounds(lower)
      const middle = (coverBox[0] + coverBox[2]) / 2, half = (coverBox[2] - coverBox[0]) / 2
      if (half <= 0) continue
      let reach = 0
      for (const part of lower) for (const points of drawnContours(part))
        for (let k = 0; k < points.length; k += 2) {
          if (points[k + 1] < coverBox[1]) continue
          reach = Math.max(reach, Math.abs(points[k] - middle))
        }
      const room = half * COVER_REACH
      if (reach <= room) continue
      const factor = room / reach
      const to = [middle + (lowerBox[0] - middle) * factor, lowerBox[1],
        middle + (lowerBox[2] - middle) * factor, lowerBox[3]]
      for (const part of lower) part.target = targetFor(part, mapped(drawnBox(part), lowerBox, to))
    }
  }

  /** A description often names the halves of one shape apart: the ⿳罒一𧘇 of 𡩲 ends in a 衣 drawn
   *  without its dot, whose middle bar the 一 spells on its own. Where the foot and the bar above it
   *  are one body by `joinedPair`, the foot is drawn over the whole of that bar rather than hung
   *  below it. A flat-topped foot — the base 一 of 𡩬 — keeps the room the stack gave it, so does a
   *  foot its donor drew clear, and so does one hanging from an operand with a body of its own
   *  rather than from a bar. */
  joinUnderCover(op, children, groups) {
    if (this.partial) return
    for (const [, below] of coverPairs(op, children, SIDE_COVERS)) {
      const bands = operandBands(children[below], groups[below] ?? [])
      if (!bands) continue
      const boxes = bands.map(bounds)
      const k = joinedPair(bands, boxes)
      if (k < 0) continue
      const foot = bands[k + 1], footBox = boxes[k + 1]
      const to = [footBox[0], footBox[1], footBox[2], boxes[k][3]]
      for (const part of foot) part.target = targetFor(part, mapped(drawnBox(part), footBox, to))
    }
  }

  // ---------------------------------------------------------------- weight
  /** A static face has one weight; a part shrunk into a compound keeps its own and thins. The
   *  export's grown heavy master can lift such a part to the stroke the parts at their own size
   *  draw, so only thinner parts take a weight and none is thinned below the face's 400. */
  staticBalance(group) { balanceUpright(group, upright => this.balanceStatic(upright)) }

  balanceStatic(group) {
    const C = this.C, stem = this.stem0
    const ratio = [0, 1].map(axis => stem[axis][1] / stem[axis][0] - 1)
    const widths = group.map(p => {
      const scale = scaleOf(p), measured = p.part.contours[0]?.width
      return [0, 1].map(axis => scale[axis] * (measured ? measured[axis] : C.STEM_CURVE[axis][0]))
    })
    // A face whose contours wind the other way grows its synthetic heavy master inward; a negative
    // weight then takes the part outward, past the light master.
    const growth = group.map(p => {
      const ink = w => {
        const was = p.weight
        p.weight = [w, w]
        const mask = raster([p], 32)
        p.weight = was
        return mask.reduce((sum, value) => sum + value, 0)
      }
      return ink(1) - ink(0)
    })
    // A part too small for the raster to see its master move grows as the rest of the drawing does.
    const overall = growth.reduce((sum, value) => sum + value, 0)
    const directions = growth.map(value => (value || overall) >= 0 ? 1 : -1)
    // A face whose heavy master grows inward thins a part by moving toward it, which keeps its outline
    // whole: every part there is brought to the stroke the parts draw in their own glyphs, as their
    // ink weighs it.
    const thins = directions.every(direction => direction < 0)
    const inks = group.map(p => { const [sx, sy] = scaleOf(p); return (p.inkLength ?? partInk(p.part)) * (sx + sy) / 2 })
    const own = group.map(p => p.part.contours[0]?.width ?? null)
    const aim = [0, 1].map(axis => {
      if (thins) {
        const kept = own.map((w, i) => [w?.[axis] ?? 0, inks[i]]).filter(([w, ink]) => w > 0 && ink > 0)
        const total = kept.reduce((sum, [, ink]) => sum + ink, 0)
        if (total > 0) return Math.exp(kept.reduce((sum, [w, ink]) => sum + ink * Math.log(w), 0) / total)
      }
      const values = widths.map(w => w[axis]).sort((a, b) => a - b)
      return values[Math.round((values.length - 1) * 0.75)] ?? 0
    })
    this.stroke = aim
    for (const [i, p] of group.entries()) {
      if (p.empty !== undefined || (p.fixed && !p.balanceWeight)) continue
      p.weight = [0, 1].map(axis => {
        const current = widths[i][axis]
        if (!(current > 0) || ratio[axis] <= 0 || (current >= aim[axis] && !thins)) return 0
        const contour = p.part.contours[0]
        const grownBy = contour?.width && !contour.kindred && !contour.foreign
          ? (stem[axis][1] - stem[axis][0]) * (contour.scaled?.[axis] ?? 1) / contour.width[axis]
          : ratio[axis]
        // A face grown inward draws a part out past its light master by as much as the master grows.
        const limit = p.weightReach ?? (directions[i] > 0 ? STATIC_WEIGHT : thins ? 1 : STATIC_WEIGHT / 2)
        // There a part drawn thinner than the stroke is lifted no further than its own glyph draws it,
        // as Pen draws 馬 in 駦 lighter than the 龹 over it.
        const own = contour?.width?.[axis]
        const goal = thins && current < aim[axis] && own > 0 ? Math.min(aim[axis], Math.max(current, own)) : aim[axis]
        // Thinning moves toward the heavy master, as far as the master goes.
        const lift = Math.max(-1, Math.min(limit, p.weightLimit?.[axis] ?? Math.max(1, limit), (goal / current - 1) / grownBy))
        return directions[i] * lift
      })
    }
  }

  /** Each part's strokes brought to the width the face gives a part of its scale. */
  balance(group) { balanceUpright(group, upright => this.balanceScaled(upright)) }

  balanceScaled(group) {
    const C = this.C, stem = this.stem0
    const curve = (density, axis) => C.STEM_CURVE[axis][0] + C.STEM_CURVE[axis][1] * density / 1000
    const density = group.reduce((s, p) => { const [sx, sy] = scaleOf(p); return s + (p.inkLength ?? p.part.inkLength ?? partInk(p.part)) * (sx + sy) / 2 }, 0)
    const ratio = [0, 1].map(axis => stem[axis][1] / stem[axis][0] - 1)
    const SEAL_STEM = 29.3
    const SEAL_RATIO = 48.82 / 29.3 - 1
    const SEAL_TARGET = 40
    const isSealPart = p => /[\u{3D000}-\u{3FC3F}]|&SEAL-[A-Za-z0-9_-]+;/u.test(p.origin ?? p.part?.char ?? '')
    // The stroke widths the whole drawing is brought to, which a placeholder's outline follows.
    this.stroke = group.some(isSealPart) && group.every(p => p.empty !== undefined || isSealPart(p))
      ? [SEAL_TARGET, SEAL_TARGET]
      : [curve(density, 0), curve(density, 1)]
    // The powers of a part's scale its stroke width follows in the font's own characters.
    const powers = C.PART_STEMS
    // Per axis, each weighted part with the stroke width it is drawn at before weighting and how
    // far a weight of 1 widens it.
    const drawn = [[], []]
    for (const p of group) {
      if (p.empty !== undefined || (p.fixed && !p.balanceWeight)) continue
      const weight = [], target = p.target.slice(), scale = scaleOf(p)
      if (isSealPart(p)) {
        const baked = p.part.contours[0]?.scaled ?? [1, 1]
        for (const axis of [0, 1]) {
          const box = p.balanceBox ?? p.source
          const extent = box[axis + 2] - box[axis]
          if (extent <= 2 * SEAL_STEM) {
            const middle = (target[axis] + target[axis + 2]) / 2
            target[axis] = middle - SEAL_TARGET / 2
            target[axis + 2] = middle + SEAL_TARGET / 2
            weight.push(0)
            continue
          }
          const raw = (SEAL_TARGET / (Math.max(scale[axis] * baked[axis], 0.1) * SEAL_STEM) - 1) / SEAL_RATIO
          weight.push(Math.min(p.weightLimit?.[axis] ?? 1.8, Math.max(-0.75, raw)))
        }
        p.target = target
        p.weight = weight
        continue
      }
      const first = p.part.contours[0], baked = first?.scaled ?? [1, 1]
      // A static face's own outline is grown by one amount whatever the stroke, so its weight is
      // counted against its glyph's stem. A fallback's is grown in proportion to its stem.
      const flat = Boolean(powers && C.STATIC && first?.width && !first.kindred && !first.foreign)
      for (const axis of [0, 1]) {
        const box = p.balanceBox ?? p.source
        const extent = box[axis + 2] - box[axis]
        // A turned part comes with its size in its outlines: whether it is one stroke is asked of its glyph.
        if ((first?.upright ? extent / baked[axis] : extent) <= 2 * stem[axis][0]) {
          const width = powers ? extent / baked[axis] * Math.max(scale[1 - axis] * baked[1 - axis], C.PART_SCALE_LEAST) ** powers[axis]
            : extent * curve(density, axis) / curve(p.native, axis)
          const middle = (target[axis] + target[axis + 2]) / 2
          target[axis] = middle - width / 2
          target[axis + 2] = middle + width / 2
          weight.push(0)
          continue
        }
        const measured = first?.width
        if (powers) {
          // The stem the font gives a part at this scale, over the stem plain scaling leaves. A
          // glyph of another design starts from the stem the font draws at its density. A glyph
          // of the variable font states no width unless a sweep set one on it.
          const stated = measured && (C.STATIC || first.kindred || first.foreign) ? measured[axis] / baked[axis] : null
          const lift = stated !== null && first.foreign ? curve(p.native, axis) / stated : 1
          let grownBy = ratio[axis]
          if (flat) grownBy = (stem[axis][1] - stem[axis][0]) / stated
          // Horizontals grown synthetically grow by one amount too.
          else if (axis === 1 && stated === null && C.GROW_Y) grownBy = (stem[1][1] - stem[1][0]) / curve(p.native, 1)
          const at = Math.max(scale[axis] * baked[axis], C.PART_SCALE_LEAST)
          weight.push(Math.min(p.weightLimit?.[axis] ?? C.WEIGHT_GROWTH, Math.max(-0.6, (lift * at ** (powers[axis] - 1) - 1) / grownBy)))
          const base = (stated !== null ? measured[axis] : curve(p.native, axis) * baked[axis]) * scale[axis]
          drawn[axis].push([p, base, grownBy])
          continue
        }
        const own = measured ? measured[axis] : curve(p.native, axis)
        weight.push(Math.min(p.weightLimit?.[axis] ?? 1, Math.max(-0.6, (curve(density, axis) / (scale[axis] * own) - 1) / ratio[axis])))
      }
      p.target = target
      p.weight = weight
    }
    if (C.PART_SPREAD) this.even(drawn, C.PART_SPREAD)
    for (const axis of [0, 1]) for (const [p, , grown] of drawn[axis]) {
      if (p.lighter) p.weight[axis] = Math.max(-0.6, ((1 + p.weight[axis] * grown) * p.lighter - 1) / grown)
    }
  }

  /** Parts of one character held within the font's own spread of a common stroke width
   *  (`Composer._even`): the common width is the mean of the parts' widths by their ink, and a part
   *  outside the spread about it is weighted to its edge. */
  even(drawn, spread) {
    for (const axis of [0, 1]) {
      const parts = drawn[axis]
      if (parts.length < 2) continue
      const widths = parts.map(([p, base, grown]) => base * (1 + p.weight[axis] * grown))
      const inks = parts.map(([p]) => { const [sx, sy] = scaleOf(p); return (p.inkLength ?? partInk(p.part)) * (sx + sy) / 2 })
      const total = inks.reduce((a, b) => a + b, 0)
      if (widths.some(w => !(w > 0)) || !(total > 0)) continue
      const common = Math.exp(widths.reduce((sum, w, i) => sum + inks[i] * Math.log(w), 0) / total)
      // Two parts each within the root of the spread of the common width are within the spread.
      const edge = Math.sqrt(spread[axis])
      parts.forEach(([p, base, grown], i) => {
        const held = Math.min(common * edge, Math.max(common / edge, widths[i]))
        if (held === widths[i]) return
        p.weight[axis] = Math.min(p.weightLimit?.[axis] ?? this.C.WEIGHT_GROWTH, Math.max(-0.6, (held / base - 1) / grown))
      })
    }
  }
}

// -------------------------------------------------------------------- free functions
/** The three bands a three-band stack over a compound foot takes, after the dictionary glyph's 羔
 *  over 口 over 𦉪十: the top 0.64 of the region wide and 0.38 of its height, the mouth 0.30 and
 *  0.15 meeting the top, the foot the same width and the rest. */
export function stackBands(region) {
  const [x0, y0, x1, y1] = region, width = x1 - x0, height = y1 - y0, middle = (x0 + x1) / 2
  return {
    top: [middle - 0.32 * width, y0 + 0.62 * height, middle + 0.32 * width, y1],
    mouth: [middle - 0.15 * width, y0 + 0.47 * height, middle + 0.15 * width, y0 + 0.62 * height],
    foot: [middle - 0.32 * width, y0, middle + 0.32 * width, y0 + 0.43 * height],
  }
}

/** Fit the joined 裔 frame with a mirrored Möbius map. Both walls and the centre
 *  stay in place. At each wall the horizontal scale becomes the geometric mean
 *  of the x and y scales, leaving more of the widening to the open interior. */
function fitGaoUprights(piece, target) {
  const [sx, sy] = scaleOf({ source: piece.box, target })
  if (!(sx > sy && sy > 0)) return piece
  const half = (piece.box[2] - piece.box[0]) / 2, middle = piece.box[0] + half
  const ratio = Math.sqrt(sx / sy)
  const warp = points => points.map((value, i) => {
    if (i % 2) return value
    const u = (value - middle) / half
    return middle + half * Math.sign(u) * footMap(Math.abs(u), ratio)
  })
  return derived(piece, piece.contours.map(c => ({ ...c, light: warp(c.light), heavy: warp(c.heavy) })), piece.box)
}

// Calibrated against the em-square ink coverage of 羹, 羸, 簋, 營, 膏 and 薑.
function balanceGaoMouth(parts, style) {
  const binary = !parts.some(part => part.branch[0] === 2)
  const slotOf = part => binary
    ? (part.branch[0] === 0 ? [0, undefined] : part.branch[1] === 0 ? [1, undefined] : [2, part.branch[2]])
    : part.branch
  const frame = parts.find(part => { const [band, inner] = slotOf(part); return band === 2 && inner === 0 })
  let weights
  // In this Kureedo export the second outline is lighter. Moving away from it adds ink.
  if (style === 'pen-writing' && frame?.origin === 'host 裔') weights = [-0.14, -0.48, -0.10, [-0.75, -1.15]]
  else if (style === 'regular' && frame?.origin === 'host 裔') weights = [0, 0.40, -0.09, [0.76, 0.53]]
  else if (style === 'fangsong' && frame?.origin === 'glyph 冂') weights = [0.21, 0.73, 0.12, 0.76]
  else return
  for (const part of parts) {
    const [band, inner] = slotOf(part)
    const weight = style === 'fangsong' && part.origin === 'host 兜' && band === 2
      ? 0.45 : weights[band === 2 && inner === 1 ? 3 : band]
    part.weight = Array.isArray(weight) ? weight.slice() : [weight, weight]
    part.fixed = true
  }
}

/** Ink bounds of 羔, 口 and the enclosing foot in the five-face reference. */
function gaoMouthBands(region, style) {
  const mouthLift = style === 'sans' ? 0.011 : style === 'regular' ? 0.014 : 0
  const footTop = { sans: 0.37, serif: 0.379, regular: 0.403 }[style] ?? 0.386
  const band = box => mapped(box, [0, 0, 1, 1], region)
  return {
    top: band([0.10, 0.53, 0.90, 1]),
    mouth: band(style === 'serif' ? [0.345, 0.393, 0.655, 0.542] : [0.35, 0.395 + mouthLift, 0.65, 0.525 + mouthLift]),
    foot: band([0.11, 0, 0.89, footTop]),
  }
}

/** The box a group of placed parts is drawn in. */
function bounds(group) {
  const boxes = group.map(drawnBox)
  return [Math.min(...boxes.map(b => b[0])), Math.min(...boxes.map(b => b[1])),
    Math.max(...boxes.map(b => b[2])), Math.max(...boxes.map(b => b[3]))]
}

/** Whether a child is drawn as a vertical stack, so that its parts' `branch[0]` numbers its
 *  operands from the top down. A row (⿰, ⿲) numbers them across, and a leaf has none. */
function isStack(child) {
  return Array.isArray(child) && ['⿱', '⿳'].includes(child[0])
}

/** The operand pairs where one of `covers` stands directly above another operand. */
function coverPairs(op, children, covers) {
  if (op === '⿱') return covers.has(children[0]) ? [[0, 1]] : []
  if (op === '⿳') return [0, 1].filter(i => i + 1 < children.length && covers.has(children[i])).map(i => [i, i + 1])
  return []
}

/** The area `boxes` cover together, an overlap counted once. */
function covered(boxes) {
  const xs = [...new Set(boxes.flatMap(b => [b[0], b[2]]))].sort((a, b) => a - b)
  let total = 0
  for (let i = 0; i + 1 < xs.length; i++) {
    const spans = boxes.filter(b => b[0] <= xs[i] && b[2] >= xs[i + 1]).map(b => [b[1], b[3]]).sort((a, b) => a[0] - b[0])
    let high = -Infinity, height = 0
    for (const [y0, y1] of spans) if (y1 > high) { height += y1 - Math.max(y0, high); high = y1 }
    total += height * (xs[i + 1] - xs[i])
  }
  return total
}

/** The middle band of a three-band stack, narrowed to `MIDDLE_ACROSS` of the region when it is an
 *  enclosed box; bars and covers own the full width the way the font draws them. */
export function narrowMiddleBand(child, groups, region) {
  if (!ENCLOSED_MIDDLE.has(child)) return
  const group = groups[1]
  if (!group?.length) return
  const box = bounds(group), width = box[2] - box[0], height = box[3] - box[1]
  if (!(width > 0 && height > 0) || width > BAR_ASPECT * height) return
  const want = (region[2] - region[0]) * MIDDLE_ACROSS
  if (want >= width) return
  const middle = (region[0] + region[2]) / 2
  const to = [middle - want / 2, box[1], middle + want / 2, box[3]]
  for (const part of group) part.target = targetFor(part, mapped(drawnBox(part), box, to))
}

/** The leading central stroke's axis, measured above the shoulders rather than by the ink box. */
function laoStemAxis(group, box) {
  const size = 64, mask = fill(groupRings(group), size, box)
  let sum = 0, count = 0
  for (let y = 1; y < 10; y++) for (let x = 16; x < 48; x++) if (mask[y * size + x]) {
    sum += x + 0.5; count++
  }
  return box[0] + (count ? sum / count / size : 0.5) * (box[2] - box[0])
}

/** The width and height share occupied by closed counters, independent of contour partition. */
function inkCounterSpan(group, box) {
  const size = 48, mask = fill(groupRings(group), size, box), seen = new Uint8Array(mask.length), queue = []
  const visit = i => { if (!mask[i] && !seen[i]) { seen[i] = 1; queue.push(i) } }
  for (let i = 0; i < size; i++) {
    visit(i); visit((size - 1) * size + i); visit(i * size); visit(i * size + size - 1)
  }
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head], x = i % size
    if (x) visit(i - 1)
    if (x < size - 1) visit(i + 1)
    if (i >= size) visit(i - size)
    if (i < size * (size - 1)) visit(i + size)
  }
  let counter = 0, x0 = size, x1 = -1, y0 = size, y1 = -1
  for (let i = 0; i < mask.length; i++) if (!mask[i] && !seen[i]) {
    counter++
    const x = i % size, y = Math.floor(i / size)
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
  }
  return counter > size * size * 0.015 ? { w: (x1 - x0 + 1) / size, h: (y1 - y0 + 1) / size } : null
}

/** The box of a group's ink, from the contours as drawn. */
function inkBounds(group) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const p of group) for (const points of drawnContours(p)) {
    const b = pointsBox(points)
    x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3])
  }
  return [x0, y0, x1, y1]
}

/** Where a group's highest point stands across its width. */
function peakOf(group) {
  let x = 0, top = -Infinity
  for (const part of group) for (const points of drawnContours(part))
    for (let k = 0; k < points.length; k += 2) if (points[k + 1] > top) { top = points[k + 1]; x = points[k] }
  return x
}

/** How far inside the picture a drawing that ran over its edge ends, in em units. */
const EDGE_CLEAR = 4
/** Bring a drawing whose strokes grew over the edge of the picture back inside it, as one. A single glyph keeps the
 *  place its font gives it, and a mark beside the drawing, which is not among `parts`, the one it has there.
 *  @param {any[]} parts @param {number[]} edge the room of the drawing in the picture */
function keepInside(parts, edge) {
  const inked = parts.filter(part => !part.operandOnly && !part.cut && part.part?.contours.length)
  if (inked.length < 2) return
  const box = union(inked.flatMap(part => drawnContours(part).map(pointsBox))), room = box.slice()
  for (const axis of [0, 1]) if (box[axis] < edge[axis] || box[axis + 2] > edge[axis + 2]) {
    room[axis] = Math.max(box[axis], edge[axis] + EDGE_CLEAR)
    room[axis + 2] = Math.min(box[axis + 2], edge[axis + 2] - EDGE_CLEAR)
    if (room[axis] >= room[axis + 2]) return
  }
  if (room.every((edge, at) => edge === box[at])) return
  for (const part of parts) {
    part.target = mapped(part.target, box, room)
    if (part.flips) part.flips = part.flips.map(flip => ({ ...flip, about: mapped([...flip.about, ...flip.about], box, room).slice(0, 2) }))
  }
}

/** The foot and head at `x` of the bar a group ends in, or null where its lowest ink is no bar or
 *  does not reach over `x`. Read from the ink at places across the group and set on one line through
 *  them, so a slant, a serif or the dot of 亠 standing on the bar does not count as its thickness.
 *  Where a wider stroke higher up reaches past the last one (士), only the last one's width is read,
 *  and where the last one curves, the stroke itself at `x`.
 *  `slanted` marks a stroke too steep for a bar.
 *  @returns {([number, number] & { slanted?: boolean, steep?: boolean }) | null} */
function barOver(group, x) {
  const drawn = group.map(drawnContours)
  let left = Infinity, right = -Infinity
  for (const points of drawn.flat()) for (let k = 0; k < points.length; k += 2) {
    left = Math.min(left, points[k]); right = Math.max(right, points[k])
  }
  const width = right - left
  if (!(width > 0) || x < left || x > right) return null
  const edgesAt = at => inkEdges(drawn, at)
  return barAcross(edgesAt, left, right, x) ?? shortBar(edgesAt, left, right, x) ?? strokeOver(edgesAt, width, x)
}

/** The lowest stroke passing over `x` where the group ends in no straight one: the curved foot of a
 *  brushed 心, the box of 日. A stem standing on `x` is too deep to be one. `steep` marks one that slants
 *  at `x`. */
function strokeOver(edgesAt, width, x) {
  const [foot, head] = edgesAt(x)
  if (!(head - foot <= BAR_THICK * width)) return null
  const reach = width / SHORT_BAR_STEPS, before = edgesAt(x - reach)[0], after = edgesAt(x + reach)[0]
  const steep = Math.abs(after - before) > BAR_SLOPE * 2 * reach
  return Object.assign(/** @type {[number, number]} */ ([foot, head]), { steep })
}

/** The height of the bar that crosses `room`, the lowest of several, or null where none does. */
function barThrough(part, room) {
  const drawn = [part.contours.map(contour => rings([contour], [contour.light], 10)[0] ?? [])], heights = []
  for (const share of [0.3, 0.4, 0.5, 0.6, 0.7]) {
    const edges = inkEdges(drawn, room[0] + share * (room[2] - room[0]))
    for (let i = 0; i + 1 < edges.length; i += 2) {
      const middle = (edges[i] + edges[i + 1]) / 2
      if (middle > room[1] && middle < room[3] && edges[i + 1] - edges[i] < (room[3] - room[1]) * 0.3) { heights.push(middle); break }
    }
  }
  return heights.length < 3 ? null : heights.sort((a, b) => a - b)[heights.length >> 1]
}

/** The heights where ink starts and ends at `at`, lowest first. Strokes drawn as outlines of their own
 *  overlap, as a stem and the bar it crosses do, and count as one run of ink. Each part is wound by
 *  itself, since a mirrored one runs the other way. */
function inkEdges(drawn, at) {
  const runs = []
  for (const contours of drawn) {
    const crossings = []
    for (const points of contours) {
      const n = points.length
      for (let k = 0; k < n; k += 2) {
        const x0 = points[k], y0 = points[k + 1], x1 = points[(k + 2) % n], y1 = points[(k + 3) % n]
        if ((x0 <= at) !== (x1 <= at)) crossings.push([y0 + (at - x0) / (x1 - x0) * (y1 - y0), x1 > x0 ? 1 : -1])
      }
    }
    crossings.sort((a, b) => a[0] - b[0])
    let winding = 0, foot = 0
    for (const [y, turn] of crossings) {
      if (winding === 0) foot = y
      winding += turn
      if (winding === 0) runs.push([foot, y])
    }
  }
  runs.sort((a, b) => a[0] - b[0])
  const edges = []
  for (const [foot, head] of runs) {
    if (edges.length && foot <= edges[edges.length - 1]) edges[edges.length - 1] = Math.max(edges[edges.length - 1], head)
    else edges.push(foot, head)
  }
  return edges
}

/** The bar over `x` where it is narrower than the ink from `left` to `right`: the lowest ink is
 *  followed out from `x` to where it jumps, and read between the two jumps. */
function shortBar(edgesAt, left, right, x) {
  const width = right - left, step = width / SHORT_BAR_STEPS
  const end = side => {
    let at = x, foot = edgesAt(x)[0]
    while (foot !== undefined && at + side * step > left && at + side * step < right) {
      const next = edgesAt(at + side * step)[0]
      if (next === undefined || Math.abs(next - foot) > SHORT_BAR_JUMP * width) break
      at += side * step; foot = next
    }
    return at
  }
  const from = end(-1), to = end(1)
  if (to - from < SHORT_BAR_SPAN * width || to - from > width - 3 * step) return null
  const bar = barAcross(edgesAt, from, to, x)
  return bar?.slanted ? null : bar
}

/** The foot and head at `x` of the one straight stroke that is the lowest ink from `left` to `right`. */
function barAcross(edgesAt, left, right, x) {
  const width = right - left, reads = []
  for (let i = 1; i <= BAR_READS; i++) {
    const at = left + width * (i / (BAR_READS + 1)), edges = edgesAt(at)
    if (edges.length < 2) return null
    reads.push([at, edges[0], edges[1] - edges[0]])
  }
  const mean = i => reads.reduce((sum, read) => sum + read[i], 0) / reads.length
  const mx = mean(0), my = mean(1)
  const slope = reads.reduce((sum, [at, y]) => sum + (at - mx) * (y - my), 0) / reads.reduce((sum, [at]) => sum + (at - mx) ** 2, 0)
  if (Math.abs(slope) > SLANT_SLOPE) return null
  const foot = at => my + slope * (at - mx)
  if (reads.some(([at, y]) => Math.abs(y - foot(at)) > BAR_STRAIGHT * width)) return null
  const thick = reads.map(read => read[2]).sort((a, b) => a - b)[reads.length >> 1]
  if (thick > BAR_THICK * width) return null
  if (Math.abs(slope) <= BAR_SLOPE) return [foot(x), foot(x) + thick]
  // A brushed slant bows away from the line, so its foot is the ink itself.
  const low = edgesAt(x)[0] ?? foot(x)
  return Object.assign(/** @type {[number, number]} */ ([low, low + thick]), { slanted: true })
}

/** How much of its own width a group's ink spans within the top `head` of its height: 1 for a
 *  component led by a bar the full width of itself, near 0 for one tapering to a point. */
function topSpan(group, box, head = COVER_HEAD) {
  const height = box[3] - box[1], width = box[2] - box[0]
  if (height <= 0 || width <= 0) return 0
  const band = box[3] - head * height
  let x0 = Infinity, x1 = -Infinity
  for (const part of group) for (const points of drawnContours(part))
    for (let k = 0; k < points.length; k += 2) {
      if (points[k + 1] < band) continue
      x0 = Math.min(x0, points[k]); x1 = Math.max(x1, points[k])
    }
  return x1 > x0 ? (x1 - x0) / width : 0
}

/** Whether a group leads with a wide flat top: its ink reaches both sides of its box within the
 *  top `COVER_HEAD` of its height, as the net 罒 and the block 旧 do and 王 and 心 do not. */
function flatTopped(group, box) {
  return topSpan(group, box) >= COVER_SPAN
}

/** A stack's operands as groups of parts, topmost first, or null where the child is not drawn as a
 *  stack of two or more. A part's `branch[0]` numbers its operand until the node above flattens. */
function operandBands(child, parts) {
  if (!isStack(child) || !parts.length) return null
  const indices = [...new Set(parts.map(part => part.branch?.[0]))]
    .filter(i => i !== undefined).sort((a, b) => a - b)
  if (indices.length < 2) return null
  return indices.map(i => parts.filter(part => part.branch?.[0] === i))
}

/** Which pair of a stack's operands the cover's join closes up, or −1 for none: always the last two,
 *  where the donor the foot was cut from drew it overlapping its neighbour (`gap` below zero), the
 *  foot rises to its join rather than leading with a bar of its own, what it hangs from is a bar
 *  rather than a body in its own right, and the layout left a gap between them. The band rule reads
 *  this too, so that it never opens a band the join is about to close. */
function joinedPair(bands, boxes) {
  const k = bands.length - 2
  if (k < 0) return -1
  const foot = bands[k + 1], footBox = boxes[k + 1], aboveBox = boxes[k]
  if (!foot.length || !bands[k].length || !foot.some(part => part.gap < 0)) return -1
  if (!(footBox[3] > footBox[1]) || aboveBox[1] <= footBox[3]) return -1
  if (topSpan(foot, footBox) >= CLOSED_SPAN) return -1
  return aboveBox[3] - aboveBox[1] <= COVER_BARRED * (footBox[3] - footBox[1]) ? k : -1
}

/** The right outer edge of a vertical contour at `y`, from its flattened ring; -Infinity where the
 *  contour does not cross that height. */
function leftEdgeAt(contour, y) {
  const ring = rings([contour], [contour.light], 8)[0] ?? []
  let edge = Infinity
  for (let i = 0; i < ring.length; i += 2) {
    const j = (i + 2) % ring.length
    const x0 = ring[i], y0 = ring[i + 1], x1 = ring[j], y1 = ring[j + 1]
    if (y0 === y1) {
      if (y0 === y) edge = Math.min(edge, x0, x1)
      continue
    }
    if (y < Math.min(y0, y1) || y > Math.max(y0, y1)) continue
    edge = Math.min(edge, x0 + (x1 - x0) * (y - y0) / (y1 - y0))
  }
  return edge
}

function rightEdgeAt(contour, y) {
  const ring = rings([contour], [contour.light], 8)[0] ?? []
  let edge = -Infinity
  for (let i = 0; i < ring.length; i += 2) {
    const j = (i + 2) % ring.length
    const x0 = ring[i], y0 = ring[i + 1], x1 = ring[j], y1 = ring[j + 1]
    if (y0 === y1) {
      if (y0 === y) edge = Math.max(edge, x0, x1)
      continue
    }
    if (y < Math.min(y0, y1) || y > Math.max(y0, y1)) continue
    edge = Math.max(edge, x0 + (x1 - x0) * (y - y0) / (y1 - y0))
  }
  return edge
}

/** `part` with the middle horizontal of a `CONTAINED_MIDDLE_BARS` character cut back to its right vertical:
 *  the font lets 丑's third stroke run past that vertical, and the textbooks keep it inside. Answers
 *  `part` itself where it holds no separate middle bar and vertical to cut. */
/** Where a 丑's middle bar starts and ends across the glyph, as shares of its ink width: the font
 *  draws it from 222 to 764 in a glyph spanning 62 to 938. */
export const BAR_FROM = 0.18
export const BAR_TO = 0.80
/** How far inside the right vertical's outer edge the bar is cut, as a share of the part's width:
 *  the font ends 丑's bar at 764 with the vertical reaching 783, about 2% of the glyph. */
export const BAR_INSET = 0.02

function containedMiddleBar(part) {
  const boxes = part.contours.map(contour => pointsBox(contour.light))
  const wide = (box, times) => box[2] - box[0] > times * (box[3] - box[1])
  const bars = boxes.map((box, i) => ({ box, i })).filter(({ box }) => wide(box, BAR_ASPECT))
  if (bars.length !== 3) return part
  // Bars ordered by height, y up: the bottom one first and the top one last.
  bars.sort((a, b) => a.box[1] - b.box[1])
  const middle = bars[1].i
  const verticals = boxes.map((box, i) => ({ box, i })).filter(({ box }) => box[3] - box[1] > 2 * (box[2] - box[0]))
  if (!verticals.length) return part
  const right = verticals.reduce((a, b) => b.box[2] > a.box[2] ? b : a).i
  const contour = part.contours[middle]
  const light = Float64Array.from(contour.light), heavy = Float64Array.from(contour.heavy ?? contour.light)
  // The bar is also longer than the font draws a 丑's: a 丑 sets it from about a fifth of the glyph's
  // width in to four fifths, so the cut's bar is mapped onto that span before the right vertical
  // takes what still reaches past it.
  const ink = part.box, width = ink[2] - ink[0]
  const left = ink[0] + width * BAR_FROM, inset = width * BAR_INSET
  for (let k = 0; k < light.length; k += 2) {
    if (light[k] < left) { light[k] = left; if (heavy[k] < left) heavy[k] = left }
  }
  let cut = true
  for (let k = 0; k < light.length; k += 2) {
    const edge = rightEdgeAt(part.contours[right], light[k + 1]) - inset
    if (!Number.isFinite(edge) || light[k] <= edge) continue
    light[k] = edge
    if (heavy[k] > edge) heavy[k] = edge
    cut = true
  }
  if (!cut) return part
  const contours = part.contours.slice()
  contours[middle] = { ...contour, light, heavy }
  const out = derived(part, contours, part.box.slice())
  if (part.fixed) out.fixed = true
  if (part.strokes) out.strokes = part.strokes
  return out
}

/** A detached four-point horizontal spanning half the part that no native cut supports (`_extra_bar`). */
function extraBar(part, mask, references) {
  const size = 64, [x0, y0, x1, y1] = part.box, width = x1 - x0, height = y1 - y0
  for (const contour of part.contours) {
    const p = contour.light
    if (p.length !== 8) continue
    const b = pointsBox(p)
    if (b[2] - b[0] < 0.5 * width || b[3] - b[1] > 0.15 * height) continue
    const bar = fill(rings([contour], [p], 2), size, part.box).map((v, i) => v & mask[i])
    if (!count(bar) || !references.length) continue
    const others = part.contours.filter(c => c !== contour)
    const rest = fill(rings(others, others.map(c => c.light), 2), size, part.box).map((v, i) => v & mask[i])
    const near = grown(bar, size, 1)
    if (near.some((v, i) => v & rest[i])) continue
    const n = count(bar)
    if (references.every(ref => { let out = 0; for (let i = 0; i < bar.length; i++) out += bar[i] & (1 - ref[i]); return out > 0.25 * n })) return true
  }
  return false
}

/**
 * Where the top edge of the placed parts starts, when it starts as a bar (`BAR_BAND` and the
 * constants beside it): the left end of a box's or a frame's top stroke, or of a bar that leads
 * the part. Null for a part led by a stem, a dot or a slanted stroke, and for an edge that starts
 * in the right half.
 * @param {any[]} parts @param {number[]} box
 * @param {number[]} stems The drawing's upright and level stroke widths.
 * @returns {number[] | null} The edge's left end, the bar's top and the top of the corner at that
 *   end, which may stand over the bar, as [x, y, tip].
 */
export function topEdgeStart(parts, box, [upright, level], size = 64) {
  const wide = box[2] - box[0]
  if (wide <= 0 || box[3] <= box[1] || upright <= 0 || level <= 0) return null
  const rings = groupRings(parts)
  // The part's top between its ends, then the band from the box's top to a little under it.
  const whole = fill(rings, size, box)
  let above = size
  for (let c = Math.ceil(size * BAR_ENDS); c < size * (1 - BAR_ENDS); c++) {
    for (let r = 0; r < above; r++) if (whole[r * size + c] === 1) { above = r; break }
  }
  if (above === size) return null
  const band = above * (box[3] - box[1]) / size + BAR_BAND * upright
  const ink = fill(rings, size, [box[0], box[3] - band, box[2], box[3]])
  const columns = (/** @type {number} */ strokes) => strokes * upright * size / wide
  const rows = (/** @type {number} */ strokes) => strokes * level * size / band
  /** The first inked row of a column, or -1. @param {number} c */
  const top = c => { for (let r = 0; r < size; r++) if (ink[r * size + c] === 1) return r; return -1 }
  let left = 0
  while (left < size && top(left) < 0) left++
  const run = Math.ceil(columns(BAR_RUN))
  if (left > size / 2 || left + run > size) return null
  const edge = Array.from({ length: run }, (_, i) => top(left + i))
  if (edge.some(at => at < 0)) return null
  const [first, ...rest] = edge.slice(Math.ceil(columns(BAR_CORNER)))
  if (rest.some(at => at - first > rows(BAR_FALL) || first - at > rows(BAR_RISE))) return null
  // A stem through the bar: a span narrower than the run standing proud between two stretches of bar.
  const onBar = (/** @type {number} */ at) => at >= 0 && Math.abs(at - first) <= rows(BAR_RISE)
  const proud = BAR_PROUD * upright * size / band
  let open = -1
  for (let c = Math.ceil(size * BAR_ENDS); c < size * (1 - BAR_ENDS); c++) {
    const at = top(c)
    if (at >= 0 && first - at > proud) { if (open < 0 && onBar(top(c - 1))) open = c }
    else { if (open >= 0 && onBar(at) && c - open < run) return null; open = -1 }
  }
  const tip = Math.min(first, ...edge.slice(0, Math.ceil(columns(BAR_CORNER))))
  return [box[0] + left * wide / size, box[3] - first * band / size, box[3] - tip * band / size]
}

/** The left and right ends of a placed stroke's ink where it crosses the line `share` of the way
 *  down its box: the box's own sides where the line meets no ink. */
export function strokeCross(part, share, size = 64) {
  const box = part.target, mask = fill(groupRings([part]), size, box)
  const row = Math.min(size - 1, Math.max(0, Math.floor(share * size)))
  let first = -1, last = -1
  for (let c = 0; c < size; c++) if (mask[row * size + c] === 1) { if (first < 0) first = c; last = c }
  const wide = box[2] - box[0]
  return first < 0 ? [box[0], box[2]] : [box[0] + first * wide / size, box[0] + (last + 1) * wide / size]
}

/** The middle of that crossing. */
export function strokeMiddle(part, share, size = 64) {
  const [left, right] = strokeCross(part, share, size)
  return (left + right) / 2
}

/** Whether the inner parts' ink comes within `reach` of the enclosing part's. */
export function near(outer, inner, region, reach, size = 64) {
  if (!inner.length) return false
  const a = fill(groupRings(outer), size, region), b = fill(groupRings(inner), size, region)
  const across = Math.ceil(reach * size / (region[2] - region[0])), down = Math.ceil(reach * size / (region[3] - region[1]))
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (b[r * size + c] !== 1) continue
      for (let rr = Math.max(0, r - down); rr <= Math.min(size - 1, r + down); rr++) {
        for (let cc = Math.max(0, c - across); cc <= Math.min(size - 1, c + across); cc++) if (a[rr * size + cc] === 1) return true
      }
    }
  }
  return false
}

/** The share of the inner parts' ink lying on the enclosing part's. */
export function collision(outer, inner, region, size = 64) {
  const a = fill(groupRings(outer), size, region), b = fill(groupRings(inner), size, region)
  let both = 0, total = 0
  for (let i = 0; i < a.length; i++) { both += a[i] & b[i]; total += b[i] }
  return both / Math.max(total, 1)
}

/** A group moved up or down until it stands as far from the top of the region as from its
 *  bottom, as a flat glyph is centred by itself. */
function centredIn(group, region) {
  const low = Math.min(...group.map(p => p.target[1])), high = Math.max(...group.map(p => p.target[3]))
  const lift = ((region[3] - high) - (low - region[1])) / 2
  if (lift) squeeze(group, 1, lift, lift)
  return group
}

/** A group moved in from its low and high edges along `axis`, together. */
/** Two neighbouring groups moved `short` apart, each giving up half on its facing side, and none
 *  more than `most` of its length (`_apart`). `a` is the left or upper group. */
function apart(a, b, axis, short, most) {
  const half = short / 2
  const [first, second] = axis === 0 ? [a, b] : [b, a]
  const limit = group => most * (Math.max(...group.map(p => p.target[axis + 2])) - Math.min(...group.map(p => p.target[axis])))
  squeeze(first, axis, 0, -Math.min(half, limit(first)))
  squeeze(second, axis, Math.min(half, limit(second)), 0)
}

/** `box` moved the least way that brings it inside `room`, shrunk about its centre in its own
 *  proportions first where it is wider or taller than the room (`_moved_into`). */
function movedInto(box, room) {
  let width = box[2] - box[0], height = box[3] - box[1]
  const scale = Math.min(1, (room[2] - room[0]) / Math.max(width, 1e-9), (room[3] - room[1]) / Math.max(height, 1e-9))
  const cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2
  width *= scale; height *= scale
  const x0 = Math.min(Math.max(cx - width / 2, room[0]), room[2] - width)
  const y0 = Math.min(Math.max(cy - height / 2, room[1]), room[3] - height)
  return [x0, y0, x0 + width, y0 + height]
}

function squeeze(group, axis, low, high) {
  const lo = Math.min(...group.map(p => p.target[axis])), hi = Math.max(...group.map(p => p.target[axis + 2]))
  const newLo = lo + low, newHi = hi + high, scale = (newHi - newLo) / Math.max(hi - lo, 1)
  for (const p of group) {
    const t = p.target.slice()
    t[axis] = newLo + (p.target[axis] - lo) * scale
    t[axis + 2] = newLo + (p.target[axis + 2] - lo) * scale
    p.target = t
  }
}

/** A square-ish standalone glyph placed into a wide vertical-stack (`⿱`) band may widen up to
 *  `CELL_STRETCH` so it fills the band width instead of pinching narrower than its sibling. */
function wideBandStretch(source, target, C) {
  const sw = Math.max(source[2] - source[0], 1), sh = Math.max(source[3] - source[1], 1)
  const sx = (target[2] - target[0]) / sw, sy = (target[3] - target[1]) / sh
  return sw / sh >= 0.65 && sx > sy ? Math.max(C.STRETCH, C.CELL_STRETCH) : C.STRETCH
}

/** Keep a naturally wide, flat single glyph (such as `亠`, `一`, `冖`) from stretching vertically
 *  to fill an enclosure opening taller than its own proportions. */
function capFlatInner(inner, room) {
  if (inner.length !== 1) return
  const p = inner[0]
  const sw = Math.max(p.source[2] - p.source[0], 1), sh = Math.max(p.source[3] - p.source[1], 1)
  if (sw / sh < 1.5) return
  const sx = (p.target[2] - p.target[0]) / sw, sy = (p.target[3] - p.target[1]) / sh
  if (sy > sx * 1.15) p.target = fitted(p.source, room, 1.15)
}

/** `piece` marked as cut along KanjiVG's groups, which a drawing using it credits. */
function kanjivgCut(piece) {
  if (!piece.kv) Object.defineProperty(piece, 'kv', { value: true, enumerable: false })
  return piece
}

const FACING_PAIR_BROAD = {
  sans: 0.084,
  serif: 0.088,
  fangsong: 0.080,
  regular: 0.104,
  'pen-writing': 0.096,
  woodblock: 0.120,
}
const FACING_PAIR_LEAST = {
  sans: 8,
  serif: 12,
  fangsong: 16,
  regular: 24,
  'pen-writing': 25,
  woodblock: 24,
}
const FACING_PAIR_HOSTS = 20
const FACING_PAIR_SIZE = 128
const FACING_PAIR_RANK_DELTA = 1.8
const FACING_PAIR_RANK_WEIGHT = 25
const FACING_PAIR_MIN_GAIN = 4
const FACING_PAIR_MIN_PUSH = 16
const FACING_PAIR_GLYPH_COST = 0.35

/** Per-row rightmost (side=0) or leftmost (side=1) ink column of `group` on the em grid. */
function facingEdge(group, side, size = 128) {
  const mask = fill(groupRings(group), size, EM_BOX)
  const edges = new Int16Array(size)
  edges.fill(-1)
  for (let y = 0; y < size; y++) {
    const off = y * size
    if (side === 0) {
      for (let x = size - 1; x >= 0; x--) if (mask[off + x]) { edges[y] = x; break }
    } else {
      for (let x = 0; x < size; x++) if (mask[off + x]) { edges[y] = x; break }
    }
  }
  return edges
}

/** Row-wise horizontal gap percentiles in font units from precomputed 1D edge profiles. */
function gapsFromEdges(rightEdge, leftEdge, size = 128) {
  const gaps = []
  for (let y = 0; y < size; y++) {
    if (rightEdge[y] >= 0 && leftEdge[y] >= 0) gaps.push(leftEdge[y] - rightEdge[y])
  }
  if (gaps.length < 5) return null
  gaps.sort((a, b) => a - b)
  const n = gaps.length, scale = 1000 / size
  const pct = p => {
    const pos = p * (n - 1), lo = Math.floor(pos), hi = Math.ceil(pos)
    return (gaps[lo] + (gaps[hi] - gaps[lo]) * (pos - lo)) * scale
  }
  return { min: gaps[0] * scale, p10: pct(0.1), p25: pct(0.25), median: pct(0.5) }
}

function postApartGaps(rightEdge, leftEdge, ba, bb, push, squeeze, size = 128) {
  const scale = 1000 / size
  const aw = Math.max(ba[2] - ba[0], 1), bw = Math.max(bb[2] - bb[0], 1)
  const half = push / 2
  const da = Math.min(half, squeeze * aw), db = Math.min(half, squeeze * bw)
  const gaps = []
  for (let y = 0; y < size; y++) {
    const re = rightEdge[y], le = leftEdge[y]
    if (re >= 0 && le >= 0) {
      const ta = Math.min(1, Math.max(0, ((re + 0.5) * scale - ba[0]) / aw))
      const tb = Math.min(1, Math.max(0, (bb[2] - (le + 0.5) * scale) / bw))
      gaps.push((le - re) * scale + da * ta + db * tb)
    }
  }
  gaps.sort((a, b) => a - b)
  const n = gaps.length
  const pct = p => {
    const pos = p * (n - 1), lo = Math.floor(pos), hi = Math.ceil(pos)
    return gaps[lo] + (gaps[hi] - gaps[lo]) * (pos - lo)
  }
  return { min: gaps[0], p10: pct(0.1), p25: pct(0.25), median: pct(0.5) }
}

/** Whether the first point of one ring lies within another. */
function inside([x, y], ring) {
  let within = false
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    if (ring[i + 1] > y !== ring[j + 1] > y && x < ring[i] + (y - ring[i + 1]) / (ring[j + 1] - ring[i + 1]) * (ring[j] - ring[i])) within = !within
  }
  return within
}

/** A glyph's contours in groups whose ink touches, each a list of contour indices, by glyph. */
const FREE_PIECES = new WeakMap()
function freePieces(glyph) {
  const known = FREE_PIECES.get(glyph)
  if (known) return known
  const size = 250, pixel = (EM_BOX[2] - EM_BOX[0]) / size, masks = []
  const parts = glyph.contours.map(contour => derived(glyph, [contour]))
  // A counter runs against the outlines, the largest contour being one of them: it is white, and
  // goes with the smallest outline around it.
  const areas = glyph.contours.map(contourArea), largest = areas.reduce((best, v) => Math.abs(v) > Math.abs(best) ? v : best, 0)
  const group = parts.map(({ box: b }, k) => areas[k] * largest >= 0 ? k : parts.reduce((best, { box: o }, i) =>
    areas[i] * largest > 0 && o[0] <= b[0] && o[1] <= b[1] && o[2] >= b[2] && o[3] >= b[3] &&
    inside(glyph.contours[k].light, glyph.contours[i].light) &&
    (best === k || Math.abs(areas[i]) < Math.abs(areas[best])) ? i : best, k))
  const around = group.slice(), outline = k => around[k] === k
  const mask = k => masks[k] ??= fill(groupRings([placed(derived(glyph, glyph.contours.filter((_, i) => around[i] === k)), parts[k].box, parts[k].box, 0, '')]), size, EM_BOX)
  for (let a = 0; a < parts.length; a++) for (let b = a + 1; b < parts.length; b++) {
    if (!outline(a) || !outline(b)) continue
    const [p, q] = [parts[a].box, parts[b].box]
    if (group[a] === group[b] || p[0] > q[2] + pixel || q[0] > p[2] + pixel || p[1] > q[3] + pixel || q[1] > p[3] + pixel) continue
    const one = mask(a), other = mask(b)
    let meet = false
    // Ink in one pixel, or in two beside each other, is ink that touches. A graze the pixels
    // miss does no harm: the contour it is on is taken out whole, and its neighbour stays as it is.
    for (let i = 0; i < one.length && !meet; i++) {
      meet = Boolean(one[i] && (other[i] || other[i - 1] || other[i + 1] || other[i - size] || other[i + size]))
    }
    if (!meet) continue
    const [from, to] = [group[b], group[a]]
    group.forEach((g, k) => { if (g === from) group[k] = to })
  }
  const pieces = [...new Set(group)].map(g => group.flatMap((v, k) => v === g ? [k] : []))
  FREE_PIECES.set(glyph, pieces)
  return pieces
}

/** The ways the 艹 over a character is written. */
const GRASS = new Set(['艹', '⺾', '⺿', '⻀'])
/** The grass heads written as operands of `node` (艹, ⺿, 艹󠄂 …), at any depth. @param {any} node @returns {string[]} */
/** How far below the top of its operand's box a grass head's pair may end (`grassAgreesIn`). */
const GRASS_TOP = 0.2
/** 兹 and 茲, each the other with its head over 幺幺 changed (`headIn`). */
const HEAD_TWINS = new Map([['兹', '茲'], ['茲', '兹']])
/** The least difference of lean a face's 兹 and 茲 heads must show for its heads to be read (`headScale`). */
const HEAD_GAP = 0.2
/** How much wider a face's 儿 foot must be than its 八 foot before a cut is read by it (`erScale`). */
const ER_GAP = 0.08
const XIAO_GAP = 0.06
const grassHeads = node => typeof node === 'string' ? (grassShape(node) ? [node] : [])
  : Array.isArray(node) ? node.slice(1).flatMap(grassHeads) : []
/** `node` with each leaf replaced by `change(leaf)`. @param {any} node @param {(leaf: string) => string} change @returns {any} */
const mapLeaves = (node, change) => typeof node === 'string' ? change(node)
  : Array.isArray(node) ? mapOperands(node, part => mapLeaves(part, change)) : node


/** The widest neck, in units, a cross of a 艹 is parted from the strokes below it at: a little over
 *  the width of an upright, whose foot may stand in them. */
const NECK = 80
/** The sine of the least turn of a hollow corner. */
const HOLLOW = 0.3
/** The area, in square units, under which a piece a cut leaves is a scrap of the stroke it was cut from. */
const SCRAP = 2500
/** How many necks of a glyph, the narrowest, are tried two at a time. */
const MOST_PAIRED = 160

/** The outlines of a glyph as edges, each ending at a corner and knowing the edge that follows it,
 *  so a cut can lead from one outline into another and into a counter. */
function edgesOf(glyph) {
  const edges = []
  glyph.contours.forEach((contour, k) => {
    // Implied points are made explicit: a corner may stand at one.
    const heavy = segments(contour.ops, contour.heavy)
    const own = segments(contour.ops, contour.light).map(([op, points], i) => (
      { k, op: [op === 'M' ? 'L' : op, points.length], light: points.flat(), heavy: heavy[i][1].flat() }))
    // The line that closes the contour, unless the outline is already back where it began.
    if (own.length > 1 && own[0].light.every((v, i) => Math.abs(v - own.at(-1).light.slice(-2)[i]) < 0.01)) own.shift()
    own.forEach((edge, i) => { edges.push(Object.assign(edge, { next: own[(i + 1) % own.length], before: own[(i + own.length - 1) % own.length] })) })
  })
  return edges
}

const endOf = edge => edge.light.slice(-2)
const isStraight = edge => edge.op[0] === 'L'
/** The first point an outline comes to past the end of `edge`, going on with `after`. */
function ahead(edge, after = edge.next) {
  const p = endOf(edge)
  for (let on = after, n = 0; n < 8; on = on.next, n++) for (let i = 0; i < on.light.length; i += 2)
    if (Math.hypot(on.light[i] - p[0], on.light[i + 1] - p[1]) > 0.01) return on.light.slice(i, i + 2)
  return p
}
/** The last point an outline leaves before the end of `edge`. */
function behind(edge) {
  const p = endOf(edge)
  for (let on = edge, n = 0; n < 8; on = on.before, n++) for (let i = on.light.length - 2; i >= 0; i -= 2)
    if (Math.hypot(on.light[i] - p[0], on.light[i + 1] - p[1]) > 0.01) return on.light.slice(i, i + 2)
  return p
}
/** The signed area of a glyph's largest contour, whose sign is the way its outlines run. */
const largestArea = glyph => glyph.contours.reduce((best, c) => { const v = contourArea(c); return Math.abs(v) > Math.abs(best) ? v : best }, 0)

/** The necks of a glyph, each a straight line through its ink from one hollow corner to another, or
 *  level from a hollow corner to the straight side facing it, where a foot stands in a longer stroke.
 *  `from` is the edge that ends at the corner; `to` the edge reached, at `t` of its length. */
function necksOf(glyph, edges) {
  const total = largestArea(glyph)
  const rings = glyph.contours.map(contour => flattenRing(contour, 'light', 6).flat())
  const inked = point => rings.reduce((sum, ring) => sum + (inside(point, ring) ? Math.sign(ringSide(ring)) : 0), 0) !== 0
  const through = (p, q) => [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9].every(t => inked([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]))
  const unit = ([x, y]) => { const d = Math.hypot(x, y) || 1; return [x / d, y / d] }
  const hollow = edges.filter(edge => {
    const end = endOf(edge), back = behind(edge), on = ahead(edge)
    const [a, b] = [unit([end[0] - back[0], end[1] - back[1]]), unit([on[0] - end[0], on[1] - end[1]])]
    return (a[0] * b[1] - a[1] * b[0]) * Math.sign(total) < -HOLLOW
  })
  const necks = []
  hollow.forEach((from, i) => {
    const p = endOf(from)
    for (const to of hollow.slice(i + 1)) {
      // A side of the outline parts nothing.
      if (to === from.next && isStraight(to) || from === to.next && isStraight(from)) continue
      const q = endOf(to), width = Math.hypot(p[0] - q[0], p[1] - q[1])
      if (width >= 1 && width <= NECK && through(p, q)) necks.push({ from, to, t: 1, width, p, q })
    }
    for (const side of [-1, 1]) {
      let best = null
      for (const to of edges) {
        if (!isStraight(to) || to === from || to === from.next) continue
        const [a, b] = [endOf(to.before), endOf(to)]
        // A side that ends level with the corner is reached at its end.
        if (a[1] === p[1] || (a[1] - p[1]) * (b[1] - p[1]) > 0 || Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1])) continue
        const t = (p[1] - a[1]) / (b[1] - a[1]), x = a[0] + (b[0] - a[0]) * t, width = (x - p[0]) * side
        if (width >= 6 && width <= NECK && (!best || width < best.width)) {
          // Level in the heavy master too, where the corner stands at another height.
          const [low, high] = [to.before.heavy.at(-1), to.heavy.at(-1)]
          const heavyT = high === low ? t : Math.min(1, Math.max(0, (from.heavy.at(-1) - low) / (high - low)))
          best = { from, to, t, heavyT, width, p, q: [x, p[1]] }
        }
      }
      // Where the line ends by a hollow corner, the neck between the two corners stands.
      if (best && !necks.some(n => n.from === from && Math.hypot(n.q[0] - best.q[0], n.q[1] - best.q[1]) < 8) && through(p, best.q)) necks.push(best)
    }
  })
  return necks.sort((a, b) => a.width - b.width)
}

/** The outlines left when a glyph is cut at `necks`: each a cycle of edges, with `cut` where a neck
 *  closes it. An outline may be cut in two, and a counter cut open into the outline around it. */
function partedAt(edges, necks, side = 1) {
  const next = new Map(edges.map(edge => [edge, edge.next])), splits = new Map()
  const between = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
  // A side a neck runs into ends there, and goes on from there.
  const reach = neck => {
    if (neck.t === 1) return neck.to
    const { to, t, heavyT } = neck, stops = splits.get(to) ?? splits.set(to, []).get(to)
    const known = stops.find(stop => Math.abs(stop.t - t) < 1e-6)
    if (known) return known
    const end = { ...to, light: between(endOf(to.before), endOf(to), t), heavy: between(to.before.heavy.slice(-2), to.heavy.slice(-2), heavyT), t }
    stops.push(end)
    return end
  }
  const ends = necks.map(neck => [neck.from, reach(neck)])
  for (const [edge, stops] of splits) {
    stops.sort((a, b) => a.t - b.t)
    for (const [before, after] of next) if (after === edge) next.set(before, stops[0])
    stops.forEach((stop, i) => next.set(stop, stops[i + 1] ?? edge))
  }
  // Each neck is drawn both ways. Where necks meet at a corner they are taken in the order they
  // turn through the ink from the side that leaves it, so each bounds one piece on either hand.
  const corners = new Map()
  for (const [u, v] of ends) {
    const line = to => ({ k: -1, op: ['L', 1], light: endOf(to), heavy: to.heavy.slice(-2) })
    const there = line(v), back = line(u)
    for (const [at, out, into] of [[u, there, back], [v, back, there]]) (corners.get(at) ?? corners.set(at, []).get(at)).push({ out, into })
  }
  for (const [at, lines] of corners) {
    const p = endOf(at), after = next.get(at), turn = ([x, y]) => Math.atan2(y - p[1], x - p[0])
    const leaving = turn(ahead(at, after)), full = 2 * Math.PI
    const swept = ({ out }) => (((turn(endOf(out)) - leaving) * side) % full + full) % full
    lines.sort((a, b) => swept(a) - swept(b))
    next.set(at, lines.at(-1).out)
    lines.forEach(({ into }, i) => next.set(into, i ? lines[i - 1].out : after))
  }
  const seen = new Set(), cycles = []
  for (const start of next.keys()) {
    if (seen.has(start)) continue
    const cycle = []
    for (let edge = start; !seen.has(edge); edge = next.get(edge)) { seen.add(edge); cycle.push(edge) }
    cycles.push({ cycle, cuts: cycle.filter(edge => edge.k < 0).length, k: cycle[0].k })
  }
  return cycles
}

/** The edges of a cycle as a contour drawn like the one it comes from. */
function contourOf(glyph, { cycle }) {
  const [x, y] = endOf(cycle.at(-1)), heavy = cycle.at(-1).heavy.slice(-2)
  return { ...glyph.contours[cycle.find(edge => edge.k >= 0).k], ops: [['M', 1], ...cycle.map(edge => edge.op)],
    light: Float64Array.from([x, y, ...cycle.flatMap(edge => edge.light)]), heavy: Float64Array.from([...heavy, ...cycle.flatMap(edge => edge.heavy)]) }
}

/** The signed area of a contour's points. */
function contourArea({ light }) {
  let sum = 0
  for (let i = 0, j = light.length - 2; i < light.length; j = i, i += 2) sum += light[j] * light[i + 1] - light[i] * light[j + 1]
  return sum / 2
}

/** Twice the signed area of a flat ring of points. */
function ringSide(ring) {
  let sum = 0
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) sum += ring[j] * ring[i + 1] - ring[i] * ring[j + 1]
  return sum
}

/** The crosses, and the 艹 drawn as one outline, that one neck or two part from the strokes they
 *  are joined to: for each its contour, its necks and their width in all. */
function neckedGrass(glyph, edges) {
  const total = largestArea(glyph)
  const necks = necksOf(glyph, edges), found = [], tested = new Set()
  const test = (...chosen) => {
    for (const part of partedAt(edges, chosen, Math.sign(total))) {
      // A cross has twelve corners, a part closed by fewer necks was seen with those alone.
      if (part.cuts !== chosen.length || part.cycle.length < 12 || part.cycle.length > 90) continue
      const shape = contourOf(glyph, part), area = contourArea(shape) / total
      if (!(area > 0 && area < 1)) continue
      const box = tightBox({ contours: [shape] }), wide = box[2] - box[0], tall = box[3] - box[1]
      if (wide < 100 || tall < 60 || wide < 0.8 * tall || wide > 9 * tall) continue
      const key = [...box, area * 1e4].map(Math.round).join()
      if (tested.has(key)) continue
      tested.add(key)
      const drawn = derived(glyph, [shape])
      if (isGrass(drawn, 1) || isGrass(drawn)) found.push({ shape: [shape], necks: chosen, neck: chosen.reduce((sum, n) => sum + n.width, 0), taken: [] })
    }
  }
  // One neck before two, so a shape is known by the fewest and narrowest that part it;
  // of a dense outline's many, the narrowest are paired.
  necks.forEach(neck => test(neck))
  necks.forEach((neck, i) => { for (const other of necks.slice(i + 1, MOST_PAIRED)) test(neck, other) })
  return found
}

/** Whether a part is a 艹 as a font draws it: one bar, or two end to end, across the whole width,
 *  and two narrow uprights that run straight on above and below it, with nothing else. 竹 and 八
 *  have no such bar, 土土 has a second one, the legs of 分 slant, and 廾 stands mostly below its bar.
 *  With `uprights` 1, whether it is one cross of such a pair. @param {any} part */
function isGrass(part, uprights = 2) {
  const size = 96, box = tightBox(part), wide = box[2] - box[0], tall = box[3] - box[1]
  if (!(wide >= 0.8 * uprights * tall && wide <= 4.5 * uprights * tall)) return false
  const mask = fill(groupRings([placed(part, box, box, 0, '')]), size, box)
  const rows = Array.from({ length: size }, (_, y) => {
    const runs = []
    for (let x = 0; x < size; x++) {
      if (!mask[y * size + x]) continue
      const last = runs.at(-1)
      if (last?.[1] === x) last[1]++
      else runs.push([x, x + 1])
    }
    return runs
  })
  const bars = rows.flatMap((runs, y) => runs.length <= uprights && runs.reduce((sum, [from, to]) => sum + to - from, 0) >= 0.75 * size ? [y] : [])
  if (!bars.length) return false
  const first = bars[0], last = bars.at(-1), below = size - 1 - last
  if (last - first + 1 !== bars.length || last - first > 0.45 * size || below < 0.1 * size || first < Math.max(0.1 * size, 0.55 * below)) return false
  // Above the bar only near the tops, where a Mincho upright is wider by its serif: the end of the
  // bar rises in a triangle up to four fifths as high.
  const seen = [...[0.1, 0.18].map(t => rows[Math.round(t * first)]), ...[0.25, 0.5, 0.75].map(t => rows[Math.round(last + t * below)])]
  if (seen.some((runs, i) => runs.length !== uprights || runs.some(([from, to]) => to - from > (i < 2 ? 0.38 : 0.3) * size))) return false
  const middles = seen.map(runs => runs.map(([from, to]) => (from + to) / 2 / size))
  const room = uprights === 2 ? [[0.1, 0.48], [0.52, 0.9]] : [[0.15, 0.85]]
  return middles.every(row => row.every((x, i) => x > room[i][0] && x < room[i][1] && Math.abs(x - middles.at(-1)[i]) < 0.06))
}

/** A glyph's contours without its one 艹: null where it has none, and none where it has several. A 艹 that only
 *  touches the strokes below comes away whole; one whose feet run into them is parted from them at
 *  its necks (`neckedGrass`), the narrowest there are, where `fused` says one may be there. */
function withoutGrass(glyph, fused = true) {
  const boxes = glyph.contours.map(c => tightBox({ contours: [c] })), edges = edgesOf(glyph)
  const atoms = new Map()
  const add = indices => {
    const taken = indices.slice().sort((a, b) => a - b)
    atoms.set(taken.join(), { taken, shape: taken.map(k => glyph.contours[k]), neck: 0, necks: [] })
  }
  freePieces(glyph).forEach(add)
  boxes.forEach((bar, k) => {
    add([k])
    // A bar and the uprights that cross it, each a contour of its own.
    if (bar[2] - bar[0] < 2 * (bar[3] - bar[1])) return
    const across = boxes.flatMap((b, i) => i !== k && b[1] < bar[1] && b[3] > bar[3] && b[0] >= bar[0] && b[2] <= bar[2] ? [i] : [])
    if (across.length && across.length <= 2) add([k, ...across])
  })
  const search = parts => {
    const areas = parts.map(({ shape }) => tightBox({ contours: shape })), found = []
    const test = (...chosen) => {
      const shape = chosen.flatMap(part => part.shape)
      if (isGrass(derived(glyph, shape))) found.push({ chosen, box: tightBox({ contours: shape }), neck: chosen.reduce((sum, part) => sum + part.neck, 0) })
    }
    parts.forEach((part, a) => {
      test(part)
      // Two crosses side by side, level and of a size.
      const p = areas[a], tall = p[3] - p[1], wide = p[2] - p[0]
      parts.forEach((other, b) => {
        const q = areas[b]
        if (a === b || q[0] < p[2] - 0.1 * wide || q[0] > p[2] + 0.5 * wide || Math.abs(p[3] - q[3]) > 0.2 * tall ||
            Math.abs(p[1] - q[1]) > 0.25 * tall || Math.abs(q[2] - q[0] - wide) > 0.3 * wide ||
            part.taken.some(k => other.taken.includes(k))) return
        test(part, other)
      })
    })
    return found
  }
  let found = search([...atoms.values()])
  if (!found.length && fused) {
    const necked = neckedGrass(glyph, edges)
    if (necked.length) found = search([...atoms.values(), ...necked])
  }
  if (!found.length) return null
  // What a choice leaves, and how many scraps of a stroke are among it.
  const without = ({ chosen }) => {
    const gone = chosen.flatMap(part => part.taken), necks = [...new Set(chosen.flatMap(part => part.necks))]
    if (!necks.length) return { left: glyph.contours.filter((_, k) => !gone.includes(k)), scraps: 0 }
    const box = contour => tightBox({ contours: [contour] }).map(Math.round).join()
    const parted = chosen.filter(part => part.necks.length).map(part => box(part.shape[0]))
    let scraps = 0
    const left = partedAt(edges, necks, Math.sign(largestArea(glyph))).flatMap(part => {
      if (!part.cuts) return gone.includes(part.k) ? [] : [glyph.contours[part.k]]
      const contour = contourOf(glyph, part)
      if (parted.includes(box(contour))) return []
      if (Math.abs(contourArea(contour)) < SCRAP) scraps++
      return [contour]
    })
    return { left, scraps }
  }
  const ranked = found.map(one => ({ ...one, ...without(one) })).sort((a, b) => a.scraps - b.scraps || a.neck - b.neck)
  const [best] = ranked
  // Another 艹 elsewhere in the character leaves it open which is meant.
  if (found.some(({ box }) => box[0] > best.box[2] || box[2] < best.box[0] || box[1] > best.box[3] || box[3] < best.box[1])) return []
  return best.left
}

/** The least share of ink two shapes have in common, each stretched to one square, and the most
 *  their proportions differ by, for one to be read as the other. */
const ALIKE_INK = 0.8, ALIKE_ASPECT = 1.6
/** The same for two long bars, whose brush-drawn ends and slant differ from one character to the
 *  next, and how many times its height a bar is wide. */
const ALIKE_BARS = 0.6, LONG_BAR = 4
/** The most a part beside a described stack departs from its own proportions: 虎 stands as tall as in 䰧. */
const STACK_STRETCH = 1.6
/** The parts of a stack from the top down to the foot: ⿱日九, ⿳十日九 and ⿱⿱十日九. Null for any other tree.
 *  @param {any} tree @returns {any[] | null} */
function stackOverFoot(tree) {
  if (!Array.isArray(tree) || tree.note) return null
  if (tree[0] === '⿳' && tree.length === 4) return tree.slice(1)
  if (tree[0] !== '⿱' || tree.length !== 3) return null
  const [, top, foot] = tree
  return Array.isArray(top) && !top.note && top[0] === '⿱' && top.length === 3 ? [top[1], top[2], foot] : [top, foot]
}
/** @param {any} part */
function isBar(part) {
  const box = tightBox(part)
  return box[2] - box[0] >= LONG_BAR * (box[3] - box[1])
}

/** Give the parts of a drawing their leaves where one of them stands for what a subtraction leaves
 *  (`leafSpan`), if the parts, in reading order, account for every leaf. @param {any[]} parts @param {number} count */
function numberSpans(parts, count) {
  if (!parts.some(p => p.leafSpan) || parts.some(p => p.leaf !== undefined || p.sameLeaf || p.rccGroup || p.origin?.startsWith('mark '))) return
  if (parts.reduce((sum, p) => sum + (p.leafSpan ?? 1), 0) !== count) return
  let leaf = 0
  for (const part of parts) { part.leaf = leaf; leaf += part.leafSpan ?? 1 }
}

/** Whether two parts are drawn alike, whatever size each stands at. */
function resembles(a, b, ink = ALIKE_INK) {
  const size = 64, boxes = [a, b].map(part => bounds([placed(part, part.box, part.box, 0, '')]))
  const [first, second] = boxes.map(box => (box[2] - box[0]) / Math.max(box[3] - box[1], 1))
  if (Math.max(first / second, second / first) > ALIKE_ASPECT) return false
  const [one, other] = [a, b].map((part, i) => fill(groupRings([placed(part, part.box, part.box, 0, '')]), size, boxes[i]))
  let both = 0, either = 0
  one.forEach((v, i) => { if (v && other[i]) both++; if (v || other[i]) either++ })
  return both >= ink * either
}

/** The share of a fallback glyph's white runs its weighting must leave open. */
const OPEN_RUNS = 0.9
/** A glyph of another design has no heavy master: its outline is pushed out by one amount, which
 *  shuts the counters of a dense character squeezed into a narrow column (𮍄 in ⿰臟𮍄). Its weight is
 *  lowered until the white runs between its strokes stay open, across and down. */
export function keepOpen(part) {
  if (part.fixed || !part.part?.contours?.[0]?.foreign || !part.weight?.some(w => w > 0)) return
  const full = part.weight, size = 250
  const runs = (/** @type {number} */ share) => {
    part.weight = full.map(w => w > 0 ? w * share : w)
    const mask = fill(groupRings([part]), size, EM_BOX), count = [0, 0]
    for (const axis of [0, 1]) for (let line = 0; line < size; line++) {
      let last = -1
      for (let k = 0; k < size; k++) {
        if (!mask[axis === 0 ? line * size + k : k * size + line]) continue
        if (last >= 0 && k - last > 1) count[axis]++
        last = k
      }
    }
    return count
  }
  const least = runs(0).map(n => n * OPEN_RUNS)
  for (let step = 10; step > 0; step--) if (runs(step / 10).every((n, axis) => n >= least[axis])) return
  part.weight = full.map(w => Math.min(w, 0))
}


/** The median gap between two groups along their facing edges, and the nearest gap, in font units
 *  (`_facing`). The median keeps one tapered stroke from widening every gap; the nearest tells
 *  whether one part reaches into the other anyway. */
function facing(a, b, axis, size = 250) {
  const ma = fill(groupRings(a), size, EM_BOX), mb = fill(groupRings(b), size, EM_BOX)
  const gaps = []
  for (let line = 0; line < size; line++) {
    // Side by side: per row, the last ink of the first and the first of the second, along columns.
    let lastA = -1, firstB = -1
    for (let k = 0; k < size; k++) {
      const i = axis === 0 ? line * size + k : k * size + line
      if (ma[i]) lastA = k
      if (mb[i] && firstB < 0) firstB = k
    }
    if (lastA >= 0 && firstB >= 0) gaps.push(firstB - lastA)
  }
  if (gaps.length < 5) return null
  gaps.sort((x, y) => x - y)
  const n = gaps.length, median = n % 2 ? gaps[(n - 1) / 2] : (gaps[n / 2 - 1] + gaps[n / 2]) / 2
  return { median: median * 1000 / size, min: gaps[0] * 1000 / size }
}

/**
 * The enclosed parts moved and scaled together to the largest size at which their ink fits the
 * enclosing part's opening, clear of its ink by `ROOM_MARGIN` stems, nearest where they stand
 * (`_fit_inside`). Answers whether a placement was found.
 */
export function fitInside(outer, inner, region, stem, C, { size = 64, room = null, anchor = null, bounds = null } = {}) {
  const w = (region[2] - region[0]) / size, h = (region[3] - region[1]) / size
  const margin = Math.max(1, pyRound(C.ROOM_MARGIN * stem / Math.max(w, h) / 2))
  const ink = grown(fill(groupRings(outer), size, region), size, margin)
  const words = (size + 31) >> 5
  const inkBits = new Uint32Array(size * words)
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (ink[r * size + c]) inkBits[r * words + (c >> 5)] |= 1 << (c & 31)
  const x0 = Math.min(...inner.map(p => p.target[0])), y0 = Math.min(...inner.map(p => p.target[1]))
  const x1 = Math.max(...inner.map(p => p.target[2])), y1 = Math.max(...inner.map(p => p.target[3]))
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2
  // Weighted ink stands out of its box: the raster it is read from is wider by the cells that takes.
  const own = inkBounds(inner), out = Math.max(x0 - own[0], own[2] - x1, y0 - own[1], own[3] - y1)
  const pad = out > 1e-3 ? Math.ceil(1.6 * out / Math.min(w, h)) : 0, wide = size + 2 * pad
  const roomed = room ? Math.min(1.6, (room[2] - room[0]) / Math.max(x1 - x0, 1), (room[3] - room[1]) / Math.max(y1 - y0, 1)) : 1.6
  // A room can be narrower than `FIT_FLOOR` when the enclosure leaves little: start there anyway, and
  // keep walking below it, since the raster thins out and a scale can land on no ink at all.
  const top = Math.max(FIT_FLOOR, roomed)
  const steps = Math.ceil(top / 0.05 * 0.6) + 2
  for (let s = 0; s < steps; s++) {
    const scale = top + s * -0.05
    const hw = (x1 - x0) * scale / 2, hh = (y1 - y0) * scale / 2
    const box = [cx - hw, cy - hh, cx + hw, cy + hh]
    const moved = inner.map(p => ({ ...p, target: [cx + (p.target[0] - cx) * scale, cy + (p.target[1] - cy) * scale,
      cx + (p.target[2] - cx) * scale, cy + (p.target[3] - cy) * scale] }))
    const mask = fill(groupRings(moved), wide, [box[0] - pad * w, box[3] - (size + pad) * h, box[0] + (size + pad) * w, box[3] + pad * h])
    let r0 = wide, r1 = -1, c0 = wide, c1 = -1
    for (let r = 0; r < wide; r++) for (let c = 0; c < wide; c++) if (mask[r * wide + c]) {
      if (r < r0) r0 = r
      if (r > r1) r1 = r
      if (c < c0) c0 = c
      if (c > c1) c1 = c
    }
    if (r1 < 0) continue
    const mh = r1 - r0 + 1, mw = c1 - c0 + 1
    if (mh > size || mw > size) continue
    // The cropped mask shifted to every column, as bit rows.
    const shifted = []
    for (let C0 = 0; C0 + mw <= size; C0++) {
      const bits = new Uint32Array(mh * words)
      for (let i = 0; i < mh; i++) for (let j = 0; j < mw; j++) if (mask[(r0 + i) * wide + c0 + j]) {
        const col = C0 + j
        bits[i * words + (col >> 5)] |= 1 << (col & 31)
      }
      shifted.push(bits)
    }
    const free = (R, C0) => {
      if (bounds && (region[0] + C0 * w < bounds[0] || region[0] + (C0 + mw) * w > bounds[2] ||
        region[3] - (R + mh) * h < bounds[1] || region[3] - R * h > bounds[3])) return false
      const bits = shifted[C0]
      for (let i = 0; i < mh; i++) for (let k = 0; k < words; k++) if (bits[i * words + k] & inkBits[(R + i) * words + k]) return false
      return true
    }
    const [ax, ay] = anchor ?? [cx, cy]
    const wantRow = (region[3] - (ay + hh)) / h + r0 - pad, wantCol = (ax - hw - region[0]) / w + c0 - pad
    // Free top-left corners in order of distance from where the parts stand, row-major among equals.
    const offsets = []
    for (let R = 0; R + mh <= size; R++) for (let C0 = 0; C0 + mw <= size; C0++) offsets.push([(R - wantRow) ** 2 + (C0 - wantCol) ** 2, R, C0])
    offsets.sort((a, b) => (a[0] - b[0]) || (a[1] - b[1]) || (a[2] - b[2]))
    const hit = offsets.find(([, R, C0]) => free(R, C0))
    if (!hit) continue
    const [, R, C0] = hit
    const topEdge = region[3] - (R - r0 + pad) * h, left = region[0] + (C0 - c0 + pad) * w
    const dx = left - (cx - hw), dy = topEdge - (cy + hh)
    for (const p of inner) {
      const t = p.target
      p.target = [cx + (t[0] - cx) * scale + dx, cy + (t[1] - cy) * scale + dy, cx + (t[2] - cx) * scale + dx, cy + (t[3] - cy) * scale + dy]
    }
    return true
  }
  return false
}

/**
 * A glyph drawn round the lower left of another part as a designer draws it there (`_swept`): its
 * strokes pressed left of `edge`, the stroke sweeping along its foot drawn out under the other part.
 */
export function sweptPart(p, edge, C, tail = null) {
  const contours = drawnContours(p)
  const boxes = contours.map(pointsBox)
  const x0 = Math.min(...boxes.map(b => b[0])), y0 = Math.min(...boxes.map(b => b[1]))
  const x1 = Math.max(...boxes.map(b => b[2])), y1 = Math.max(...boxes.map(b => b[3]))
  const turned = turnedSweep(p, contours, [x0, y0, x1, y1], edge, C)
  if (turned !== undefined) return turned
  const [reach, foot] = C.SWEEP_REACH
  const sweeps = boxes.map((b, k) => [b, k]).filter(([b]) => b[2] >= x1 - reach * (x1 - x0) && b[1] <= y0 + foot * (y1 - y0)
    && b[3] - b[1] >= C.SWEEP_RISE * (y1 - y0)).map(([, k]) => k)
  if (sweeps.length !== 1 || contours.length < 2) return null
  const sweep = sweeps[0], pts = contours[sweep]
  // A glyph drawn as one outline with its counters (Klee One's 电) has no separate stroke to sweep:
  // the outline already runs round the lower left, and pressing its counters apart would lose the
  // 日. Press the whole glyph, counters and all.
  const sweepRing = rings([p.part.contours[sweep]], [pts])[0]
  if (contours.every((c, k) => k === sweep || insideRing(rings([p.part.contours[k]], [c])[0], sweepRing)))
    return [pressedEnclosure(p, sweep, ENCLOSURE_SHARE, tail) ?? { ...p, origin: `enclosure ${p.origin}` }]
  // A counter pressed apart from the outline round it would fill in.
  if (contours.some((c, k) => k !== sweep && holds(pts, passed(c, p.part.contours[k].ops)))) return null
  let lowMin = Infinity, lowMax = -Infinity
  for (let i = 0; i < pts.length; i += 2) if (pts[i + 1] <= y0 + 0.2 * (y1 - y0)) { lowMin = Math.min(lowMin, pts[i]); lowMax = Math.max(lowMax, pts[i]) }
  if (lowMax < lowMin || lowMax - lowMin < C.SWEEP_FOOT * (x1 - x0)) return null
  const head = Math.max(...boxes.filter((_, k) => k !== sweep).map(b => b[2]))
  if (head <= edge || edge <= x0 + (x1 - x0) / 4) return null
  edge = Math.max(edge, x0 + C.SWEEP_PRESSED * (head - x0))
  const pressed = (edge - x0) / (head - x0)
  const left = boxes[sweep][0], turn = left + C.STEM_SPAN, end = x1 - C.SWEEP_END * (x1 - x0)
  const shift = (left - x0) * pressed - (left - x0)
  if (end <= turn + shift) return null
  const start = turn + shift
  // Each point's displacement is read from the stroke as drawn and added to both masters, so the
  // stem and the hook keep their own width in each: the inner edges of the heavy ones lie between
  // `turn` and `end`, where the foot is drawn out.
  const dx = pts.map((x, i) => i % 2 ? 0 : x <= turn ? shift : x <= end ? start + (x - turn) * (end - start) / (end - turn) - x : 0)
  const drawnOut = points => points.map((value, i) => value + dx[i])
  const [sx, sy] = scaleOf(p)
  const cx = (p.source[0] + p.source[2]) / 2, cy = (p.source[1] + p.source[3]) / 2
  const gx = (p.target[0] + p.target[2]) / 2, gy = (p.target[1] + p.target[3]) / 2
  const at = (c, move) => {
    const map = src => { const out = new Float64Array(src.length); for (let i = 0; i < src.length; i += 2) { out[i] = (src[i] - cx) * sx + gx; out[i + 1] = (src[i + 1] - cy) * sy + gy } return move(out) }
    // The contours stand at the size they are drawn at, so the stroke widths they state are the
    // scaled ones: `balance` reads them against a scale of one. A glyph stating none takes the
    // width its ink calls for, as `balance` would.
    const own = c.width ?? [0, 1].map(axis => C.STEM_CURVE[axis][0] + C.STEM_CURVE[axis][1] * p.native / 1000)
    const baked = c.scaled ?? [1, 1]
    return { ops: c.ops, light: map(c.light), heavy: map(c.heavy), width: [own[0] * sx, own[1] * sy],
      scaled: [baked[0] * sx, baked[1] * sy], foreign: c.foreign, kindred: c.kindred }
  }
  const strokes = derived(p.part, p.part.contours.filter((_, k) => k !== sweep).map(c => at(c, q => q)))
  const box = strokes.box
  const pressedBox = [x0 + (box[0] - x0) * pressed, box[1], x0 + (box[2] - x0) * pressed, box[3]]
  const drawn = derived(p.part, [at(p.part.contours[sweep], drawnOut)])
  return [placed(strokes, strokes.box, pressedBox, p.native, `swept ${p.origin}`, p.weight),
    placed(drawn, drawn.box, drawn.box.slice(), p.native, `swept ${p.origin}`, p.weight)]
}

/** A glyph's foot drawn out under the part it holds, by following its ink from the tip
 *  (`sweptFoot`), or by the one stroke that sweeps where no such foot is found. */
const lowerLeftSweep = (p, edge, C, tail) => sweptFoot(p, edge, C) ?? sweptPart(p, edge, C, tail)

/** The rows sampled for a turned stroke's shape, the share of the width a foot or a head spans, the
 *  share a stem may take and the least it leans across, where a rising hook begins across and ends up the glyph, and the share of
 *  the height over which the pressing eases in above the foot. */
const TURNED = { rows: 24, wide: 0.6, stem: 0.3, lean: 0.2, hook: [0.6, 0.5], ease: 0.1 }

/**
 * 乙 round the lower left of another part: one stroke turning at the upper right, falling to the
 * lower left and running out along the foot. Its head is pressed left of `edge` and the falling
 * stroke leans after it, each row moved as a whole so the stroke keeps its width, while the foot and
 * its hook stay. Undefined where the glyph is no such stroke, null where it needs no pressing.
 */
function turnedSweep(p, contours, [x0, y0, x1, y1], edge, C) {
  const w = x1 - x0, h = y1 - y0
  if (!(w > 0 && h > 0)) return undefined
  const polys = rings(p.part.contours, contours, 12).map(ring => {
    const out = []
    for (let i = 0; i + 1 < ring.length; i += 2) out.push([ring[i], ring[i + 1]])
    return out
  })
  // The ink along a row, overlapping outlines joined, without the hook rising from the foot's end.
  const runs = y => {
    const spans = polys.flatMap(poly => spansAt(poly, y)).sort((a, b) => a[0] - b[0])
    const out = []
    for (const span of spans) {
      if (out.length && span[0] <= out.at(-1)[1]) out.at(-1)[1] = Math.max(out.at(-1)[1], span[1])
      else out.push(span.slice())
    }
    return out.filter(run => !(run[0] >= x0 + TURNED.hook[0] * w && y < y0 + TURNED.hook[1] * h))
  }
  const rowY = k => y0 + (k + 0.5) * h / TURNED.rows
  const rows = Array.from({ length: TURNED.rows }, (_, k) => runs(rowY(k)))
  let footRow = -1
  for (let k = 0; k < TURNED.rows * 0.4; k++) if (rows[k].some(run => run[1] - run[0] >= TURNED.wide * w)) footRow = k
  if (footRow < 0) return undefined
  // Above the foot a single stem climbs to the right, and the head reaches across the glyph.
  const stems = [], body = rows.slice(footRow + 2, Math.round(TURNED.rows * 0.75))
  for (const row of body) {
    if (row.length !== 1 || row[0][1] - row[0][0] > TURNED.stem * w) return undefined
    if (stems.length && row[0][1] < stems.at(-1)[1] - 0.02 * w) return undefined
    stems.push(row[0])
  }
  if (stems.length < 4 || stems[0][1] > x0 + 0.5 * w || stems.at(-1)[1] - stems[0][1] < TURNED.lean * w) return undefined
  // The turn is the lowest row whose ink reaches the head's right end: every row from there up
  // is pressed from that end, so a head that rises or thins keeps its two edges together.
  let head = -Infinity, turn = y1
  for (let k = 4 * TURNED.rows - 1; k >= 2 * TURNED.rows; k--) {
    const y = y0 + (k + 0.5) * h / (4 * TURNED.rows), right = runs(y).at(-1)?.[1] ?? -Infinity
    if (right > head) head = right
    if (right >= head - 0.01 * w) turn = y
  }
  if (!(head >= x0 + TURNED.wide * w)) return undefined
  if (head <= edge) return null
  edge = Math.max(edge, x0 + C.SWEEP_PRESSED * (head - x0))
  const widths = stems.map(run => run[1] - run[0]).sort((a, b) => a - b), stem = widths[widths.length >> 1]
  // The turn moves as a whole, a stem's width in from the head's end, and lands on the edge.
  const press = (head - edge) / Math.max(head - stem - x0, 1)
  const footTop = y0 + (footRow + 1) * h / TURNED.rows
  const moved = contours.map(pts => pts.map((x, i) => {
    if (i % 2) return 0
    const y = Math.min(Math.max(pts[i + 1], y0 + 1), y1 - 1)
    const ease = Math.min(1, (y - footTop) / (TURNED.ease * h))
    if (!(ease > 0)) return 0
    const right = y >= turn ? head : runs(y).at(-1)?.[1]
    if (right === undefined || (x >= x0 + TURNED.hook[0] * w && y < y0 + TURNED.hook[1] * h)) return 0
    const from = Math.max(x0, Math.min(x, right - stem))
    return -press * (from - x0) * ease
  }))
  const [sx, sy] = scaleOf(p)
  const cx = (p.source[0] + p.source[2]) / 2, cy = (p.source[1] + p.source[3]) / 2
  const gx = (p.target[0] + p.target[2]) / 2, gy = (p.target[1] + p.target[3]) / 2
  const drawn = derived(p.part, p.part.contours.map((c, k) => {
    const map = src => { const out = new Float64Array(src.length); for (let i = 0; i < src.length; i += 2) { out[i] = (src[i] - cx) * sx + gx + moved[k][i]; out[i + 1] = (src[i + 1] - cy) * sy + gy } return out }
    const own = c.width ?? [0, 1].map(axis => C.STEM_CURVE[axis][0] + C.STEM_CURVE[axis][1] * p.native / 1000)
    const baked = c.scaled ?? [1, 1]
    return { ops: c.ops, light: map(c.light), heavy: map(c.heavy), width: [own[0] * sx, own[1] * sy],
      scaled: [baked[0] * sx, baked[1] * sy], foreign: c.foreign, kindred: c.kindred }
  }))
  return [placed(drawn, drawn.box, drawn.box.slice(), p.native, `swept ${p.origin}`, p.weight)]
}

/**
 * A glyph drawn as one outline with its counters (Klee One's 电), pressed as a designer presses a
 * box round another part: the box keeps `share` of the width and the foot is drawn out to the right
 * edge, as Kureedo draws 巴 round 三 in 𠀧 (⿺巴三). Every contour takes the same x map, so the
 * counters stay inside the outline and the box keeps its windows.
 */
export function pressedEnclosure(p, sweep, share = ENCLOSURE_SHARE, tail = null) {
  // The map belongs to the glyph's own coordinates: the placement scales the pressed part whole.
  const boxes = p.part.contours.map(c => pointsBox(c.light))
  const x0 = Math.min(...boxes.map(b => b[0])), x1 = Math.max(...boxes.map(b => b[2]))
  // The box's right edge is its counter's right plus the thickness of the box's left frame.
  const windows = boxes.filter((_, k) => k !== sweep)
  const boxRight = Math.min(x1, Math.max(...windows.map(b => b[2])) + Math.min(...windows.map(b => b[0])) - x0)
  if (!(boxRight > x0 && boxRight < x1)) return null
  const width = x1 - x0, r = (boxRight - x0) / width
  const mapX = points => {
    const out = points.slice()
    for (let i = 0; i < out.length; i += 2) {
      const u = (out[i] - x0) / width
      // The box compresses linearly; its foot takes a Möbius map that starts steeper than the foot's
      // mean stretch and eases toward the tip, so the rising hook keeps its angle.
      const v = u <= r ? share * u / r : share + (1 - share) * footMap((u - r) / (1 - r))
      out[i] = x0 + width * v
    }
    return out
  }
  const mapped = p.part.contours.map(c => ({ ...c, light: mapX(c.light), heavy: mapX(c.heavy) }))
  if (tail) {
    const grafted = graftTail(mapped, sweep, x0, width, tail)
    if (grafted) return placed(makePart(grafted, p.part.box.slice()), p.source, p.target, p.native, `enclosure ${p.origin}`, p.weight)
  }
  return placed(makePart(mapped, p.part.box.slice()), p.source, p.target, p.native, `enclosure ${p.origin}`, p.weight)
}

// How far the grafted tail's leg runs up inside the host's own leg, so the seam leaves no hairline;
// how far down the host's leg a cut is looked for, and how much wider than the leg the floor reads.
const GRAFT_OVERLAP = 8
const GRAFT_STEPS = 48
const GRAFT_FLARE = 1.3
// How far past a bottom stroke's measured edge a cut clears it, where that edge is not flat, and
// how far above a rising tip the donor's cut stays, so the cut crosses its leg alone.
const GRAFT_CLEAR = 1.15
const GRAFT_RISE = 4

/**
 * The tail of a pressed enclosure taken from a face's own ⿺ glyph: 电's 乚 — the leg hanging from
 * the stroke drawn between its counters, the floor and the rising tip — replaced by 巴's, as
 * Kureedo draws it round 三 in 𠀧. The host keeps everything above the cut, the donor's leg lands
 * on the host's, and the donor's tip reaches the glyph's right edge. Font units, y up.
 */
function graftTail(contours, sweep, x0, width, tail) {
  const others = contours.filter((_, k) => k !== sweep)
  if (tail.contours.length < 2 || others.length < 2) return null
  const masters = ['light', 'heavy']
  const plan = graftPlan(masters.map(m => flattenRing(contours[sweep], m)), masters.map(m => flattenRing(tail.contours[0], m)),
    masters.map(m => others.map(c => pointsBox(c[m]))), masters.map(m => tail.contours.slice(1).map(c => pointsBox(c[m]))))
  if (!plan) return null
  // Both masters are cut at the same places along their outlines, so their points stay paired.
  const light = graftPieces(contours[sweep], tail.contours[0], 'light', plan, x0, width)
  if (!light) return null
  const heavy = graftPieces(contours[sweep], tail.contours[0], 'heavy', plan, x0, width) ?? light
  const out = [ringContour(light.body, heavy.body)]
  for (const c of others) out.push(ringContour(flattenRing(c, 'light'), flattenRing(c, 'heavy'), false))
  out.push(ringContour(light.tail, heavy.tail))
  return out
}

/** Where the host and the donor are cut: the levels, and the places along each outline the cut
 *  falls, as [edge, position] pairs. The levels clear every master, since one cut serves them all. */
function graftPlan(hosts, donors, windows, donorWindows) {
  // The column between the host's counters, where 电's 乚 hangs from the stroke drawn through it.
  // A heavier master's counters stand closer together, so the column is the one they share.
  const gaps = windows.map(columnGap)
  if (gaps.some(g => !g)) return null
  const gap = [Math.max(...gaps.map(g => g[0])), Math.min(...gaps.map(g => g[1]))]
  if (!(gap[1] > gap[0])) return null
  const legAt = (ring, y) => spansAt(ring, y).find(([a, b]) => b > gap[0] && a < gap[1])
  // Under the thickest master's bottom stroke, so that level crosses the leg in all of them.
  const bar = Math.min(...hosts.map((ring, k) => {
    const barTop = Math.min(...windows[k].map(b => b[1]))
    return barTop - bottomStroke(ring, windows[k], barTop) * GRAFT_CLEAR
  }))
  const stems = hosts.map(ring => legAt(ring, bar))
  if (stems.some(s => !s || !(s[1] - s[0] > 0))) return null
  // The cut runs as far down the leg as the leg stays a leg in every master — it widens where the
  // floor leaves it — so the host keeps its left frame's own foot and hands over no more than the sweep.
  const lows = hosts.map(ring => Math.min(...ring.map(([, y]) => y)))
  const low = Math.min(...lows)
  let cut = bar
  for (let k = 1; k <= GRAFT_STEPS; k++) {
    const y = bar - (bar - low) * k / GRAFT_STEPS
    const spans = hosts.map(ring => legAt(ring, y))
    if (spans.some((s, i) => !s || s[1] - s[0] > GRAFT_FLARE * (stems[i][1] - stems[i][0]))) break
    cut = y
  }
  const inside = [(windows[0][0][0] + windows[0][0][2]) / 2, (windows[0][0][1] + windows[0][0][3]) / 2]
  const body = cutAt(hosts[0], cut, true).find(ring => inPoly(materialise(hosts[0], ring), inside))
  if (!body) return null
  // The donor's own bottom stroke, and below it the leg its sweep hangs from.
  const under = Math.min(...donors.map((ring, k) => {
    const donorBar = Math.min(...donorWindows[k].map(b => b[1]))
    return donorBar - bottomStroke(ring, donorWindows[k], donorBar) * GRAFT_CLEAR
  }))
  const legs = donors.map(ring => spansAt(ring, under))
  if (legs.some(spans => !spans.length)) return null
  // The donor is cut as low as its rising tip allows, so its leg lands on the host's own leg
  // without reaching up past the host's bottom stroke.
  const donorCut = Math.max(...donors.map((ring, k) => {
    const dy = lows[k] - Math.min(...ring.map(([, y]) => y))
    const hook = ring.filter(([x, y]) => x > legs[k][0][1] && y < under).map(([, y]) => y)
    return Math.max(cut + GRAFT_OVERLAP - dy, hook.length ? Math.max(...hook) + GRAFT_RISE : -Infinity)
  }))
  if (!(donorCut <= under) || donors.some(ring => spansAt(ring, donorCut).length !== 1)) return null
  const pieces = cutAt(donors[0], donorCut, false)
  if (pieces.length !== 1) return null
  return { gap, bar, cut, donorCut, body, tail: pieces[0] }
}

/** One master's two pieces: the host's body above the cut, and the donor's tail mapped under it. */
function graftPieces(outline, donorOutline, master, plan, x0, width) {
  const host = flattenRing(outline, master), donor = flattenRing(donorOutline, master)
  const { gap, bar, cut, donorCut } = plan
  const legAt = y => spansAt(host, y).find(([a, b]) => b > gap[0] && a < gap[1])
  const stem = legAt(bar), seam = legAt(cut)
  const donorLegs = spansAt(donor, donorCut)
  if (!stem || !seam || !donorLegs.length) return null
  const [legLeft, legRight] = donorLegs[0]
  const tail = materialise(donor, plan.tail)
  const tip = Math.max(...tail.map(([x]) => x))
  const x1 = x0 + width, run = (x1 - seam[1]) / (tip - legRight)
  if (!(seam[1] - seam[0] > 0) || !(legRight - legLeft > 0) || !(tip > legRight) || !(run > 0)) return null
  // Where the donor's leg runs up beside the host's it takes the host's own two edges at that level,
  // so the seam leaves no step and the leg reads one width from the counters down to the turn. Under
  // the cut it keeps the width the host ends on, and with it the donor's own brush shape.
  const column = y => {
    if (y <= cut) return seam
    const span = legAt(y)
    return span && span[1] - span[0] <= GRAFT_FLARE * (stem[1] - stem[0]) ? span : y > bar ? stem : seam
  }
  // The floor beyond the leg runs out to the glyph's right edge through the Möbius map, whose
  // stretch reaches 1 at the tip, so the hook keeps its width.
  const dy = Math.min(...host.map(([, y]) => y)) - Math.min(...donor.map(([, y]) => y))
  return {
    body: materialise(host, plan.body),
    tail: tail.map(([x, y]) => {
      const at = y + dy
      if (x > legRight) return [seam[1] + (x1 - seam[1]) * footMap((x - legRight) / (tip - legRight), run), at]
      const [left, right] = column(at)
      return [right - (legRight - x) * (right - left) / (legRight - legLeft), at]
    }),
  }
}

/** The first gap between the columns a glyph's counters stand in, where one stroke runs down. */
function columnGap(windows) {
  const cols = windows.map(b => [b[0], b[2]]).sort((a, b) => a[0] - b[0])
  let reach = cols[0][1]
  for (const [a, b] of cols.slice(1)) {
    if (a > reach) return [reach, a]
    reach = Math.max(reach, b)
  }
  return null
}

/** The x spans a polygon's ink covers along the line y = `cut`, left to right. */
function spansAt(poly, cut) {
  const xs = []
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length]
    if ((a[1] <= cut) === (b[1] <= cut)) continue
    xs.push(a[0] + (b[0] - a[0]) * (cut - a[1]) / (b[1] - a[1]))
  }
  xs.sort((p, q) => p - q)
  const out = []
  for (let i = 0; i + 1 < xs.length; i += 2) out.push([xs[i], xs[i + 1]])
  return out
}

/** Whether a point lies inside a polygon (even-odd). */
function inPoly(poly, [x, y]) {
  let odd = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[j]
    if ((ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay)) odd = !odd
  }
  return odd
}

/** The points a cut names, read off a polygon: a vertex, or a place along the edge leaving it. */
function materialise(poly, places) {
  return places.map(([i, t]) => {
    if (t === null) return poly[i]
    const a = poly[i], b = poly[(i + 1) % poly.length]
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  })
}

/**
 * A simple polygon cut by the horizontal line y = `cut`, keeping the side above or below it, as the
 * pieces it falls into, each named as [edge, position] pairs. Sutherland–Hodgman would join those
 * pieces along the line; a glyph's outline is concave — the 乚 of a pressed 电 leaves its hook
 * standing beside the leg — so the pieces are closed one by one instead, pairing the crossings
 * along the line as a scanline fills them.
 */
function cutAt(poly, cut, above) {
  const keep = y => above ? y > cut : y < cut
  const walk = [], crossings = []
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length]
    if (keep(a[1])) walk.push({ at: [i, null] })
    if (keep(a[1]) === keep(b[1])) continue
    const t = (cut - a[1]) / (b[1] - a[1])
    const crossing = { at: [i, t], x: a[0] + (b[0] - a[0]) * t, id: crossings.length }
    crossings.push(crossing)
    walk.push(crossing)
  }
  if (!walk.length) return []
  if (!crossings.length) return [poly.map((_, i) => [i, null])]
  if (crossings.length % 2) return []
  // Chains of kept points, each running from the crossing that enters to the one that leaves.
  const start = walk.findIndex((v, i) => v.id !== undefined && walk[(i + 1) % walk.length].id === undefined)
  if (start < 0) return []
  const chains = []
  let chain = null
  for (let k = 0; k < walk.length; k++) {
    const v = walk[(start + k) % walk.length]
    if (v.id === undefined) chain?.push(v)
    else if (chain) { chain.push(v); chain = null }
    else { chain = [v]; chains.push(chain) }
  }
  // Along the line the ink lies between the crossings taken in pairs, left to right.
  const order = crossings.slice().sort((a, b) => a.x - b.x)
  const mate = new Map()
  for (let i = 0; i + 1 < order.length; i += 2) {
    mate.set(order[i].id, order[i + 1].id)
    mate.set(order[i + 1].id, order[i].id)
  }
  const byStart = new Map(chains.map(c => [c[0].id, c]))
  const out = [], used = new Set()
  for (const first of chains) {
    if (used.has(first[0].id)) continue
    const ring = []
    let at = first
    while (at && !used.has(at[0].id)) {
      used.add(at[0].id)
      for (const v of at) ring.push(v.at)
      at = byStart.get(mate.get(at.at(-1).id))
    }
    if (ring.length >= 3) out.push(ring)
  }
  return out
}

/** A glyph's bottom stroke: the columns sampled across it, how far from the usual thickness a
 *  column of the stroke alone may be, the least share of the columns that must show it, how far
 *  above its upper edge the cut is made (a share of the glyph's height), and the largest piece, as
 *  a share of the glyph's box, that is the stroke's own end standing above that edge. */
const FOOT_COLUMNS = 80, FOOT_THICK = 1.4, FOOT_SHOWN = 0.3, FOOT_CLEAR = 0.012, FOOT_END = 0.008
/** The room left between the two parts of a doubled flank, as a share of the height they stand in. */
const FLANK_GAP = 0.06
/**
 * A glyph whose parts on either side of its stem are each drawn twice, one above the other: the 人
 * pair of 巫 without its foot becomes the four of 𲐬. The two copies share the height from the
 * stem's foot to the part's top and keep the part's width. Null where no part stands clear of the
 * stem on both sides.
 */
function doubledFlanks(glyph) {
  const boxes = glyph.contours.map(c => pointsBox(c.light))
  const [x0, y0, x1, y1] = union(boxes)
  const middle = (x0 + x1) / 2, level = y0 + 0.3 * (y1 - y0)
  const stem = glyph.contours.flatMap(c => spansAt(flattenRing(c), level))
    .reduce((best, run) => !best || Math.abs((run[0] + run[1]) / 2 - middle) < Math.abs((best[0] + best[1]) / 2 - middle) ? run : best, null)
  if (!stem) return null
  const centre = (stem[0] + stem[1]) / 2
  const sides = [boxes.map((b, k) => b[2] <= centre ? k : -1), boxes.map((b, k) => b[0] >= centre ? k : -1)].map(side => side.filter(k => k >= 0))
  if (sides.some(side => !side.length)) return null
  const flanks = new Set(sides.flat())
  const out = glyph.contours.filter((_, k) => !flanks.has(k))
  if (!out.length) return null
  for (const side of sides) {
    const box = union(side.map(k => boxes[k])), height = box[3] - y0
    const each = (height - FLANK_GAP * height) / 2, scale = Math.min(1, each / (box[3] - box[1]))
    for (const base of [y0, box[3] - scale * (box[3] - box[1])]) {
      const set = points => points.map((v, i) => i % 2 ? base + (v - box[1]) * scale : v)
      for (const k of side) out.push({ ...glyph.contours[k], light: set(glyph.contours[k].light), heavy: set(glyph.contours[k].heavy) })
    }
  }
  return derived(glyph, out)
}

/**
 * A glyph without its bottom stroke. The stroke's upper edge is read where nothing stands on it:
 * in each column the lowest run of ink, kept where that run is no thicker than the stroke. A line
 * fitted to those tops follows a brush stroke's rise, every outline is cut along it, and what is
 * above stays. A small piece left on the line is the stroke's own serif or pressed end. Each
 * master finds its own line, since a heavier stroke is thicker. Null where the foot holds no such
 * stroke or the masters fall into different pieces.
 */
function withoutFoot(glyph) {
  // One master's outlines, sheared so the line along its bottom stroke's upper edge lies level.
  const levelled = master => {
    const polys = glyph.contours.map(contour => flattenRing(contour, master))
    const points = polys.flat()
    const low = Math.min(...points.map(p => p[1])), high = Math.max(...points.map(p => p[1]))
    const left = Math.min(...points.map(p => p[0])), right = Math.max(...points.map(p => p[0]))
    const turned = polys.map(poly => poly.map(([x, y]) => [y, x]))
    // The lowest run of ink in each column, as [x, its top, its thickness].
    const runs = []
    for (let k = 0; k < FOOT_COLUMNS; k++) {
      const x = left + (right - left) * (k + 0.5) / FOOT_COLUMNS
      const ys = turned.flatMap(poly => spansAt(poly, x)).flat().sort((p, q) => p - q)
      if (ys.length >= 2 && ys[0] < low + (high - low) / 3) runs.push([x, ys[1], ys[1] - ys[0]])
    }
    if (!runs.length) return null
    // The stroke spans the glyph, so its thickness is the usual one; a column through a stroke
    // standing on it is thicker, and one through the stroke's tapering end thinner.
    const usual = runs.map(run => run[2]).sort((p, q) => p - q)[runs.length >> 1]
    const edge = runs.filter(run => run[2] <= FOOT_THICK * usual && run[2] >= usual / FOOT_THICK)
    if (edge.length < FOOT_SHOWN * FOOT_COLUMNS) return null
    const mx = edge.reduce((sum, run) => sum + run[0], 0) / edge.length, my = edge.reduce((sum, run) => sum + run[1], 0) / edge.length
    const slope = edge.reduce((sum, run) => sum + (run[0] - mx) * (run[1] - my), 0) / Math.max(edge.reduce((sum, run) => sum + (run[0] - mx) ** 2, 0), 1)
    return {
      polys: polys.map(poly => poly.map(([x, y]) => [x, y - slope * (x - mx)])),
      level: my + FOOT_CLEAR * (high - low), least: FOOT_END * (right - left) * (high - low),
      back: ([x, y]) => [x, y + slope * (x - mx)],
    }
  }
  const light = levelled('light'), heavy = levelled('heavy')
  if (!light || !heavy) return null
  const cut = cutAbove(light.polys, light.level)
  if (!cut) return null
  // The heavy master is cut at the same places along its outlines, each crossing where that edge
  // meets its own line, so the two masters' points stay paired.
  const twin = ({ poly, i, t }) => {
    const ring = heavy.polys[poly], a = ring[i]
    if (t === null) return a
    const b = ring[(i + 1) % ring.length]
    const at = b[1] !== a[1] && (a[1] > heavy.level) !== (b[1] > heavy.level) ? (heavy.level - a[1]) / (b[1] - a[1]) : t
    return [a[0] + (b[0] - a[0]) * at, a[1] + (b[1] - a[1]) * at]
  }
  const contours = [
    ...cut.whole.map(i => glyph.contours[i]),
    // A small piece left on the line is the stroke's own serif or pressed end.
    ...cut.pieces.map(piece => [piece.map(v => v.point), piece.map(twin)])
      .filter(([ring]) => Math.abs(ringArea(ring)) > light.least)
      .map(([ring, other]) => ringContour(ring.map(light.back), other.map(heavy.back), ringArea(ring) < 0)),
  ]
  if (!contours.length) return null
  return derived(glyph, contours, pointsBox(contours.flatMap(contour => Array.from(contour.light))))
}

/**
 * The outlines of one shape cut by the horizontal line y = `cut`, keeping what is above: the
 * indices of the outlines wholly above (`whole`), and the pieces the crossed ones fall into
 * (`pieces`). The crossings of every outline are paired along the line as a scanline fills them, so
 * a counter the line opens joins the outline around it: two legs come out as two pieces, with no
 * counter left between them. A piece is its points in order, each a vertex `i` of outline `poly`
 * or a place `t` along the edge leaving it. Null where the outlines do not pair up.
 */
function cutAbove(polys, cut) {
  const whole = [], chains = [], crossings = []
  for (const [index, poly] of polys.entries()) {
    const above = poly.map(p => p[1] > cut)
    if (above.every(Boolean)) { whole.push(index); continue }
    if (!above.some(Boolean)) continue
    const walk = []
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length]
      if (above[i]) walk.push({ point: a, poly: index, i, t: null })
      if (above[i] === above[(i + 1) % poly.length]) continue
      const t = (cut - a[1]) / (b[1] - a[1])
      const crossing = { point: [a[0] + (b[0] - a[0]) * t, cut], poly: index, i, t, id: crossings.length, enters: !above[i] }
      crossings.push(crossing)
      walk.push(crossing)
    }
    const start = walk.findIndex(v => v.enters)
    let chain = null
    for (let k = 0; k < walk.length; k++) {
      const v = walk[(start + k) % walk.length]
      if (v.enters) { chain = [v]; chains.push(chain) } else chain?.push(v)
      if (v.id !== undefined && !v.enters) chain = null
    }
  }
  if (crossings.length % 2) return null
  const order = crossings.slice().sort((a, b) => a.point[0] - b.point[0])
  const mate = new Map()
  for (let i = 0; i + 1 < order.length; i += 2) {
    mate.set(order[i].id, order[i + 1])
    mate.set(order[i + 1].id, order[i])
  }
  const byStart = new Map(chains.map(chain => [chain[0].id, chain]))
  const pieces = [], used = new Set()
  for (const first of chains) {
    if (used.has(first[0].id)) continue
    const ring = []
    let at = first
    while (at && !used.has(at[0].id)) {
      used.add(at[0].id)
      for (const v of at) ring.push(v)
      const next = mate.get(at.at(-1).id)
      if (!next?.enters) return null
      at = byStart.get(next.id)
    }
    if (ring.length >= 3) pieces.push(ring)
  }
  return { whole, pieces }
}

/** A contour flattened into a polygon of [x, y] points, its curve chains sampled in `steps`. */
function flattenRing(contour, master = 'light', steps = 24) {
  const [ring] = rings([contour], [contour[master]], steps)
  const out = []
  for (let i = 0; i + 1 < ring.length; i += 2) out.push([ring[i], ring[i + 1]])
  return out
}

const ringArea = poly => poly.reduce((sum, [x, y], i) => sum + (x * poly[(i + 1) % poly.length][1] - poly[(i + 1) % poly.length][0] * y), 0) / 2
/** How thick the bottom stroke under a glyph's counters is: the ink standing in the column under
 *  the left-hand counter, measured from that counter's bottom edge down to where the stroke ends.
 *  A floor sweeping past below is a separate span in that column and does not count. */
function bottomStroke(ring, windows, bottom) {
  const win = windows.reduce((a, b) => (b[0] < a[0] ? b : a))
  const cx = (win[0] + win[2]) / 2
  const ys = []
  for (let i = 0; i < ring.length; i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % ring.length]
    if ((ax <= cx) === (bx <= cx)) continue
    ys.push(ay + (by - ay) * (cx - ax) / (bx - ax))
  }
  ys.sort((p, q) => p - q)
  for (let i = 0; i + 1 < ys.length; i += 2) if (ys[i] < bottom && ys[i + 1] > bottom) return Math.max(1, bottom - ys[i])
  return Math.max(1, bottom - Math.min(bottom, ...ys))
}

/** A closed polygon resampled to `n` points by arc length, so the light and heavy rings pair up. */
function resampleRing(poly, n) {
  const m = poly.length, sides = []
  let total = 0
  for (let i = 0; i < m; i++) {
    const [x0, y0] = poly[i], [x1, y1] = poly[(i + 1) % m]
    const len = Math.hypot(x1 - x0, y1 - y0)
    sides.push(len)
    total += len
  }
  const out = []
  for (let k = 0; k < n; k++) {
    let at = (k / n) * total, i = 0
    while (i < m - 1 && at > sides[i]) { at -= sides[i]; i++ }
    const [x0, y0] = poly[i], [x1, y1] = poly[(i + 1) % m]
    const t = sides[i] ? Math.min(at / sides[i], 1) : 0
    out.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t])
  }
  return out
}
/** A polygon as a part contour, wound as ink (clockwise) in both masters. */
function ringContour(light, heavy = null, clockwise = true) {
  const flip = (poly) => (ringArea(poly) > 0) === clockwise ? poly.slice().reverse() : poly
  let ring = flip(light)
  let twin = heavy ? flip(heavy) : ring
  const n = Math.max(ring.length, twin.length)
  if (ring.length !== n) ring = resampleRing(ring, n)
  if (twin.length !== n) twin = resampleRing(twin, n)
  return {
    ops: Array.from({ length: ring.length }, (_, i) => [i ? 'L' : 'M', 1, false]),
    light: Float64Array.from(ring.flat()),
    heavy: Float64Array.from(twin.flat()),
    width: null,
  }
}

/** The Möbius map along a pressed enclosure's foot: `s` runs from 0 at the box's right edge to 1 at
 *  the glyph's right, and the stretch starts `FOOT_RATIO` times its mean, easing to the reciprocal
 *  at the tip. */
export const footMap = (s, ratio = FOOT_RATIO) => ratio * s / (1 + (ratio - 1) * s)

/** Whether every point of `ring` lies inside the closed `outer` ring (font units, y up). */
function insideRing(ring, outer) {
  for (let i = 0; i < ring.length; i += 2) {
    const x = ring[i], y = ring[i + 1]
    let winding = 0
    for (let j = 0; j < outer.length; j += 2) {
      const k = (j + 2) % outer.length
      const x0 = outer[j], y0 = outer[j + 1], x1 = outer[k], y1 = outer[k + 1]
      const side = (x1 - x0) * (y - y0) - (x - x0) * (y1 - y0)
      if (y0 <= y && y1 > y && side > 0) winding++
      else if (y0 > y && y1 <= y && side < 0) winding--
    }
    if (winding === 0) return false
  }
  return true
}

export { raster }

/** The most ink runs a line along `axis` crosses on `part` drawn in the em at 64 px. */
function strokeCrossings(part, axis) {
  const size = 64
  const mask = raster([placed(part, part.box, part.box, 0, 'glyph')], size)
  let most = 1
  for (let line = 0; line < size; line++) {
    let runs = 0, ink = 0
    for (let step = 0; step < size; step++) {
      const at = axis === 1 ? mask[step * size + line] : mask[line * size + step]
      if (at && !ink) runs++
      ink = at
    }
    if (runs > most) most = runs
  }
  return most
}
