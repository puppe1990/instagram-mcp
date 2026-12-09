const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const URL_RE = /instagram\.com\/(?:[^/]+\/)?(?:reels?|p|tv)\/([A-Za-z0-9_-]+)/i
const BARE_RE = /^[A-Za-z0-9_-]{8,15}$/

export function invalidShortcode(value) {
  return new Error(`shortcode inválido: ${value} (esperado URL /reel(s)|/p/|/tv/ ou shortcode)`)
}

/** Parse a reel/post URL or a bare shortcode.
 * @example parseShortcode('https://www.instagram.com/p/DgtW8njyCTu/')
 */
export function parseShortcode(input) {
  const raw = String(input ?? '').trim()
  if (!raw) throw invalidShortcode(raw)
  const fromUrl = raw.match(URL_RE)
  if (fromUrl) return fromUrl[1]
  if (BARE_RE.test(raw) && !/^https?:/i.test(raw)) return raw
  throw invalidShortcode(raw)
}

/** Instagram shortcode alphabet is URL-safe base64.
 * @example shortcodeToMediaId('DgtW8njyCTu')
 */
export function shortcodeToMediaId(shortcode) {
  let n = 0n
  for (const ch of shortcode) {
    const index = ALPHABET.indexOf(ch)
    if (index < 0) throw invalidShortcode(shortcode)
    n = n * 64n + BigInt(index)
  }
  return n.toString()
}

export function canonicalUrl(shortcode, productType = 'feed') {
  if (productType === 'clips') return `https://www.instagram.com/reels/${shortcode}/`
  return `https://www.instagram.com/p/${shortcode}/`
}

export function profileUrl(username) {
  return `https://www.instagram.com/${username}/`
}
