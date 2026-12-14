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

function asUserId(value) {
  if (value == null || value === '') return null
  return String(value)
}

function asHandle(value) {
  return asText(value).trim().replace(/^@/, '')
}

function compactSsoRow(row, current) {
  const username = asHandle(row?.username)
  if (!username) return null
  return {
    username,
    userId: asUserId(row.userId ?? row.pk),
    current: username.toLowerCase() === current.toLowerCase(),
  }
}

/** Linked Instagram handles from FXCAL SSO (no pics, no Facebook).
 * extras.current is the signed-in handle; prepended when SSO omits it.
 * @example compactAccounts({ igAccounts: [{ username: 'hora_solar', userId: '1' }] }, { current: 'purplestockapp' })
 */
export function compactAccounts(payload, extras = {}) {
  const current = asHandle(extras.current)
  const rows = Array.isArray(payload?.igAccounts) ? payload.igAccounts : []
  const accounts = []
  const seen = new Set()
  for (const row of rows) {
    const compact = compactSsoRow(row, current)
    if (!compact) continue
    const key = compact.username.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    accounts.push(compact)
  }
  if (current && !seen.has(current.toLowerCase())) {
    accounts.unshift({ username: current, userId: asUserId(extras.userId), current: true })
  }
  if (!accounts.length) throw new Error('nenhuma conta SSO na resposta')
  const signedIn = current || accounts.find((row) => row.current)?.username || accounts[0].username
  return { current: signedIn, accounts }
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

/** Profile-pic change: upload compact plus the signed-in handle. No CDN URL.
 * @example compactProfilePic({ username: 'selo_certo', uploadId: '1', status: 'ok', width: 1080, height: 1080, mime: 'image/jpeg' })
 */
export function compactProfilePic({ username, uploadId, status, width, height, mime }) {
  const handle = asText(username).trim()
  if (!handle) throw new Error('conta sem username na resposta')
  return { username: handle, ...compactUpload({ uploadId, status, width, height, mime }) }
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

/** Professional conversion: type + category, no email/phone/Facebook.
 * @example compactConvert({ username: 'prato_ai', accountType: 'business', categoryId: '2211', showCategory: true })
 */
export function compactConvert({ username, accountType, categoryId, showCategory }) {
  const handle = asText(username).trim()
  if (!handle) throw new Error('conta sem username na resposta')
  return {
    username: handle,
    accountType,
    categoryId: asText(categoryId),
    showCategory: asBool(showCategory),
    converted: true,
  }
}

function compactViewsByType(value) {
  return {
    clips: value?.clips ?? 0,
    feed: value?.feed ?? 0,
    carousel: value?.carousel ?? 0,
    stories: value?.stories ?? 0,
    other: value?.other ?? 0,
  }
}

function compactTopRow(row) {
  return {
    mediaId: asText(row?.mediaId),
    productType: row?.productType || 'feed',
    views: row?.views ?? 0,
    accountsEngaged: row?.accountsEngaged ?? 0,
    takenAt: row?.takenAt ?? null,
  }
}

/** Professional dashboard numbers. No CDN thumbs, no email/phone.
 * @example compactInsights({ username: 'prato_ai', timeframe: 30, views: 0, topContent: [] })
 */
export function compactInsights(input = {}) {
  const username = asText(input.username).trim()
  if (!username) throw new Error('conta sem username na resposta')
  const rows = Array.isArray(input.topContent) ? input.topContent : []
  return {
    username,
    timeframe: input.timeframe,
    views: input.views ?? 0,
    viewers: input.viewers ?? 0,
    reach: input.reach ?? 0,
    interactions: input.interactions ?? 0,
    accountsEngaged: input.accountsEngaged ?? 0,
    profileVisits: input.profileVisits ?? 0,
    bioLinkClicks: input.bioLinkClicks ?? 0,
    followers: input.followers ?? 0,
    viewsByType: compactViewsByType(input.viewsByType),
    topContent: rows.map(compactTopRow),
  }
}

function asNumberOrNull(value) {
  if (value == null || value === '') return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

const MEDIA_TYPE_NAMES = { 1: 'image', 2: 'video', 8: 'carousel' }

function mediaCaption(value) {
  if (value && typeof value === 'object') return asText(value.text)
  return asText(value)
}

function mediaImageUrl(item) {
  const candidates = item?.image_versions2?.candidates
  return Array.isArray(candidates) && candidates[0]?.url ? String(candidates[0].url) : ''
}

/** One post ficha from /api/v1/media/{id}/info/ (NL capture 2026-12-14).
 * play_count é a view do reel; carrossel só carrega a contagem de slides.
 * @example compactMediaItem({ code: 'DgxZMXbvl5e', media_type: 2, play_count: 17 })
 */
export function compactMediaItem(item, extras = {}) {
  const shortcode = asText(item?.code || extras.shortcode).trim()
  if (!shortcode) throw new Error('post sem código na resposta')
  const productType = asText(item?.product_type) || 'feed'
  const path = productType === 'clips' ? 'reels' : 'p'
  const mediaType = asNumberOrNull(item?.media_type)
  return {
    shortcode,
    mediaId: asText(item?.pk ?? item?.id),
    url: `https://www.instagram.com/${path}/${shortcode}/`,
    productType,
    takenAt: item?.taken_at ?? null,
    caption: mediaCaption(item?.caption),
    image: mediaImageUrl(item),
    video: item?.video_versions?.[0]?.url ? String(item.video_versions[0].url) : '',
    mediaType: MEDIA_TYPE_NAMES[mediaType] || null,
    carouselCount: mediaType === 8 ? asNumberOrNull(item?.carousel_media_count) : null,
    likeCount: asNumberOrNull(item?.like_count),
    commentCount: asNumberOrNull(item?.comment_count),
    viewCount: asNumberOrNull(item?.play_count ?? item?.view_count ?? item?.ig_play_count),
    owner: asText(item?.user?.username),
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
