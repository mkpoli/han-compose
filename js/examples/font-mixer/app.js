import { createPlayback } from './playback.js'
import { mixPad } from './pad.js'
import { tour } from './route.js'
import { composerPreview, FONT_STYLES, drawingSvg, formatPuaNotice } from '../../src/index.js'

const get = (id) => document.getElementById(id)
const names = {
  sans: 'Sans',
  serif: 'Serif',
  woodblock: 'Woodblock',
  fangsong: 'Fangsong',
  regular: 'Regular Kai',
  'pen-writing': 'Wen Kai'
}
const initialShare = 100 / FONT_STYLES.length
const shares = Object.fromEntries(FONT_STYLES.map((style) => [style, initialShare]))
const controls = new Map()
for (const style of FONT_STYLES) {
  const label = document.createElement('label'),
    slider = document.createElement('input'),
    output = document.createElement('output')
  slider.type = 'range'
  slider.className = 'ui-range'
  Object.assign(slider, {
    id: style,
    min: '0',
    max: '100',
    step: '0.1',
    value: String(initialShare)
  })
  label.htmlFor = style
  label.textContent = names[style]
  output.htmlFor.add(style)
  controls.set(style, { slider, output })
  slider.addEventListener('input', () => {
    const value = slider.valueAsNumber
    const others = FONT_STYLES.filter((face) => face !== style)
    const total = others.reduce((n, face) => n + shares[face], 0)
    for (const face of others)
      shares[face] = (100 - value) * (total > 0 ? shares[face] / total : 1 / others.length)
    shares[style] = value
    schedule()
  })
  get('faces').append(label, slider, output)
}
const pad = mixPad(get('pad'), FONT_STYLES, names, (weights) => {
  FONT_STYLES.forEach((style, i) => {
    shares[style] = weights[i] * 100
  })
  schedule()
})
const examples = [
  ['木口', '⿰木口'],
  ['岩', '⿱山石'],
  ['困', '⿴囗木'],
  ['木火木', '⿲木火木'],
  ['淼', '⿱水⿰水水'],
  ['清', '⿰氵青'],
  ['明', '⿰日月'],
  ['好', '⿰女子'],
  ['詩', '⿰言寺'],
  ['雷', '⿱雨田'],
  ['草', '⿱艹早'],
  ['愁', '⿱秋心'],
  ['問', '⿵門口'],
  ['國', '⿴囗或'],
  ['床', '⿸广木'],
  ['道', '⿺辶首'],
  ['品', '⿱口⿰口口'],
  ['棵', '⿰木果']
]
for (const [label, sequence] of examples) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'ui-button'
  button.dataset.size = 'sm'
  button.textContent = label
  button.title = sequence
  button.dataset.sequence = sequence
  button.onclick = () => {
    get('ids').value = sequence
    schedule()
  }
  get('examples').append(button)
}

let preview,
  frame = 0,
  pending = null,
  running = null,
  revision = 0,
  visibleSequence = '',
  visibleStatus = ''
function statusFor(drawn) {
  const notes = []
  const pua = formatPuaNotice(drawn.pua)
  if (pua) notes.push(pua)
  if (drawn.missing?.length) notes.push('Missing glyphs: ' + drawn.missing.join(' '))
  return notes.join(' · ')
}
function syncRange(slider, output, percentage) {
  const label = Math.round(percentage * 10) / 10 + '%'
  slider.style.setProperty(
    '--fill',
    ((slider.valueAsNumber - Number(slider.min)) / (Number(slider.max) - Number(slider.min))) * 100 + '%'
  )
  slider.setAttribute('aria-valuetext', label)
  output.value = label
}
function updateControls() {
  const weight = get('weight').valueAsNumber
  pad.position(FONT_STYLES.map((style) => shares[style] / 100))
  for (const [style, { slider, output }] of controls) {
    slider.value = shares[style]
    syncRange(slider, output, shares[style])
  }
  syncRange(get('weight'), get('weight-value'), weight)
}

function updatePlayButton() {
  const labels = {
    idle: 'Play',
    preparing: 'Cancel',
    playing: 'Pause',
    paused: 'Resume'
  }
  get('play').dataset.state = playback.state
  get('play').lastElementChild.textContent = labels[playback.state]
  get('play').disabled = !preview || !get('ids').value.trim()
}

