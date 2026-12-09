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
 * @example compactMe({ form_data: { username: 'studio.on' } })
 */
export function compactMe(payload) {
  const form = formOf(payload)
  const username = asText(form.username).trim()
  if (!username) throw new Error('conta sem username na resposta')
  return {
    username,
    fullName: asText(form.first_name || form.full_name),
    biography: asText(form.biography),
    externalUrl: asText(form.external_url),
    chainingEnabled: asBool(form.chaining_enabled),
  }
}

export function compactUpload({ uploadId, status, width, height, mime }) {
  const id = asText(uploadId).trim()
  if (!id) throw new Error('upload sem upload_id na resposta')
  return {
    uploadId: id,
    status: asText(status || 'ok'),
    width: width ?? null,
    height: height ?? null,
    mime: mime || null,
  }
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
