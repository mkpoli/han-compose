#!/usr/bin/env bun
// Parallel Bun test runner: splits fast offline unit tests from live-export network tests.
import { readdirSync, readFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import path from 'node:path'

const args = process.argv.slice(2)
const mode = args.includes('--all') ? 'all' : args.includes('--live') ? 'live' : 'unit'
const passthrough = args.filter(a => a !== '--all' && a !== '--live')

const LIVE_PATTERN = /examples\/font-mixer\/exports\.json|\bfromUrl\s*\(|\bsourceFor\s*\(|https?:\/\/(?:ids-input-composer|glyphatlas\.org)/
const rootDir = path.resolve(import.meta.dir, '..')
const testsDir = path.resolve(rootDir, 'tests')
const allFiles = readdirSync(testsDir)
  .filter(f => f.endsWith('.test.js'))
  .sort()
  .map(f => `tests/${f}`)

const isLive = (rel) => LIVE_PATTERN.test(readFileSync(path.resolve(rootDir, rel), 'utf8'))
const explicitFiles = passthrough.some(a => !a.startsWith('-'))
const files = explicitFiles
  ? passthrough
  : allFiles.filter(f => (mode === 'all' ? true : mode === 'live' ? isLive(f) : !isLive(f)))

if (!files.length) {
  console.log(`No test files matched (${mode}).`)
  process.exit(0)
}

const chunkSize = mode === 'live' ? 2 : 6
/** @type {string[][]} */
const queue = []
for (let i = 0; i < files.length; i += chunkSize) queue.push(files.slice(i, i + chunkSize))

const workers = Math.min(queue.length, Math.max(1, Math.min(8, availableParallelism())))
const extraFlags = explicitFiles ? [] : passthrough
const started = performance.now()
let next = 0
let failed = false
let totalPass = 0
let totalFail = 0
let totalSkip = 0

await Promise.all(Array.from({ length: workers }, async () => {
  while (next < queue.length) {
    const chunk = queue[next++]
    const proc = Bun.spawn(['bun', 'test', '--timeout', '20000', ...extraFlags, ...chunk], {
      cwd: rootDir,
      stdout: 'pipe',
      stderr: 'pipe',
    })
    const [out, err, code] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ])
    const combined = `${out}\n${err}`
    const passMatch = combined.match(/(\d+)\s+pass\b/)
    const failMatch = combined.match(/(\d+)\s+fail\b/)
    const skipMatch = combined.match(/(\d+)\s+skip\b/)
    if (passMatch) totalPass += Number(passMatch[1])
    if (failMatch) totalFail += Number(failMatch[1])
    if (skipMatch) totalSkip += Number(skipMatch[1])
    if (code !== 0) {
      failed = true
      process.stderr.write(out)
      process.stderr.write(err)
    }
  }
}))

const elapsed = ((performance.now() - started) / 1000).toFixed(2)
const summary = `${totalPass} pass, ${totalFail} fail${totalSkip ? `, ${totalSkip} skip` : ''} across ${files.length} files (${mode}, ${workers} workers) in ${elapsed}s`
if (failed) {
  console.error(`FAIL: ${summary}`)
  process.exit(1)
}
console.log(`OK: ${summary}`)