function schedule() {
  if (playback.state !== 'idle') playback.stop()
  updateControls()
  updatePlayButton()
  const sequence = get('ids').value.trim(),
    version = ++revision
  const weight = get('weight').valueAsNumber
  for (const button of get('examples').children)
    button.setAttribute('aria-pressed', String(button.dataset.sequence === sequence))
  get('save').disabled = true
  pending = sequence
    ? {
        sequence,
        version,
        mix: { shares: { ...shares }, weight: weight / 100 }
      }
    : null
  if (running && running.sequence !== sequence) running.controller.abort()
  if (sequence === visibleSequence) get('status').textContent = visibleStatus
  if (sequence !== visibleSequence) {
    get('glyph').replaceChildren()
    get('status').textContent = sequence ? 'Composing…' : 'Enter an ideographic description.'
    visibleSequence = ''
    visibleStatus = ''
  }
  if (!sequence) get('status').textContent = 'Enter an ideographic description.'
  if (!frame && !running && pending && preview) frame = requestAnimationFrame(render)
}
// While a mix is in flight, retain just the most recent pointer position. Show each
// finished drawing of the active IDS and render the latest position on the next frame.
async function render() {
  frame = 0
  const request = pending
  pending = null
  if (!request) return
  const controller = new AbortController()
  running = { sequence: request.sequence, controller }
  try {
    const drawn = await preview(request.sequence, {
      signal: controller.signal,
      mix: request.mix
    })
    if (controller.signal.aborted) return
    get('glyph').replaceChildren(svgNode(drawn))
    visibleSequence = request.sequence
    visibleStatus = statusFor(drawn)
    get('status').textContent = visibleStatus
    get('save').disabled = request.version !== revision
  } catch (error) {
    if (!controller.signal.aborted && request.version === revision) {
      get('glyph').replaceChildren()
      visibleSequence = ''
      visibleStatus = ''
      get('status').textContent = error.message
    }
  } finally {
    running = null
    if (pending && !frame) frame = requestAnimationFrame(render)
  }
}
function segments(id, options, selected) {
  for (const [value, label] of options) {
    const segment = document.createElement('label'),
      input = document.createElement('input'),
      face = document.createElement('span')
    segment.className = 'ui-segment'
    Object.assign(input, {
      type: 'radio',
      name: id,
      value,
      checked: value === selected
    })
    face.className = 'ui-segment-face'
    face.textContent = label
    segment.append(input, face)
    get(id).append(segment)
  }
}
const chosen = (id) => get(id).querySelector(':checked').value
segments(
  'phases',
  [
    ['neighbours', 'Neighbours'],
    ['distant', 'Distant'],
    ['free', 'Free']
  ],
  'neighbours'
)
function syncPace() {
  const pace = get('pace')
  const label = pace.valueAsNumber + ' s'
  pace.style.setProperty('--fill', ((pace.valueAsNumber - pace.min) / (pace.max - pace.min)) * 100 + '%')
  pace.setAttribute('aria-valuetext', label)
  get('pace-value').value = label
}
syncPace()
function svgNode(drawing) {
  const node = new DOMParser().parseFromString(drawingSvg(drawing), 'image/svg+xml').documentElement
  return document.importNode(node, true)
}
let recordedSequence,
  recordedWeight,
  route = { frames: [], phases: [] },
  shown
const weightsOf = (mix) => FONT_STYLES.map((style) => mix[style] ?? 0)
function showPhase(phase) {
  if (phase === shown) return
  shown = phase
  pad.route(phase ? route.frames.slice(phase.start - 1, phase.end).map(weightsOf) : [])
  if (phase) get('phases').querySelector(`[value=${phase.name}]`).checked = true
}
let scrubbing = false,
  scrubbed = false
