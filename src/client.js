import { DOC_IDS, FRIENDLY, IG_ORIGIN } from './constants.js'
import { IgHttpError, headerGet, igFetch, parseJson, requestPath } from './ig-http.js'
import { assertLoggedInPage, parsePageTokens } from './session.js'

function pageSession(tokens, auth, url, html, headerClaim) {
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
  return pageSession(tokens, auth, url, html, headerClaim)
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

function graphqlOp(kind) {
  const friendlyName = FRIENDLY[kind]
  const docId = DOC_IDS[kind]
  if (!friendlyName || !docId) {
    throw new Error(`operação GraphQL desconhecida: ${kind}`)
  }
  return { friendlyName, docId }
}

function graphqlJson(response, raw) {
  const json = parseJson(raw)
  if (!response.ok) throw new IgHttpError(response.status, '/api/graphql')
  if (!json) throw new Error('resposta GraphQL inválida')
  if (Array.isArray(json.errors) && json.errors.length && !json.data) {
    throw new Error(json.errors[0]?.message || 'erro GraphQL')
  }
  return json
}

/** POST www.instagram.com/api/graphql as Polaris.
 * @example await igGraphql('posts', { username }, session, opts)
 */
export async function igGraphql(kind, variables, session, opts = {}) {
  const { friendlyName, docId } = graphqlOp(kind)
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
  return graphqlJson(response, raw)
}

function restJson(response, raw, path) {
  if (!response.ok) throw new IgHttpError(response.status, path)
  const json = parseJson(raw)
  if (!json) throw new Error('resposta JSON inválida')
  return json
}

/** GET/POST www.instagram.com/api/v1 REST and keep headers (Set-Cookie).
 * @example await igRestRaw({ method: 'POST', path: SSO_LOGIN_PATH, body, session, opts })
 */
export async function igRestRaw({ method = 'GET', path, body, session, opts = {} } = {}) {
  const headers = restHeaders(session, {})
  if (body) headers['content-type'] = 'application/x-www-form-urlencoded'
  const {
    auth,
    response,
    text: raw,
  } = await igFetch(`${IG_ORIGIN}${path}`, { method, headers, body: body || undefined }, opts)
  return { auth, response, json: restJson(response, raw, path) }
}

/** GET/POST www.instagram.com/api/v1 REST (form or empty).
 * @example await igRest({ method: 'GET', path: WEB_FORM_PATH, session, opts })
 */
export async function igRest(args) {
  const { json } = await igRestRaw(args)
  return json
}
