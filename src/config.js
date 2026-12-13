import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname } from 'node:path'

export const MISSING_CONFIG_MESSAGE = 'configure IG_COOKIE ou ~/.config/instagram/config.json'

export function defaultConfigPath() {
  return `${homedir()}/.config/instagram/config.json`
}

function pick(envVal, fileVal) {
  const fromEnv = envVal == null ? '' : String(envVal).trim()
  if (fromEnv) return fromEnv
  const fromFile = fileVal == null ? '' : String(fileVal).trim()
  return fromFile || null
}

export function csrfFromCookie(cookie) {
  const match = String(cookie || '').match(/(?:^|;\s*)csrftoken=([^;]+)/)
  return match ? decodeURIComponent(match[1]) : null
}

/** Instagram pk used as Insights query_params.id (Polariz hopper 2026-12-13).
 * @example dsUserIdFromCookie('sessionid=s; ds_user_id=37709487880')
 */
export function dsUserIdFromCookie(cookie) {
  const match = String(cookie || '').match(/(?:^|;\s*)ds_user_id=([^;]+)/)
  return match ? decodeURIComponent(match[1]) : null
}

/** Load cookie. Env wins per field when non-empty. Same file as ig-md.
 * @example await loadIgConfig({ configPath, env: {} })
 */
export async function loadIgConfig({ configPath, env = process.env } = {}) {
  const path = configPath || env.IG_CONFIG_PATH || defaultConfigPath()
  let file = {}
  try {
    file = JSON.parse(await readFile(path, 'utf8'))
  } catch (error) {
    if (error && error.code !== 'ENOENT') throw error
  }
  const cookie = pick(env.IG_COOKIE, file.cookie)
  return {
    cookie,
    csrf: pick(env.IG_CSRF, file.csrf) || csrfFromCookie(cookie),
    path,
  }
}

export async function requireIgAuth(opts = {}) {
  const loaded = await loadIgConfig(opts)
  if (!loaded.cookie) {
    throw new Error(MISSING_CONFIG_MESSAGE)
  }
  return loaded
}

function cookiePairs(header) {
  const map = new Map()
  for (const part of String(header || '').split(';')) {
    const trimmed = part.trim()
    const eq = trimmed.indexOf('=')
    if (eq <= 0) continue
    map.set(trimmed.slice(0, eq), trimmed.slice(eq + 1))
  }
  return map
}

function applySetCookieLine(map, line) {
  const first = String(line || '')
    .split(';')[0]
    .trim()
  const eq = first.indexOf('=')
  if (eq <= 0) return
  map.set(first.slice(0, eq), first.slice(eq + 1))
}

/** Merge Set-Cookie name=value pairs onto an existing Cookie header.
 * @example mergeSetCookie('sessionid=old; mid=1', ['sessionid=new; Path=/'])
 */
export function mergeSetCookie(existing, setCookieLines) {
  const map = cookiePairs(existing)
  for (const line of setCookieLines || []) applySetCookieLine(map, line)
  return [...map.entries()].map(([name, value]) => `${name}=${value}`).join('; ')
}

async function readConfigFile(path) {
  try {
    return JSON.parse(await readFile(path, 'utf8'))
  } catch (error) {
    if (error && error.code !== 'ENOENT') throw error
    return {}
  }
}

/** Merge cookie/csrf into the config file at 0600. Env still wins on load.
 * @example await saveIgConfig({ configPath, cookie, csrf: 'token' })
 */
export async function saveIgConfig({ configPath, env = process.env, cookie, csrf } = {}) {
  const path = configPath || env.IG_CONFIG_PATH || defaultConfigPath()
  const file = await readConfigFile(path)
  if (cookie != null) file.cookie = cookie
  if (csrf != null) file.csrf = csrf
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, `${JSON.stringify(file)}\n`, { mode: 0o600 })
  await chmod(path, 0o600)
  return path
}
