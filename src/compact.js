function asText(value) {
  return value == null ? '' : String(value)
}

function asBool(value) {
  if (typeof value === 'boolean') return value
  const raw = String(value || '').toLowerCase()
  return raw === 'true' || raw === '1' || raw === 'on'
}

function formOf(payload) {
  if (payload?.form_data && typeof payload.form_data === 'object') return payload.form_data
  if (payload?.user && typeof payload.user === 'object') return payload.user
  return payload && typeof payload === 'object' ? payload : {}
}

/** Signed-in account without email/phone.
 * Instagram web_form_data sometimes omits username; extras.username is the
 * page-token channel fallback (session.channel).
 * @example compactMe({ form_data: { username: 'studio.on' } })
 * @example compactMe({ form_data: { first_name: 'Selo Certo' } }, { username: 'selo_certo' })
 */
export function compactMe(payload, extras = {}) {
  const form = formOf(payload)
  const username = asText(form.username || extras.username).trim()
  if (!username) throw new Error('conta sem username na resposta')
  return {
    username,
    fullName: asText(form.first_name || form.full_name),
    biography: asText(form.biography),
    externalUrl: asText(form.external_url),
    chainingEnabled: asBool(form.chaining_enabled),
  }
}

export function compactUpload({ uploadId, status, width, height, mime, durationMs }) {
  const id = asText(uploadId).trim()
  if (!id) throw new Error('upload sem upload_id na resposta')
  const compact = {
    uploadId: id,
    status: asText(status || 'ok'),
    width: width ?? null,
    height: height ?? null,
    mime: mime || null,
  }
  if (durationMs != null) compact.durationMs = durationMs
  return compact
}

export function compactPublished({ shortcode, mediaId, caption, productType }) {
  const code = asText(shortcode).trim()
  if (!code) throw new Error('post sem código na resposta')
  const kind = productType || 'feed'
  const path = kind === 'clips' ? 'reels' : 'p'
  return {
    shortcode: code,
    mediaId: asText(mediaId),
    url: `https://www.instagram.com/${path}/${code}/`,
    caption: asText(caption),
    productType: kind,
  }
}
