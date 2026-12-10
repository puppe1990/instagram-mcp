import { loadIgPage } from './client.js'
import { wrapNetwork } from './ig-http.js'
import { captionFromOgTitle } from './session.js'
import { canonicalUrl, parseShortcode } from './shortcode.js'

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

/** One post ficha from og HTML.
 * @example await fetchMedia('https://www.instagram.com/p/DgtW8njyCTu/', opts)
 */
export async function fetchMedia(input, opts = {}) {
  const shortcode = parseShortcode(input)
  const url = canonicalUrl(shortcode)
  try {
    const session = await loadIgPage(url, opts)
    const kind = kindOf(input, session.html)
    const caption = captionFromOgTitle(session.title) || session.description || ''
    return {
      shortcode,
      mediaId: mediaIdFromHtml(session.html, shortcode),
      url: session.ogUrl || canonicalUrl(shortcode, kind),
      caption,
      image: session.image || '',
      title: session.title || '',
      productType: kind,
    }
  } catch (error) {
    wrapNetwork(error, url)
  }
}
