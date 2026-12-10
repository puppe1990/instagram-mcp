import { IG_ORIGIN, IG_UPLOAD_ORIGIN, UPLOAD_TIMEOUT_MS } from './constants.js'
import { IgHttpError, igFetch, parseJson } from './ig-http.js'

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

function ruploadTarget({ uploadId, bytes, mime, params, session, kind }) {
  const name = ruploadName(uploadId)
  const payload = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  const path = ruploadPath(kind, name)
  return {
    payload,
    path,
    url: `${IG_UPLOAD_ORIGIN}${path}`,
    headers: ruploadHeaders({
      name,
      byteLength: payload.byteLength,
      mime,
      params,
      session,
      kind,
    }),
  }
}

/** Binary POST to i.instagram.com rupload (photo or clips video).
 * Polariz 2026-12-10: clips video is GET offset then POST raw mp4 on the same path.
 * @example await igRupload({ uploadId, bytes, mime, params, session, opts })
 */
export async function igRupload(args = {}) {
  const kind = args.kind ?? 'photo'
  const opts = args.opts ?? {}
  const { payload, path, url, headers } = ruploadTarget({ ...args, kind })
  if (kind === 'video') {
    await ruploadOnce({ url, method: 'GET', headers, opts, path })
  }
  return ruploadOnce({ url, method: 'POST', headers, body: payload, opts, path })
}
