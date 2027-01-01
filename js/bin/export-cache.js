// @ts-check
// Export files kept on disk after their first download, for Node and Bun. An export's files never
// change under its URL, so a file once read is read from disk ever after.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { download } from '../src/retry.js'

/** Where the files are kept: `$XDG_CACHE_HOME/han-compose/exports`. */
export const EXPORT_CACHE = join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'han-compose', 'exports')

/**
 * A fetch that keeps each file under one of `bases` on disk after its first download, and passes
 * any other request on.
 * @param {string[]} bases
 * @returns {typeof globalThis.fetch}
 */
export function cachedFetch(bases, root = EXPORT_CACHE) {
  return /** @type {typeof globalThis.fetch} */ (async (input, init) => {
    const url = String(input instanceof Request ? input.url : input)
    if (!bases.some(base => url.startsWith(base))) return download(input, init)
    const file = join(root, createHash('sha256').update(url).digest('hex'))
    if (existsSync(file)) return new Response(readFileSync(file))
    // Fetched as the loader fetches without a cache: asked again when the connection drops.
    const response = await download(input, init)
    if (!response.ok) return response
    const body = new Uint8Array(await response.arrayBuffer())
    mkdirSync(root, { recursive: true })
    // Written beside it and renamed, so a write cut short never stands as the file.
    const part = `${file}.${process.pid}.part`
    writeFileSync(part, body)
    renameSync(part, file)
    return new Response(body, { status: response.status, headers: response.headers })
  })
}

/**
 * A fetch that reads the files of the export in a local folder, and nothing from anywhere else.
 * @param {string} base the folder as a `file:` address that ends with `/`
 * @returns {typeof globalThis.fetch}
 */
export function folderFetch(base) {
  return /** @type {typeof globalThis.fetch} */ (async input => {
    const url = String(input instanceof Request ? input.url : input)
    if (!url.startsWith(base)) throw new Error(`${url} is outside ${base}`)
    const file = new URL(url)
    return existsSync(file) ? new Response(readFileSync(file)) : new Response(null, { status: 404 })
  })
}
