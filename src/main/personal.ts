import { createHash } from 'node:crypto'
import { createReadStream, existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { extname, isAbsolute, join, relative, resolve } from 'node:path'
import { Readable } from 'node:stream'
import type { PersonalScene } from '@shared/types'

/**
 * Personal scenes (this PC only). A scene is a web page, made by you, that Lyra shows instead of its own screen while ONE
 * song plays. It lives OUTSIDE Lyra, in
 *   %USERPROFILE%\LyraPersonal\<name>\     (or under the folder in the LYRA_PERSONAL_DIR environment variable)
 *     config.json   {"match": {"title", "artist"}, "page": "web/index.html"}  (any other keys are for your page to read)
 *     ...           the page, its styles, scripts, fonts, pictures and video: anything under that folder
 * so the look can be changed at any time, without a new Lyra. The page runs in a sandboxed frame (no access to Lyra, no network)
 * and talks to Lyra through a small message bridge (docs/personal-scenes.md).
 * There is nothing about any song, person or video in Lyra itself: with no folder there are no scenes and Lyra works as it always did.
 */
const root = (): string => process.env['LYRA_PERSONAL_DIR'] || join(homedir(), 'LyraPersonal')
const NAME = /^[A-Za-z0-9_-]{1,40}$/

/** Scene folders chosen in Settings (anywhere on the PC), set from the saved settings at start and whenever they change. */
let extra: string[] = []
export function setPersonalFolders(list: string[]): void {
  extra = list.filter((f) => typeof f === 'string' && f)
  cache = null
}

/** What a scene folder may serve (by file type), with the type to send. No scripts run outside the frame, nothing executable is served. */
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.txt': 'text/plain; charset=utf-8'
}

/** The page may load only from Lyra's own media scheme: nothing from the internet, no frames, no forms. */
const PAGE_CSP = "default-src 'none'; script-src lyra-media: 'unsafe-inline'; style-src lyra-media: 'unsafe-inline'; img-src lyra-media: data: blob:; media-src lyra-media: blob:; font-src lyra-media: data:; connect-src lyra-media:; frame-src 'none'; form-action 'none'; base-uri 'none'"

/** A file inside the scene's own folder (never a path that leaves it). */
function inside(dir: string, rel: unknown): string | null {
  if (typeof rel !== 'string' || !rel || rel.includes('\0') || isAbsolute(rel)) return null
  const f = resolve(dir, rel)
  const r = relative(dir, f)
  if (!r || r.startsWith('..') || isAbsolute(r)) return null
  try {
    return existsSync(f) && statSync(f).isFile() ? f : null
  } catch {
    return null
  }
}

interface Loaded {
  scene: PersonalScene
  dir: string
}
let cache: { at: number; base: string; value: Loaded[] } | null = null

function load(): Loaded[] {
  const base = root()
  if (cache && cache.base === base && Date.now() - cache.at < 2000) return cache.value
  const out: Loaded[] = []
  try {
    if (existsSync(base)) {
      for (const e of readdirSync(base, { withFileTypes: true })) {
        if (!e.isDirectory() || !NAME.test(e.name)) continue
        const l = readScene(join(base, e.name), e.name)
        if (l) out.push(l)
      }
    }
  } catch {
    /* no folder, no scenes */
  }
  for (const chosen of extra) {
    const dir = sceneDir(chosen)
    const l = dir ? readScene(dir, folderId(chosen), chosen) : null
    if (l && !out.some((o) => o.scene.id === l.scene.id)) out.push(l)
  }
  cache = { at: Date.now(), base, value: out }
  return out
}

/** A stable id for a chosen folder (the id is part of the served address, so it only uses safe characters). */
function folderId(path: string): string {
  return 'x' + createHash('sha1').update(resolve(path).toLowerCase()).digest('hex').slice(0, 12)
}

/** The folder that holds config.json: the chosen one, or the only folder inside it (a zip usually extracts into one more folder). */
function sceneDir(chosen: string): string | null {
  try {
    if (!isAbsolute(chosen) || !statSync(chosen).isDirectory()) return null
    if (existsSync(join(chosen, 'config.json'))) return chosen
    const inner = readdirSync(chosen, { withFileTypes: true }).filter((e) => e.isDirectory() && existsSync(join(chosen, e.name, 'config.json')))
    return inner.length === 1 ? join(chosen, inner[0]!.name) : null
  } catch {
    return null
  }
}

function readScene(dir: string, id: string, chosen?: string): Loaded | null {
  try {
    const cfgFile = join(dir, 'config.json')
    if (!existsSync(cfgFile)) return null
    const c = JSON.parse(readFileSync(cfgFile, 'utf8')) as Record<string, unknown>
    const m = c['match'] as { title?: unknown; artist?: unknown } | undefined
    const page = typeof c['page'] === 'string' ? c['page'] : 'web/index.html'
    if (!m || typeof m.title !== 'string' || typeof m.artist !== 'string' || !inside(dir, page) || !TYPES[extname(page).toLowerCase()]?.startsWith('text/html')) return null
    const bg = typeof c['background'] === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(c['background']) ? c['background'] : '#0d0c10'
    const scene: PersonalScene = { id, match: { title: m.title, artist: m.artist }, background: bg, pageUrl: `lyra-media://personal/${id}/files/${page.split(/[\\/]/).map(encodeURIComponent).join('/')}` }
    if (chosen) scene.folder = chosen
    return { dir, scene }
  } catch {
    return null /* a scene with a broken config is skipped */
  }
}

/** Why a folder the owner picked cannot be used as a scene, or the scene it makes. */
export function inspectSceneFolder(chosen: string): { scene: PersonalScene } | { error: string } {
  const dir = sceneDir(chosen)
  if (!dir) return { error: 'That folder has no config.json. Choose the scene folder (the one that holds config.json and the web folder).' }
  const l = readScene(dir, folderId(chosen), chosen)
  if (!l) return { error: 'config.json is not a valid scene: it needs "match" with a "title" and an "artist", and the page file it names must exist.' }
  return { scene: l.scene }
}

/** Every scene found on this PC (usually none). */
export function personalScenes(): PersonalScene[] {
  return load().map((l) => l.scene)
}

/** The file behind lyra-media://personal/<id>/files/<path>: only inside that scene's folder and only of a known type. */
export function personalFile(id: string, rel: string): string | null {
  const l = load().find((x) => x.scene.id === id)
  if (!l || !TYPES[extname(rel).toLowerCase()]) return null
  return inside(l.dir, rel)
}

/**
 * A file answered with HTTP Range support (a video that cannot be asked for "the part from here" cannot be seeked), the right
 * type, and a policy that keeps a page inside Lyra's own scheme.
 */
export function fileResponse(file: string, rangeHeader: string | null): Response {
  const size = statSync(file).size
  const type = TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream'
  const headers: Record<string, string> = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-cache' }
  if (type.startsWith('text/html')) headers['Content-Security-Policy'] = PAGE_CSP
  const m = rangeHeader ? /^bytes=(\d*)-(\d*)$/.exec(rangeHeader) : null
  if (m && (m[1] || m[2])) {
    const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]))
    const end = m[1] && m[2] ? Math.min(size - 1, Number(m[2])) : size - 1
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { ...headers, 'Content-Range': `bytes */${size}` } })
    return new Response(Readable.toWeb(createReadStream(file, { start, end })) as unknown as BodyInit, { status: 206, headers: { ...headers, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1) } })
  }
  return new Response(Readable.toWeb(createReadStream(file)) as unknown as BodyInit, { status: 200, headers: { ...headers, 'Content-Length': String(size) } })
}
