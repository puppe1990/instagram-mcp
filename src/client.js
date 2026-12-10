import { requireIgAuth } from './config.js'
import {
  CHROME_UA,
  DEFAULT_TIMEOUT_MS,
  DOC_IDS,
  FRIENDLY,
  IG_APP_ID,
  IG_ASBD_ID,
  IG_ORIGIN,
  IG_UPLOAD_ORIGIN,
  SESSION_EXPIRED_MESSAGE,
  UPLOAD_TIMEOUT_MS,
} from './constants.js'
import { assertLoggedInPage, parsePageTokens } from './session.js'

export class IgHttpError extends Error {
  constructor(status, path) {
    super(`HTTP ${status} ${path}`)
    this.name = 'IgHttpError'
    this.status = status
    this.path = path
  }
}

function requestPath(url) {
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

function baseHeaders(auth, extra = {}) {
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

export function parseJson(raw) {
  const text = String(raw || '').replace(/^for \(;;\);/, '')
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

function headerGet(headers, name) {
  if (!headers) return null
  if (typeof headers.get === 'function') return headers.get(name)
  const wanted = name.toLowerCase()
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === wanted) return value
  }
  return null
}

async function igFetch(url, init, opts = {}) {
  const auth = await requireIgAuth(opts)
  const fetchImpl = opts.fetchImpl || fetch
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const headers = baseHeaders(auth, init.headers || {})
  const response = await timedFetch(fetchImpl, url, { ...init, headers }, timeoutMs)
  const text = await response.text()
  throwIfExpired(response, text)
  return { auth, response, text }
}

/** GET HTML and pull LSD/DTSG/csrf/rollout.
 * @example await loadIgPage(url, { fetchImpl, configPath, env: {} })
 */
export async function loadIgPage(url, opts = {}) {
  const {
    auth,
    response,
    text: html,
  } = await igFetch(
    url,
    { method: 'GET', headers: { accept: 'text/html', referer: IG_ORIGIN } },
    opts,
  )
  assertLoggedInPage(html, response.url)
  if (!response.ok) throw new IgHttpError(response.status, requestPath(url))
  const tokens = parsePageTokens(html)
  const headerClaim = headerGet(response.headers, 'x-ig-set-www-claim')
  return {
    ...tokens,
    csrf: tokens.csrf || auth.csrf,
    cookie: auth.cookie,
    url,
    html,
    wwwClaim: headerClaim || tokens.wwwClaim || null,
    rolloutHash: tokens.rolloutHash || null,
  }
}

function graphqlBody(session, friendlyName, docId, variables) {
  const params = new URLSearchParams()
  params.set('fb_dtsg', session.dtsg || '')
  params.set('lsd', session.lsd || '')
  params.set('jazoest', session.jazoest || '')
  params.set('fb_api_caller_class', 'RelayModern')
  params.set('fb_api_req_friendly_name', friendlyName)
  params.set('server_timestamps', 'true')
  params.set('variables', JSON.stringify(variables))
  params.set('doc_id', docId)
  return params.toString()
}

function restHeaders(session, extra = {}) {
  const headers = {
    referer: session.url || `${IG_ORIGIN}/`,
    'x-csrftoken': session.csrf || '',
    'x-requested-with': 'XMLHttpRequest',
    'sec-fetch-site': extra['sec-fetch-site'] || 'same-origin',
    'sec-fetch-mode': 'cors',
    'sec-fetch-dest': 'empty',
    ...extra,
  }
  if (session.wwwClaim) headers['x-ig-www-claim'] = session.wwwClaim
  if (session.rolloutHash) headers['x-instagram-ajax'] = session.rolloutHash
  return headers
}

/** POST www.instagram.com/api/graphql as Polaris.
 * @example await igGraphql('posts', { username }, session, opts)
 */
export async function igGraphql(kind, variables, session, opts = {}) {
  const friendlyName = FRIENDLY[kind]
  const docId = DOC_IDS[kind]
  if (!friendlyName || !docId) {
    throw new Error(`operação GraphQL desconhecida: ${kind}`)
  }
  const { response, text: raw } = await igFetch(
    `${IG_ORIGIN}/api/graphql`,
    {
      method: 'POST',
      headers: restHeaders(session, {
        'content-type': 'application/x-www-form-urlencoded',
        'x-fb-friendly-name': friendlyName,
        'x-fb-lsd': session.lsd || '',
      }),
      body: graphqlBody(session, friendlyName, docId, variables),
    },
    opts,
  )
  const json = parseJson(raw)
  if (!response.ok) throw new IgHttpError(response.status, '/api/graphql')
  if (!json) throw new Error('resposta GraphQL inválida')
  if (Array.isArray(json.errors) && json.errors.length && !json.data) {
    throw new Error(json.errors[0]?.message || 'erro GraphQL')
  }
  return json
}

/** GET/POST www.instagram.com/api/v1 REST (form or empty).
 * @example await igRest({ method: 'GET', path: WEB_FORM_PATH, session, opts })
 */
export async function igRest({ method = 'GET', path, body, session, opts = {} } = {}) {
  const headers = restHeaders(session, {})
  if (body) headers['content-type'] = 'application/x-www-form-urlencoded'
  const { response, text: raw } = await igFetch(
    `${IG_ORIGIN}${path}`,
    { method, headers, body: body || undefined },
    opts,
  )
  if (!response.ok) throw new IgHttpError(response.status, path)
  const json = parseJson(raw)
  if (!json) throw new Error('resposta JSON inválida')
  return json
}

function ruploadName(uploadId) {
  return `fb_uploader_${uploadId}`
}

function ruploadPath(kind, name) {
  const folder = kind === 'video' ? 'rupload_igvideo' : 'rupload_igphoto'
  return `/${folder}/${name}`
}

function ruploadHeaders({ name, byteLength, mime, params, session, kind }) {
  const headers = {
    origin: IG_ORIGIN,
    referer: `${IG_ORIGIN}/`,
    'x-entity-name': name,
    'x-entity-length': String(byteLength),
    offset: '0',
    'x-instagram-rupload-params': JSON.stringify(params),
    'sec-fetch-site': 'same-site',
    'sec-fetch-mode': 'cors',
    'sec-fetch-dest': 'empty',
  }
  if (kind === 'photo' && mime) {
    headers['content-type'] = mime
    headers['x-entity-type'] = mime
  }
  if (session.rolloutHash) headers['x-instagram-ajax'] = session.rolloutHash
  return headers
}

async function ruploadOnce({ url, method, headers, body, opts, path }) {
  const { response, text: raw } = await igFetch(
    url,
    { method, headers, body },
    { ...opts, timeoutMs: opts.timeoutMs ?? UPLOAD_TIMEOUT_MS },
  )
  if (!response.ok) throw new IgHttpError(response.status, path)
  const json = parseJson(raw)
  if (!json) throw new Error('resposta JSON inválida')
  return json
}

/** Binary POST to i.instagram.com rupload (photo or clips video).
 * @example await igRupload({ uploadId, bytes, mime, params, session, opts })
 */
export async function igRupload({
  uploadId,
  bytes,
  mime,
  params,
  session,
  opts = {},
  kind = 'photo',
} = {}) {
  const name = ruploadName(uploadId)
  const payload = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  const path = ruploadPath(kind, name)
  const url = `${IG_UPLOAD_ORIGIN}${path}`
  const headers = ruploadHeaders({
    name,
    byteLength: payload.byteLength,
    mime,
    params,
    session,
    kind,
  })
  if (kind === 'video') {
    await ruploadOnce({ url, method: 'GET', headers, opts, path })
  }
  return ruploadOnce({ url, method: 'POST', headers, body: payload, opts, path })
}

export function wrapNetwork(error, url) {
  if (error instanceof IgHttpError) throw error
  if (error?.message === SESSION_EXPIRED_MESSAGE) throw error
  if (error instanceof Error && error.message && !isNetworkError(error)) throw error
  if (isNetworkError(error)) {
    throw new Error(`Instagram indisponível em ${url}`, { cause: error })
  }
  throw error
}
