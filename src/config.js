import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'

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

function csrfFromCookie(cookie) {
  const match = String(cookie || '').match(/(?:^|;\s*)csrftoken=([^;]+)/)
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
