import { requireIgAuth } from './config.js'
import {
  CHROME_UA,
  DEFAULT_TIMEOUT_MS,
  IG_APP_ID,
  IG_ASBD_ID,
  IG_ORIGIN,
  SESSION_EXPIRED_MESSAGE,
} from './constants.js'

export class IgHttpError extends Error {
  constructor(status, path) {
    super(`HTTP ${status} ${path}`)
    this.name = 'IgHttpError'
    this.status = status
    this.path = path
  }
}

export function requestPath(url) {
  try {
    return new URL(String(url)).pathname
  } catch {
    return String(url)
  }
}

function isNetworkError(error) {
  if (error?.name === 'AbortError') return true
  if (error instanceof TypeError) return true
  return /fetch failed|ECONNREFUSED|ENOTFOUND/i.test(String(error?.message || ''))
}

async function timedFetch(fetchImpl, url, init, timeoutMs) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

export function baseHeaders(auth, extra = {}) {
  return {
    accept: '*/*',
    origin: IG_ORIGIN,
    'user-agent': CHROME_UA,
    cookie: auth.cookie,
    'x-csrftoken': auth.csrf || extra['x-csrftoken'] || '',
    'x-ig-app-id': IG_APP_ID,
    'x-asbd-id': IG_ASBD_ID,
    ...extra,
  }
}

function throwIfExpired(response, body) {
  const href = String(response.url || '')
  if (response.status === 401 || response.status === 403) {
    throw new Error(SESSION_EXPIRED_MESSAGE)
  }
  if (/\/accounts\/login/i.test(href)) throw new Error(SESSION_EXPIRED_MESSAGE)
  if (typeof body === 'string' && /"require_login"\s*:\s*true/i.test(body)) {
    throw new Error(SESSION_EXPIRED_MESSAGE)
  }
}

/** Strip the GraphQL `for (;;);` anti-hijack prefix.
 * @example parseJson('for (;;);{"data":{}}')
 */
export function parseJson(raw) {
  const text = String(raw || '').replace(/^for \(;;\);/, '')
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

export function headerGet(headers, name) {
  if (!headers) return null
  if (typeof headers.get === 'function') return headers.get(name)
  const wanted = name.toLowerCase()
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === wanted) return value
  }
  return null
}

/** All Set-Cookie lines (Node getSetCookie, else a single header).
 * @example headerSetCookies(response.headers)
 */
export function headerSetCookies(headers) {
  if (headers && typeof headers.getSetCookie === 'function') return headers.getSetCookie()
  const value = headerGet(headers, 'set-cookie')
  return value ? [value] : []
}

/** Cookie-authed fetch with timeout and session-expired mapping.
 * @example const { response, text } = await igFetch(url, { method: 'GET' }, opts)
 */
export async function igFetch(url, init, opts = {}) {
  const auth = await requireIgAuth(opts)
  const fetchImpl = opts.fetchImpl || fetch
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const headers = baseHeaders(auth, init.headers || {})
  const response = await timedFetch(fetchImpl, url, { ...init, headers }, timeoutMs)
  const text = await response.text()
  throwIfExpired(response, text)
  return { auth, response, text }
}

/** Re-throw domain errors; map network failures to a URL-bearing message.
 * @example wrapNetwork(error, 'https://www.instagram.com/')
 */
export function wrapNetwork(error, url) {
  if (error instanceof IgHttpError) throw error
  if (error?.message === SESSION_EXPIRED_MESSAGE) throw error
  if (error instanceof Error && error.message && !isNetworkError(error)) throw error
  if (isNetworkError(error)) {
    throw new Error(`Instagram indisponível em ${url}`, { cause: error })
  }
  throw error
}