function showProgress(fraction) {
  const bar = get('progress')
  bar.hidden = fraction === undefined
  if (scrubbing) return
  bar.value = fraction ?? 0
  bar.style.setProperty('--fill', (fraction ?? 0) * 100 + '%')
}
const playback = createPlayback({
  kind: (mix) => Object.values(mix).filter(Boolean).length,
  draw: async (shares, signal) => {
    const drawn = await preview(recordedSequence, {
      signal,
      mix: { shares, weight: recordedWeight }
    })
    if (drawn.missing?.length) throw new Error('Missing glyphs: ' + drawn.missing.join(' '))
    return svgNode(drawn)
  },
  paint: (frame, index) => {
    get('glyph').replaceChildren(frame.image)
    visibleSequence = recordedSequence
    for (const style of FONT_STYLES) shares[style] = (frame.mix[style] ?? 0) * 100
    updateControls()
    showPhase(route.phases.findLast((phase) => index >= phase.start - 1) ?? route.phases[0])
    showProgress(index / route.frames.length)
    get('save').disabled = false
  },
  progress: showProgress,
  prepared: () => {
    get('status').textContent = ''
  },
  stateChanged: (state) => {
    if (state === 'preparing') get('status').textContent = 'Preparing…'
    if (state === 'idle') get('status').textContent = ''
    if (state === 'idle') {
      showPhase()
      showProgress()
    }
    updatePlayButton()
  },
  failed: (error) => {
    get('status').textContent = error.message
    get('save').disabled = !get('glyph').firstElementChild
  }
})
const phaseStart = () => route.phases.find((phase) => phase.name === chosen('phases')).start
get('play').onclick = () => {
  if (playback.state === 'playing') return playback.pause()
  if (playback.state === 'paused') return playback.resume()
  if (playback.state === 'preparing') {
    playback.stop()
    schedule()
    return
  }
  recordedSequence = get('ids').value.trim()
  recordedWeight = get('weight').valueAsNumber / 100
  cancelAnimationFrame(frame)
  frame = 0
  pending = null
  revision++
  running?.controller.abort()
  get('save').disabled = true
  route = tour(FONT_STYLES, get('pace').valueAsNumber)
  playback.start(route.frames, phaseStart() - 1)
}
// Dragging the bar holds playback and moves through the tour; releasing it carries on.
get('progress').onpointerdown = () => {
  scrubbing = true
  scrubbed = playback.state === 'playing' || playback.state === 'preparing'
  playback.pause()
}
get('progress').oninput = () => {
  const bar = get('progress')
  bar.style.setProperty('--fill', bar.valueAsNumber * 100 + '%')
  if (route.frames.length) playback.seek(Math.round(bar.valueAsNumber * (route.frames.length - 1)))
}
get('progress').onchange =
  get('progress').onpointerup =
  get('progress').onpointercancel =
    () => {
      if (scrubbing && scrubbed) playback.resume()
      scrubbing = false
    }
get('phases').onchange = () => {
  if (playback.state !== 'idle') playback.seek(phaseStart() - 1)
}
get('pace').oninput = syncPace
get('pace').onchange = () => {
  const state = playback.state
  if (state === 'idle') return
  playback.stop()
  schedule()
  // A tour that was running starts again at the new pace.
  if (state !== 'paused') get('play').click()
}
get('theme').onclick = () => {
  const dark = document.documentElement.dataset.theme
    ? document.documentElement.dataset.theme === 'dark'
    : matchMedia('(prefers-color-scheme: dark)').matches
  document.documentElement.dataset.theme = dark ? 'light' : 'dark'
  try {
    localStorage.setItem('theme', document.documentElement.dataset.theme)
  } catch {}
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) playback.pause()
})
get('save').onclick = () => {
  const svg = new XMLSerializer().serializeToString(get('glyph').firstElementChild)
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  const a = document.createElement('a')
  a.download = 'han-compose-mix.svg'
  a.href = url
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
try {
  const faceBases = await (await fetch('./exports.json')).json()
  for (const style of FONT_STYLES) faceBases[style] = new URL(faceBases[style], location.href).href
  preview = composerPreview({
    base: faceBases.sans,
    faceBases,
    separate: true,
    worker: () => new Worker('./src/worker.js', { type: 'module' })
  })
  get('weight').oninput = get('ids').oninput = schedule
  schedule()
} catch (error) {
  get('status').textContent = error.message
}
