import { igRest, loadIgPage } from './client.js'
import { compactMediaItem } from './compact.js'
import { IG_ORIGIN } from './constants.js'
import { IgHttpError, wrapNetwork } from './ig-http.js'
import { captionFromOgTitle } from './session.js'
import { canonicalUrl, parseShortcode, shortcodeToMediaId } from './shortcode.js'

function mediaIdFromHtml(html, shortcode) {
  const escaped = String(shortcode).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const pattern = new RegExp(`"code":"${escaped}"[\\s\\S]{0,400}?"pk":"(\\d+)"`)
  const match = String(html || '').match(pattern)
  return match ? match[1] : ''
}

function kindOf(input, html) {
  if (/\/reels?\//i.test(String(input))) return 'clips'
  if (/"product_type":"clips"/.test(String(html || ''))) return 'clips'
  return 'feed'
}

function htmlFicha(shortcode, kind, session) {
  return compactMediaItem(
    {
      code: shortcode,
      pk: mediaIdFromHtml(session.html, shortcode),
      product_type: kindOf(session.url, session.html) === 'clips' ? 'clips' : kind,
      caption: captionFromOgTitle(session.title) || session.description || '',
      image_versions2: { candidates: [{ url: session.image || '' }] },
    },
    { shortcode },
  )
}

async function mediaViaInfo(shortcode, opts) {
  const mediaId = shortcodeToMediaId(shortcode)
  const session = await loadIgPage(`${IG_ORIGIN}/`, opts)
  const payload = await igRest({ path: `/api/v1/media/${mediaId}/info/`, session, opts })
  const item = payload?.items?.[0]
  if (!item) throw new Error(`mídia sem item na resposta: ${shortcode}`)
  return compactMediaItem(item, { shortcode })
}

async function mediaViaHtml(shortcode, input, opts) {
  const kind = kindOf(input, '')
  const session = await loadIgPage(canonicalUrl(shortcode, kind), opts)
  return htmlFicha(shortcode, kind, session)
}

function shouldFallback(error) {
  if (error instanceof IgHttpError) return true
  return /mídia sem item na resposta/.test(String(error?.message || ''))
}

/** One post ficha: REST media info (stats) first, og HTML as fallback.
 * @example await fetchMedia('https://www.instagram.com/p/DgtW8njyCTu/', opts)
 */
export async function fetchMedia(input, opts = {}) {
  const shortcode = parseShortcode(input)
  const url = canonicalUrl(shortcode)
  try {
    try {
      return await mediaViaInfo(shortcode, opts)
    } catch (error) {
      if (!shouldFallback(error)) throw error
      return await mediaViaHtml(shortcode, input, opts)
    }
  } catch (error) {
    wrapNetwork(error, url)
  }
}
